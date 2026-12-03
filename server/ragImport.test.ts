import { afterAll, afterEach, describe, expect, spyOn, test } from "bun:test";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FAKE_KEY, fakeEmbedding, fakeQdrant, type FakeEmbedding, type FakeQdrant } from "./ragFakes.test";
import { DEFAULT_COLLECTION } from "./ragConfig";
import { MAX_QUESTION_LENGTH, PROBE_TEXT, RAG_EXIT, USAGE, runRag } from "./ragImport";
import { pointIdFor, sourceIdFor } from "./ragEntries";

// The import end to end with a simulated Qdrant and a simulated embedding model on 127.0.0.1 and fictional source files
// in temporary directories outside the working tree. Values marked "GEHEIM" (secret) stand for source data: they may
// appear in Qdrant and in the requests to the local model, but never in the output of the commands.
const ROOT = mkdtempSync(join(tmpdir(), "its-me-rag-import-"));
const SECRET = /GEHEIM|lebenslauf-geheim|faq-teamgroesse|station-musterwerk/;
const FILE = "lebenslauf-geheim.jsonl";

const PROFILE = { type: "profile", id: "profil", name: "Kim Muster GEHEIM-NAME", displayName: "Kim M.", publish: { displayName: true, chat: true }, title: "Projektleitung GEHEIM", summary: "Fiktive Zusammenfassung GEHEIM" };
const STATION = { type: "station", id: "station-musterwerk", title: "Projektleitung", organization: "Musterwerk AG GEHEIM", from: "2020-02", description: "Fiktive Leitung GEHEIM", publish: { chat: true } };
const SKILL = { type: "skill", id: "planung", name: "Projektplanung GEHEIM", publish: { chat: false } };
const FAQ = { type: "faq", id: "faq-teamgroesse", question: "Wie groß waren deine Teams?", answer: "Fiktiv GEHEIM: zwischen drei und zwölf Personen.", publish: { chat: true } };

const services: (FakeQdrant | FakeEmbedding)[] = [];
let counter = 0;

function recorder() {
  const lines: string[] = [];
  return { lines, text: () => lines.join("\n"), log: (message: string) => lines.push(message), error: (message: string) => lines.push(message) };
}

function dataDir(...files: [string, string][]): string {
  const dir = join(ROOT, `daten-${(counter += 1)}`);
  mkdirSync(dir, { recursive: true });
  for (const [name, content] of files) {
    mkdirSync(join(dir, name, ".."), { recursive: true });
    writeFileSync(join(dir, name), content);
  }
  return dir;
}

function jsonl(...lines: object[]): string {
  return lines.map((line) => JSON.stringify(line)).join("\n") + "\n";
}

function setup(options: { qdrant?: Parameters<typeof fakeQdrant>[0]; embedding?: Parameters<typeof fakeEmbedding>[0] } = {}) {
  const qdrant = fakeQdrant(options.qdrant);
  const embedding = fakeEmbedding(options.embedding);
  services.push(qdrant, embedding);
  const env = (dir: string, extra: Record<string, string> = {}) => ({ QDRANT_URL: qdrant.url, QDRANT_API_KEY: FAKE_KEY, EMBEDDING_URL: embedding.url, EMBEDDING_MODEL: "fiktives-modell", RAG_DATA_DIR: dir, ...extra });
  return { qdrant, embedding, env };
}

/** Runs a preview and returns the plan ID from its last line. */
async function previewId(env: Record<string, string>, ...args: string[]): Promise<string> {
  const log = recorder();
  expect(await runRag(["preview", ...args], env, log)).toBe(RAG_EXIT.ok);
  const id = /^Plan ([0-9a-f]{16}):/m.exec(log.text())?.[1];
  if (id === undefined) throw new Error(log.text());
  return id;
}

afterEach(() => {
  for (const service of services.splice(0)) service.stop();
});

afterAll(() => rmSync(ROOT, { recursive: true, force: true }));

describe("Aufruf", () => {
  test("ohne oder mit unbekanntem Befehl zeigt der Import die Hilfe und endet mit 2", async () => {
    for (const args of [[], ["import"], ["apply"], ["apply", "kein-plan"], ["preview", "zusatz"], ["init", "zusatz"], ["query"], ["query", "  "], ["query", "--remove-missing", "Frage"]]) {
      const log = recorder();
      expect(await runRag(args, {}, log)).toBe(RAG_EXIT.config);
      expect(log.lines).toEqual(USAGE);
    }
  });

  test("eine unvollständige Konfiguration nennt die Variable, bevor eine Quelle gelesen wird", async () => {
    const log = recorder();
    expect(await runRag(["preview"], { QDRANT_URL: "http://127.0.0.1:1" }, log)).toBe(RAG_EXIT.config);
    expect(log.lines).toHaveLength(1);
    expect(log.lines[0]).toStartWith("RAG-Import: Konfiguration unvollständig. EMBEDDING_URL fehlt.");
  });
});

