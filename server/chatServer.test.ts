import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ChatOutcome } from "./chatAnswer";
import { CAREFUL, chatScenario, fakeModel, SECRET, type ChatScenario, type FakeModel } from "./chatFakes.test";
import { MAX_HISTORY_TEXT, MAX_HISTORY_TURNS, type ChatTurn } from "./chatRouting";
import { CHAT_EXIT, CHAT_PATH, createChatHandler, HEALTH_PATH, MAX_BODY_BYTES, MAX_PENDING, MAX_QUESTION_LENGTH, readChatRequest, startChat } from "./chatServer";

// The HTTP layer of the chat API: the contract of POST /api/chat, the static build on the same address, the limits and
// the log, which never contains a question, its history or a text. "GEHEIM" stands for content of a question.
const started: (ChatScenario | FakeModel | { stop(force?: boolean): void })[] = [];

function recorder() {
  const lines: string[] = [];
  return { lines, log: (line: string) => lines.push(line), error: (line: string) => lines.push(line) };
}

function post(body: unknown, headers: Record<string, string> = { "content-type": "application/json" }): Request {
  return new Request(`http://127.0.0.1${CHAT_PATH}`, { method: "POST", headers, body: typeof body === "string" ? body : JSON.stringify(body) });
}

async function setup(extra: Record<string, string> = {}) {
  const model = fakeModel(CAREFUL);
  const scenario = await chatScenario({ CHAT_MODEL_URL: model.url, CHAT_MODEL_ID: "fiktives-modell", ...extra });
  started.push(model, scenario);
  const log = recorder();
  return { model, scenario, log, handle: createChatHandler(scenario.config, log) };
}

function staticBuild(): string {
  const dir = mkdtempSync(join(tmpdir(), "its-me-chat-build-"));
  writeFileSync(join(dir, "index.html"), "<!doctype html><title>Its me!</title>");
  writeFileSync(join(dir, "main-1a2b3c4d.js"), "console.log(1)");
  writeFileSync(join(dir, "zweite.html"), "<p>keine zweite Seite</p>");
  mkdirSync(join(dir, "ordner"));
  return dir;
}

afterEach(() => {
  for (const service of started.splice(0)) service.stop(true);
});

describe("Anfrage an POST /api/chat", () => {
  test("gültig sind Frage und Sprache, auch ohne Verlauf; Leerraum wird zusammengefasst", () => {
    expect(readChatRequest({ question: "  Wann hast du\n dein Abitur gemacht? ", language: "de" })).toEqual({ question: "Wann hast du dein Abitur gemacht?", language: "de", history: [] });
    expect(readChatRequest({ language: "en", question: "x".repeat(MAX_QUESTION_LENGTH) })).toEqual({ language: "en", question: "x".repeat(MAX_QUESTION_LENGTH), history: [] });
    for (const body of [
      null,
      "Frage",
      [],
      {},
      { question: "Frage" },
      { question: "Frage", language: "fr" },
      { question: 7, language: "de" },
      { question: "   ", language: "de" },
      { question: "x".repeat(MAX_QUESTION_LENGTH + 1), language: "de" },
      { question: "Frage\u0000", language: "de" },
      { question: "Frage", language: "de", model: "anderes" },
    ]) {
      expect(readChatRequest(body)).toBeNull();
    }
  });

  test("der Verlauf ist optional und begrenzt: höchstens drei frühere Wechsel mit Frage und optionaler Antwort", () => {
    const question = { question: "Welchen Abschluss hat er gemacht?", language: "de" as const };
    expect(readChatRequest({ ...question, history: [] })).toEqual({ ...question, history: [] });
    expect(readChatRequest({ ...question, history: [{ question: " Wann hat er die\tSchule beendet? ", answer: " Ich habe die Schule\n2013 beendet. " }, { question: "Hi" }, { question: "Hallo", answer: null }].slice(0, MAX_HISTORY_TURNS) })).toEqual({
      ...question,
      history: [
        { question: "Wann hat er die Schule beendet?", answer: "Ich habe die Schule 2013 beendet." },
        { question: "Hi", answer: null },
        { question: "Hallo", answer: null },
      ],
    });
    // An empty answer is no answer; the limit counts characters after whitespace has been collapsed.
    const longest = "x".repeat(MAX_HISTORY_TEXT);
    expect(readChatRequest({ ...question, history: [{ question: `  ${longest}  `, answer: "   " }] })).toEqual({ ...question, history: [{ question: longest, answer: null }] });
    const turn = { question: "Wann?", answer: "2013." };
    for (const history of [
      null,
      "Wann?",
      {},
      [turn, turn, turn, turn],
      ["Wann?"],
      [null],
      [[]],
      [{}],
      [{ answer: "2013." }],
      [{ question: "   ", answer: "2013." }],
      [{ question: 7 }],
      [{ question: "Wann?", answer: 2013 }],
      [{ question: "Wann?", answer: "2013.", role: "system" }],
      [{ question: `${longest}x` }],
      [{ question: "Wann?", answer: `${longest}x` }],
      [{ question: "Wann?\u0000" }],
      [{ question: "Wann?", answer: "2013\u0007" }],
    ]) {
      expect({ history, request: readChatRequest({ ...question, history }) }).toEqual({ history, request: null });
    }
  });

  test("auch die größte gültige Anfrage bleibt unter der Grenze für den Rumpf", () => {
    // Three bytes per character, as for many characters outside the Latin alphabets, in every text of the request.
    const wide = (length: number) => "界".repeat(length);
    const history = Array.from({ length: MAX_HISTORY_TURNS }, () => ({ question: wide(MAX_HISTORY_TEXT), answer: wide(MAX_HISTORY_TEXT) }));
    const body = { question: wide(MAX_QUESTION_LENGTH), language: "de" as const, history };
    expect(readChatRequest(body)).toEqual(body);
    expect(new TextEncoder().encode(JSON.stringify(body)).length).toBeLessThan(MAX_BODY_BYTES);
  });
});

