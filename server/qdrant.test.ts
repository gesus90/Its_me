import { afterEach, describe, expect, test } from "bun:test";
import type { QdrantConfig } from "./config";
import { checkQdrant } from "./qdrant";

// Ein lokaler HTTP-Server auf 127.0.0.1 spielt Qdrant nach. So lassen sich Erfolg, Ablehnung, fehlerhafte Antworten
// und Zeitüberschreitung ohne laufenden Dienst prüfen. Die Integration mit echtem Qdrant prüft qdrant.integration.test.ts.
const KEY = "fiktiver-test-schluessel";
const ROOT_BODY = { title: "qdrant - vector search engine", version: "1.20.3", commit: "0000000" };

type Handler = (request: Request) => Response | Promise<Response>;
const servers: { stop(force?: boolean): void }[] = [];
const requests: { method: string; path: string; apiKey: string | null }[] = [];

function fakeQdrant(handler: Handler): QdrantConfig {
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch(request) {
      requests.push({ method: request.method, path: new URL(request.url).pathname, apiKey: request.headers.get("api-key") });
      return handler(request);
    },
  });
  servers.push(server);
  return { url: `http://127.0.0.1:${server.port}`, apiKey: KEY, timeoutMs: 1000 };
}

/** Antwortet wie ein leeres Qdrant, das den Schlüssel {@link KEY} verlangt. */
function emptyQdrant(collections: unknown[] = []): Handler {
  return (request) => {
    const path = new URL(request.url).pathname;
    if (path === "/") return Response.json(ROOT_BODY);
    if (request.headers.get("api-key") !== KEY) return new Response("Invalid API key or JWT", { status: 401 });
    if (path === "/collections") return Response.json({ result: { collections }, status: "ok", time: 0.000003 });
    return new Response("Not found", { status: 404 });
  };
}

afterEach(() => {
  for (const server of servers.splice(0)) server.stop(true);
  requests.length = 0;
});