describe("Einrichten des Datenordners", () => {
  test("legt einen fehlenden Ordner leer und nur für den Eigentümer an, ohne Qdrant oder das Modell zu fragen", async () => {
    const dir = join(ROOT, "neu", "data");
    const log = recorder();
    expect(await runRag(["init"], { RAG_DATA_DIR: dir }, log)).toBe(RAG_EXIT.ok);
    expect(readdirSync(dir)).toEqual([]);
    expect(statSync(dir).mode & 0o777).toBe(0o700);
    expect(log.lines).toEqual([
      "RAG-Import: Der Datenordner aus RAG_DATA_DIR wurde leer angelegt. Der Index bleibt leer, bis ein Plan freigegeben und angewendet wird.",
      "RAG-Import: Das Ablegen von Dateien startet keinen Import. Nächster Schritt: preview.",
    ]);
  });

  test("lässt einen vorhandenen Ordner und jede Datei darin unverändert", async () => {
    const dir = dataDir([FILE, jsonl(PROFILE)], ["unterordner/notiz.txt", "GEHEIM"]);
    const before = statSync(join(dir, FILE)).mtimeMs;
    const log = recorder();
    expect(await runRag(["init"], { RAG_DATA_DIR: dir }, log)).toBe(RAG_EXIT.ok);
    expect(log.lines[0]).toBe("RAG-Import: Der Datenordner aus RAG_DATA_DIR ist vorhanden und bleibt unverändert (2 Dateien).");
    expect(statSync(join(dir, FILE)).mtimeMs).toBe(before);
    expect(readdirSync(dir, { recursive: true }).sort()).toEqual([FILE, "unterordner", "unterordner/notiz.txt"]);
    expect(log.text()).not.toMatch(SECRET);
  });

  test("ohne RAG_DATA_DIR gilt der Standardordner im Home-Verzeichnis", async () => {
    const home = join(ROOT, "home");
    const first = recorder();
    expect(await runRag(["init"], { HOME: home }, first)).toBe(RAG_EXIT.ok);
    expect(statSync(join(home, ".local", "share", "its-me", "data")).isDirectory()).toBe(true);
    expect(first.lines[0]).toBe("RAG-Import: Der Datenordner (Standard ~/.local/share/its-me/data) wurde leer angelegt. Der Index bleibt leer, bis ein Plan freigegeben und angewendet wird.");
    const second = recorder();
    expect(await runRag(["init"], { HOME: home, RAG_DATA_DIR: " " }, second)).toBe(RAG_EXIT.ok);
    expect(second.lines[0]).toBe("RAG-Import: Der Datenordner (Standard ~/.local/share/its-me/data) ist vorhanden und bleibt unverändert (0 Dateien).");
  });

  test("weist einen Ordner im Arbeitsbaum und eine Datei an seiner Stelle ab, ohne etwas zu verändern", async () => {
    const file = join(ROOT, "eine-datei");
    writeFileSync(file, "GEHEIM");
    const inside = recorder();
    expect(await runRag(["init"], { RAG_DATA_DIR: join(import.meta.dir, "..", "data-test-gibt-es-nicht") }, inside)).toBe(RAG_EXIT.config);
    expect(inside.lines).toHaveLength(1);
    expect(inside.lines[0]).toStartWith("RAG-Import: Konfiguration unvollständig. RAG_DATA_DIR liegt im Git-Arbeitsbaum.");
    expect(existsSync(join(import.meta.dir, "..", "data-test-gibt-es-nicht"))).toBe(false);
    const notADirectory = recorder();
    expect(await runRag(["init"], { RAG_DATA_DIR: file }, notADirectory)).toBe(RAG_EXIT.config);
    expect(notADirectory.lines).toEqual(["RAG-Import: Der Datenordner aus RAG_DATA_DIR ist kein Ordner. Nichts wurde verändert."]);
  });

  // As root (for example in the backend container) permission bits do not apply, so these cases run only for other users.
  test.skipIf(process.getuid?.() === 0)("meldet nicht lesbare und nicht anlegbare Ordner mit dem Fehlercode", async () => {
    const locked = join(ROOT, "gesperrt");
    const unreadable = join(ROOT, "unlesbar");
    mkdirSync(locked);
    mkdirSync(unreadable);
    const run = async (dir: string) => {
      const log = recorder();
      expect(await runRag(["init"], { RAG_DATA_DIR: dir }, log)).toBe(RAG_EXIT.config);
      return log.lines;
    };
    try {
      chmodSync(locked, 0o000);
      expect(await run(join(locked, "data"))).toEqual(["RAG-Import: Der Datenordner aus RAG_DATA_DIR ist nicht lesbar (EACCES)."]);
      chmodSync(locked, 0o500);
      expect(await run(join(locked, "data"))).toEqual(["RAG-Import: Der Datenordner aus RAG_DATA_DIR konnte nicht angelegt werden (EACCES)."]);
      chmodSync(unreadable, 0o300);
      expect(await run(unreadable)).toEqual(["RAG-Import: Der Datenordner aus RAG_DATA_DIR ist nicht lesbar (EACCES). Nichts wurde verändert."]);
    } finally {
      chmodSync(locked, 0o700);
      chmodSync(unreadable, 0o700);
    }
  });
});

