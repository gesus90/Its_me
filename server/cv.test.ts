import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { MAX_PROBLEMS, MAX_URL_LENGTH, PROFILE_FIELDS, RECORD_TYPES, STATION_KINDS, formatProblem, parseCv, type CvResult, type Problem } from "./cv";
import { CV_TEMPLATE_PATH } from "./cvFile";
import { PROFILE_WITHOUT_EXTRAS, PROJECT_WITHOUT_EXTRAS, SKILL_WITHOUT_EXTRAS, profilePublish, recordPublish } from "./cvFixtures.test";

// All values are fictional. Values marked "GEHEIM" stand for content that must not appear in any message.
type Line = Record<string, unknown>;

const PROFILE: Line = {
  type: "profile",
  id: "profil",
  name: "Kim Muster GEHEIM-NAME",
  displayName: "Kim Muster",
  publish: { displayName: true },
  title: "Testprofil GEHEIM-TITEL",
  location: "Teststadt GEHEIM-ORT",
  summary: "Fiktive Zusammenfassung GEHEIM-TEXT",
};
const STATION: Line = { type: "station", id: "station-a", title: "Rolle", organization: "Test AG GEHEIM-FIRMA", from: "2020-01", to: "2021-12", description: "Beschreibung" };
const SKILL: Line = { type: "skill", id: "skill-a", name: "Fähigkeit A", category: "Kategorie" };
const PROJECT: Line = { type: "project", id: "projekt-a", title: "Projekt", summary: "Zusammenfassung", role: "Rolle", year: 2024, skills: ["skill-a"] };
const FAQ: Line = { type: "faq", id: "faq-a", question: "Frage?", answer: "Antwort GEHEIM-ANTWORT" };

function jsonl(...lines: (Line | string)[]): Uint8Array {
  return new TextEncoder().encode(lines.map((line) => (typeof line === "string" ? line : JSON.stringify(line))).join("\n") + "\n");
}

function problems(result: CvResult): Problem[] {
  if (result.ok) throw new Error("Die Datei wurde unerwartet angenommen.");
  return result.problems;
}

function messages(result: CvResult): string[] {
  return problems(result).map(formatProblem);
}