describe("Antworten der Chat-API", () => {
  test("eine belegte Frage liefert 200 mit Antwort und Quellenkarte, ohne Cache und ohne Eintrag im Log", async () => {
    const { handle, log } = await setup();
    const response = await handle(post({ question: "GEHEIM: Wann hast du dein Abitur an der Musterschule gemacht?", language: "de" }));
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/json; charset=utf-8");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await response.json()).toMatchObject({ status: "answer", origin: "model", language: "de", paragraphs: ["Mein Abitur habe ich 2013 an der Musterschule gemacht [1]."], sources: [{ type: "station", title: "Abitur" }] });
    expect(log.lines).toEqual([]);
  });

  test("ohne Beleg 200 mit no-source; Ausfälle 503 mit Grund und einer Logzeile ohne Frage, Verlauf und Text", async () => {
    const { handle, log, scenario, model } = await setup();
    const history = [{ question: "GEHEIM: Magst du Tennis?", answer: "GEHEIM: dazu gibt es nichts." }];
    const none = await handle(post({ question: "GEHEIM: Magst du Fußball?", language: "de", history }));
    expect([none.status, await none.json()]).toEqual([200, { status: "no-source", language: "de" }]);

    scenario.qdrant.stop();
    const searchDown = await handle(post({ question: "GEHEIM: Wann hast du dein Abitur gemacht?", language: "en", history }));
    expect([searchDown.status, await searchDown.json()]).toEqual([503, { status: "error", reason: "suche-nicht-verfuegbar" }]);
    expect(log.lines).toEqual([expect.stringMatching(/^Chat: Keine Antwort möglich \(suche-nicht-verfuegbar\)\. Suche in Qdrant fehlgeschlagen \(nicht-erreichbar\)\./)]);

    model.stop();
    const modelDown = await handle(post({ question: "GEHEIM: Wann hast du dein Abitur an der Musterschule gemacht?", language: "de", history }));
    expect([modelDown.status, await modelDown.json()]).toEqual([503, { status: "error", reason: "modell-nicht-verfuegbar" }]);
    expect(log.lines[1]).toMatch(new RegExp(`^Chat: Keine Antwort möglich \\(modell-nicht-verfuegbar, nicht-erreichbar\\)\\. Das Antwortmodell unter ${RegExp.escape(model.url)} ist nicht erreichbar \\(`));
    expect(log.lines.join("\n")).not.toMatch(/GEHEIM|Abitur|Musterschule|Tennis/);
  });

  test("Begrüßung, Frage und Folgefrage: der Verlauf kommt nur aus der Anfrage, der Server behält nichts", async () => {
    const { handle, log } = await setup();
    const ask = async (body: { question: string; history?: ChatTurn[] }) => {
      const response = await handle(post({ ...body, language: "de" }));
      return [response.status, await response.json()];
    };
    expect(await ask({ question: "Hi", history: [] })).toEqual([200, { status: "direct", kind: "greeting", language: "de" }]);
    // A request without the field, as before the history existed, is answered as well.
    expect(await ask({ question: "HI" })).toEqual([200, { status: "direct", kind: "greeting", language: "de" }]);

    const school = { question: "Wann hat er die Schule beendet?", answer: "Mein Abitur habe ich 2013 an der Musterschule gemacht." };
    expect(await ask({ question: school.question, history: [] })).toMatchObject([200, { status: "answer", origin: "model", paragraphs: [`${school.answer.slice(0, -1)} [1].`], sources: [{ type: "station", title: "Abitur" }] }]);
    const followUp = "Welchen Abschluss hat er gemacht?";
    expect(await ask({ question: followUp, history: [school] })).toMatchObject([200, { status: "answer", origin: "model", paragraphs: ["Die Schule habe ich mit dem Abitur abgeschlossen [1]."], sources: [{ type: "station", title: "Abitur" }] }]);
    // The same question without the history, as another tab sends it, finds nothing: the server remembers no request.
    expect(await ask({ question: followUp, history: [] })).toEqual([200, { status: "no-source", language: "de" }]);
    expect(await ask({ question: followUp })).toEqual([200, { status: "no-source", language: "de" }]);
    expect(await ask({ question: followUp, history: [{ question: "" } as ChatTurn] })).toEqual([400, { status: "error", reason: "ungueltige-anfrage" }]);
    expect(log.lines).toEqual([]);
  });

  test("die Antwortfunktion bekommt Frage, Sprache und den gelesenen Verlauf", async () => {
    const { scenario } = await setup();
    const calls: unknown[][] = [];
    const handle = createChatHandler(scenario.config, recorder(), async (...args) => {
      calls.push(args.slice(1));
      return { ok: true, reply: { status: "direct", kind: "thanks", language: "en" } };
    });
    const response = await handle(post({ question: " Thanks! ", language: "en", history: [{ question: "Where do you work?", answer: " At Musterwerk AG. " }] }));
    expect([response.status, await response.json()]).toEqual([200, { status: "direct", kind: "thanks", language: "en" }]);
    await handle(post({ question: "Hi", language: "de" }));
    expect(calls).toEqual([
      ["Thanks!", "en", [{ question: "Where do you work?", answer: "At Musterwerk AG." }]],
      ["Hi", "de", []],
    ]);
  });

  test("ungültige Anfragen, falsche Methoden und unbekannte API-Pfade bekommen kontrollierte Fehler", async () => {
    const { handle, model } = await setup();
    const cases: [Request, number, string, string | null][] = [
      [post({ question: "Frage" }), 400, "ungueltige-anfrage", null],
      [post("{kein json"), 400, "ungueltige-anfrage", null],
      [post({ question: "Frage", language: "de" }, { "content-type": "text/plain" }), 415, "ungueltige-anfrage", null],
      [new Request(`http://127.0.0.1${CHAT_PATH}`, { method: "POST", body: "{}" }), 415, "ungueltige-anfrage", null],
      [post(JSON.stringify({ question: "x".repeat(MAX_BODY_BYTES), language: "de" })), 413, "ungueltige-anfrage", null],
      [new Request(`http://127.0.0.1${CHAT_PATH}`), 405, "methode-nicht-erlaubt", "POST"],
      [new Request(`http://127.0.0.1${HEALTH_PATH}`, { method: "POST" }), 405, "methode-nicht-erlaubt", "GET"],
      [new Request("http://127.0.0.1/api"), 404, "nicht-gefunden", null],
      [new Request("http://127.0.0.1/api/anderes"), 404, "nicht-gefunden", null],
    ];
    for (const [request, status, reason, allow] of cases) {
      const response = await handle(request);
      expect({ path: new URL(request.url).pathname, status: response.status, body: await response.json(), allow: response.headers.get("allow") }).toEqual({ path: new URL(request.url).pathname, status, body: { status: "error", reason }, allow });
    }
    expect(model.requests).toEqual([]);
    const health = await handle(new Request(`http://127.0.0.1${HEALTH_PATH}`));
    expect([health.status, await health.json()]).toEqual([200, { status: "ok" }]);
  });

  test("mehr als vier gleichzeitige Fragen bekommen ausgelastet statt einer Warteschlange", async () => {
    const { scenario } = await setup();
    const release: (() => void)[] = [];
    const slow = (): Promise<ChatOutcome> => new Promise((resolve) => release.push(() => resolve({ ok: true, reply: { status: "no-source", language: "de" } })));
    const handle = createChatHandler(scenario.config, recorder(), slow);
    const running = Array.from({ length: MAX_PENDING }, () => handle(post({ question: "Frage", language: "de" })));
    await Bun.sleep(10);
    const busy = await handle(post({ question: "Frage", language: "de" }));
    expect([busy.status, await busy.json()]).toEqual([503, { status: "error", reason: "ausgelastet" }]);
    for (const done of release) done();
    expect((await Promise.all(running)).map((response) => response.status)).toEqual(Array(MAX_PENDING).fill(200));
    // The places are free again after the answers.
    release.splice(0);
    const again = handle(post({ question: "Frage", language: "de" }));
    await Bun.sleep(10);
    release.splice(0).forEach((done) => done());
    expect((await again).status).toBe(200);
  });

  test("ein unerwarteter Fehler wird mit 500 beantwortet und nur mit seiner Art protokolliert", async () => {
    const { scenario } = await setup();
    const log = recorder();
    const thrown = [Object.assign(new Error("GEHEIM in der Meldung"), { code: "EIO" }), new TypeError("GEHEIM"), "GEHEIM als Text"];
    for (const value of thrown) {
      const handle = createChatHandler(scenario.config, log, async () => {
        throw value;
      });
      const response = await handle(post({ question: "Frage", language: "de" }));
      expect([response.status, await response.json()]).toEqual([500, { status: "error", reason: "intern" }]);
    }
    expect(log.lines).toEqual(["Chat: Unerwarteter Fehler (EIO).", "Chat: Unerwarteter Fehler (TypeError).", "Chat: Unerwarteter Fehler (unbekannt)."]);
    expect(log.lines.join("\n")).not.toMatch(SECRET);
  });
});

