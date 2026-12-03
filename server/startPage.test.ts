import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Cv, Profile } from "./cv";
import { CV_TEMPLATE_PATH, type CvLoad, type CvSource } from "./cvFile";
import { describeStartPageName, EXAMPLE_DISPLAY_NAME, loadStartPageName, startPageName } from "./startPage";

// Fictional records. Values marked "GEHEIM" must never appear in the public value.
const PROFILE: Profile = {
  id: "profil",
  line: 1,
  name: "Kim Muster GEHEIM-NAME",
  displayName: "Kim Muster",
  publish: { displayName: true, chat: true },
  title: "GEHEIM-TITEL",
  location: "GEHEIM-ORT",
  summary: "GEHEIM-TEXT",
};
const DIR = mkdtempSync(join(tmpdir(), "its-me-startname-"));

function loaded(profile: Partial<Profile>, source: CvSource = { kind: "local" }): Extract<CvLoad, { ok: true }> {
  const cv: Cv = {
    profile: { ...PROFILE, ...profile },
    stations: [{ id: "s", line: 2, publish: { chat: true }, title: "GEHEIM", organization: "GEHEIM", location: null, from: "2020-01", to: null, description: "GEHEIM" }],
    skills: [{ id: "k", line: 3, publish: { chat: true }, name: "GEHEIM", category: null }],
    projects: [],
    faq: [{ id: "f", line: 4, publish: { chat: true }, question: "GEHEIM", answer: "GEHEIM" }],
  };
  return { ok: true, cv, source };
}

function cvFile(name: string, profile: object): string {
  const path = join(DIR, name);
  writeFileSync(path, JSON.stringify({ type: "profile", id: "profil", title: "GEHEIM-TITEL", summary: "GEHEIM-TEXT", ...profile }) + "\n");
  return path;
}

afterAll(() => rmSync(DIR, { recursive: true, force: true }));

describe("Name für den Titel der Startseite", () => {
  test("aus einer eigenen Datei nur den ausdrücklich freigegebenen Anzeigenamen", () => {
    const name = startPageName(loaded({}));
    expect(name).toEqual({ kind: "approved", displayName: "Kim Muster" });
    expect(JSON.stringify(name)).not.toContain("GEHEIM");
  });

  test("ein lokal geänderter, freigegebener Name erscheint geändert", () => {
    expect(startPageName(loaded({ displayName: "Robin Probe" }))).toEqual({ kind: "approved", displayName: "Robin Probe" });
  });

  test("eine eigene Datei ohne Freigabe oder ohne Anzeigenamen ergibt den neutralen Titel, nie den Beispielnamen", () => {
    for (const profile of [{ publish: { displayName: false, chat: true } }, { displayName: null }, { displayName: null, publish: { displayName: false, chat: true } }]) {
      const name = startPageName(loaded(profile));
      expect(name).toEqual({ kind: "neutral" });
      expect(JSON.stringify(name)).not.toContain(EXAMPLE_DISPLAY_NAME);
    }
  });

  test("mit der Vorlage erscheint immer der gekennzeichnete Beispielname, auch wenn sie einen Namen freigäbe", () => {
    for (const reason of ["nicht-gesetzt", "datei-fehlt"] as const) {
      expect(startPageName(loaded({}, { kind: "template", reason }))).toEqual({ kind: "example", displayName: EXAMPLE_DISPLAY_NAME });
    }
  });

  test("der Beispielname ist der Name aus der Vorlage", () => {
    const profile = JSON.parse(readFileSync(CV_TEMPLATE_PATH, "utf8").split("\n")[0]) as { displayName: string };
    expect(EXAMPLE_DISPLAY_NAME).toBe("Max Beispiel");
    expect(profile.displayName).toBe(EXAMPLE_DISPLAY_NAME);
  });

  test("die Meldung nennt den Fall und höchstens den freigegebenen Namen", () => {
    expect(describeStartPageName({ kind: "approved", displayName: "Kim Muster" })).toBe("freigegebener Anzeigename „Kim Muster“");
    expect(describeStartPageName({ kind: "example", displayName: EXAMPLE_DISPLAY_NAME })).toBe("Beispielname „Max Beispiel“");
    expect(describeStartPageName({ kind: "neutral" })).toBe("neutraler Titel ohne Namen, weil kein Anzeigename zur Veröffentlichung freigegeben ist");
  });
});

describe("Name für das ausgelieferte HTML", () => {
  test("ohne CV_FILE gilt der Beispielname, ohne die Vorlage zu lesen", async () => {
    const missingTemplate = join(DIR, "keine-vorlage.jsonl");
    for (const env of [{}, { CV_FILE: "" }, { CV_FILE: "  " }]) {
      expect(await loadStartPageName(env, missingTemplate)).toEqual({ ok: true, name: { kind: "example", displayName: EXAMPLE_DISPLAY_NAME } });
    }
  });

  test("fehlt die Datei aus CV_FILE, gilt wie beim Start des Backends die Vorlage", async () => {
    expect(await loadStartPageName({ CV_FILE: join(DIR, "fehlt.jsonl") })).toEqual({ ok: true, name: { kind: "example", displayName: EXAMPLE_DISPLAY_NAME } });
  });

  test("eine eigene Datei liefert den freigegebenen Namen oder den neutralen Titel", async () => {
    const approved = cvFile("frei.jsonl", { name: "Kim Muster GEHEIM-NAME", displayName: "Anna Muster", publish: { displayName: true } });
    const unapproved = cvFile("ohne.jsonl", { name: "Kim Muster GEHEIM-NAME", displayName: "Anna Muster" });
    expect(await loadStartPageName({ CV_FILE: approved })).toEqual({ ok: true, name: { kind: "approved", displayName: "Anna Muster" } });
    expect(await loadStartPageName({ CV_FILE: unapproved })).toEqual({ ok: true, name: { kind: "neutral" } });
  });

  test("eine ungültige eigene Datei liefert keinen Namen, sondern die Fehler ohne Werte aus der Datei", async () => {
    const invalid = cvFile("kaputt.jsonl", { name: "Kim Muster GEHEIM-NAME", displayName: "GEHEIM-ANZEIGE", year: 1 });
    const result = await loadStartPageName({ CV_FILE: invalid });
    expect(result).toEqual({ ok: false, message: "Lebenslaufdaten ungültig. Die Datei aus CV_FILE wurde nicht übernommen, 1 Fehler:\n- Zeile 1, Feld „year“: ist kein bekanntes Feld für den Typ „profile“." });
    expect(JSON.stringify(result)).not.toContain("GEHEIM");
  });

  test("ohne Argument liest die Funktion CV_FILE aus der Serverkonfiguration des Prozesses", async () => {
    const before = process.env.CV_FILE;
    process.env.CV_FILE = cvFile("prozess.jsonl", { name: "Kim Muster", displayName: "Robin Probe", publish: { displayName: true } });
    try {
      expect(await loadStartPageName()).toEqual({ ok: true, name: { kind: "approved", displayName: "Robin Probe" } });
    } finally {
      if (before === undefined) delete process.env.CV_FILE;
      else process.env.CV_FILE = before;
    }
  });
});
