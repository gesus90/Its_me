import { afterEach, describe, expect, test } from "bun:test";
import type { AnswerModelConfig } from "./chatConfig";
import { fakeModel, type FakeModel } from "./chatFakes.test";
import { completeChat, MAX_ANSWER_TOKENS } from "./chatModel";

// Client of the answer model against the simulated OpenAI-compatible chat interface on 127.0.0.1. "GEHEIM" stands for
// question and evidence: they go to the local model, but never into a message of the client.
const MESSAGES = [
  { role: "system" as const, content: "Regeln" },
  { role: "user" as const, content: "Evidence: GEHEIM" },
];
const models: FakeModel[] = [];

function start(...args: Parameters<typeof fakeModel>): FakeModel {
  const model = fakeModel(...args);
  models.push(model);
  return model;
}

function config(url: string, extra: Partial<AnswerModelConfig> = {}): AnswerModelConfig {
  return { url, model: "fiktives-modell", apiKey: null, timeoutMs: 2000, ...extra };
}

afterEach(() => {
  for (const model of models.splice(0)) model.stop();
});

describe("Antwortmodell über die OpenAI-kompatible Chat-Schnittstelle", () => {
  test("sendet Modell-ID, Nachrichten, Temperatur 0, Tokenlimit und ohne Streaming; der Schlüssel geht nur in den Header", async () => {
    const model = start(() => "Antwort [1].", "fiktiver-schluessel");
    expect(await completeChat(config(model.url, { apiKey: "fiktiver-schluessel" }), MESSAGES)).toEqual({ ok: true, text: "Antwort [1].", complete: true });
    expect(model.requests).toEqual([
      { authorization: "Bearer fiktiver-schluessel", body: { model: "fiktives-modell", messages: MESSAGES, temperature: 0, max_tokens: MAX_ANSWER_TOKENS, stream: false } },
    ]);
  });

  test("eigene Grenzen einer Anfrage ersetzen Tokenlimit und Zeitlimit der Konfiguration", async () => {
    const model = start(async () => {
      await Bun.sleep(200);
      return Response.json({ choices: [{ message: { content: "zu spät" } }] });
    });
    // The message names the configured limit, the one a person can change, not the rest that was left of it.
    expect(await completeChat(config(model.url), MESSAGES, { maxTokens: 96, timeoutMs: 50 })).toEqual({ ok: false, reason: "zeitueberschreitung", message: `Das Antwortmodell unter ${model.url} hat nicht innerhalb von 2000 ms geantwortet.` });
    expect(model.requests[0].body.max_tokens).toBe(96);
    expect(await completeChat(config(model.url, { timeoutMs: 50 }), MESSAGES, { timeoutMs: 2000 })).toEqual({ ok: true, text: "zu spät", complete: true });
    expect(model.requests[1].body.max_tokens).toBe(MAX_ANSWER_TOKENS);
  });

  test("ohne Schlüssel sendet der Client keinen Authorization-Header; ein abgeschnittener Text gilt als unvollständig", async () => {
    const model = start(() => ({ text: "Abgeschnit", finish: "length" }));
    expect(await completeChat(config(model.url), MESSAGES)).toEqual({ ok: true, text: "Abgeschnit", complete: false });
    expect(model.requests[0].authorization).toBeNull();
  });

  test("Ausfall, Ablehnung, Zeitüberschreitung und unpassende Antworten werden ohne Inhalte gemeldet", async () => {
    const down = start();
    down.stop();
    const unreachable = await completeChat(config(down.url), MESSAGES);
    expect(unreachable).toMatchObject({ ok: false, reason: "nicht-erreichbar", message: expect.stringMatching(new RegExp(`^${RegExp.escape(`Das Antwortmodell unter ${down.url} ist nicht erreichbar (`)}`)) });

    const locked = start(() => "nie", "richtiger-schluessel");
    expect(await completeChat(config(locked.url, { apiKey: "falscher-schluessel" }), MESSAGES)).toEqual({
      ok: false,
      reason: "nicht-autorisiert",
      message: `Das Antwortmodell unter ${locked.url} lehnt die Anfrage ab (HTTP 401). CHAT_MODEL_API_KEY prüfen.`,
    });

    const broken = start(() => new Response("GEHEIM im Fehlertext", { status: 500 }));
    expect(await completeChat(config(broken.url), MESSAGES)).toEqual({ ok: false, reason: "fehlerhafte-antwort", message: `Das Antwortmodell unter ${broken.url} antwortet mit HTTP 500.` });

    const text = start(() => new Response("GEHEIM ohne JSON"));
    expect(await completeChat(config(text.url), MESSAGES)).toEqual({ ok: false, reason: "fehlerhafte-antwort", message: `Das Antwortmodell unter ${text.url} liefert kein JSON.` });

    for (const body of [{}, { choices: [] }, { choices: [{}] }, { choices: [{ message: { content: 7 } }] }, null]) {
      const odd = start(() => Response.json(body));
      expect(await completeChat(config(odd.url), MESSAGES)).toEqual({ ok: false, reason: "fehlerhafte-antwort", message: `Das Antwortmodell unter ${odd.url} liefert keine Antwort im Format der Chat-Schnittstelle.` });
    }

    const slow = start(async () => {
      await Bun.sleep(300);
      return Response.json({ choices: [{ message: { content: "zu spät" } }] });
    });
    expect(await completeChat(config(slow.url, { timeoutMs: 50 }), MESSAGES)).toEqual({ ok: false, reason: "zeitueberschreitung", message: `Das Antwortmodell unter ${slow.url} hat nicht innerhalb von 50 ms geantwortet.` });

    // The time limit also covers a body that starts in time but does not finish.
    const stalled = start(
      () =>
        new Response(
          new ReadableStream({
            async start(controller) {
              controller.enqueue(new TextEncoder().encode('{"choices":'));
              await Bun.sleep(300);
              controller.close();
            },
          }),
          { headers: { "content-type": "application/json" } },
        ),
    );
    expect(await completeChat(config(stalled.url, { timeoutMs: 100 }), MESSAGES)).toMatchObject({ ok: false, reason: "zeitueberschreitung" });

    // A redirect is refused instead of followed, so that the evidence cannot end up at another address.
    const moved = start(() => Response.redirect("http://127.0.0.1:1/v1/chat/completions", 307));
    expect(await completeChat(config(moved.url), MESSAGES)).toMatchObject({ ok: false, reason: "nicht-erreichbar", message: expect.stringMatching(new RegExp(`^${RegExp.escape(`Das Antwortmodell unter ${moved.url} ist nicht erreichbar (`)}`)) });
    // A key that is no valid header value never leaves the client; the message names the kind of error, not the key.
    const header = start();
    const invalidKey = await completeChat(config(header.url, { apiKey: "fiktiv-€" }), MESSAGES);
    expect(invalidKey).toEqual({ ok: false, reason: "nicht-erreichbar", message: `Das Antwortmodell unter ${header.url} ist nicht erreichbar (TypeError).` });
    expect(header.requests).toEqual([]);
    expect(JSON.stringify(unreachable)).not.toContain("GEHEIM");
  });
});