describe("Statischer Build auf derselben Adresse", () => {
  test("/ liefert die Seite, Dateien des Builds ihren Inhalt, alles andere 404", async () => {
    const { scenario } = await setup();
    const handle = createChatHandler({ ...scenario.config, staticDir: staticBuild() }, recorder());
    const page = await handle(new Request("http://127.0.0.1/"));
    expect([page.status, page.headers.get("content-type"), await page.text()]).toEqual([200, "text/html; charset=utf-8", "<!doctype html><title>Its me!</title>"]);
    expect(await (await handle(new Request("http://127.0.0.1/main-1a2b3c4d.js"))).text()).toBe("console.log(1)");
    expect((await handle(new Request("http://127.0.0.1/", { method: "HEAD" }))).status).toBe(200);
    for (const path of ["/zweite.html", "/index.html", "/fehlt.js", "/ordner", "/%E0%A4%A", "/..%2F..%2Fetc%2Fpasswd"]) {
      expect({ path, status: (await handle(new Request(`http://127.0.0.1${path}`))).status }).toEqual({ path, status: 404 });
    }
    expect((await handle(new Request("http://127.0.0.1/", { method: "POST" }))).status).toBe(404);
  });

  test("ohne Build ist jeder Pfad außerhalb der API 404", async () => {
    const { handle } = await setup();
    const response = await handle(new Request("http://127.0.0.1/"));
    expect([response.status, await response.text()]).toEqual([404, "Nicht gefunden"]);
  });
});