describe("Vorschau, Freigabe und Anwenden", () => {
  test("eine frische Installation mit leerem Datenordner hat einen leeren Index und nichts anzuwenden", async () => {
    const { qdrant, embedding, env } = setup();
    const log = recorder();
    expect(await runRag(["preview"], env(dataDir()), log)).toBe(RAG_EXIT.ok);
    expect(log.lines.slice(0, 4)).toEqual([
      "RAG-Import: Vorschau ohne Schreibzugriff. Collection „its-me-knowledge“, Modell „fiktives-modell“ (Vektorgröße 32).",
      "Quellen: 0 JSONL-Dateien gültig, 0 Datensätze, davon 0 für den öffentlichen Chat freigegeben.",
      "Index: Collection „its-me-knowledge“ gibt es noch nicht.",
      "Änderungen: 0 neu, 0 aktualisiert, 0 entfernt, 0 unverändert.",
    ]);
    expect(log.lines[4]).toMatch(/^Plan [0-9a-f]{16}: keine Änderungen, es gibt nichts anzuwenden\. Nichts wurde geschrieben\.$/);
    expect(qdrant.writes()).toEqual([]);
    expect(qdrant.collections.size).toBe(0);
    // The model only received the fixed check text.
    expect(embedding.inputs).toEqual([[PROBE_TEXT]]);
  });

  test("die Vorschau zeigt neue Einträge mit technischen IDs, schreibt nichts und gibt keine Quelldaten aus", async () => {
    const { qdrant, embedding, env } = setup();
    const dir = dataDir([FILE, jsonl(PROFILE, STATION, SKILL, FAQ)], ["notizen.txt", "GEHEIM"], [".versteckt.jsonl", "GEHEIM"]);
    const log = recorder();
    expect(await runRag(["preview"], env(dir), log)).toBe(RAG_EXIT.ok);
    const source = sourceIdFor(FILE);
    expect(log.lines.slice(1, 9)).toEqual([
      "Quellen: 1 JSONL-Datei gültig, 4 Datensätze, davon 3 für den öffentlichen Chat freigegeben. 2 andere Dateien übersprungen.",
      `- Quelle ${source}: 4 Datensätze, 3 freigegeben.`,
      "Index: Collection „its-me-knowledge“ gibt es noch nicht.",
      "Änderungen: 3 neu, 0 aktualisiert, 0 entfernt, 0 unverändert.",
      `- neu: Punkt ${pointIdFor(FILE, "profil")}, Typ profile, Quelle ${source}, Zeile 1`,
      `- neu: Punkt ${pointIdFor(FILE, "station-musterwerk")}, Typ station, Quelle ${source}, Zeile 2`,
      `- neu: Punkt ${pointIdFor(FILE, "faq-teamgroesse")}, Typ faq, Quelle ${source}, Zeile 4`,
      expect.stringMatching(/^Plan [0-9a-f]{16}: nichts wurde geschrieben\. Anwenden erst nach ausdrücklicher Freigabe mit: apply [0-9a-f]{16}$/),
    ]);
    expect(log.text()).not.toMatch(SECRET);
    expect(qdrant.writes()).toEqual([]);
    expect(qdrant.requests.map((request) => `${request.method} ${request.path}`)).toEqual([`GET /collections/${DEFAULT_COLLECTION}`]);
    expect(embedding.inputs).toEqual([[PROBE_TEXT]]);
  });

  test("erst apply mit der Plan-ID schreibt genau die geprüften Einträge mit Text und Quellenreferenz", async () => {
    const { qdrant, embedding, env } = setup();
    const dir = dataDir([FILE, jsonl(PROFILE, STATION, SKILL, FAQ)]);
    const id = await previewId(env(dir));
    const log = recorder();
    expect(await runRag(["apply", id], env(dir), log)).toBe(RAG_EXIT.ok);
    expect(log.lines).toEqual([
      `RAG-Import: Plan ${id} angewendet. Collection „its-me-knowledge“: 3 neu, 0 aktualisiert, 0 entfernt, 0 unverändert. 3 Einträge lokal mit „fiktives-modell“ eingebettet. Der Index enthält jetzt 3 Einträge.`,
    ]);
    const collection = qdrant.collections.get("its-me-knowledge");
    expect(collection?.size).toBe(32);
    const faq = collection?.points.get(pointIdFor(FILE, "faq-teamgroesse"));
    expect(faq?.payload).toEqual({
      text: "Frage: Wie groß waren deine Teams?\nAntwort: Fiktiv GEHEIM: zwischen drei und zwölf Personen.",
      source: { file: FILE, id: "faq-teamgroesse", type: "faq" },
      sourceId: sourceIdFor(FILE),
      type: "faq",
      contentHash: expect.stringMatching(/^[0-9a-f]{64}$/),
      embeddingModel: "fiktives-modell",
    });
    // The skill without approval and the internal full name never reach the model or Qdrant.
    const sent = JSON.stringify([embedding.inputs, [...(collection?.points.values() ?? [])]]);
    expect(sent).not.toContain("Projektplanung");
    expect(sent).not.toContain("Kim Muster");
    expect(sent).toContain("Name: Kim M.");
  });

  test("ein wiederholter Import ändert nichts, ein geänderter Eintrag wird aktualisiert, ohne Duplikate", async () => {
    const { qdrant, env } = setup();
    const dir = dataDir([FILE, jsonl(PROFILE, STATION, SKILL, FAQ)]);
    expect(await runRag(["apply", await previewId(env(dir))], env(dir), recorder())).toBe(RAG_EXIT.ok);

    const again = recorder();
    expect(await runRag(["preview"], env(dir), again)).toBe(RAG_EXIT.ok);
    expect(again.lines).toContain("Änderungen: 0 neu, 0 aktualisiert, 0 entfernt, 3 unverändert.");
    const unchanged = /^Plan ([0-9a-f]{16})/m.exec(again.text())?.[1] ?? "";
    const noop = recorder();
    expect(await runRag(["apply", unchanged], env(dir), noop)).toBe(RAG_EXIT.ok);
    expect(noop.lines).toEqual([`RAG-Import: Plan ${unchanged} enthält keine Änderungen. Nichts wurde geschrieben.`]);
    const writesBefore = qdrant.writes().length;

    writeFileSync(join(dir, FILE), jsonl(PROFILE, STATION, SKILL, { ...FAQ, answer: "Fiktiv GEHEIM: bis zu fünfzehn Personen." }));
    const update = recorder();
    expect(await runRag(["preview"], env(dir), update)).toBe(RAG_EXIT.ok);
    expect(update.lines).toContain("Änderungen: 0 neu, 1 aktualisiert, 0 entfernt, 2 unverändert.");
    expect(update.lines).toContain(`- aktualisiert: Punkt ${pointIdFor(FILE, "faq-teamgroesse")}, Typ faq, Quelle ${sourceIdFor(FILE)}, Zeile 4`);
    expect(qdrant.writes()).toHaveLength(writesBefore);
    const applied = recorder();
    expect(await runRag(["apply", /^Plan ([0-9a-f]{16})/m.exec(update.text())?.[1] ?? ""], env(dir), applied)).toBe(RAG_EXIT.ok);
    expect(applied.lines[0]).toContain("0 neu, 1 aktualisiert, 0 entfernt, 2 unverändert. 1 Eintrag lokal");
    const points = qdrant.collections.get("its-me-knowledge")?.points;
    expect(points?.size).toBe(3);
    expect(points?.get(pointIdFor(FILE, "faq-teamgroesse"))?.payload.text).toContain("fünfzehn");
  });

  test("eine zurückgezogene Freigabe oder ein gelöschter Datensatz entfernt den Eintrag erst nach Freigabe des Plans", async () => {
    const { qdrant, env } = setup();
    const dir = dataDir([FILE, jsonl(PROFILE, STATION, SKILL, FAQ)]);
    expect(await runRag(["apply", await previewId(env(dir))], env(dir), recorder())).toBe(RAG_EXIT.ok);

    writeFileSync(join(dir, FILE), jsonl(PROFILE, { ...STATION, publish: { chat: false } }, SKILL));
    const preview = recorder();
    expect(await runRag(["preview"], env(dir), preview)).toBe(RAG_EXIT.ok);
    expect(preview.lines).toContain("Änderungen: 0 neu, 0 aktualisiert, 2 entfernt, 1 unverändert.");
    expect(preview.lines).toContain(`- entfernt: Punkt ${pointIdFor(FILE, "station-musterwerk")}, Typ station, Quelle ${sourceIdFor(FILE)} (Freigabe zurückgezogen oder Datensatz gelöscht)`);
    expect(qdrant.collections.get("its-me-knowledge")?.points.size).toBe(3);

    const log = recorder();
    expect(await runRag(["apply", /^Plan ([0-9a-f]{16})/m.exec(preview.text())?.[1] ?? ""], env(dir), log)).toBe(RAG_EXIT.ok);
    expect(log.lines[0]).toContain("0 neu, 0 aktualisiert, 2 entfernt, 1 unverändert. 0 Einträge lokal");
    expect(log.lines[0]).toEndWith("Der Index enthält jetzt 1 Eintrag.");
    expect([...(qdrant.collections.get("its-me-knowledge")?.points.keys() ?? [])]).toEqual([pointIdFor(FILE, "profil")]);
  });

  test("eine geänderte Quelle oder Option nach der Vorschau verhindert das Anwenden", async () => {
    const { qdrant, env } = setup();
    const dir = dataDir([FILE, jsonl(PROFILE, FAQ)]);
    const id = await previewId(env(dir));
    writeFileSync(join(dir, FILE), jsonl(PROFILE, { ...FAQ, answer: "Fiktiv GEHEIM: geändert nach der Vorschau." }));
    for (const args of [["apply", id], ["apply", id, "--remove-missing"]]) {
      const log = recorder();
      expect(await runRag(args, env(dir), log)).toBe(RAG_EXIT.plan);
      expect(log.lines).toEqual([expect.stringMatching(new RegExp(`^RAG-Import: Plan ${id} passt nicht mehr zur Eingabe \\(aktuell [0-9a-f]{16}\\)\\. .* Nichts wurde geschrieben\\.`))]);
    }
    expect(qdrant.writes()).toEqual([]);
  });

  test("eine fehlende Quelle bereinigt den Index nicht stillschweigend, nur ausdrücklich mit --remove-missing", async () => {
    const { qdrant, env } = setup({ qdrant: { pageSize: 1 } });
    const dir = dataDir([FILE, jsonl(PROFILE, STATION, FAQ)], ["zweite.jsonl", jsonl({ ...PROFILE, id: "zweites-profil" })]);
    expect(await runRag(["apply", await previewId(env(dir))], env(dir), recorder())).toBe(RAG_EXIT.ok);
    rmSync(join(dir, FILE));

    const kept = recorder();
    expect(await runRag(["preview"], env(dir), kept)).toBe(RAG_EXIT.ok);
    expect(kept.lines).toContain("Änderungen: 0 neu, 0 aktualisiert, 0 entfernt, 1 unverändert.");
    expect(kept.lines).toContain(`Behalten: 3 Einträge aus fehlenden Quellen bleiben im Index: ${sourceIdFor(FILE)} (3). Entfernen nur ausdrücklich mit --remove-missing.`);
    const keptId = /^Plan ([0-9a-f]{16})/m.exec(kept.text())?.[1] ?? "";
    expect(kept.text()).toContain("keine Änderungen");
    expect(await runRag(["apply", keptId], env(dir), recorder())).toBe(RAG_EXIT.ok);
    expect(qdrant.collections.get("its-me-knowledge")?.points.size).toBe(4);

    const remove = recorder();
    expect(await runRag(["preview", "--remove-missing"], env(dir), remove)).toBe(RAG_EXIT.ok);
    expect(remove.lines).toContain("Änderungen: 0 neu, 0 aktualisiert, 3 entfernt, 1 unverändert.");
    expect(remove.lines).toContain(`- entfernt: Punkt ${pointIdFor(FILE, "faq-teamgroesse")}, Typ faq, Quelle ${sourceIdFor(FILE)} (Quelle fehlt, Entfernen ausdrücklich angefordert)`);
    const removeId = /^Plan ([0-9a-f]{16})/m.exec(remove.text())?.[1] ?? "";
    expect(remove.text()).toEndWith(`apply ${removeId} --remove-missing`);
    // The option is part of the plan: without it the same ID does not apply.
    expect(await runRag(["apply", removeId], env(dir), recorder())).toBe(RAG_EXIT.plan);
    expect(await runRag(["apply", removeId, "--remove-missing"], env(dir), recorder())).toBe(RAG_EXIT.ok);
    expect([...(qdrant.collections.get("its-me-knowledge")?.points.keys() ?? [])]).toEqual([pointIdFor("zweite.jsonl", "zweites-profil")]);
  });

  test("Einträge ohne bekannte Quelle bleiben erhalten und werden nur auf Wunsch entfernt; lange Listen werden gekürzt", async () => {
    const { qdrant, env } = setup();
    const dir = dataDir();
    const faqs = Array.from({ length: 52 }, (_, index) => ({ ...FAQ, id: `faq-${index}` }));
    writeFileSync(join(dir, FILE), jsonl(PROFILE, ...faqs));
    expect(await runRag(["apply", await previewId(env(dir))], env(dir), recorder())).toBe(RAG_EXIT.ok);
    const collection = qdrant.collections.get("its-me-knowledge");
    collection?.points.set("fremd", { id: "fremd", vector: new Array(32).fill(0.1), payload: {} });

    const log = recorder();
    expect(await runRag(["preview"], env(dir), log)).toBe(RAG_EXIT.ok);
    expect(log.lines).toContain("Behalten: 1 Eintrag aus fehlenden Quellen bleibt im Index: ohne Quelle (1). Entfernen nur ausdrücklich mit --remove-missing.");

    writeFileSync(join(dir, FILE), jsonl({ ...PROFILE, publish: { chat: false } }, ...faqs.map((faq) => ({ ...faq, publish: { chat: false } }))));
    const removal = recorder();
    expect(await runRag(["preview", "--remove-missing"], env(dir), removal)).toBe(RAG_EXIT.ok);
    expect(removal.lines).toContain("Änderungen: 0 neu, 0 aktualisiert, 54 entfernt, 0 unverändert.");
    expect(removal.lines).toContain("- … und 4 weitere entfernte Einträge.");
    expect(await runRag(["apply", /^Plan ([0-9a-f]{16})/m.exec(removal.text())?.[1] ?? "", "--remove-missing"], env(dir), recorder())).toBe(RAG_EXIT.ok);
    expect(collection?.points.size).toBe(0);
  });

  test("lange Listen neuer und aktualisierter Einträge werden ebenfalls gekürzt", async () => {
    const { env } = setup();
    const faqs = Array.from({ length: 51 }, (_, index) => ({ ...FAQ, id: `faq-${index}` }));
    const dir = dataDir([FILE, jsonl(PROFILE, ...faqs)]);
    const log = recorder();
    expect(await runRag(["preview"], env(dir), log)).toBe(RAG_EXIT.ok);
    expect(log.lines).toContain("- … und 2 weitere neue Einträge.");
    expect(await runRag(["apply", /^Plan ([0-9a-f]{16})/m.exec(log.text())?.[1] ?? ""], env(dir), recorder())).toBe(RAG_EXIT.ok);
    const updated = recorder();
    expect(await runRag(["preview"], env(dir, { EMBEDDING_MODEL: "fiktives-modell-2" }), updated)).toBe(RAG_EXIT.ok);
    // A different model makes every entry an update, so that no vectors of two models are mixed.
    expect(updated.lines).toContain("Änderungen: 0 neu, 52 aktualisiert, 0 entfernt, 0 unverändert.");
    expect(updated.lines).toContain("- … und 2 weitere aktualisierte Einträge.");
  });
});