describe("Gültige Lebenslaufdaten", () => {
  test("liest alle Typen mit Pflicht- und optionalen Feldern", () => {
    const result = parseCv(jsonl(PROFILE, STATION, SKILL, PROJECT, FAQ));
    expect(result).toEqual({
      ok: true,
      cv: {
        profile: {
          id: "profil",
          line: 1,
          name: "Kim Muster GEHEIM-NAME",
          displayName: "Kim Muster",
          publish: profilePublish({ displayName: true }),
          title: "Testprofil GEHEIM-TITEL",
          location: "Teststadt GEHEIM-ORT",
          summary: "Fiktive Zusammenfassung GEHEIM-TEXT",
          ...PROFILE_WITHOUT_EXTRAS,
        },
        stations: [{ id: "station-a", line: 2, publish: recordPublish(false), kind: null, title: "Rolle", organization: "Test AG GEHEIM-FIRMA", location: null, from: "2020-01", to: "2021-12", description: "Beschreibung" }],
        skills: [{ id: "skill-a", line: 3, publish: recordPublish(false), name: "Fähigkeit A", category: "Kategorie", ...SKILL_WITHOUT_EXTRAS }],
        projects: [{ id: "projekt-a", line: 4, publish: recordPublish(false), title: "Projekt", summary: "Zusammenfassung", role: "Rolle", year: 2024, skills: ["skill-a"], ...PROJECT_WITHOUT_EXTRAS }],
        faq: [{ id: "faq-a", line: 5, publish: { chat: false }, question: "Frage?", answer: "Antwort GEHEIM-ANTWORT" }],
      },
    });
  });

  test("optionale Felder dürfen fehlen, Texte werden an den Rändern gekürzt", () => {
    const profile = { type: "profile", id: "p", name: "  Kim  ", title: "Titel", summary: "Text" };
    const result = parseCv(jsonl(profile, { type: "station", id: "s", title: "Rolle", organization: "Org", location: "Ort", from: "2023-05", description: "Text" }, { type: "skill", id: "k", name: "Name" }, { type: "project", id: "x", title: "T", summary: "S" }));
    expect(result.ok && result.cv.profile).toEqual({ id: "p", line: 1, name: "Kim", displayName: null, publish: profilePublish(), title: "Titel", location: null, summary: "Text", ...PROFILE_WITHOUT_EXTRAS });
    expect(result.ok && result.cv.stations[0]).toMatchObject({ location: "Ort", to: null, kind: null });
    expect(result.ok && result.cv.skills[0].category).toBeNull();
    expect(result.ok && result.cv.projects[0]).toMatchObject({ role: null, year: null, skills: [] });
    expect(result.ok && result.cv.faq).toEqual([]);
  });

  test("ein Anzeigename mit genau 80 Zeichen ist erlaubt", () => {
    const result = parseCv(jsonl({ ...PROFILE, displayName: ` ${"ä".repeat(80)} ` }));
    expect(result.ok && result.cv.profile.displayName).toBe("ä".repeat(80));
  });

  test("nur publish.displayName: true gibt den Anzeigenamen frei", () => {
    for (const [publish, released] of [[undefined, false], [{}, false], [{ displayName: false }, false], [{ displayName: true }, true]] as const) {
      const result = parseCv(jsonl({ ...PROFILE, publish }));
      expect({ publish, released: result.ok && result.cv.profile.publish.displayName }).toEqual({ publish, released });
    }
  });

  test("nur publish.chat: true gibt einen Datensatz jedes Typs für den öffentlichen Chat frei", () => {
    for (const [publish, approved] of [[undefined, false], [{}, false], [{ chat: false }, false], [{ chat: true }, true]] as const) {
      const result = parseCv(jsonl({ ...PROFILE, publish: { displayName: false, ...publish } }, { ...STATION, publish }, { ...SKILL, publish }, { ...PROJECT, publish }, { ...FAQ, publish }));
      if (!result.ok) throw new Error(result.problems.map(formatProblem).join("\n"));
      const { profile, stations, skills, projects, faq } = result.cv;
      expect([profile, stations[0], skills[0], projects[0], faq[0]].map((record) => record.publish.chat)).toEqual(Array(5).fill(approved));
      // The chat approval does not approve the display name for the start page.
      expect(profile.publish.displayName).toBe(false);
    }
  });

  test("liest Zielrolle, Profilfelder, Stärken, Arbeitsproben und Belege mit ihren eigenen Freigaben", () => {
    const result = parseCv(
      jsonl(
        {
          ...PROFILE,
          targetRole: " Projektleitung ",
          availability: "ab sofort",
          workMode: "Hybrid",
          languages: "Deutsch, Englisch",
          strengths: ["skill-a"],
          workSamples: ["projekt-a"],
          publish: { displayName: true, targetRole: true, summary: true, languages: false },
        },
        { ...STATION, publish: { profile: true } },
        { ...SKILL, summary: " Stärke mit Beleg ", evidence: ["projekt-a", "station-a"], publish: { profile: true, chat: false } },
        { ...PROJECT, contribution: "Beitrag", result: "Ergebnis", sourceUrl: "https://example.org/projekt-a?teil=1#kopf", publish: { profile: true, chat: true } },
      ),
    );
    if (!result.ok) throw new Error(result.problems.map(formatProblem).join("\n"));
    const { profile, stations, skills, projects } = result.cv;
    expect(profile).toMatchObject({ targetRole: "Projektleitung", availability: "ab sofort", workMode: "Hybrid", languages: "Deutsch, Englisch", strengths: ["skill-a"], workSamples: ["projekt-a"] });
    expect(profile.publish).toEqual({ displayName: true, chat: false, targetRole: true, location: false, summary: true, availability: false, workMode: false, languages: false });
    expect(stations[0].publish).toEqual({ chat: false, profile: true });
    expect(skills[0]).toMatchObject({ summary: "Stärke mit Beleg", evidence: ["projekt-a", "station-a"], publish: { chat: false, profile: true } });
    expect(projects[0]).toMatchObject({ contribution: "Beitrag", result: "Ergebnis", sourceUrl: "https://example.org/projekt-a?teil=1#kopf", publish: { chat: true, profile: true } });
  });

  test("nur publish.profile: true gibt Station, Fähigkeit und Projekt für das Profil frei, unabhängig von der Chat-Freigabe", () => {
    for (const [publish, approved] of [[undefined, false], [{}, false], [{ profile: false }, false], [{ chat: true }, false], [{ profile: true }, true]] as const) {
      const result = parseCv(jsonl(PROFILE, { ...STATION, publish }, { ...SKILL, publish }, { ...PROJECT, publish }));
      if (!result.ok) throw new Error(result.problems.map(formatProblem).join("\n"));
      const { stations, skills, projects } = result.cv;
      expect({ publish, approved: [stations[0], skills[0], projects[0]].map((record) => record.publish.profile) }).toEqual({ publish, approved: Array(3).fill(approved) });
    }
  });

  test("jedes Profilfeld braucht seine eigene Freigabe; sie gibt weder den Anzeigenamen noch den Chat frei", () => {
    for (const field of PROFILE_FIELDS) {
      const result = parseCv(jsonl({ ...PROFILE, publish: { [field]: true } }));
      if (!result.ok) throw new Error(result.problems.map(formatProblem).join("\n"));
      const { publish } = result.cv.profile;
      expect({ field, approved: PROFILE_FIELDS.filter((name) => publish[name]), displayName: publish.displayName, chat: publish.chat }).toEqual({ field, approved: [field], displayName: false, chat: false });
    }
  });

  test("ältere Dateien ohne die neuen Felder bleiben gültig, auch mit einer doppelt genannten Fähigkeit im Projekt", () => {
    const result = parseCv(jsonl(PROFILE, STATION, SKILL, { ...PROJECT, skills: ["skill-a", "skill-a"] }, FAQ));
    expect(result.ok && result.cv.profile).toMatchObject({ targetRole: null, strengths: [], workSamples: [] });
    expect(result.ok && result.cv.skills[0]).toMatchObject({ summary: null, evidence: [], publish: { chat: false, profile: false } });
    expect(result.ok && result.cv.projects[0]).toMatchObject({ contribution: null, result: null, sourceUrl: null });
  });

  test("jeder Datensatz kennt seine Zeile in der Datei, auch nach Leerzeilen", () => {
    const result = parseCv(new TextEncoder().encode([JSON.stringify(PROFILE), "", JSON.stringify(SKILL), JSON.stringify(FAQ)].join("\n")));
    expect(result.ok && [result.cv.profile.line, result.cv.skills[0].line, result.cv.faq[0].line]).toEqual([1, 3, 4]);
  });

  test("akzeptiert UTF-8 mit Byte-Order-Mark, Windows-Zeilenenden, Leerzeilen und fehlenden Zeilenumbruch am Ende", () => {
    const text = "﻿" + JSON.stringify(PROFILE) + "\r\n\r\n   \n" + JSON.stringify({ ...SKILL, name: "Überprüfung äöü ß" });
    const result = parseCv(new TextEncoder().encode(text));
    expect(result.ok && result.cv.skills[0].name).toBe("Überprüfung äöü ß");
  });

  test("die mitgelieferte Vorlage ist gültig und enthält jeden Typ", () => {
    const result = parseCv(readFileSync(CV_TEMPLATE_PATH));
    if (!result.ok) throw new Error(result.problems.map(formatProblem).join("\n"));
    expect(result.cv.profile.displayName).toBe("Max Beispiel");
    expect(result.cv.profile.publish.displayName).toBe(false);
    for (const list of [result.cv.stations, result.cv.skills, result.cv.projects, result.cv.faq]) expect(list.length).toBeGreaterThan(0);
    // The template approves nothing for the public chat, so even a copy in the data directory adds no entry by itself.
    const records = [result.cv.profile, ...result.cv.stations, ...result.cv.skills, ...result.cv.projects, ...result.cv.faq];
    expect(records.filter((record) => record.publish.chat)).toEqual([]);
    // It shows the whole relationship of the profile, but approves nothing for it either, so a copy publishes nothing.
    const { profile, skills, projects, stations } = result.cv;
    expect(PROFILE_FIELDS.filter((field) => profile[field] === null)).toEqual([]);
    expect(PROFILE_FIELDS.filter((field) => profile.publish[field])).toEqual([]);
    expect([...stations, ...skills, ...projects].filter((record) => record.publish.profile)).toEqual([]);
    expect(profile.strengths).toEqual(skills.map((skill) => skill.id));
    expect(profile.workSamples).toEqual(projects.map((project) => project.id));
    expect(skills.every((skill) => skill.summary !== null && skill.evidence.length > 0)).toBe(true);
    // One project demonstrates several strengths, and a station demonstrates one as well.
    expect(skills.filter((skill) => skill.evidence.includes(projects[0].id))).toHaveLength(2);
    expect(skills.some((skill) => skill.evidence.includes(stations[0].id))).toBe(true);
    expect(projects[0]).toMatchObject({ role: "Entwicklung", sourceUrl: "https://example.org/beispielprojekt-web" });
    expect(projects.every((project) => project.contribution !== null && project.result !== null)).toBe(true);
    // Every station names its kind, so a copy can show the journey and get AI images once the stations are approved.
    expect(stations.map((station) => station.kind)).toEqual(["job", "apprenticeship"]);
  });

  test("jede Art einer Station wird übernommen, ohne Art bleibt sie ohne", () => {
    for (const kind of STATION_KINDS) {
      const result = parseCv(jsonl(PROFILE, { ...STATION, kind }));
      expect(result.ok && result.cv.stations[0].kind).toBe(kind);
    }
    expect(STATION_KINDS).toEqual(["school", "study", "apprenticeship", "job"]);
  });
});

