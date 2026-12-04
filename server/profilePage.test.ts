import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { formatProblem, parseCv, type Cv } from "./cv";
import { CV_TEMPLATE_PATH } from "./cvFile";
import { describePublicProfile, journeyStations, MAX_STRENGTHS, MAX_WORK_SAMPLES, publicProfile } from "./profilePage";

// Public profile from fictional CV files. Values marked "GEHEIM" are not approved for the profile and must never appear
// in its public data; record IDs, the full name and the internal title never appear either.
type Line = Record<string, unknown>;

const PROFILE: Line = {
  type: "profile",
  id: "profil-geheim-id",
  name: "Kim Muster GEHEIM-NAME",
  displayName: "Kim Muster",
  title: "GEHEIM-TITEL",
  targetRole: "Projektleitung Software",
  location: "Musterstadt",
  summary: "Fiktiv: zehn Jahre Leitung von Softwareprojekten.",
  availability: "ab sofort",
  workMode: "Hybrid",
  languages: "Deutsch, Englisch",
  strengths: ["fuehrung", "planung", "pruefung", "vierte"],
  workSamples: ["umzug", "werkzeug", "drittes"],
  publish: { displayName: true, targetRole: true, location: true, summary: true, availability: true, workMode: true, languages: true },
};
const LINES: Line[] = [
  { type: "station", id: "station-musterwerk", title: "GEHEIM-ROLLE", organization: "Musterwerk AG", from: "2020-02", description: "GEHEIM-STATION", publish: { profile: true, chat: true } },
  { type: "skill", id: "fuehrung", name: "Teams führen", summary: "Acht Personen, klare Ziele.", evidence: ["station-musterwerk", "umzug"], publish: { profile: true } },
  { type: "skill", id: "planung", name: "Planung", category: "GEHEIM-KATEGORIE", summary: "Vom Plan zum Betrieb.", evidence: ["umzug"], publish: { profile: true } },
  { type: "skill", id: "pruefung", name: "Prüfung", evidence: ["werkzeug"], publish: { profile: true } },
  { type: "skill", id: "vierte", name: "Vierte Stärke", publish: { profile: true } },
  {
    type: "project",
    id: "umzug",
    title: "Umzug des Rechenzentrums",
    summary: "Umzug ohne Ausfallzeit",
    role: "Projektleitung",
    year: 2023,
    skills: ["planung"],
    contribution: "Plan und Team aufgestellt.",
    result: "Keine Minute Ausfall.",
    sourceUrl: "https://example.org/rechenzentrum",
    publish: { profile: true, chat: true },
  },
  { type: "project", id: "werkzeug", title: "Planungswerkzeug", summary: "Kleines Werkzeug", publish: { profile: true } },
  { type: "project", id: "drittes", title: "Drittes Projekt", summary: "Zu viel", publish: { profile: true } },
  { type: "faq", id: "faq-geheim", question: "GEHEIM?", answer: "GEHEIM-ANTWORT", publish: { chat: true } },
];

function cvOf(...lines: Line[]): Cv {
  const result = parseCv(new TextEncoder().encode(lines.map((line) => JSON.stringify(line)).join("\n")));
  if (!result.ok) throw new Error(result.problems.map(formatProblem).join("\n"));
  return result.cv;
}

/** The lines with the given changes per record ID. */
function changed(changes: Record<string, Line>): Line[] {
  return [PROFILE, ...LINES].map((line) => ({ ...line, ...changes[line.id as string] }));
}

