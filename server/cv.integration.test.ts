import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { EXIT } from "./start";

// Import integration: the real entry point `bun server/main.ts` runs as a separate process with an environment set only
// by this test and reads fictional files from a temporary directory outside the working tree. A local server on
// 127.0.0.1 stands in for Qdrant, so the test runs the same without a service and in CI. Values marked "GEHEIM" are
// fictional content that must not appear in any output of the process.
const ROOT = resolve(import.meta.dir, "..");
const KEY = "fiktiver-integrations-schluessel";
const DIR = mkdtempSync(join(tmpdir(), "its-me-import-"));
let qdrantUrl = "";
let qdrantRequests = 0;
let stopQdrant = () => {};

const PROFILE = {
  type: "profile",
  id: "profil",
  name: "Kim Muster GEHEIM-VOLLER-NAME",
  displayName: "Kim Muster",
  publish: { displayName: true },
  title: "GEHEIM-BERUF",
  location: "GEHEIM-ORT",
  summary: "GEHEIM-ZUSAMMENFASSUNG",
};
const RECORDS = [
  { type: "station", id: "station-a", title: "GEHEIM-ROLLE", organization: "GEHEIM-FIRMA", from: "2021-01", to: "2023-06", description: "GEHEIM-AUFGABEN" },
  { type: "station", id: "station-b", title: "GEHEIM-ROLLE-2", organization: "GEHEIM-FIRMA-2", from: "2023-07", description: "GEHEIM-AUFGABEN-2" },
  { type: "skill", id: "skill-a", name: "GEHEIM-FAEHIGKEIT", category: "GEHEIM-KATEGORIE" },
  { type: "project", id: "projekt-a", title: "GEHEIM-PROJEKT", summary: "GEHEIM-ERGEBNIS", year: 2024, skills: ["skill-a"] },
  { type: "faq", id: "faq-a", question: "GEHEIM-FRAGE?", answer: "GEHEIM-ANTWORT" },
];

function cvFile(name: string, lines: (object | string)[]): string {
  const path = join(DIR, name);
  writeFileSync(path, lines.map((line) => (typeof line === "string" ? line : JSON.stringify(line))).join("\n") + "\n");
  return path;
}

/** Starts the backend as in operation and returns exit code and output. Only PATH, Qdrant and CV_FILE are set. */
async function runBackend(cvPath?: string) {
  const env: Record<string, string> = { PATH: process.env.PATH ?? "", QDRANT_URL: qdrantUrl, QDRANT_API_KEY: KEY };
  if (cvPath !== undefined) env.CV_FILE = cvPath;
  const child = Bun.spawn({ cmd: [process.execPath, "server/main.ts"], cwd: ROOT, env, stdout: "pipe", stderr: "pipe" });
  const [stdout, stderr, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
  return { code, stdout, stderr, output: stdout + stderr };
}

beforeAll(() => {
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch(request) {
      qdrantRequests += 1;
      if (new URL(request.url).pathname === "/") return Response.json({ title: "qdrant - vector search engine", version: "1.20.3" });
      if (request.headers.get("api-key") !== KEY) return new Response("Invalid API key or JWT", { status: 401 });
      return Response.json({ result: { collections: [] }, status: "ok" });
    },
  });
  qdrantUrl = `http://127.0.0.1:${server.port}`;
  stopQdrant = () => server.stop(true);
});

afterAll(() => {
  stopQdrant();
  rmSync(DIR, { recursive: true, force: true });
});

