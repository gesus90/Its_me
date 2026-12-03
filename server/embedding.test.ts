import { afterEach, describe, expect, test } from "bun:test";
import { EMBEDDING_BATCH_SIZE, embedTexts } from "./embedding";
import type { EmbeddingConfig } from "./ragConfig";

// A local HTTP server on 127.0.0.1 stands in for the embedding model. Texts are fictional; "GEHEIM" marks content that
// must not appear in any message.
type Handler = (body: { model: string; input: string[] }) => Response | Promise<Response>;
const servers: { stop(force?: boolean): void }[] = [];
const bodies: { model: string; input: string[] }[] = [];

function fakeModel(handler: Handler, timeoutMs = 1000): EmbeddingConfig {
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(request) {
      const body = (await request.json()) as { model: string; input: string[] };
      bodies.push(body);
      expect(new URL(request.url).pathname).toBe("/v1/embeddings");
      return handler(body);
    },
  });
  servers.push(server);
  return { url: `http://127.0.0.1:${server.port}`, model: "fiktives-modell", timeoutMs };
}

const vectors = (input: string[], length = 3) => Response.json({ data: input.map((_, index) => ({ index, embedding: Array.from({ length }, (__, position) => index + position / 10) })) });

afterEach(() => {
  for (const server of servers.splice(0)) server.stop(true);
  bodies.length = 0;
});

describe("Lokales Embedding-Modell", () => {
  test("bettet Texte in Stapeln ein und ordnet die Vektoren nach Index", async () => {
    const config = fakeModel((body) => Response.json({ data: body.input.map((_, index) => ({ index, embedding: [index, 1] })).reverse() }));
    const texts = Array.from({ length: EMBEDDING_BATCH_SIZE + 2 }, (_, index) => `Text ${index}`);
    const result = await embedTexts(config, texts);
    expect(result.ok && result.vectors).toHaveLength(texts.length);
    expect(result.ok && result.vectors[EMBEDDING_BATCH_SIZE + 1]).toEqual([1, 1]);
    expect(bodies.map((body) => body.input.length)).toEqual([EMBEDDING_BATCH_SIZE, 2]);
    expect(bodies[0].model).toBe("fiktives-modell");
    expect(await embedTexts(config, [])).toEqual({ ok: true, vectors: [] });
  });

  test("meldet HTTP-Fehler, fehlendes JSON und unpassende Antworten, ohne Text oder Antwort zu wiederholen", async () => {
    const answers: Response[] = [
      new Response("GEHEIM wiederholt", { status: 413 }),
      new Response("kein JSON GEHEIM"),
      Response.json({ data: [] }),
      Response.json([]),
      Response.json({ data: [{ index: 0, embedding: [] }] }),
      Response.json({ data: [{ index: 1, embedding: [1] }] }),
      Response.json({ data: [{ index: "0", embedding: [1] }] }),
      Response.json({ data: [{ index: 0, embedding: [1, "2"] }] }),
      Response.json({ data: [{ index: 0, embedding: "GEHEIM" }] }),
      Response.json({ data: [null] }),
    ];
    const config = fakeModel(() => answers.shift() ?? new Response(null, { status: 500 }));
    const messages: string[] = [];
    for (let round = 0; round < 10; round += 1) {
      const result = await embedTexts(config, ["GEHEIM-TEXT"]);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.reason).toBe("fehlerhafte-antwort");
        messages.push(result.message);
      }
    }
    expect(messages.slice(0, 3)).toEqual([
      `Das Embedding-Modell unter ${config.url} antwortet mit HTTP 413.`,
      `Das Embedding-Modell unter ${config.url} liefert kein JSON.`,
      `Das Embedding-Modell unter ${config.url} liefert keine passenden Vektoren.`,
    ]);
    expect(messages.join("\n")).not.toContain("GEHEIM");
  });

  test("doppelte Indizes und Vektoren unterschiedlicher Länge über Stapel hinweg werden abgewiesen", async () => {
    const duplicate = fakeModel(() => Response.json({ data: [{ index: 0, embedding: [1] }, { index: 0, embedding: [2] }] }));
    expect(await embedTexts(duplicate, ["a", "b"])).toMatchObject({ ok: false, reason: "fehlerhafte-antwort" });
    let batch = 0;
    const mixed = fakeModel((body) => vectors(body.input, (batch += 1) === 1 ? 3 : 4));
    const result = await embedTexts(mixed, Array.from({ length: EMBEDDING_BATCH_SIZE + 1 }, () => "x"));
    expect(result).toEqual({ ok: false, reason: "fehlerhafte-antwort", message: `Das Embedding-Modell unter ${mixed.url} liefert Vektoren unterschiedlicher Länge.` });
  });

  test("meldet einen ausgefallenen Dienst und Zeitüberschreitungen bei Verbindung und Antwort", async () => {
    const down = fakeModel(() => new Response());
    servers.pop()?.stop(true);
    const unreachable = await embedTexts(down, ["GEHEIM"]);
    expect(unreachable).toMatchObject({ ok: false, reason: "nicht-erreichbar" });
    expect(unreachable.ok ? "" : unreachable.message).toStartWith(`Das Embedding-Modell unter ${down.url} ist nicht erreichbar (`);

    const slow = fakeModel(async (body) => {
      await Bun.sleep(300);
      return vectors(body.input);
    }, 100);
    expect(await embedTexts(slow, ["x"])).toEqual({ ok: false, reason: "zeitueberschreitung", message: `Das Embedding-Modell unter ${slow.url} hat nicht innerhalb von 100 ms geantwortet.` });

    const slowBody = fakeModel(
      () =>
        new Response(
          new ReadableStream({
            async start(controller) {
              controller.enqueue(new TextEncoder().encode('{"data": ['));
              await Bun.sleep(300);
              controller.enqueue(new TextEncoder().encode("]}"));
              controller.close();
            },
          }),
          { headers: { "content-type": "application/json" } },
        ),
      100,
    );
    expect(await embedTexts(slowBody, ["x"])).toMatchObject({ ok: false, reason: "zeitueberschreitung" });
  });
});