describe("Fehler werden nachvollziehbar gemeldet, ohne den Index zu verändern", () => {
  test("ungültiges JSONL nennt Quelle, Zeile und Feld ohne Inhalt und endet mit 3", async () => {
    const { qdrant, embedding, env } = setup();
    const dir = dataDir([FILE, jsonl(PROFILE, { ...FAQ, answer: 42 }) + '{"type": "faq", "id": "GEHEIM-ID", \n']);
    const log = recorder();
    expect(await runRag(["preview"], env(dir), log)).toBe(RAG_EXIT.sources);
    expect(log.lines).toEqual([
      "RAG-Import: Quellen ungültig oder nicht lesbar, 2 Fehler. Nichts wurde geschrieben, der Index bleibt unverändert:",
      `- Quelle ${sourceIdFor(FILE)}, Zeile 2, Feld „answer“: muss ein nicht leerer Text sein.`,
      `- Quelle ${sourceIdFor(FILE)}, Zeile 3: ist kein gültiges JSON. Jede Zeile muss ein vollständiges JSON-Objekt sein.`,
    ]);
    expect(log.text()).not.toMatch(SECRET);
    expect(qdrant.requests).toEqual([]);
    expect(embedding.inputs).toEqual([]);
  });

  test("eine ungültige Quelle neben einer gültigen verhindert jede Bereinigung des bestehenden Index", async () => {
    const { qdrant, env } = setup();
    const dir = dataDir([FILE, jsonl(PROFILE, STATION, FAQ)]);
    expect(await runRag(["apply", await previewId(env(dir))], env(dir), recorder())).toBe(RAG_EXIT.ok);
    writeFileSync(join(dir, FILE), "kein JSON GEHEIM\n");
    for (const args of [["preview"], ["preview", "--remove-missing"], ["apply", "0123456789abcdef", "--remove-missing"]]) expect(await runRag(args, env(dir), recorder())).toBe(RAG_EXIT.sources);
    expect(qdrant.collections.get("its-me-knowledge")?.points.size).toBe(3);
  });

  test("ein fehlender Datenordner meldet sich mit dem Hinweis auf init", async () => {
    const { qdrant, env } = setup();
    const log = recorder();
    expect(await runRag(["preview"], env(join(ROOT, "gibt-es-nicht")), log)).toBe(RAG_EXIT.sources);
    expect(log.lines[1]).toBe("- Der Datenordner aus RAG_DATA_DIR fehlt. Ihn mit „init“ anlegen.");
    expect(qdrant.requests).toEqual([]);
  });

  test("mehr als 20 Fehler werden gekürzt gemeldet", async () => {
    const { env } = setup();
    const dir = dataDir([FILE, Array.from({ length: 25 }, () => "kein JSON").join("\n")]);
    const log = recorder();
    expect(await runRag(["preview"], env(dir), log)).toBe(RAG_EXIT.sources);
    expect(log.lines[0]).toStartWith("RAG-Import: Quellen ungültig oder nicht lesbar, 25 Fehler.");
    expect(log.lines).toHaveLength(22);
    expect(log.lines[21]).toBe("- … und 5 weitere.");
  });

  test("ein ausgefallenes Embedding-Modell beendet Vorschau und Anwenden mit 1, ohne zu schreiben", async () => {
    const { qdrant, embedding, env } = setup();
    const dir = dataDir([FILE, jsonl(PROFILE, FAQ)]);
    const id = await previewId(env(dir));
    embedding.stop();
    for (const args of [["preview"], ["apply", id]]) {
      const log = recorder();
      expect(await runRag(args, env(dir), log)).toBe(RAG_EXIT.service);
      expect(log.lines).toEqual([expect.stringMatching(new RegExp(`^RAG-Import: Embedding-Modell nicht verfügbar \\(nicht-erreichbar\\)\\. Das Embedding-Modell unter ${embedding.url} ist nicht erreichbar \\(.*\\)\\. Nichts wurde geschrieben\\.$`))]);
    }
    expect(qdrant.writes()).toEqual([]);
  });

  test("fällt das Modell erst beim Einbetten aus, wird nichts geschrieben", async () => {
    let calls = 0;
    const { qdrant, env } = setup({ embedding: { respond: () => ((calls += 1) > 2 ? new Response("überlastet", { status: 503 }) : null) } });
    const dir = dataDir([FILE, jsonl(PROFILE, FAQ)]);
    const id = await previewId(env(dir));
    const log = recorder();
    expect(await runRag(["apply", id], env(dir), log)).toBe(RAG_EXIT.service);
    expect(log.lines[0]).toMatch(/^RAG-Import: Embedding-Modell nicht verfügbar \(fehlerhafte-antwort\)\. .* antwortet mit HTTP 503\. Nichts wurde geschrieben\.$/);
    expect(qdrant.writes()).toEqual([]);
  });

  test("liefert das Modell beim Einbetten eine andere Vektorgröße, wird nichts geschrieben", async () => {
    let calls = 0;
    const { qdrant, env } = setup({
      embedding: { respond: (input) => ((calls += 1) > 2 ? Response.json({ data: input.map((_, index) => ({ index, embedding: [0.5, 0.5] })) }) : null) },
    });
    const dir = dataDir([FILE, jsonl(PROFILE, FAQ)]);
    const log = recorder();
    expect(await runRag(["apply", await previewId(env(dir))], env(dir), log)).toBe(RAG_EXIT.service);
    expect(log.lines).toEqual(["RAG-Import: Das Embedding-Modell liefert eine andere Vektorgröße als bei der Prüfung. Nichts wurde geschrieben."]);
    expect(qdrant.writes()).toEqual([]);
  });

  test("ein ausgefallenes oder abweisendes Qdrant meldet sich mit Grund und endet mit 1", async () => {
    const { qdrant, env } = setup();
    const dir = dataDir([FILE, jsonl(PROFILE, FAQ)]);
    const wrongKey = recorder();
    expect(await runRag(["preview"], env(dir, { QDRANT_API_KEY: "falscher-fiktiver-schluessel" }), wrongKey)).toBe(RAG_EXIT.service);
    expect(wrongKey.lines).toEqual([`RAG-Import: Index nicht lesbar (nicht-autorisiert). Qdrant unter ${qdrant.url} lehnt die Anfrage ab (HTTP 401). QDRANT_API_KEY prüfen. Nichts wurde geschrieben.`]);
    expect(wrongKey.text()).not.toContain("falscher-fiktiver-schluessel");
    qdrant.stop();
    const down = recorder();
    expect(await runRag(["preview"], env(dir), down)).toBe(RAG_EXIT.service);
    expect(down.lines[0]).toStartWith(`RAG-Import: Index nicht lesbar (nicht-erreichbar). Qdrant unter ${qdrant.url} ist nicht erreichbar (`);
  });

  test("eine Collection mit anderer Vektorgröße wird nicht verändert", async () => {
    const { qdrant, env } = setup();
    qdrant.collections.set("its-me-knowledge", { size: 8, points: new Map() });
    const log = recorder();
    expect(await runRag(["preview"], env(dataDir([FILE, jsonl(PROFILE)])), log)).toBe(RAG_EXIT.config);
    expect(log.lines).toEqual([
      "RAG-Import: Die Collection „its-me-knowledge“ hat die Vektorgröße 8, das Modell „fiktives-modell“ liefert 32. Für ein anderes Modell eine eigene Collection in RAG_COLLECTION wählen. Nichts wurde geschrieben.",
    ]);
  });

  test("scheitert das Anlegen der Collection, wird nichts geschrieben", async () => {
    const { qdrant, env } = setup({ qdrant: { fail: (method, path) => (method === "PUT" && path === `/collections/${DEFAULT_COLLECTION}` ? new Response("kein Platz", { status: 500 }) : null) } });
    const dir = dataDir([FILE, jsonl(PROFILE)]);
    const log = recorder();
    expect(await runRag(["apply", await previewId(env(dir))], env(dir), log)).toBe(RAG_EXIT.service);
    expect(log.lines).toEqual([`RAG-Import: Collection konnte nicht angelegt werden (fehlerhafte-antwort). Qdrant unter ${qdrant.url} antwortet auf PUT /collections/${DEFAULT_COLLECTION} mit HTTP 500. Nichts wurde geschrieben.`]);
    expect(qdrant.collections.size).toBe(0);
  });

  test("scheitert das Schreiben oder Entfernen, weist die Meldung auf einen möglichen Teilstand hin", async () => {
    let failWrites = false;
    const { qdrant, env } = setup({
      qdrant: { fail: (method, path) => (failWrites && (path.endsWith("/points") || path.endsWith("/points/delete")) ? new Response("Fehler", { status: 500 }) : null) },
    });
    const dir = dataDir([FILE, jsonl(PROFILE, FAQ)]);
    expect(await runRag(["apply", await previewId(env(dir))], env(dir), recorder())).toBe(RAG_EXIT.ok);
    failWrites = true;

    writeFileSync(join(dir, FILE), jsonl(PROFILE, { ...FAQ, answer: "Fiktiv GEHEIM: neu" }));
    const write = recorder();
    expect(await runRag(["apply", await previewId(env(dir))], env(dir), write)).toBe(RAG_EXIT.service);
    expect(write.lines).toEqual([`RAG-Import: Schreiben fehlgeschlagen (fehlerhafte-antwort). Qdrant unter ${qdrant.url} antwortet auf PUT /collections/${DEFAULT_COLLECTION}/points?wait=true mit HTTP 500. Der Index kann teilweise aktualisiert sein; eine neue Vorschau zeigt den Stand.`]);

    writeFileSync(join(dir, FILE), jsonl(PROFILE));
    const remove = recorder();
    expect(await runRag(["apply", await previewId(env(dir))], env(dir), remove)).toBe(RAG_EXIT.service);
    expect(remove.lines[0]).toStartWith("RAG-Import: Entfernen fehlgeschlagen (fehlerhafte-antwort).");
    expect(remove.text()).not.toMatch(SECRET);
  });
});