describe("Start der Chat-API", () => {
  test("startet auf Adresse und Port, meldet Suche und Antwortmodell ohne Schlüssel und beantwortet Fragen", async () => {
    const { scenario, model } = await setup();
    const log = recorder();
    const start = await startChat({ ...scenario.env, CHAT_MODEL_URL: model.url, CHAT_MODEL_ID: "fiktives-modell", CHAT_MODEL_API_KEY: "fiktiver-schluessel", CHAT_PORT: "0", CHAT_STATIC_DIR: staticBuild() }, log);
    if (start.server === null) throw new Error(log.lines.join("\n"));
    started.push(start.server);
    const url = start.server.url.href.replace(/\/$/, "");
    expect(log.lines).toEqual([
      `Chat: API unter ${url}/api/chat bereit, dazu der statische Build aus CHAT_STATIC_DIR unter /.`,
      `Chat: Suche in der Collection „its-me-knowledge“ mit „fiktives-modell“ unter ${scenario.env.EMBEDDING_URL}, nur Einträge, die im Datenordner weiterhin für den Chat freigegeben sind.`,
      `Chat: Antwortmodell „fiktives-modell“ unter ${model.url} (mit Schlüssel, Zeitlimit 30000 ms).`,
    ]);
    expect(log.lines.join("\n")).not.toContain("fiktiver-schluessel");
    const response = await fetch(`${url}/api/chat`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ question: "Arbeitest du remote?", language: "de" }) });
    expect(await response.json()).toMatchObject({ status: "answer", origin: "faq" });
    expect((await fetch(`${url}/`)).status).toBe(200);
    // Bun refuses bodies above the limit before the handler reads them.
    const large = await fetch(`${url}/api/chat`, { method: "POST", headers: { "content-type": "application/json" }, body: "x".repeat(MAX_BODY_BYTES * 2) });
    expect(large.status).toBe(413);
  });

  test("ohne Antwortmodell nennt der Start, was die API dann beantwortet", async () => {
    const { scenario } = await setup();
    const log = recorder();
    const withoutModel = Object.fromEntries(Object.entries(scenario.env).filter(([key]) => !key.startsWith("CHAT_MODEL_")));
    const start = await startChat({ ...withoutModel, CHAT_PORT: "0" }, log);
    if (start.server === null) throw new Error(log.lines.join("\n"));
    started.push(start.server);
    expect(log.lines[0]).toEndWith("/api/chat bereit.");
    expect(log.lines[2]).toBe("Chat: Kein Antwortmodell konfiguriert. Eindeutige FAQ-Einträge werden direkt beantwortet, andere Treffer nur als Quellen gezeigt.");
  });

  test("eine ungültige Konfiguration, ein fehlender Build und ein belegter Port verhindern den Start", async () => {
    const { scenario } = await setup();
    const config = recorder();
    expect(await startChat({ ...scenario.env, CHAT_PORT: "nein" }, config)).toEqual({ exitCode: CHAT_EXIT.config, server: null });
    expect(config.lines).toEqual(["Chat: Konfiguration unvollständig. CHAT_PORT muss eine ganze Zahl von 0 bis 65535 sein; 0 wählt einen freien Port."]);

    const missing = recorder();
    expect(await startChat({ ...scenario.env, CHAT_STATIC_DIR: mkdtempSync(join(tmpdir(), "its-me-chat-ohne-build-")) }, missing)).toEqual({ exitCode: CHAT_EXIT.config, server: null });
    expect(missing.lines[0]).toStartWith("Chat: Konfiguration unvollständig. CHAT_STATIC_DIR enthält keine index.html.");

    const blocker = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => new Response("belegt") });
    started.push(blocker);
    const busy = recorder();
    expect(await startChat({ ...scenario.env, CHAT_PORT: String(blocker.port) }, busy)).toEqual({ exitCode: CHAT_EXIT.server, server: null });
    expect(busy.lines[0]).toMatch(/^Chat: Der Server konnte nicht starten \(\w+\)\. CHAT_HOST und CHAT_PORT prüfen\.$/);
  });

  test("der Startpunkt server/chat.ts liest die Serverkonfiguration aus der Umgebung", async () => {
    const { scenario } = await setup();
    const keys = [...Object.keys(scenario.env), "CHAT_PORT"];
    const saved = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
    const output = spyOn(console, "log").mockImplementation(() => {});
    try {
      Object.assign(process.env, scenario.env, { CHAT_PORT: "0" });
      const { server } = await import("./chat");
      expect(server).not.toBeNull();
      if (server !== null) started.push(server);
      expect(String(output.mock.calls[0]?.[0])).toMatch(/^Chat: API unter http:\/\/127\.0\.0\.1:\d+\/api\/chat bereit\.$/);
      expect(process.exitCode).toBe(0);
    } finally {
      output.mockRestore();
      for (const key of keys) {
        if (saved[key] === undefined) delete process.env[key];
        else process.env[key] = saved[key];
      }
    }
  });
});