describe("Ungültige Lebenslaufdaten", () => {
  test("nennt Zeile und Feld ohne Dateninhalt und übernimmt keinen Teilbestand", () => {
    const result = parseCv(jsonl(PROFILE, { ...STATION, from: "Januar GEHEIM-MONAT" }, SKILL, { ...FAQ, answer: 42 }));
    expect(result).toEqual({
      ok: false,
      total: 2,
      problems: [
        { line: 2, field: "from", message: "muss ein Monat im Format JJJJ-MM sein." },
        { line: 4, field: "answer", message: "muss ein nicht leerer Text sein." },
      ],
    });
    expect(JSON.stringify(result)).not.toContain("GEHEIM");
    expect(result).not.toHaveProperty("cv");
  });

  test.each([
    ["kein JSON", '{"type": "skill", "id": "GEHEIM-ID", "name": ', "Zeile 2: ist kein gültiges JSON. Jede Zeile muss ein vollständiges JSON-Objekt sein."],
    ["eine Liste", '["GEHEIM-LISTE"]', "Zeile 2: muss ein JSON-Objekt sein, keine Liste und kein einzelner Wert."],
    ["ein einzelner Wert", '"GEHEIM-WERT"', "Zeile 2: muss ein JSON-Objekt sein, keine Liste und kein einzelner Wert."],
    ["null", "null", "Zeile 2: muss ein JSON-Objekt sein, keine Liste und kein einzelner Wert."],
    ["ohne Typ", { id: "x", name: "GEHEIM" }, "Zeile 2, Feld „type“: fehlt."],
    ["mit unbekanntem Typ", { type: "GEHEIM-TYP", id: "x" }, "Zeile 2, Feld „type“: muss einer dieser Typen sein: profile, station, skill, project, faq."],
    ["mit Typ als Zahl", { type: 3, id: "x" }, "Zeile 2, Feld „type“: muss einer dieser Typen sein: profile, station, skill, project, faq."],
    ["ohne Pflichtfeld", { type: "skill", id: "x" }, "Zeile 2, Feld „name“: fehlt."],
    ["mit leerem Text", { ...SKILL, name: "   " }, "Zeile 2, Feld „name“: muss ein nicht leerer Text sein."],
    ["mit Anzeigenamen als Zahl", { ...PROFILE, id: "zwei", displayName: 7 }, "Zeile 2, Feld „displayName“: muss ein nicht leerer, einzeiliger Text mit höchstens 80 Zeichen sein."],
    ["mit leerem Anzeigenamen", { ...PROFILE, id: "zwei", displayName: " " }, "Zeile 2, Feld „displayName“: muss ein nicht leerer, einzeiliger Text mit höchstens 80 Zeichen sein."],
    ["mit Zeilenumbruch im Anzeigenamen", { ...PROFILE, id: "zwei", displayName: "Kim\nBackend: GEHEIM" }, "Zeile 2, Feld „displayName“: muss ein nicht leerer, einzeiliger Text mit höchstens 80 Zeichen sein."],
    ["mit Zeilentrenner im Anzeigenamen", { ...PROFILE, id: "zwei", displayName: "Kim\u2028GEHEIM" }, "Zeile 2, Feld „displayName“: muss ein nicht leerer, einzeiliger Text mit höchstens 80 Zeichen sein."],
    ["mit zu langem Anzeigenamen", { ...PROFILE, id: "zwei", displayName: "GEHEIM".repeat(14) }, "Zeile 2, Feld „displayName“: muss ein nicht leerer, einzeiliger Text mit höchstens 80 Zeichen sein."],
    ["mit ungültiger ID", { ...SKILL, id: "GEHEIM ID" }, "Zeile 2, Feld „id“: muss eine ID aus Kleinbuchstaben, Ziffern und einzelnen Bindestrichen sein."],
    ["mit ID als Zahl", { ...SKILL, id: 7 }, "Zeile 2, Feld „id“: muss eine ID aus Kleinbuchstaben, Ziffern und einzelnen Bindestrichen sein."],
    ["mit Monat 13", { ...STATION, to: "2021-13" }, "Zeile 2, Feld „to“: muss ein Monat im Format JJJJ-MM sein."],
    ["mit Ende vor Beginn", { ...STATION, from: "2022-02", to: "2022-01" }, "Zeile 2, Feld „to“: liegt vor dem Monat in „from“."],
    ["mit unbekannter Art der Station", { ...STATION, kind: "GEHEIM-ART" }, "Zeile 2, Feld „kind“: muss eine dieser Arten sein: school, study, apprenticeship, job."],
    ["mit Art der Station als Zahl", { ...STATION, kind: 1 }, "Zeile 2, Feld „kind“: muss eine dieser Arten sein: school, study, apprenticeship, job."],
    ["mit Jahr als Text", { ...PROJECT, year: "2024" }, "Zeile 2, Feld „year“: muss eine ganze Jahreszahl von 1900 bis 2100 sein."],
    ["mit Jahr vor 1900", { ...PROJECT, year: 1899 }, "Zeile 2, Feld „year“: muss eine ganze Jahreszahl von 1900 bis 2100 sein."],
    ["mit Jahr nach 2100", { ...PROJECT, year: 2101 }, "Zeile 2, Feld „year“: muss eine ganze Jahreszahl von 1900 bis 2100 sein."],
    ["mit Jahr als Bruch", { ...PROJECT, year: 2024.5 }, "Zeile 2, Feld „year“: muss eine ganze Jahreszahl von 1900 bis 2100 sein."],
    ["mit Fähigkeiten als Text", { ...PROJECT, skills: "skill-a" }, "Zeile 2, Feld „skills“: muss eine Liste von IDs sein."],
    ["mit ungültiger Fähigkeits-ID", { ...PROJECT, skills: ["skill-a", "GEHEIM ID"] }, "Zeile 2, Feld „skills[1]“: muss eine ID aus Kleinbuchstaben, Ziffern und einzelnen Bindestrichen sein."],
    ["mit unbekanntem Feld", { ...SKILL, level: "GEHEIM" }, "Zeile 2, Feld „level“: ist kein bekanntes Feld für den Typ „skill“."],
    ["mit unbekanntem Feld, dessen Name Inhalt tragen könnte", { ...SKILL, "GEHEIM Name": 1 }, "Zeile 2: enthält ein unbekanntes Feld für den Typ „skill“."],
    ["mit Feld __proto__", '{"type":"skill","id":"x","name":"n","__proto__":{"GEHEIM":1}}', "Zeile 2: enthält ein unbekanntes Feld für den Typ „skill“."],
    ["mit Freigabe als Wert", { ...PROFILE, id: "zwei", publish: true }, 'Zeile 2, Feld „publish“: muss ein Objekt sein, zum Beispiel {"chat": true}.'],
    ["mit Freigabe als Liste", { ...PROFILE, id: "zwei", publish: ["displayName"] }, 'Zeile 2, Feld „publish“: muss ein Objekt sein, zum Beispiel {"chat": true}.'],
    ["mit Chat-Freigabe als Text", { ...FAQ, publish: { chat: "ja" } }, "Zeile 2, Feld „publish.chat“: muss true oder false sein."],
    ["mit Chat-Freigabe als Wert", { ...STATION, publish: true }, 'Zeile 2, Feld „publish“: muss ein Objekt sein, zum Beispiel {"chat": true}.'],
    ["mit Anzeigenamen-Freigabe außerhalb des Profils", { ...SKILL, publish: { displayName: true } }, "Zeile 2, Feld „publish.displayName“: ist kein bekanntes Feld in „publish“."],
    ["mit Freigabe als Text", { ...PROFILE, id: "zwei", publish: { displayName: "ja" } }, "Zeile 2, Feld „publish.displayName“: muss true oder false sein."],
    ["mit unbekannter Freigabe", { ...PROFILE, id: "zwei", publish: { name: true } }, "Zeile 2, Feld „publish.name“: ist kein bekanntes Feld in „publish“."],
    ["mit unbekannter Freigabe, deren Name Inhalt tragen könnte", { ...PROFILE, id: "zwei", publish: { "GEHEIM Name": true } }, "Zeile 2, Feld „publish“: enthält ein unbekanntes Feld in „publish“."],
    ["mit Zielrolle als Zahl", { ...PROFILE, id: "zwei", targetRole: 3 }, "Zeile 2, Feld „targetRole“: muss ein nicht leerer Text sein."],
    ["mit leerer Verfügbarkeit", { ...PROFILE, id: "zwei", availability: " " }, "Zeile 2, Feld „availability“: muss ein nicht leerer Text sein."],
    ["mit Stärken als Text", { ...PROFILE, id: "zwei", strengths: "skill-a" }, "Zeile 2, Feld „strengths“: muss eine Liste von IDs sein."],
    ["mit ungültiger ID einer Arbeitsprobe", { ...PROFILE, id: "zwei", workSamples: ["GEHEIM ID"] }, "Zeile 2, Feld „workSamples[0]“: muss eine ID aus Kleinbuchstaben, Ziffern und einzelnen Bindestrichen sein."],
    ["mit Belegen als Objekt", { ...SKILL, evidence: { id: "GEHEIM" } }, "Zeile 2, Feld „evidence“: muss eine Liste von IDs sein."],
    ["mit leerem Text einer Stärke", { ...SKILL, summary: "" }, "Zeile 2, Feld „summary“: muss ein nicht leerer Text sein."],
    ["mit leerem Beitrag", { ...PROJECT, contribution: " " }, "Zeile 2, Feld „contribution“: muss ein nicht leerer Text sein."],
    ["mit Ergebnis als Liste", { ...PROJECT, result: ["GEHEIM"] }, "Zeile 2, Feld „result“: muss ein nicht leerer Text sein."],
    ["mit Quelle über http", { ...PROJECT, sourceUrl: "http://example.org/GEHEIM" }, "Zeile 2, Feld „sourceUrl“: muss eine https-Adresse ohne Zugangsdaten und Leerzeichen mit höchstens 2000 Zeichen sein."],
    ["mit Quelle als javascript-Adresse", { ...PROJECT, sourceUrl: "javascript:alert('GEHEIM')" }, "Zeile 2, Feld „sourceUrl“: muss eine https-Adresse ohne Zugangsdaten und Leerzeichen mit höchstens 2000 Zeichen sein."],
    ["mit Quelle mit Benutzername", { ...PROJECT, sourceUrl: "https://GEHEIM@example.org/" }, "Zeile 2, Feld „sourceUrl“: muss eine https-Adresse ohne Zugangsdaten und Leerzeichen mit höchstens 2000 Zeichen sein."],
    ["mit Quelle mit Passwort", { ...PROJECT, sourceUrl: "https://:GEHEIM@example.org/" }, "Zeile 2, Feld „sourceUrl“: muss eine https-Adresse ohne Zugangsdaten und Leerzeichen mit höchstens 2000 Zeichen sein."],
    ["mit Quelle mit Leerzeichen", { ...PROJECT, sourceUrl: "https://example.org/GEHEIM text" }, "Zeile 2, Feld „sourceUrl“: muss eine https-Adresse ohne Zugangsdaten und Leerzeichen mit höchstens 2000 Zeichen sein."],
    ["mit Quelle mit Steuerzeichen", { ...PROJECT, sourceUrl: "https://example.org/GEHEIM\u0001" }, "Zeile 2, Feld „sourceUrl“: muss eine https-Adresse ohne Zugangsdaten und Leerzeichen mit höchstens 2000 Zeichen sein."],
    ["mit zu langer Quelle", { ...PROJECT, sourceUrl: `https://example.org/${"GEHEIM".repeat(400)}` }, "Zeile 2, Feld „sourceUrl“: muss eine https-Adresse ohne Zugangsdaten und Leerzeichen mit höchstens 2000 Zeichen sein."],
    ["mit Quelle ohne Adresse", { ...PROJECT, sourceUrl: "GEHEIM-QUELLE" }, "Zeile 2, Feld „sourceUrl“: muss eine https-Adresse ohne Zugangsdaten und Leerzeichen mit höchstens 2000 Zeichen sein."],
    ["mit Quelle als Zahl", { ...PROJECT, sourceUrl: 42 }, "Zeile 2, Feld „sourceUrl“: muss eine https-Adresse ohne Zugangsdaten und Leerzeichen mit höchstens 2000 Zeichen sein."],
    ["mit Profil-Freigabe als Text", { ...PROJECT, publish: { profile: "ja" } }, "Zeile 2, Feld „publish.profile“: muss true oder false sein."],
    ["mit Profil-Freigabe in einer FAQ", { ...FAQ, publish: { profile: true } }, "Zeile 2, Feld „publish.profile“: ist kein bekanntes Feld in „publish“."],
    ["mit Profil-Freigabe im Profil statt Freigaben je Feld", { ...PROFILE, id: "zwei", publish: { profile: true } }, "Zeile 2, Feld „publish.profile“: ist kein bekanntes Feld in „publish“."],
    ["mit Freigabe eines Profilfelds außerhalb des Profils", { ...SKILL, publish: { summary: true } }, "Zeile 2, Feld „publish.summary“: ist kein bekanntes Feld in „publish“."],
    ["mit Freigabe eines Profilfelds als Text", { ...PROFILE, id: "zwei", publish: { targetRole: "ja" } }, "Zeile 2, Feld „publish.targetRole“: muss true oder false sein."],
  ])("erkennt eine Zeile %s", (_name, line, message) => {
    const result = parseCv(jsonl(PROFILE, line as Line | string, SKILL));
    expect(messages(result)).toEqual([message]);
    expect(JSON.stringify(result)).not.toContain("GEHEIM");
  });

  test("erkennt ungültiges UTF-8 mit Zeilennummer", () => {
    const bytes = new Uint8Array([...jsonl(PROFILE), ...new TextEncoder().encode('{"type":"skill","id":"x","name":"'), 0xff, 0xfe, ...new TextEncoder().encode('"}\n')]);
    expect(messages(parseCv(bytes))).toEqual(["Zeile 2: ist kein gültiges UTF-8."]);
  });

  test("erkennt doppelte IDs auch über Typen hinweg und ein zweites Profil", () => {
    const result = parseCv(jsonl(PROFILE, SKILL, { ...FAQ, id: "skill-a" }, { ...PROFILE, id: "profil-zwei" }));
    expect(messages(result)).toEqual([
      "Zeile 3, Feld „id“: kommt schon in Zeile 2 vor.",
      "Zeile 4, Feld „type“: zweites Profil. Die Datei darf nur eines enthalten, das erste steht in Zeile 1.",
    ]);
  });

  test("verlangt genau ein Profil und Fähigkeiten, auf die Projekte verweisen", () => {
    expect(messages(parseCv(jsonl(SKILL, FAQ)))).toEqual(["Datei: enthält kein Profil. Genau ein Datensatz muss den Typ „profile“ haben."]);
    expect(messages(parseCv(new Uint8Array()))).toEqual(["Datei: enthält kein Profil. Genau ein Datensatz muss den Typ „profile“ haben."]);
    expect(messages(parseCv(jsonl(PROFILE, { ...PROJECT, skills: ["skill-a", "fehlt"] }, SKILL)))).toEqual(["Zeile 2, Feld „skills[1]“: verweist auf keine Fähigkeit in dieser Datei."]);
  });

  test("Stärken verweisen auf Fähigkeiten, Arbeitsproben auf Projekte und Belege auf Projekte oder Stationen, jede nur einmal", () => {
    const result = parseCv(
      jsonl(
        { ...PROFILE, strengths: ["skill-a", "projekt-a", "skill-a", "fehlt"], workSamples: ["projekt-a", "skill-a", "projekt-a"] },
        STATION,
        { ...SKILL, evidence: ["projekt-a", "station-a", "faq-a", "fehlt", "station-a"] },
        PROJECT,
        FAQ,
      ),
    );
    expect(messages(result)).toEqual([
      "Zeile 1, Feld „strengths[1]“: verweist auf keine Fähigkeit in dieser Datei.",
      "Zeile 1, Feld „strengths[2]“: kommt in dieser Liste schon vor.",
      "Zeile 1, Feld „strengths[3]“: verweist auf keine Fähigkeit in dieser Datei.",
      "Zeile 1, Feld „workSamples[1]“: verweist auf kein Projekt in dieser Datei.",
      "Zeile 1, Feld „workSamples[2]“: kommt in dieser Liste schon vor.",
      "Zeile 3, Feld „evidence[2]“: verweist auf kein Projekt und keine Station in dieser Datei.",
      "Zeile 3, Feld „evidence[3]“: verweist auf kein Projekt und keine Station in dieser Datei.",
      "Zeile 3, Feld „evidence[4]“: kommt in dieser Liste schon vor.",
    ]);
    // One project can be a work sample and demonstrate several strengths at once.
    const shared = parseCv(jsonl({ ...PROFILE, strengths: ["skill-a", "skill-b"], workSamples: ["projekt-a"] }, SKILL, { ...SKILL, id: "skill-b", evidence: ["projekt-a"] }, { ...PROJECT }, { ...SKILL, id: "skill-c", evidence: ["projekt-a"] }));
    expect(shared.ok).toBe(true);
  });

  test("eine Quelle mit genau 2000 Zeichen ist erlaubt", () => {
    const address = `https://example.org/${"a".repeat(MAX_URL_LENGTH - 20)}`;
    expect(address).toHaveLength(MAX_URL_LENGTH);
    const result = parseCv(jsonl(PROFILE, SKILL, { ...PROJECT, sourceUrl: address }));
    expect(result.ok && result.cv.projects[0].sourceUrl).toBe(address);
  });

  test("prüft Querbezüge erst, wenn alle Zeilen gültig sind", () => {
    // The skill in line 3 is invalid; an additional error for the reference from line 2 would only be a follow-up error.
    expect(messages(parseCv(jsonl(PROFILE, PROJECT, { ...SKILL, name: "" })))).toEqual(["Zeile 3, Feld „name“: muss ein nicht leerer Text sein."]);
  });

  test("meldet höchstens 20 Fehler und nennt die Gesamtzahl", () => {
    const lines = Array.from({ length: 25 }, (_, index) => ({ type: "skill", id: `skill-${index}` }));
    const result = parseCv(jsonl(PROFILE, ...lines));
    expect(result.ok ? 0 : result.total).toBe(25);
    expect(problems(result)).toHaveLength(MAX_PROBLEMS);
    expect(problems(result)[0]).toEqual({ line: 2, field: "name", message: "fehlt." });
  });

  test("Meldungen für die ganze Datei, eine Zeile und ein Feld", () => {
    expect(formatProblem({ line: null, field: null, message: "enthält kein Profil." })).toBe("Datei: enthält kein Profil.");
    expect(formatProblem({ line: 4, field: null, message: "ist kein gültiges JSON." })).toBe("Zeile 4: ist kein gültiges JSON.");
    expect(formatProblem({ line: 4, field: "from", message: "fehlt." })).toBe("Zeile 4, Feld „from“: fehlt.");
    expect(RECORD_TYPES).toEqual(["profile", "station", "skill", "project", "faq"]);
  });
});
