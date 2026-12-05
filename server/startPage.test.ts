import { afterAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Cv, Profile } from "./cv";
import { CV_TEMPLATE_PATH, type CvLoad, type CvSource } from "./cvFile";
import { PROFILE_WITHOUT_EXTRAS, SKILL_WITHOUT_EXTRAS, profilePublish, recordPublish } from "./cvFixtures.test";
import { encodePng } from "./png";
import { describeChatMode, describeStartPageName, EXAMPLE_DISPLAY_NAME, loadStartPage, readChatMode, startPageName, startPageProfile } from "./startPage";
import { VARIANTS_DIR } from "./timelineCommands";
import { MANIFEST_FILE } from "./timelineManifest";
import { renderPlaceholder } from "./timelinePlaceholder";

// Fictional records. Values marked "GEHEIM" must never appear in the public value.
const PROFILE: Profile = {
  id: "profil",
  line: 1,
  name: "Kim Muster GEHEIM-NAME",
  displayName: "Kim Muster",
  publish: profilePublish({ displayName: true, chat: true }),
  title: "GEHEIM-TITEL",
  location: "GEHEIM-ORT",
  summary: "GEHEIM-TEXT",
  ...PROFILE_WITHOUT_EXTRAS,
};
const DIR = mkdtempSync(join(tmpdir(), "its-me-startname-"));

