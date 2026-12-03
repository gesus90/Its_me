import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { readQdrantConfig } from "./config";
import { fakeEmbedding, type FakeEmbedding } from "./ragFakes.test";
import { pointIdFor } from "./ragEntries";

// Integration of the import with a real Qdrant instance. The real entry point `bun server/rag.ts` runs as a separate
// process, exactly as the OpenCode skill starts it, with fictional source files in a temporary data directory and its
// own test collection, which the test removes afterwards. With EMBEDDING_URL (in the "rag-import" container of
// compose.yaml) the real local embedding model computes the vectors; without it (in the CI job "integration") a
// simulated model on 127.0.0.1 stands in. Without QDRANT_URL the cases are visibly skipped. Values marked "GEHEIM"
// stand for source data: they may reach Qdrant, but never the output of the commands.
const ROOT = resolve(import.meta.dir, "..");
const configured = readQdrantConfig(process.env);
const live = configured.ok ? configured.config : null;
const withService = test.skipIf(live === null);
const realModel = (process.env.EMBEDDING_URL?.trim() ?? "") !== "";
const COLLECTION = `its-me-test-${crypto.randomUUID().slice(0, 8)}`;
const DIR = mkdtempSync(join(tmpdir(), "its-me-rag-integration-"));
const DATA = join(DIR, "data");
const FILE = "lebenslauf-geheim.jsonl";
const SECRET = /GEHEIM|lebenslauf-geheim|faq-teamgroesse|station-musterwerk/;

const PROFILE = { type: "profile", id: "profil", name: "Kim Muster GEHEIM-NAME", title: "Projektleitung", summary: "Fiktives Profil GEHEIM: zehn Jahre Leitung von Softwareprojekten.", publish: { chat: true } };
const STATION = { type: "station", id: "station-musterwerk", title: "Projektleitung", organization: "Musterwerk AG", from: "2020-02", description: "Fiktiv GEHEIM: Leitung eines Rechenzentrumsumzugs.", publish: { chat: true } };
const SKILL = { type: "skill", id: "kochen", name: "Italienische Küche", publish: { chat: true } };
const FAQ = { type: "faq", id: "faq-teamgroesse", question: "Wie groß waren deine Teams?", answer: "Fiktiv GEHEIM: zwischen drei und zwölf Personen.", publish: { chat: true } };

let simulated: FakeEmbedding | null = null;

function environment(extra: Record<string, string> = {}): Record<string, string | undefined> {
  if (!realModel && simulated === null) simulated = fakeEmbedding();
  return {
    PATH: process.env.PATH,
    QDRANT_URL: process.env.QDRANT_URL,
    QDRANT_API_KEY: process.env.QDRANT_API_KEY,
    EMBEDDING_URL: realModel ? process.env.EMBEDDING_URL : simulated?.url,
    EMBEDDING_MODEL: process.env.EMBEDDING_MODEL ?? "fiktives-modell",
    RAG_DATA_DIR: DATA,
    RAG_COLLECTION: COLLECTION,
    ...extra,
  };
}