describe("Testfrage mit demselben lokalen Modell", () => {
  test("findet den erwarteten Eintrag und nennt nur technische IDs und die Ähnlichkeit", async () => {
    const { embedding, env } = setup();
    const dir = dataDir([FILE, jsonl(PROFILE, STATION, SKILL, FAQ)]);
    expect(await runRag(["apply", await previewId(env(dir))], env(dir), recorder())).toBe(RAG_EXIT.ok);
    const log = recorder();
    expect(await runRag(["query", "Wie", "groß", "waren", "die", "Teams?"], env(dir), log)).toBe(RAG_EXIT.ok);
    expect(log.lines[0]).toBe("RAG-Import: Testfrage mit „fiktives-modell“ in „its-me-knowledge“: 3 Treffer.");
    expect(log.lines[1]).toMatch(new RegExp(`^1\\. Ähnlichkeit 0\\.\\d{3}: Punkt ${pointIdFor(FILE, "faq-teamgroesse")}, Typ faq, Quelle ${sourceIdFor(FILE)}$`));
    expect(log.lines).toHaveLength(4);
    expect(log.text()).not.toMatch(SECRET);
    expect(embedding.inputs.at(-1)).toEqual(["Wie groß waren die Teams?"]);
  });

  test("meldet einen leeren Index, eine zu lange Frage, ein ausgefallenes Modell und eine fehlgeschlagene Suche", async () => {
    const { qdrant, embedding, env } = setup();
    const dir = dataDir();
    const empty = recorder();
    expect(await runRag(["query", "Frage"], env(dir), empty)).toBe(RAG_EXIT.ok);
    expect(empty.lines).toEqual(["RAG-Import: Die Collection „its-me-knowledge“ gibt es noch nicht; der Index ist leer."]);

    const long = recorder();
    expect(await runRag(["query", "x".repeat(MAX_QUESTION_LENGTH + 1)], env(dir), long)).toBe(RAG_EXIT.config);
    expect(long.lines).toEqual([`RAG-Import: Die Testfrage ist länger als ${MAX_QUESTION_LENGTH} Zeichen.`]);

    qdrant.collections.set("its-me-knowledge", { size: 32, points: new Map([["p", { id: "p", vector: new Array(32).fill(0.1), payload: {} }]]) });
    const unknown = recorder();
    expect(await runRag(["query", "Frage"], env(dir), unknown)).toBe(RAG_EXIT.ok);
    expect(unknown.lines[1]).toMatch(/^1\. Ähnlichkeit -?\d\.\d{3}: Punkt p, Typ unbekannt, Quelle unbekannt$/);

    const failing = recorder();
    expect(await runRag(["query", "Frage"], env(dir, { QDRANT_API_KEY: "falsch" }), failing)).toBe(RAG_EXIT.service);
    expect(failing.lines[0]).toStartWith("RAG-Import: Suche fehlgeschlagen (nicht-autorisiert).");

    embedding.stop();
    const down = recorder();
    expect(await runRag(["query", "Frage"], env(dir), down)).toBe(RAG_EXIT.service);
    expect(down.lines[0]).toStartWith("RAG-Import: Embedding-Modell nicht verfügbar (nicht-erreichbar).");
  });
});

describe("Startpunkt server/rag.ts", () => {
  test("liest Befehl und Serverkonfiguration aus dem Prozess und setzt den Exit-Code", async () => {
    const { env } = setup();
    const dir = dataDir();
    const originalArgv = process.argv;
    const originalEnv = { ...process.env };
    const log = spyOn(console, "log").mockImplementation(() => {});
    try {
      process.argv = [process.execPath, "server/rag.ts", "preview"];
      Object.assign(process.env, env(dir));
      await import("./rag");
      expect(process.exitCode).toBe(RAG_EXIT.ok);
      expect(String(log.mock.calls[0]?.[0])).toStartWith("RAG-Import: Vorschau ohne Schreibzugriff.");
    } finally {
      log.mockRestore();
      process.argv = originalArgv;
      for (const key of Object.keys(env(dir))) {
        if (originalEnv[key] === undefined) delete process.env[key];
        else process.env[key] = originalEnv[key];
      }
      process.exitCode = 0;
    }
  });
});