describe("Öffentliches Profil", () => {
  test("ein vollständig freigegebenes Profil zeigt Zielrolle, Kurzprofil, Fakten, drei Stärken mit Beleg und zwei Arbeitsproben", () => {
    const profile = publicProfile(cvOf(PROFILE, ...LINES));
    expect(profile).toEqual({
      role: "Projektleitung Software",
      location: "Musterstadt",
      summary: "Fiktiv: zehn Jahre Leitung von Softwareprojekten.",
      facts: { role: "Projektleitung Software", available: "ab sofort", workMode: "Hybrid", languages: "Deutsch, Englisch" },
      strengths: [
        { title: "Teams führen", text: "Acht Personen, klare Ziele.", evidence: { title: "Musterwerk AG", chat: true } },
        { title: "Planung", text: "Vom Plan zum Betrieb.", evidence: { title: "Umzug des Rechenzentrums", chat: true } },
        { title: "Prüfung", evidence: { title: "Planungswerkzeug", chat: false } },
      ],
      samples: [
        {
          title: "Umzug des Rechenzentrums",
          summary: "Umzug ohne Ausfallzeit",
          year: 2023,
          role: "Projektleitung",
          contribution: "Plan und Team aufgestellt.",
          result: "Keine Minute Ausfall.",
          source: "https://example.org/rechenzentrum",
          chat: true,
        },
        { title: "Planungswerkzeug", summary: "Kleines Werkzeug", chat: false },
      ],
      // The station is approved for the profile, but without a kind it has no place on the journey.
      stations: [],
    });
    expect([MAX_STRENGTHS, MAX_WORK_SAMPLES]).toEqual([3, 2]);
    // No record ID, full name, internal title, category, station text or FAQ entry reaches the public data.
    const json = JSON.stringify(profile);
    for (const hidden of ["GEHEIM", "profil-geheim-id", "fuehrung", "station-musterwerk", '"id"']) expect({ hidden, found: json.includes(hidden) }).toEqual({ hidden, found: false });
  });

  test("ohne Freigaben für das Profil bleibt es leer, auch wenn Name und Chat freigegeben sind", () => {
    const lines = [{ ...PROFILE, publish: { displayName: true, chat: true } }, ...LINES.map((line) => ({ ...line, publish: { chat: true } }))];
    const profile = publicProfile(cvOf(...lines));
    expect(profile).toEqual({ facts: {}, strengths: [], samples: [], stations: [] });
  });

  test("Stationen mit Art und Freigabe für das Profil bilden die Reise, mit neutraler ID statt der Datensatz-ID", () => {
    const lines = changed({ "station-musterwerk": { kind: "job", location: "Musterstadt", to: "2024-03" } });
    const school = { type: "station", id: "schule-geheim-id", kind: "school", title: "Abitur", organization: "Musterschule", from: "2004-08", to: "2013-06", description: "Fiktiv: Schulzeit.", publish: { profile: true } };
    const withoutKind = { type: "station", id: "ohne-art", title: "GEHEIM-OHNE-ART", organization: "GEHEIM", from: "2014-01", description: "GEHEIM", publish: { profile: true, chat: true } };
    const unapproved = { type: "station", id: "intern", kind: "study", title: "GEHEIM-INTERN", organization: "GEHEIM", from: "2015-01", description: "GEHEIM", publish: { chat: true } };
    const cv = cvOf(...lines, school, withoutKind, unapproved);
    expect(journeyStations(cv)).toEqual([
      {
        record: "station-musterwerk",
        station: {
          id: "station-1",
          kind: "job",
          title: "GEHEIM-ROLLE",
          place: "Musterwerk AG, Musterstadt",
          from: "2020-02",
          to: "2024-03",
          text: "GEHEIM-STATION",
          // Skills approved for the profile that name the station as evidence.
          skills: ["Teams führen"],
          chat: true,
        },
      },
      { record: "schule-geheim-id", station: { id: "station-2", kind: "school", title: "Abitur", place: "Musterschule", from: "2004-08", to: "2013-06", text: "Fiktiv: Schulzeit.", skills: [], chat: false } },
    ]);
    const profile = publicProfile(cv);
    expect(profile.stations).toEqual(journeyStations(cv).map((entry) => entry.station));
    const json = JSON.stringify(profile);
    for (const hidden of ["schule-geheim-id", "station-musterwerk", "ohne-art", "GEHEIM-OHNE-ART", "GEHEIM-INTERN"]) expect({ hidden, found: json.includes(hidden) }).toEqual({ hidden, found: false });
    // An ongoing station has no end; without approved skills it names none.
    const ongoing = cvOf(...changed({ "station-musterwerk": { kind: "job" }, fuehrung: { publish: {} } }));
    expect(journeyStations(ongoing)[0].station).toEqual({ id: "station-1", kind: "job", title: "GEHEIM-ROLLE", place: "Musterwerk AG", from: "2020-02", text: "GEHEIM-STATION", skills: [], chat: true });
  });

  test("jedes Profilfeld erscheint nur mit seiner eigenen Freigabe", () => {
    const profile = publicProfile(cvOf(...changed({ "profil-geheim-id": { publish: { location: true, languages: true } } })));
    expect(profile).toMatchObject({ location: "Musterstadt", facts: { languages: "Deutsch, Englisch" } });
    expect(profile).not.toHaveProperty("role");
    expect(profile).not.toHaveProperty("summary");
    expect(Object.keys(profile.facts)).toEqual(["languages"]);
  });

  test("nicht freigegebene Stärken und Arbeitsproben entfallen, die nächsten der Liste rücken nach", () => {
    const profile = publicProfile(cvOf(...changed({ planung: { publish: { chat: true } }, umzug: { publish: { chat: true } } })));
    expect(profile.strengths.map((strength) => strength.title)).toEqual(["Teams führen", "Prüfung", "Vierte Stärke"]);
    expect(profile.samples.map((sample) => sample.title)).toEqual(["Planungswerkzeug", "Drittes Projekt"]);
    // The station is the first evidence; without its approval the next approved project demonstrates the strength.
    const withoutStation = publicProfile(cvOf(...changed({ "station-musterwerk": { publish: { chat: true } }, umzug: { publish: { chat: false } } })));
    expect(withoutStation.strengths[0].evidence).toBeUndefined();
    const projectEvidence = publicProfile(cvOf(...changed({ "station-musterwerk": { publish: {} } })));
    expect(projectEvidence.strengths[0].evidence).toEqual({ title: "Umzug des Rechenzentrums", chat: true });
  });

  test("Stärken und Arbeitsproben folgen der Reihenfolge im Profil; fehlen sie dort, bleibt das Profil ohne sie", () => {
    const reordered = publicProfile(cvOf(...changed({ "profil-geheim-id": { strengths: ["pruefung", "fuehrung"], workSamples: ["drittes"] } })));
    expect(reordered.strengths.map((strength) => strength.title)).toEqual(["Prüfung", "Teams führen"]);
    expect(reordered.samples.map((sample) => sample.title)).toEqual(["Drittes Projekt"]);
    const withoutLists = Object.fromEntries(Object.entries(PROFILE).filter(([key]) => key !== "strengths" && key !== "workSamples"));
    expect(publicProfile(cvOf(withoutLists, ...LINES))).toMatchObject({ strengths: [], samples: [] });
  });

  test("die Vorlage zeigt mit allen Freigaben den vollständigen Zusammenhang, ohne Freigaben nichts", () => {
    const lines = readFileSync(CV_TEMPLATE_PATH, "utf8")
      .split("\n")
      .filter((line) => line !== "")
      .map((line) => JSON.parse(line) as Line);
    expect(publicProfile(cvOf(...lines))).toEqual({ facts: {}, strengths: [], samples: [], stations: [] });

    const approveAll = (line: Line): Line => {
      if (line.type === "profile") return { ...line, publish: { displayName: true, targetRole: true, location: true, summary: true, availability: true, workMode: true, languages: true } };
      return line.type === "faq" ? line : { ...line, publish: { profile: true, chat: true } };
    };
    const profile = publicProfile(cvOf(...lines.map(approveAll)));
    expect(profile.role).toBe("Frontend-Entwicklung (Beispiel)");
    expect(profile.summary).toStartWith("Fiktives Beispielprofil");
    expect(Object.keys(profile.facts)).toEqual(["role", "available", "workMode", "languages"]);
    expect(profile.strengths.map((strength) => [strength.title, strength.evidence?.title])).toEqual([
      ["TypeScript", "Beispielprojekt Web"],
      ["Barrierefreiheit", "Beispielprojekt Web"],
      ["Tests und CI", "Beispielprojekt Automatisierung"],
    ]);
    expect(profile.samples[0]).toMatchObject({ title: "Beispielprojekt Web", role: "Entwicklung", year: 2024, source: "https://example.org/beispielprojekt-web", chat: true });
    expect(profile.samples[0].contribution).toStartWith("Fiktiver Beitrag");
    expect(profile.samples[0].result).toStartWith("Fiktives Ergebnis");
    // The second work sample has neither year nor source address; both are omitted instead of being empty.
    expect(Object.keys(profile.samples[1])).toEqual(["title", "summary", "role", "contribution", "result", "chat"]);
    // Both stations of the template name their kind and appear on the journey once approved.
    expect(profile.stations.map((station) => [station.id, station.kind, station.place, station.skills])).toEqual([
      ["station-1", "job", "Beispiel GmbH, Musterstadt", ["TypeScript"]],
      ["station-2", "apprenticeship", "Musterschule", []],
    ]);
  });
});

