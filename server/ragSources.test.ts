import { afterAll, describe, expect, test } from "bun:test";
import { chmodSync, cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CV_TEMPLATE_PATH, MAX_CV_BYTES } from "./cvFile";
import { sourceIdFor } from "./ragEntries";
import { formatSourceProblem, readSources } from "./ragSources";

// Reading the data directory with fictional files in temporary directories outside the working tree.
const ROOT = mkdtempSync(join(tmpdir(), "its-me-rag-sources-"));
const PROFILE = JSON.stringify({ type: "profile", id: "profil", name: "GEHEIM", title: "Titel", summary: "Text", publish: { chat: true } });
let counter = 0;

function directory(files: Record<string, string>): string {
  const dir = join(ROOT, `d${(counter += 1)}`);
  mkdirSync(dir);
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(join(dir, name, ".."), { recursive: true });
    writeFileSync(join(dir, name), content);
  }
  return dir;
}

afterAll(() => rmSync(ROOT, { recursive: true, force: true }));

describe("Quelldateien im Datenordner", () => {
  test("liest alle JSONL-Dateien auch in Unterordnern und überspringt andere, versteckte Dateien und Links", async () => {
    const dir = directory({ "b.jsonl": PROFILE, "unter/a.jsonl": PROFILE, "notiz.txt": "x", ".versteckt.jsonl": "x", ".git/x.jsonl": "x", "unter/.swap": "x" });
    symlinkSync(join(dir, "b.jsonl"), join(dir, "link.jsonl"));
    const result = await readSources(dir, "modell");
    expect(result.ok && result.sources.map((source) => [source.file, source.sourceId, source.records, source.entries.length])).toEqual([
      ["b.jsonl", sourceIdFor("b.jsonl"), 1, 1],
      ["unter/a.jsonl", sourceIdFor("unter/a.jsonl"), 1, 1],
    ]);
    expect(result.ok && result.skipped).toBe(5);
    expect(result.ok && result.sources[0].sha256).toMatch(/^[0-9a-f]{64}$/);
  });

  test("ein leerer Ordner ergibt keine Quellen; die fiktive Vorlage wird nie automatisch gelesen", async () => {
    expect(await readSources(directory({}), "modell")).toEqual({ ok: true, sources: [], skipped: 0 });
    // Even a copy of the template adds no entries: it approves nothing for the chat.
    const dir = directory({});
    cpSync(CV_TEMPLATE_PATH, join(dir, "vorlage.jsonl"));
    const copy = await readSources(dir, "modell");
    expect(copy.ok && copy.sources[0].records).toBe(10);
    expect(copy.ok && copy.sources[0].entries).toEqual([]);
  });

  test("ungültige Dateien ergeben keine Quellen, nur Fehler mit technischer ID, Zeile und Feld", async () => {
    const dir = directory({ "gut.jsonl": PROFILE, "kaputt.jsonl": `${PROFILE}\n{"type":"faq","id":"faq-geheim","publish":{"chat":true},"x":"GEHEIM"}\n`, "zu-gross.jsonl": "x".repeat(MAX_CV_BYTES + 1) });
    const result = await readSources(dir, "modell");
    expect(result).toEqual({
      ok: false,
      missingDirectory: false,
      total: 4,
      problems: [
        { sourceId: sourceIdFor("kaputt.jsonl"), problem: { line: 2, field: "x", message: "ist kein bekanntes Feld für den Typ „faq“." } },
        { sourceId: sourceIdFor("kaputt.jsonl"), problem: { line: 2, field: "question", message: "fehlt." } },
        { sourceId: sourceIdFor("kaputt.jsonl"), problem: { line: 2, field: "answer", message: "fehlt." } },
        { sourceId: sourceIdFor("zu-gross.jsonl"), problem: { line: null, field: null, message: "ist größer als 1 MiB." } },
      ],
    });
    expect(JSON.stringify(result)).not.toContain("GEHEIM");
    if (!result.ok) {
      expect(result.problems.map(formatSourceProblem)).toEqual([
        `Quelle ${sourceIdFor("kaputt.jsonl")}, Zeile 2, Feld „x“: ist kein bekanntes Feld für den Typ „faq“.`,
        `Quelle ${sourceIdFor("kaputt.jsonl")}, Zeile 2, Feld „question“: fehlt.`,
        `Quelle ${sourceIdFor("kaputt.jsonl")}, Zeile 2, Feld „answer“: fehlt.`,
        `Quelle ${sourceIdFor("zu-gross.jsonl")}: ist größer als 1 MiB.`,
      ]);
    }
  });

  test("ein fehlender Datenordner, eine Datei an seiner Stelle und unlesbare Ordner und Dateien werden gemeldet", async () => {
    const missing = await readSources(join(ROOT, "fehlt"), "modell");
    expect(missing).toEqual({ ok: false, missingDirectory: true, total: 1, problems: [{ sourceId: null, problem: { line: null, field: null, message: "Der Datenordner aus RAG_DATA_DIR fehlt. Ihn mit „init“ anlegen." } }] });
    expect(missing.ok ? "" : formatSourceProblem(missing.problems[0])).toBe("Der Datenordner aus RAG_DATA_DIR fehlt. Ihn mit „init“ anlegen.");
    writeFileSync(join(ROOT, "datei"), "x");
    expect(await readSources(join(ROOT, "datei"), "modell")).toMatchObject({ ok: false, missingDirectory: false, problems: [{ problem: { message: "RAG_DATA_DIR ist kein Ordner." } }] });
  });

  // As root (for example in the backend container) permission bits do not apply, so these cases run only for other users.
  test.skipIf(process.getuid?.() === 0)("meldet nicht lesbare Ordner und Dateien mit dem Fehlercode", async () => {
    const parent = directory({});
    const locked = join(parent, "gesperrt");
    mkdirSync(locked);
    const unreadable = directory({});
    const dir = directory({ "gesperrt.jsonl": PROFILE });
    try {
      chmodSync(parent, 0o000);
      expect(await readSources(locked, "modell")).toMatchObject({ ok: false, missingDirectory: false, problems: [{ problem: { message: "Der Datenordner aus RAG_DATA_DIR ist nicht lesbar (EACCES)." } }] });
      chmodSync(unreadable, 0o300);
      expect(await readSources(unreadable, "modell")).toMatchObject({ ok: false, problems: [{ problem: { message: "Der Datenordner aus RAG_DATA_DIR ist nicht lesbar (EACCES)." } }] });
      chmodSync(join(dir, "gesperrt.jsonl"), 0o000);
      expect(await readSources(dir, "modell")).toMatchObject({ ok: false, total: 1, problems: [{ sourceId: sourceIdFor("gesperrt.jsonl"), problem: { message: "ist nicht lesbar (EACCES)." } }] });
    } finally {
      chmodSync(parent, 0o700);
      chmodSync(unreadable, 0o700);
      chmodSync(join(dir, "gesperrt.jsonl"), 0o600);
    }
  });
});
