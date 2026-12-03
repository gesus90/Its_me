import { afterAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CV_TEMPLATE_PATH, MAX_CV_BYTES, loadCv } from "./cvFile";
import { PROFILE_WITHOUT_EXTRAS, profilePublish } from "./cvFixtures.test";

// Fictional files in a dedicated temporary directory outside the working tree.
const DIR = mkdtempSync(join(tmpdir(), "its-me-cv-"));
const PROFILE = { type: "profile", id: "profil", name: "Kim Muster", displayName: "Kim Muster", publish: { displayName: true }, title: "Testprofil", summary: "Fiktiv" };

function file(name: string, content: string | Uint8Array): string {
  const path = join(DIR, name);
  writeFileSync(path, content);
  return path;
}

afterAll(() => rmSync(DIR, { recursive: true, force: true }));

describe("Laden der Lebenslaufdaten", () => {
  test("ohne CV_FILE gilt die fiktive Vorlage", async () => {
    for (const env of [{}, { CV_FILE: "" }, { CV_FILE: "   " }]) {
      const result = await loadCv(env);
      expect(result).toMatchObject({ ok: true, source: { kind: "template", reason: "nicht-gesetzt" }, cv: { profile: { displayName: "Max Beispiel" } } });
    }
  });

  test("fehlt die Datei aus CV_FILE, gilt die fiktive Vorlage", async () => {
    for (const path of [join(DIR, "fehlt.jsonl"), join(DIR, "fehlt", "cv.jsonl")]) {
      expect(await loadCv({ CV_FILE: path })).toMatchObject({ ok: true, source: { kind: "template", reason: "datei-fehlt" } });
    }
  });

  test("liest eine gültige eigene Datei, auch mit Leerzeichen um den Pfad", async () => {
    const path = file("gueltig.jsonl", JSON.stringify(PROFILE) + "\n");
    expect(await loadCv({ CV_FILE: ` ${path} ` })).toEqual({
      ok: true,
      source: { kind: "local" },
      cv: {
        profile: { id: "profil", line: 1, name: "Kim Muster", displayName: "Kim Muster", publish: profilePublish({ displayName: true }), title: "Testprofil", location: null, summary: "Fiktiv", ...PROFILE_WITHOUT_EXTRAS },
        stations: [],
        skills: [],
        projects: [],
        faq: [],
      },
    });
  });

  test("eine ungültige eigene Datei ergibt Fehler ohne Bestand und ohne Rückfall auf die Vorlage", async () => {
    const path = file("ungueltig.jsonl", `${JSON.stringify(PROFILE)}\n{"type":"faq","id":"f","question":"GEHEIM?"}\n`);
    const result = await loadCv({ CV_FILE: path });
    expect(result).toEqual({ ok: false, file: "local", total: 1, problems: [{ line: 2, field: "answer", message: "fehlt." }] });
    expect(JSON.stringify(result)).not.toContain("GEHEIM");
  });

  test("nicht lesbare Pfade sind Fehler, die weder Pfad noch Inhalt nennen", async () => {
    const directory = join(DIR, "verzeichnis.jsonl");
    mkdirSync(directory);
    const parentIsFile = join(file("datei", "GEHEIM"), "cv.jsonl");
    const tooLarge = file("gross.jsonl", new Uint8Array(MAX_CV_BYTES + 1).fill(0x20));
    const cases: [string, string][] = [
      [directory, "Die Datei aus CV_FILE ist keine Datei."],
      [parentIsFile, "Die Datei aus CV_FILE ist nicht lesbar (ENOTDIR)."],
      [tooLarge, "Die Datei aus CV_FILE ist größer als 1 MiB."],
    ];
    for (const [path, message] of cases) {
      const result = await loadCv({ CV_FILE: path });
      expect(result).toEqual({ ok: false, file: "local", total: 1, problems: [{ line: null, field: null, message }] });
      expect(JSON.stringify(result)).not.toContain(DIR);
    }
  });

  test("eine Datei mit genau 1 MiB wird noch gelesen", async () => {
    const content = JSON.stringify(PROFILE) + "\n";
    const path = file("grenze.jsonl", content + " ".repeat(MAX_CV_BYTES - content.length));
    expect(await loadCv({ CV_FILE: path })).toMatchObject({ ok: true, source: { kind: "local" } });
  });

  test("eine fehlende oder ungültige Vorlage ist ein Fehler der Vorlage", async () => {
    expect(await loadCv({}, join(DIR, "keine-vorlage.jsonl"))).toEqual({
      ok: false,
      file: "template",
      total: 1,
      problems: [{ line: null, field: null, message: "Die mitgelieferte Vorlage ist nicht lesbar (ENOENT)." }],
    });
    const broken = file("kaputte-vorlage.jsonl", "kein json\n");
    expect(await loadCv({ CV_FILE: join(DIR, "fehlt.jsonl") }, broken)).toMatchObject({ ok: false, file: "template", total: 1, problems: [{ line: 1, field: null }] });
  });

  test("die Vorlage liegt unter server/examples und gehört zum Backend-Code", () => {
    expect(CV_TEMPLATE_PATH.endsWith(join("server", "examples", "cv.example.jsonl"))).toBe(true);
  });
});