describe("Meldung des Builds zum Profil", () => {
  test("nennt freigegebene Felder und Anzahlen, aber keinen Wert aus der Datei", () => {
    const full = publicProfile(cvOf(PROFILE, ...LINES));
    expect(describePublicProfile(full)).toBe("freigegeben: Zielrolle, Ort, Kurzprofil, Verfügbarkeit, Arbeitsweise, Sprachen, 3 Stärken, 2 Arbeitsproben");
    const station = { id: "station-1", kind: "job" as const, title: "GEHEIM", place: "GEHEIM", from: "2020-01", text: "GEHEIM", skills: [], chat: false };
    expect(describePublicProfile({ facts: { workMode: "GEHEIM" }, strengths: [{ title: "GEHEIM" }], samples: [{ title: "GEHEIM", summary: "GEHEIM", chat: false }], stations: [station] })).toBe(
      "freigegeben: Arbeitsweise, 1 Stärke, 1 Arbeitsprobe, 1 Station der Reise",
    );
    expect(describePublicProfile({ facts: {}, strengths: [], samples: [], stations: [station, { ...station, id: "station-2" }] })).toBe("freigegeben: 2 Stationen der Reise");
    expect(describePublicProfile({ facts: {}, strengths: [], samples: [], stations: [] })).toBe("nichts für das Profil freigegeben");
    expect(describePublicProfile(null)).toBe("fiktives Beispielprofil");
  });
});