async function rag(args: string[], extra: Record<string, string> = {}): Promise<{ code: number; output: string }> {
  const child = Bun.spawn({ cmd: [process.execPath, "server/rag.ts", ...args], cwd: ROOT, env: environment(extra), stdout: "pipe", stderr: "pipe" });
  const [stdout, stderr, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
  return { code, output: stdout + stderr };
}

function planOf(output: string): string {
  const id = /^Plan ([0-9a-f]{16}):/m.exec(output)?.[1];
  if (id === undefined) throw new Error(output);
  return id;
}

async function qdrant(path: string, init: RequestInit = {}): Promise<{ status: number; body: Record<string, unknown> }> {
  if (live === null) throw new Error("QDRANT_URL fehlt");
  const response = await fetch(`${live.url}${path}`, { ...init, headers: { "content-type": "application/json", ...(live.apiKey === null ? {} : { "api-key": live.apiKey }) } });
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
}

async function storedPoints(): Promise<{ id: string; payload: Record<string, unknown> }[]> {
  const { body } = await qdrant(`/collections/${COLLECTION}/points/scroll`, { method: "POST", body: JSON.stringify({ limit: 100, with_payload: true, with_vector: false }) });
  return (body.result as { points: { id: string; payload: Record<string, unknown> }[] }).points;
}

function write(...lines: object[]): void {
  writeFileSync(join(DATA, FILE), lines.map((line) => JSON.stringify(line)).join("\n") + "\n");
}

afterAll(async () => {
  if (live !== null) await qdrant(`/collections/${COLLECTION}`, { method: "DELETE" });
  simulated?.stop();
  rmSync(DIR, { recursive: true, force: true });
});

describe(`Integration des Imports mit Qdrant und ${realModel ? "dem lokalen Embedding-Modell" : "einem simulierten Modell"}`, () => {
  withService(
    "leere Installation, Vorschau ohne Schreibzugriff, bestätigter Import, Wiederholung, Aktualisierung, Rücknahme und Testfrage",
    async () => {
      // Fresh installation: init creates the empty data directory, the preview finds nothing and Qdrant stays untouched.
      const init = await rag(["init"]);
      expect(init.code).toBe(0);
      expect(init.output).toContain("wurde leer angelegt");
      const empty = await rag(["preview"]);
      expect(empty.code).toBe(0);
      expect(empty.output).toContain("Änderungen: 0 neu, 0 aktualisiert, 0 entfernt, 0 unverändert.");
      expect((await qdrant(`/collections/${COLLECTION}`)).status).toBe(404);

      // Placing a file starts nothing; the preview lists the new entries without writing and without source data.
      write(PROFILE, STATION, SKILL, FAQ);
      expect((await qdrant(`/collections/${COLLECTION}`)).status).toBe(404);
      const preview = await rag(["preview"]);
      expect(preview.code).toBe(0);
      expect(preview.output).toContain("Änderungen: 4 neu, 0 aktualisiert, 0 entfernt, 0 unverändert.");
      expect(preview.output).toContain(`- neu: Punkt ${pointIdFor(FILE, "faq-teamgroesse")}, Typ faq,`);
      expect(preview.output).not.toMatch(SECRET);
      expect((await qdrant(`/collections/${COLLECTION}`)).status).toBe(404);

      // Only the approved plan writes: four entries with text and source reference, none twice.
      const applied = await rag(["apply", planOf(preview.output)]);
      expect(applied.code).toBe(0);
      expect(applied.output).toContain("4 neu, 0 aktualisiert, 0 entfernt, 0 unverändert.");
      expect(applied.output).not.toMatch(SECRET);
      const points = await storedPoints();
      expect(points).toHaveLength(4);
      const faq = points.find((point) => point.id === pointIdFor(FILE, "faq-teamgroesse"));
      expect(faq?.payload).toMatchObject({ text: `Frage: ${FAQ.question}\nAntwort: ${FAQ.answer}`, source: { file: FILE, id: "faq-teamgroesse", type: "faq" }, type: "faq" });
      expect(JSON.stringify(points)).not.toContain("Kim Muster");

      // Repetition: nothing to do, still four points.
      const again = await rag(["preview"]);
      expect(again.output).toContain("Änderungen: 0 neu, 0 aktualisiert, 0 entfernt, 4 unverändert.");
      expect((await rag(["apply", planOf(again.output)])).output).toContain("enthält keine Änderungen");
      expect(await storedPoints()).toHaveLength(4);

      // Update of a changed entry.
      write(PROFILE, STATION, SKILL, { ...FAQ, answer: "Fiktiv GEHEIM: bis zu fünfzehn Personen." });
      const update = await rag(["preview"]);
      expect(update.output).toContain("Änderungen: 0 neu, 1 aktualisiert, 0 entfernt, 3 unverändert.");
      expect((await rag(["apply", planOf(update.output)])).code).toBe(0);
      expect((await storedPoints()).find((point) => point.id === pointIdFor(FILE, "faq-teamgroesse"))?.payload.text).toContain("fünfzehn");

      // Withdrawn approval: removed only after the plan is applied.
      write(PROFILE, { ...STATION, publish: { chat: false } }, SKILL, { ...FAQ, answer: "Fiktiv GEHEIM: bis zu fünfzehn Personen." });
      const retract = await rag(["preview"]);
      expect(retract.output).toContain("Änderungen: 0 neu, 0 aktualisiert, 1 entfernt, 3 unverändert.");
      expect(await storedPoints()).toHaveLength(4);
      expect((await rag(["apply", planOf(retract.output)])).code).toBe(0);
      const remaining = (await storedPoints()).map((point) => point.id).sort();
      expect(remaining).toEqual([pointIdFor(FILE, "faq-teamgroesse"), pointIdFor(FILE, "kochen"), pointIdFor(FILE, "profil")].sort());

      // Test question with the same model: the FAQ entry comes first, with its source in Qdrant.
      const query = await rag(["query", "Wie groß waren die Teams?"]);
      expect(query.code).toBe(0);
      expect(query.output.split("\n")[1]).toMatch(new RegExp(`^1\\. Ähnlichkeit -?\\d\\.\\d{3}: Punkt ${pointIdFor(FILE, "faq-teamgroesse")}, Typ faq, Quelle q-[0-9a-f]{12}$`));
      expect(query.output).not.toMatch(SECRET);
    },
    realModel ? 180_000 : 60_000,
  );

  withService("ungültiges JSONL und ausgefallene Dienste werden gemeldet, ohne den Index zu verändern", async () => {
    const before = (await qdrant(`/collections/${COLLECTION}`)).status === 200 ? (await storedPoints()).length : 0;
    writeFileSync(join(DATA, "kaputt.jsonl"), '{"type":"faq","id":"GEHEIM-ID",\n');
    const invalid = await rag(["preview", "--remove-missing"]);
    expect(invalid.code).toBe(3);
    expect(invalid.output).toContain("Quellen ungültig oder nicht lesbar, 1 Fehler. Nichts wurde geschrieben, der Index bleibt unverändert:");
    expect(invalid.output).toMatch(/- Quelle q-[0-9a-f]{12}, Zeile 1: ist kein gültiges JSON\./);
    expect(invalid.output).not.toMatch(SECRET);
    rmSync(join(DATA, "kaputt.jsonl"));

    const closed = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => new Response() });
    const unreachable = `http://127.0.0.1:${closed.port}`;
    closed.stop(true);
    const model = await rag(["preview"], { EMBEDDING_URL: unreachable });
    expect(model.code).toBe(1);
    expect(model.output).toContain(`Embedding-Modell nicht verfügbar (nicht-erreichbar). Das Embedding-Modell unter ${unreachable} ist nicht erreichbar`);
    const store = await rag(["preview"], { QDRANT_URL: unreachable });
    expect(store.code).toBe(1);
    expect(store.output).toContain(`Index nicht lesbar (nicht-erreichbar). Qdrant unter ${unreachable} ist nicht erreichbar`);
    expect(store.output).not.toContain(String(process.env.QDRANT_API_KEY));
    expect((await qdrant(`/collections/${COLLECTION}`)).status === 200 ? (await storedPoints()).length : 0).toBe(before);
  });
});
