import { describe, expect, test } from "bun:test";
import { readQdrantConfig } from "./config";
import { checkQdrant } from "./qdrant";
import { EXIT, startBackend } from "./start";

// Integration with an empty Qdrant instance. The backend connects through its own configuration (QDRANT_URL,
// QDRANT_API_KEY). Because Qdrant has no published port, this test runs in the backend container on the internal network
// (docs/Configuration.md, section 10) and in CI in the "integration" job. Without QDRANT_URL, for example in the coverage
// run on the host, the cases that need a running service are visibly skipped. The outage case always runs.
const configured = readQdrantConfig(process.env);
const live = configured.ok ? configured.config : null;
const withService = test.skipIf(live === null);

/** Address on 127.0.0.1 where no service is currently listening: a Qdrant that is down. */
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
    // Without CV_FILE the start loads the fictional template; a file of your own from the environment stays out of the test.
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
