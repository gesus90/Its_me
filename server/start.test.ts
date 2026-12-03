import { afterAll, afterEach, describe, expect, spyOn, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { EXIT, startBackend } from "./start";

// Backend start with a simulated Qdrant on 127.0.0.1 and fictional CV files in a temporary directory. The messages go
// to a log instead of the console.
const KEY = "fiktiver-test-schluessel";
const DIR = mkdtempSync(join(tmpdir(), "its-me-start-"));
const TEMPLATE_LINE = "Backend: Lebenslaufdaten aus der fiktiven Vorlage geladen, weil CV_FILE nicht gesetzt ist: 1 Profil, 2 Stationen, 3 Fähigkeiten, 2 Projekte, 2 FAQ. Titel der Startseite: Beispielname „Max Beispiel“.";
const servers: { stop(force?: boolean): void }[] = [];
let qdrantRequests = 0;

const PROFILE = { type: "profile", id: "profil", name: "Kim Muster GEHEIM-NAME", displayName: "Kim Muster", publish: { displayName: true }, title: "GEHEIM-TITEL", summary: "GEHEIM-TEXT" };
const SINGLES = [
  { type: "station", id: "s", title: "GEHEIM", organization: "GEHEIM-FIRMA", from: "2020-01", description: "GEHEIM" },
  { type: "skill", id: "k", name: "GEHEIM" },
  { type: "project", id: "p", title: "GEHEIM", summary: "GEHEIM", skills: ["k"] },
];

function cvFile(name: string, ...lines: object[]): string {
  const path = join(DIR, name);
  writeFileSync(path, lines.map((line) => JSON.stringify(line)).join("\n") + "\n");
  return path;
}

function fakeQdrant(collections: number): string {
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch(request) {
      qdrantRequests += 1;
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
  qdrantRequests = 0;
});

afterAll(() => rmSync(DIR, { recursive: true, force: true }));

describe("Start des Backends", () => {
  test("meldet die Vorlage und ein erreichbares, leeres Qdrant und endet mit 0", async () => {
    const url = fakeQdrant(0);
    const log = recorder();
    expect(await startBackend({ QDRANT_URL: url, QDRANT_API_KEY: KEY }, log)).toBe(EXIT.ok);
    expect(log.lines).toEqual([
      { level: "log", message: TEMPLATE_LINE },
      { level: "log", message: `Backend: Qdrant 1.20.3 unter ${url} ist erreichbar, 0 Collections.` },
    ]);
  });

  test("nennt eine einzelne Collection in der Einzahl", async () => {
    const url = fakeQdrant(1);
    const log = recorder();
    expect(await startBackend({ QDRANT_URL: url, QDRANT_API_KEY: KEY }, log)).toBe(EXIT.ok);
    expect(log.lines.at(-1)?.message).toEndWith("ist erreichbar, 1 Collection.");
  });

  test("meldet einen Ausfall von Qdrant mit Ursache und endet mit 1", async () => {
    const url = fakeQdrant(0);
    for (const server of servers.splice(0)) server.stop(true);
    const log = recorder();
    expect(await startBackend({ QDRANT_URL: url, QDRANT_API_KEY: KEY }, log)).toBe(EXIT.qdrant);
    expect(log.lines).toHaveLength(2);
    expect(log.lines[1].level).toBe("error");
    expect(log.lines[1].message).toStartWith(`Backend: Qdrant-Prüfung fehlgeschlagen (nicht-erreichbar). Qdrant unter ${url} ist nicht erreichbar (`);
  });

  test("meldet einen falschen Schlüssel und endet mit 1, ohne den Schlüssel auszugeben", async () => {
    const url = fakeQdrant(0);
    const log = recorder();
    expect(await startBackend({ QDRANT_URL: url, QDRANT_API_KEY: "falscher-fiktiver-schluessel" }, log)).toBe(EXIT.qdrant);
    expect(log.lines[1].message).toBe(`Backend: Qdrant-Prüfung fehlgeschlagen (nicht-autorisiert). Qdrant unter ${url} lehnt die Anfrage ab (HTTP 401). QDRANT_API_KEY prüfen.`);
    expect(JSON.stringify(log.lines)).not.toContain("falscher-fiktiver-schluessel");
  });

  test("meldet eine unvollständige Konfiguration und endet mit 2, ohne Qdrant anzufragen", async () => {
    const log = recorder();
    expect(await startBackend({}, log)).toBe(EXIT.config);
    expect(log.lines).toEqual([
      { level: "error", message: "Backend: Konfiguration unvollständig. QDRANT_URL fehlt. Die Adresse des internen Qdrant-Dienstes gehört in die Serverkonfiguration, zum Beispiel http://qdrant:6333." },
    ]);
  });

  test("der Startpunkt server/main.ts liest die Serverkonfiguration aus der Umgebung und setzt den Exit-Code", async () => {
    const saved = { url: process.env.QDRANT_URL, key: process.env.QDRANT_API_KEY, timeout: process.env.QDRANT_TIMEOUT_MS, cv: process.env.CV_FILE };
    const url = fakeQdrant(0);
    process.env.QDRANT_URL = url;
    process.env.QDRANT_API_KEY = KEY;
    delete process.env.QDRANT_TIMEOUT_MS;
    // A file from the environment of the host or container must neither affect the test nor end up in its output.
    delete process.env.CV_FILE;
    const output = spyOn(console, "log").mockImplementation(() => {});
    try {
      await import("./main");
      expect(process.exitCode).toBe(EXIT.ok);
      expect(output).toHaveBeenCalledWith(TEMPLATE_LINE);
      expect(output).toHaveBeenCalledWith(`Backend: Qdrant 1.20.3 unter ${url} ist erreichbar, 0 Collections.`);
    } finally {
      output.mockRestore();
      process.exitCode = 0;
      for (const [name, value] of [["QDRANT_URL", saved.url], ["QDRANT_API_KEY", saved.key], ["QDRANT_TIMEOUT_MS", saved.timeout], ["CV_FILE", saved.cv]] as const) {
        if (value === undefined) delete process.env[name];
        else process.env[name] = value;
      }
    }
  });
});

describe("Lebenslaufdaten beim Start", () => {
  test("eine eigene Datei mit freigegebenem Anzeigenamen: nur dieser Name erscheint, sonst kein Wert", async () => {
    const url = fakeQdrant(0);
    const log = recorder();
    expect(await startBackend({ QDRANT_URL: url, QDRANT_API_KEY: KEY, CV_FILE: cvFile("frei.jsonl", PROFILE, ...SINGLES) }, log)).toBe(EXIT.ok);
    expect(log.lines[0]).toEqual({
      level: "log",
      message: "Backend: Lebenslaufdaten aus der Datei in CV_FILE geladen: 1 Profil, 1 Station, 1 Fähigkeit, 1 Projekt, 0 FAQ. Titel der Startseite: freigegebener Anzeigename „Kim Muster“.",
    });
    expect(JSON.stringify(log.lines)).not.toContain("GEHEIM");
    expect(JSON.stringify(log.lines)).not.toContain(DIR);
  });

  test("ohne Freigabe erscheint der neutrale Titel mit Begründung, nie der Beispielname", async () => {
    const url = fakeQdrant(0);
    const log = recorder();
    const path = cvFile("ohne-freigabe.jsonl", { ...PROFILE, publish: { displayName: false } });
    expect(await startBackend({ QDRANT_URL: url, QDRANT_API_KEY: KEY, CV_FILE: path }, log)).toBe(EXIT.ok);
    expect(log.lines[0].message).toBe(
      "Backend: Lebenslaufdaten aus der Datei in CV_FILE geladen: 1 Profil, 0 Stationen, 0 Fähigkeiten, 0 Projekte, 0 FAQ. Titel der Startseite: neutraler Titel ohne Namen, weil kein Anzeigename zur Veröffentlichung freigegeben ist.",
    );
    expect(JSON.stringify(log.lines)).not.toContain("Kim Muster");
    expect(JSON.stringify(log.lines)).not.toContain("Max Beispiel");
  });

  test("fehlt die Datei aus CV_FILE, meldet der Start die Vorlage und den Grund", async () => {
    const url = fakeQdrant(0);
    const log = recorder();
    expect(await startBackend({ QDRANT_URL: url, QDRANT_API_KEY: KEY, CV_FILE: join(DIR, "fehlt.jsonl") }, log)).toBe(EXIT.ok);
    expect(log.lines[0].message).toBe(TEMPLATE_LINE.replace("weil CV_FILE nicht gesetzt ist", "weil die Datei aus CV_FILE fehlt"));
  });

  test("ungültige Daten beenden den Start mit 3, nennen Zeile und Feld ohne Inhalt und fragen Qdrant nicht an", async () => {
    const url = fakeQdrant(0);
    const log = recorder();
    const path = cvFile("ungueltig.jsonl", PROFILE, { ...SINGLES[0], from: "GEHEIM-MONAT" }, { type: "faq", id: "f", question: "GEHEIM?" });
    expect(await startBackend({ QDRANT_URL: url, QDRANT_API_KEY: KEY, CV_FILE: path }, log)).toBe(EXIT.cv);
    expect(log.lines).toEqual([
      { level: "error", message: "Backend: Lebenslaufdaten ungültig. Die Datei aus CV_FILE wurde nicht übernommen, 2 Fehler:" },
      { level: "error", message: "- Zeile 2, Feld „from“: muss ein Monat im Format JJJJ-MM sein." },
      { level: "error", message: "- Zeile 3, Feld „answer“: fehlt." },
    ]);
    expect(JSON.stringify(log.lines)).not.toContain("GEHEIM");
    expect(JSON.stringify(log.lines)).not.toContain("Kim Muster");
    expect(qdrantRequests).toBe(0);
  });

  test("bei sehr vielen Fehlern nennt der Start die ersten 20 und die Zahl der übrigen", async () => {
    const log = recorder();
    const path = cvFile("viele-fehler.jsonl", PROFILE, ...Array.from({ length: 23 }, (_, index) => ({ type: "skill", id: `k-${index}` })));
    expect(await startBackend({ QDRANT_URL: fakeQdrant(0), QDRANT_API_KEY: KEY, CV_FILE: path }, log)).toBe(EXIT.cv);
    expect(log.lines[0].message).toBe("Backend: Lebenslaufdaten ungültig. Die Datei aus CV_FILE wurde nicht übernommen, 23 Fehler:");
    expect(log.lines).toHaveLength(22);
    expect(log.lines.at(-1)?.message).toBe("- … und 3 weitere.");
  });
});
