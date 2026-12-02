import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { EXIT, startBackend } from "./start";

// Start des Backends mit nachgespieltem Qdrant auf 127.0.0.1. Die Meldungen landen in einem Protokoll statt auf der Konsole.
const KEY = "fiktiver-test-schluessel";
const servers: { stop(force?: boolean): void }[] = [];

function fakeQdrant(collections: number): string {
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch(request) {
      if (new URL(request.url).pathname === "/") return Response.json({ title: "qdrant - vector search engine", version: "1.20.3" });
      if (request.headers.get("api-key") !== KEY) return new Response("Invalid API key or JWT", { status: 401 });
      return Response.json({ result: { collections: Array.from({ length: collections }, (_, index) => ({ name: `c${index}` })) }, status: "ok" });
    },
  });
  servers.push(server);
  return `http://127.0.0.1:${server.port}`;
}

function recorder() {
  const lines: { level: "log" | "error"; message: string }[] = [];
  return { lines, log: (message: string) => lines.push({ level: "log", message }), error: (message: string) => lines.push({ level: "error", message }) };
}

afterEach(() => {
  for (const server of servers.splice(0)) server.stop(true);
});

describe("Start des Backends", () => {
  test("meldet ein erreichbares, leeres Qdrant und endet mit 0", async () => {
    const url = fakeQdrant(0);
    const log = recorder();
    expect(await startBackend({ QDRANT_URL: url, QDRANT_API_KEY: KEY }, log)).toBe(EXIT.ok);
    expect(log.lines).toEqual([{ level: "log", message: `Backend: Qdrant 1.20.3 unter ${url} ist erreichbar, 0 Collections.` }]);
  });

  test("nennt eine einzelne Collection in der Einzahl", async () => {
    const url = fakeQdrant(1);
    const log = recorder();
    expect(await startBackend({ QDRANT_URL: url, QDRANT_API_KEY: KEY }, log)).toBe(EXIT.ok);
    expect(log.lines[0].message).toEndWith("ist erreichbar, 1 Collection.");
  });

  test("meldet einen Ausfall von Qdrant mit Ursache und endet mit 1", async () => {
    const url = fakeQdrant(0);
    for (const server of servers.splice(0)) server.stop(true);
    const log = recorder();
    expect(await startBackend({ QDRANT_URL: url, QDRANT_API_KEY: KEY }, log)).toBe(EXIT.qdrant);
    expect(log.lines).toHaveLength(1);
    expect(log.lines[0].level).toBe("error");
    expect(log.lines[0].message).toStartWith(`Backend: Qdrant-Prüfung fehlgeschlagen (nicht-erreichbar). Qdrant unter ${url} ist nicht erreichbar (`);
  });

  test("meldet einen falschen Schlüssel und endet mit 1, ohne den Schlüssel auszugeben", async () => {
    const url = fakeQdrant(0);
    const log = recorder();
    expect(await startBackend({ QDRANT_URL: url, QDRANT_API_KEY: "falscher-fiktiver-schluessel" }, log)).toBe(EXIT.qdrant);
    expect(log.lines[0].message).toBe(`Backend: Qdrant-Prüfung fehlgeschlagen (nicht-autorisiert). Qdrant unter ${url} lehnt die Anfrage ab (HTTP 401). QDRANT_API_KEY prüfen.`);
    expect(log.lines[0].message).not.toContain("falscher-fiktiver-schluessel");
  });

  test("meldet eine unvollständige Konfiguration und endet mit 2, ohne Qdrant anzufragen", async () => {
    const log = recorder();
    expect(await startBackend({}, log)).toBe(EXIT.config);
    expect(log.lines).toEqual([
      { level: "error", message: "Backend: Konfiguration unvollständig. QDRANT_URL fehlt. Die Adresse des internen Qdrant-Dienstes gehört in die Serverkonfiguration, zum Beispiel http://qdrant:6333." },
    ]);
  });

  test("der Startpunkt server/main.ts liest die Serverkonfiguration aus der Umgebung und setzt den Exit-Code", async () => {
    const saved = { url: process.env.QDRANT_URL, key: process.env.QDRANT_API_KEY, timeout: process.env.QDRANT_TIMEOUT_MS };
    const url = fakeQdrant(0);
    process.env.QDRANT_URL = url;
    process.env.QDRANT_API_KEY = KEY;
    delete process.env.QDRANT_TIMEOUT_MS;
    const output = spyOn(console, "log").mockImplementation(() => {});
    try {
      await import("./main");
      expect(process.exitCode).toBe(EXIT.ok);
      expect(output).toHaveBeenCalledWith(`Backend: Qdrant 1.20.3 unter ${url} ist erreichbar, 0 Collections.`);
    } finally {
      output.mockRestore();
      process.exitCode = 0;
      for (const [name, value] of [["QDRANT_URL", saved.url], ["QDRANT_API_KEY", saved.key], ["QDRANT_TIMEOUT_MS", saved.timeout]] as const) {
        if (value === undefined) delete process.env[name];
        else process.env[name] = value;
      }
    }
  });
});
