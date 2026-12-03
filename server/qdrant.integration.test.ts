import { describe, expect, test } from "bun:test";
import { readQdrantConfig } from "./config";
import { checkQdrant } from "./qdrant";
import { EXIT, startBackend } from "./start";

// Integration mit einer leeren Qdrant-Instanz. Das Backend verbindet sich über seine eigene Konfiguration (QDRANT_URL,
// QDRANT_API_KEY). Weil Qdrant keinen veröffentlichten Port hat, läuft dieser Test im Backend-Container im internen Netz
// (docs/Konfiguration.md, Abschnitt 10) und in der CI im Job „integration“. Ohne QDRANT_URL, etwa in der Abdeckung auf
// dem Rechner, entfallen die Fälle mit laufendem Dienst sichtbar als übersprungen. Der Ausfall läuft immer.
const configured = readQdrantConfig(process.env);
const live = configured.ok ? configured.config : null;
const withService = test.skipIf(live === null);

/** Adresse auf 127.0.0.1, an der gerade kein Dienst lauscht: ein ausgefallener Qdrant. */
function unreachableUrl(): string {
  const server = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => new Response() });
  const url = `http://127.0.0.1:${server.port}`;
  server.stop(true);
  return url;
}

describe("Integration mit einer leeren Qdrant-Instanz", () => {
  withService("erreicht Qdrant über die Konfiguration des Backends und findet eine leere Wissensbasis", async () => {
    if (live === null) throw new Error("QDRANT_URL fehlt");
    const status = await checkQdrant(live);
    expect(status).toMatchObject({ ok: true, url: live.url, collections: 0 });
    expect(status.ok ? status.version : "").toMatch(/^\d+\.\d+\.\d+/);
  });

  withService("die Prüfung legt weder Collections noch Inhalte an", async () => {
    if (live === null) throw new Error("QDRANT_URL fehlt");
    for (let round = 0; round < 3; round += 1) expect(await checkQdrant(live)).toMatchObject({ ok: true, collections: 0 });
  });

  withService("der Start des Backends meldet den Dienst als erreichbar", async () => {
    const lines: string[] = [];
    // Ohne CV_FILE lädt der Start die fiktive Vorlage; eine eigene Datei aus der Umgebung bleibt aus dem Test.
    const code = await startBackend({ ...process.env, CV_FILE: undefined }, { log: (message) => lines.push(message), error: (message) => lines.push(message) });
    expect(code).toBe(EXIT.ok);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toStartWith("Backend: Lebenslaufdaten aus der fiktiven Vorlage geladen");
    expect(lines[1]).toMatch(/^Backend: Qdrant \d+\.\d+\.\d+ unter .+ ist erreichbar, 0 Collections\.$/);
  });

  withService("Qdrant weist einen falschen Schlüssel ab und das Backend meldet das verständlich", async () => {
    if (live === null) throw new Error("QDRANT_URL fehlt");
    const status = await checkQdrant({ ...live, apiKey: "falscher-fiktiver-schluessel" });
    expect(status).toMatchObject({ ok: false, reason: "nicht-autorisiert" });
    expect(status.ok ? "" : status.message).toContain("QDRANT_API_KEY prüfen.");
  });

  test("ein ausgefallener Dienst führt zu einer klaren Meldung und Exit-Code 1", async () => {
    const url = unreachableUrl();
    const lines: string[] = [];
    const code = await startBackend({ QDRANT_URL: url, QDRANT_API_KEY: "fiktiver-schluessel", QDRANT_TIMEOUT_MS: "2000" }, { log: (message) => lines.push(message), error: (message) => lines.push(message) });
    expect(code).toBe(EXIT.qdrant);
    expect(lines).toHaveLength(2);
    expect(lines[1]).toStartWith(`Backend: Qdrant-Prüfung fehlgeschlagen (nicht-erreichbar). Qdrant unter ${url} ist nicht erreichbar (`);
    expect(lines.join("\n")).not.toContain("fiktiver-schluessel");
  });
});