describe("Import der Lebenslaufdaten beim Start des Backends", () => {
  test("ohne eigene Datei lädt das Backend die fiktive Vorlage mit dem Beispielnamen", async () => {
    const run = await runBackend();
    expect(run.code).toBe(EXIT.ok);
    expect(run.stderr).toBe("");
    expect(run.stdout).toContain("Backend: Lebenslaufdaten aus der fiktiven Vorlage geladen, weil CV_FILE nicht gesetzt ist:");
    expect(run.stdout).toContain("Titel der Startseite: Beispielname „Max Beispiel“.");
  });

  test("fehlt die konfigurierte Datei, fällt das Backend auf die Vorlage zurück", async () => {
    const run = await runBackend(join(DIR, "nicht-vorhanden.jsonl"));
    expect(run.code).toBe(EXIT.ok);
    expect(run.stdout).toContain("Backend: Lebenslaufdaten aus der fiktiven Vorlage geladen, weil die Datei aus CV_FILE fehlt:");
    expect(run.stdout).toContain("Titel der Startseite: Beispielname „Max Beispiel“.");
    expect(run.output).not.toContain(DIR);
  });

  test("eine gültige eigene Datei wird eingelesen; öffentlich erscheint nur der freigegebene Anzeigename", async () => {
    const run = await runBackend(cvFile("eigene.jsonl", [PROFILE, ...RECORDS]));
    expect(run.code).toBe(EXIT.ok);
    expect(run.stdout).toContain("Backend: Lebenslaufdaten aus der Datei in CV_FILE geladen: 1 Profil, 2 Stationen, 1 Fähigkeit, 1 Projekt, 1 FAQ.");
    expect(run.stdout).toContain("Titel der Startseite: freigegebener Anzeigename „Kim Muster“.");
    expect(run.output).not.toContain("GEHEIM");
    expect(run.output).not.toContain(DIR);
  });

  test("ein lokal geänderter, freigegebener Name erscheint nach dem nächsten Start geändert", async () => {
    const path = cvFile("geaendert.jsonl", [PROFILE, ...RECORDS]);
    expect((await runBackend(path)).stdout).toContain("„Kim Muster“");
    cvFile("geaendert.jsonl", [{ ...PROFILE, displayName: "Robin Probe" }, ...RECORDS]);
    const run = await runBackend(path);
    expect(run.stdout).toContain("Titel der Startseite: freigegebener Anzeigename „Robin Probe“.");
    expect(run.output).not.toContain("Kim Muster");
  });

  test("ohne Freigabevermerk oder ohne Anzeigenamen erscheint der neutrale Titel, nie der Beispielname", async () => {
    const without = (field: string) => Object.fromEntries(Object.entries(PROFILE).filter(([key]) => key !== field));
    for (const profile of [without("publish"), { ...PROFILE, publish: { displayName: false } }, without("displayName")]) {
      const run = await runBackend(cvFile("ohne-freigabe.jsonl", [profile, ...RECORDS]));
      expect(run.code).toBe(EXIT.ok);
      expect(run.stdout).toContain("Titel der Startseite: neutraler Titel ohne Namen, weil kein Anzeigename zur Veröffentlichung freigegeben ist.");
      expect(run.output).not.toContain("Kim Muster");
      expect(run.output).not.toContain("Max Beispiel");
      expect(run.output).not.toContain("GEHEIM");
    }
  });

  test("ungültiges JSONL: Zeile und Feld ohne Inhalt, kein Teilimport, kein Rückfall und keine Anfrage an Qdrant", async () => {
    qdrantRequests = 0;
    const path = cvFile("ungueltig.jsonl", [
      PROFILE,
      RECORDS[0],
      '{"type":"skill","id":"skill-b","name":"GEHEIM-ABGEBROCHEN"',
      { ...RECORDS[3], year: "GEHEIM-JAHR" },
      { type: "faq", id: "faq-b", question: "GEHEIM-OHNE-ANTWORT?" },
      RECORDS[2],
    ]);
    const run = await runBackend(path);
    expect(run.code).toBe(EXIT.cv);
    expect(run.stdout).toBe("");
    expect(run.stderr.trim().split("\n")).toEqual([
      "Backend: Lebenslaufdaten ungültig. Die Datei aus CV_FILE wurde nicht übernommen, 3 Fehler:",
      "- Zeile 3: ist kein gültiges JSON. Jede Zeile muss ein vollständiges JSON-Objekt sein.",
      "- Zeile 4, Feld „year“: muss eine ganze Jahreszahl von 1900 bis 2100 sein.",
      "- Zeile 5, Feld „answer“: fehlt.",
    ]);
    // Neither the name from the valid lines nor the example name: nothing is taken over.
    expect(run.output).not.toContain("Titel der Startseite");
    expect(run.output).not.toContain("Kim Muster");
    expect(run.output).not.toContain("GEHEIM");
    expect(qdrantRequests).toBe(0);
  });
});