describe("Verbindungsprüfung zu Qdrant", () => {
  test("meldet ein erreichbares, leeres Qdrant mit Version und null Collections", async () => {
    const config = fakeQdrant(emptyQdrant());
    expect(await checkQdrant(config)).toEqual({ ok: true, url: config.url, version: "1.20.3", collections: 0 });
    // Die Prüfung liest nur und schickt den Schlüssel mit; sie legt keine Collection an.
    expect(requests).toEqual([
      { method: "GET", path: "/", apiKey: KEY },
      { method: "GET", path: "/collections", apiKey: KEY },
    ]);
  });

  test("zählt vorhandene Collections, ohne sie zu verändern", async () => {
    const config = fakeQdrant(emptyQdrant([{ name: "a" }, { name: "b" }]));
    expect(await checkQdrant(config)).toMatchObject({ ok: true, collections: 2 });
    expect(requests.every((request) => request.method === "GET")).toBe(true);
  });

  test("schickt ohne konfigurierten Schlüssel keinen Schlüssel mit", async () => {
    const config = { ...fakeQdrant((request) => (new URL(request.url).pathname === "/" ? Response.json(ROOT_BODY) : Response.json({ result: { collections: [] } }))), apiKey: null };
    expect(await checkQdrant(config)).toMatchObject({ ok: true, collections: 0 });
    expect(requests.map((request) => request.apiKey)).toEqual([null, null]);
  });

  test.each([401, 403])("meldet einen abgelehnten Schlüssel (HTTP %d) als nicht autorisiert", async (status) => {
    const config = fakeQdrant((request) => (new URL(request.url).pathname === "/" ? Response.json(ROOT_BODY) : new Response("abgelehnt", { status })));
    const result = await checkQdrant(config);
    expect(result).toEqual({
      ok: false,
      url: config.url,
      reason: "nicht-autorisiert",
      message: `Qdrant unter ${config.url} lehnt die Anfrage ab (HTTP ${status}). QDRANT_API_KEY prüfen.`,
    });
  });

  test("meldet einen Serverfehler mit Pfad und Statuscode", async () => {
    const config = fakeQdrant(() => new Response("kaputt", { status: 503 }));
    expect(await checkQdrant(config)).toEqual({ ok: false, url: config.url, reason: "fehlerhafte-antwort", message: `Qdrant unter ${config.url} antwortet auf / mit HTTP 503.` });
  });

  test("meldet einen Fehler bei der Liste der Collections", async () => {
    const config = fakeQdrant((request) => (new URL(request.url).pathname === "/" ? Response.json(ROOT_BODY) : new Response("kaputt", { status: 500 })));
    expect(await checkQdrant(config)).toMatchObject({ ok: false, reason: "fehlerhafte-antwort", message: `Qdrant unter ${config.url} antwortet auf /collections mit HTTP 500.` });
  });

  test("erkennt Antworten ohne JSON", async () => {
    const config = fakeQdrant(() => new Response("<html>kein Qdrant</html>", { headers: { "content-type": "text/html" } }));
    expect(await checkQdrant(config)).toMatchObject({ ok: false, reason: "fehlerhafte-antwort", message: `Qdrant unter ${config.url} liefert auf / kein JSON.` });
  });

  test.each([
    ["einen anderen Dienst", { title: "anderer Dienst", version: "1.0.0" }],
    ["eine Antwort ohne Version", { title: "qdrant - vector search engine" }],
    ["eine Antwort ohne Titel", { version: "1.20.3" }],
    ["eine Liste statt eines Objekts", []],
    ["null", null],
  ])("erkennt %s unter der Adresse", async (_name, body) => {
    const config = fakeQdrant(() => Response.json(body));
    expect(await checkQdrant(config)).toMatchObject({ ok: false, reason: "fehlerhafte-antwort", message: `Unter ${config.url} antwortet kein Qdrant-Dienst.` });
  });

  test.each([
    ["ohne result", { status: "ok" }],
    ["mit result ohne Liste", { result: { collections: "keine" } }],
    ["mit result als Text", { result: "keine" }],
  ])("erkennt eine Liste der Collections %s", async (_name, body) => {
    const config = fakeQdrant((request) => (new URL(request.url).pathname === "/" ? Response.json(ROOT_BODY) : Response.json(body)));
    expect(await checkQdrant(config)).toMatchObject({ ok: false, reason: "fehlerhafte-antwort", message: `Qdrant unter ${config.url} liefert keine Liste der Collections.` });
  });

  test("bricht nach der Höchstdauer ab, wenn Qdrant nicht antwortet", async () => {
    const config = { ...fakeQdrant(() => new Promise<Response>(() => {})), timeoutMs: 50 };
    expect(await checkQdrant(config)).toEqual({
      ok: false,
      url: config.url,
      reason: "zeitueberschreitung",
      message: `Qdrant unter ${config.url} hat auf / nicht innerhalb von 50 ms geantwortet.`,
    });
  });

  test("bricht nach der Höchstdauer ab, wenn der Inhalt der Antwort ausbleibt", async () => {
    const stalled = () => new Response(new ReadableStream({ start: (controller) => controller.enqueue(new TextEncoder().encode('{"title":')) }), { headers: { "content-type": "application/json" } });
    const config = { ...fakeQdrant(stalled), timeoutMs: 100 };
    expect(await checkQdrant(config)).toMatchObject({ ok: false, reason: "zeitueberschreitung", message: `Qdrant unter ${config.url} hat auf / nicht innerhalb von 100 ms geantwortet.` });
  });

  test("meldet einen ausgefallenen Dienst als nicht erreichbar, mit Adresse und Ursache", async () => {
    const config = fakeQdrant(emptyQdrant());
    for (const server of servers.splice(0)) server.stop(true);
    const result = await checkQdrant(config);
    expect(result).toMatchObject({ ok: false, url: config.url, reason: "nicht-erreichbar" });
    expect(result.ok ? "" : result.message).toStartWith(`Qdrant unter ${config.url} ist nicht erreichbar (`);
    expect(result.ok ? "" : result.message).toContain("ECONNREFUSED");
  });

  test("keine Meldung enthält den API-Schlüssel", async () => {
    const results = [
      await checkQdrant(fakeQdrant(() => new Response("abgelehnt", { status: 401 }))),
      await checkQdrant(fakeQdrant(() => new Response("kaputt", { status: 500 }))),
      await checkQdrant({ ...fakeQdrant(() => new Promise<Response>(() => {})), timeoutMs: 20 }),
    ];
    for (const result of results) expect(JSON.stringify(result)).not.toContain(KEY);
  });
});
