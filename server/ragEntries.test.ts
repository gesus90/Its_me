import { describe, expect, test } from "bun:test";
import type { Cv } from "./cv";
import { PROFILE_WITHOUT_EXTRAS, PROJECT_WITHOUT_EXTRAS, SKILL_WITHOUT_EXTRAS, profilePublish, recordPublish } from "./cvFixtures.test";
import { chatEntries, payloadFor, pointIdFor, sha256, sourceIdFor } from "./ragEntries";

// Texts of the approved entries. All values are fictional; "GEHEIM" marks values that must never be embedded.
const CV: Cv = {
  profile: { id: "profil", line: 1, name: "Kim Muster GEHEIM-NAME", displayName: "Kim M.", publish: profilePublish({ displayName: true, chat: true }), title: "Projektleitung", location: "Musterstadt", summary: "Fiktives Profil.", ...PROFILE_WITHOUT_EXTRAS },
  stations: [
    { id: "station-a", line: 2, publish: recordPublish(true), kind: null, title: "Projektleitung", organization: "Musterwerk AG", location: "Musterstadt", from: "2020-02", to: null, description: "Fiktive Leitung." },
    { id: "station-b", line: 3, publish: recordPublish(true), kind: null, title: "Ausbildung", organization: "Musterschule", location: null, from: "2016-08", to: "2019-07", description: "Fiktive Ausbildung." },
    { id: "station-geheim", line: 4, publish: recordPublish(false), kind: null, title: "GEHEIM", organization: "GEHEIM", location: null, from: "2010-01", to: null, description: "GEHEIM" },
  ],
  skills: [
    { id: "planung", line: 5, publish: recordPublish(true), name: "Projektplanung", category: "Methoden", ...SKILL_WITHOUT_EXTRAS },
    { id: "intern", line: 6, publish: recordPublish(false), name: "GEHEIM-FÄHIGKEIT", category: null, ...SKILL_WITHOUT_EXTRAS },
    { id: "pruefung", line: 7, publish: recordPublish(true), name: "Prüfung", category: null, ...SKILL_WITHOUT_EXTRAS },
  ],
  projects: [
    { id: "umzug", line: 8, publish: recordPublish(true), title: "Umzug", summary: "Fiktiver Umzug.", role: "Leitung", year: 2023, skills: ["planung", "intern"], ...PROJECT_WITHOUT_EXTRAS },
    { id: "klein", line: 9, publish: recordPublish(true), title: "Kleinprojekt", summary: "Fiktiv.", role: null, year: null, skills: ["intern"], ...PROJECT_WITHOUT_EXTRAS },
  ],
  faq: [{ id: "faq-a", line: 10, publish: { chat: true }, question: "Wie groß waren deine Teams?", answer: "Fiktiv: bis zu zwölf Personen." }],
};

describe("Einträge für den öffentlichen Chat", () => {
  test("nur freigegebene Datensätze werden zu Einträgen, in der Reihenfolge der Datei", () => {
    const entries = chatEntries(CV, "cv.jsonl", "modell");
    expect(entries.map((entry) => [entry.recordId, entry.type, entry.line])).toEqual([
      ["profil", "profile", 1],
      ["station-a", "station", 2],
      ["station-b", "station", 3],
      ["planung", "skill", 5],
      ["pruefung", "skill", 7],
      ["umzug", "project", 8],
      ["klein", "project", 9],
      ["faq-a", "faq", 10],
    ]);
    expect(JSON.stringify(entries)).not.toContain("GEHEIM");
  });

  test("die Texte enthalten nur Felder des Datensatzes und freigegebene Namen", () => {
    const texts = Object.fromEntries(chatEntries(CV, "cv.jsonl", "modell").map((entry) => [entry.recordId, entry.text]));
    expect(texts).toEqual({
      profil: "Profil: Projektleitung\nName: Kim M.\nOrt: Musterstadt\nFiktives Profil.",
      "station-a": "Station: Projektleitung bei Musterwerk AG\nOrt: Musterstadt\nZeitraum: 2020-02 bis heute\nFiktive Leitung.",
      "station-b": "Station: Ausbildung bei Musterschule\nZeitraum: 2016-08 bis 2019-07\nFiktive Ausbildung.",
      planung: "Fähigkeit: Projektplanung\nKategorie: Methoden",
      pruefung: "Fähigkeit: Prüfung",
      umzug: "Projekt: Umzug\nRolle: Leitung\nJahr: 2023\nFähigkeiten: Projektplanung\nFiktiver Umzug.",
      klein: "Projekt: Kleinprojekt\nFiktiv.",
      "faq-a": "Frage: Wie groß waren deine Teams?\nAntwort: Fiktiv: bis zu zwölf Personen.",
    });
  });

  test("der Anzeigename erscheint nur mit Freigabe für die Startseite, der volle Name nie", () => {
    for (const profile of [{ ...CV.profile, publish: profilePublish({ chat: true }) }, { ...CV.profile, displayName: null }]) {
      const [entry] = chatEntries({ ...CV, profile }, "cv.jsonl", "modell");
      expect(entry.text).toBe("Profil: Projektleitung\nOrt: Musterstadt\nFiktives Profil.");
    }
    const withoutPlace = chatEntries({ ...CV, profile: { ...CV.profile, location: null } }, "cv.jsonl", "modell")[0];
    expect(withoutPlace.text).toBe("Profil: Projektleitung\nName: Kim M.\nFiktives Profil.");
    const unapproved = chatEntries({ ...CV, profile: { ...CV.profile, publish: profilePublish({ displayName: true }) } }, "cv.jsonl", "modell");
    expect(unapproved.map((entry) => entry.type)).not.toContain("profile");
  });

  test("stabile IDs: dieselbe Datei und derselbe Datensatz ergeben immer dieselbe UUID", () => {
    const id = pointIdFor("cv.jsonl", "faq-a");
    expect(id).toBe(pointIdFor("cv.jsonl", "faq-a"));
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(pointIdFor("andere.jsonl", "faq-a")).not.toBe(id);
    expect(pointIdFor("cv.jsonl", "faq-b")).not.toBe(id);
    expect(sourceIdFor("cv.jsonl")).toMatch(/^q-[0-9a-f]{12}$/);
    expect(sourceIdFor("cv.jsonl")).not.toContain("cv");
    expect(sha256("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });

  test("der Inhaltshash ändert sich mit Text oder Modell, sonst nicht", () => {
    const [first] = chatEntries(CV, "cv.jsonl", "modell");
    expect(chatEntries(CV, "cv.jsonl", "modell")[0].contentHash).toBe(first.contentHash);
    expect(chatEntries(CV, "cv.jsonl", "anderes-modell")[0].contentHash).not.toBe(first.contentHash);
    expect(chatEntries({ ...CV, profile: { ...CV.profile, summary: "Geändert." } }, "cv.jsonl", "modell")[0].contentHash).not.toBe(first.contentHash);
  });

  test("die Nutzdaten in Qdrant enthalten Text, Quellenreferenz, technische IDs und Modell", () => {
    const entry = chatEntries(CV, "ordner/cv.jsonl", "modell").at(-1);
    if (entry === undefined) throw new Error("kein Eintrag");
    expect(payloadFor(entry, "modell")).toEqual({
      text: entry.text,
      source: { file: "ordner/cv.jsonl", id: "faq-a", type: "faq" },
      sourceId: sourceIdFor("ordner/cv.jsonl"),
      type: "faq",
      contentHash: entry.contentHash,
      embeddingModel: "modell",
    });
  });
});