function loaded(profile: Partial<Profile>, source: CvSource = { kind: "local" }): Extract<CvLoad, { ok: true }> {
  const cv: Cv = {
    profile: { ...PROFILE, ...profile },
    stations: [{ id: "s", line: 2, publish: recordPublish(true), kind: null, title: "GEHEIM", organization: "GEHEIM", location: null, from: "2020-01", to: null, description: "GEHEIM" }],
    skills: [{ id: "k", line: 3, publish: recordPublish(true), name: "GEHEIM", category: null, ...SKILL_WITHOUT_EXTRAS }],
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
    for (const profile of [{ publish: profilePublish({ chat: true }) }, { displayName: null }, { displayName: null, publish: profilePublish({ chat: true }) }]) {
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

describe("Name und Profil für das ausgelieferte HTML", () => {
  test("ohne CV_FILE gelten Beispielname und Beispielprofil, ohne die Vorlage zu lesen", async () => {
    const missingTemplate = join(DIR, "keine-vorlage.jsonl");
    for (const env of [{}, { CV_FILE: "" }, { CV_FILE: "  " }]) {
      expect(await loadStartPage(env, missingTemplate)).toEqual({ ok: true, name: { kind: "example", displayName: EXAMPLE_DISPLAY_NAME }, profile: null, images: [], outsideImages: 0, chat: "demo" });
    }
  });

  test("fehlt die Datei aus CV_FILE, gilt wie beim Start des Backends die Vorlage mit dem Beispielprofil der Seite", async () => {
    expect(await loadStartPage({ CV_FILE: join(DIR, "fehlt.jsonl"), TIMELINE_DIR: join(DIR, "nie-gelesen") })).toEqual({
      ok: true,
      name: { kind: "example", displayName: EXAMPLE_DISPLAY_NAME },
      profile: null,
      images: [],
      outsideImages: 0,
      chat: "demo",
    });
  });

  test("eine eigene Datei liefert den freigegebenen Namen oder den neutralen Titel und nur ihre freigegebenen Profilfelder", async () => {
    const approved = cvFile("frei.jsonl", { name: "Kim Muster GEHEIM-NAME", displayName: "Anna Muster", targetRole: "Projektleitung", publish: { displayName: true, targetRole: true } });
    const unapproved = cvFile("ohne.jsonl", { name: "Kim Muster GEHEIM-NAME", displayName: "Anna Muster", targetRole: "GEHEIM-ROLLE" });
    expect(await loadStartPage({ CV_FILE: approved })).toEqual({
      ok: true,
      name: { kind: "approved", displayName: "Anna Muster" },
      profile: { role: "Projektleitung", facts: { role: "Projektleitung" }, strengths: [], samples: [], stations: [] },
      images: [],
      outsideImages: 0,
      chat: "demo",
    });
    const neutral = await loadStartPage({ CV_FILE: unapproved });
    expect(neutral).toEqual({ ok: true, name: { kind: "neutral" }, profile: { facts: {}, strengths: [], samples: [], stations: [] }, images: [], outsideImages: 0, chat: "demo" });
    expect(JSON.stringify(neutral)).not.toContain("GEHEIM");
  });

  test("das Profil der Startseite: aus der Vorlage keines, aus einer eigenen Datei nur Freigegebenes", () => {
    for (const reason of ["nicht-gesetzt", "datei-fehlt"] as const) expect(startPageProfile(loaded({}, { kind: "template", reason }))).toBeNull();
    const own = startPageProfile(loaded({}));
    expect(own).toEqual({ facts: {}, strengths: [], samples: [], stations: [] });
  });

  test("mit TIMELINE_DIR kommen die freigegebenen Bilder der Stationen auf der Reise mit; ein verändertes Bild stoppt den Build", async () => {
    const image = encodePng(renderPlaceholder("book", 1));
    const timeline = join(DIR, "zeitleiste");
    mkdirSync(join(timeline, VARIANTS_DIR), { recursive: true });
    writeFileSync(join(timeline, VARIANTS_DIR, "v-0123456789ab.png"), image);
    const approved = { id: "v-0123456789ab", station: "studium", kind: "study", pose: "book", run: "0123456789abcdef", provider: "placeholder", model: "m", prompt: "p", settings: { size: "1800x1200", background: "transparent", format: "png", variant: 1, variants: 1 }, references: [], problems: [], status: "approved", createdAt: "2026-12-04T10:00:00.000Z" };
    const write = (sha256: string) => writeFileSync(join(timeline, MANIFEST_FILE), JSON.stringify({ version: 1, runs: [], variants: [{ ...approved, sha256 }, { ...approved, id: "v-ba9876543210", station: "intern", sha256 }] }));
    write(new Bun.CryptoHasher("sha256").update(image).digest("hex"));
    const path = join(DIR, "reise.jsonl");
    writeFileSync(
      path,
      [
        { type: "profile", id: "profil", name: "Kim Muster GEHEIM-NAME", title: "GEHEIM-TITEL", summary: "GEHEIM-TEXT" },
        { type: "station", id: "studium", kind: "study", title: "Studium", organization: "Hochschule", from: "2013-10", to: "2018-03", description: "Fiktiv.", publish: { profile: true } },
        { type: "station", id: "intern", kind: "job", title: "GEHEIM", organization: "GEHEIM", from: "2018-04", description: "GEHEIM" },
      ]
        .map((line) => JSON.stringify(line))
        .join("\n"),
    );
    const result = await loadStartPage({ CV_FILE: path, TIMELINE_DIR: timeline });
    expect(result).toMatchObject({ ok: true, name: { kind: "neutral" }, images: [{ station: "station-1", variant: "v-0123456789ab", bytes: image }], outsideImages: 1 });
    expect(result.ok && result.profile?.stations.map((station) => station.id)).toEqual(["station-1"]);
    write("0".repeat(64));
    expect(await loadStartPage({ CV_FILE: path, TIMELINE_DIR: timeline })).toEqual({ ok: false, message: "Bilder der Reise: Das freigegebene Bild v-0123456789ab weicht von der Prüfsumme im Manifest ab." });
    // The template never gets images, even with TIMELINE_DIR.
    expect(await loadStartPage({ CV_FILE: join(DIR, "fehlt.jsonl"), TIMELINE_DIR: timeline })).toMatchObject({ ok: true, profile: null, images: [] });
  });

  test("eine ungültige eigene Datei liefert keinen Namen, sondern die Fehler ohne Werte aus der Datei", async () => {
    const invalid = cvFile("kaputt.jsonl", { name: "Kim Muster GEHEIM-NAME", displayName: "GEHEIM-ANZEIGE", year: 1 });
    const result = await loadStartPage({ CV_FILE: invalid });
    expect(result).toEqual({ ok: false, message: "Lebenslaufdaten ungültig. Die Datei aus CV_FILE wurde nicht übernommen, 1 Fehler:\n- Zeile 1, Feld „year“: ist kein bekanntes Feld für den Typ „profile“." });
    expect(JSON.stringify(result)).not.toContain("GEHEIM");
  });

  test("CHAT_MODE wählt Demo-Antworten oder die Chat-API; ein anderer Wert hält den Build an", async () => {
    for (const [value, chat] of [[undefined, "demo"], ["", "demo"], ["demo", "demo"], [" api ", "api"]] as const) {
      expect(readChatMode({ CHAT_MODE: value })).toBe(chat);
      expect(await loadStartPage({ CHAT_MODE: value })).toMatchObject({ ok: true, chat });
    }
    expect(readChatMode({ CHAT_MODE: "fastapi" })).toBeNull();
    expect(await loadStartPage({ CHAT_MODE: "fastapi", CV_FILE: join(DIR, "nie-gelesen.jsonl") })).toEqual({ ok: false, message: "CHAT_MODE muss demo oder api sein." });
    expect(describeChatMode("api")).toBe("Antworten über die Chat-API unter /api/chat derselben Website");
    expect(describeChatMode("demo")).toBe("Demo-Antworten im Browser, ohne Anfrage");
  });

  test("ohne Argument liest die Funktion CV_FILE aus der Serverkonfiguration des Prozesses", async () => {
    const before = { CV_FILE: process.env.CV_FILE, TIMELINE_DIR: process.env.TIMELINE_DIR, CHAT_MODE: process.env.CHAT_MODE };
    process.env.CV_FILE = cvFile("prozess.jsonl", { name: "Kim Muster", displayName: "Robin Probe", publish: { displayName: true } });
    delete process.env.TIMELINE_DIR;
    process.env.CHAT_MODE = "api";
    try {
      expect(await loadStartPage()).toEqual({ ok: true, name: { kind: "approved", displayName: "Robin Probe" }, profile: { facts: {}, strengths: [], samples: [], stations: [] }, images: [], outsideImages: 0, chat: "api" });
    } finally {
      for (const [key, value] of Object.entries(before)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });
});
