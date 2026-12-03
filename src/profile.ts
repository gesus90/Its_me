import { EXAMPLE_NAME } from "./demoData";
import type { Language } from "./language";
import type { StartName } from "./startName";

/** Kind of a station on the journey "Von der Schule bis heute"; it decides the label and the order among equal starts. */
export type StationKind = "school" | "study" | "apprenticeship" | "job";

/** One station of the journey. Months follow the CV data format `YYYY-MM`. */
export interface JourneyStation {
  id: string;
  kind: StationKind;
  /** Degree, course or role, for example "B. Sc. Informatik". */
  title: string;
  /** School, university or employer, optionally with the location. */
  place: string;
  from: string;
  /** End month; without it the station is ongoing ("seit …", "Heute"). */
  to?: string;
  text: string;
  skills: string[];
  /**
   * Address of the AI image of this station. Images come only from the image skill of the project and are always
   * marked "KI-Bild"; without one the station stays text with its year.
   */
  image?: string;
}

/** Facts below the profile head, in this order. */
export const FACT_IDS = ["role", "available", "workMode", "languages"] as const;
export type FactId = (typeof FACT_IDS)[number];

/** A strength with the project or station that demonstrates it. */
export interface Strength {
  id: string;
  title: string;
  text: string;
  /** Name of the project or employer that demonstrates the strength; without it the line is omitted. */
  evidence?: string;
}

/** A work sample as a row with title and subtitle. */
export interface WorkSample {
  id: string;
  title: string;
  subtitle: string;
}

/**
 * Content of the "Profil" view: the main profile at the top and the journey below it. Every field except the name is
 * optional; whatever is missing or not approved is omitted without a gap.
 */
export interface ProfileContent {
  /** `true` for the fictional sample profile, which carries the "Beispieldaten" pill. */
  sample: boolean;
  /** Name of the person, or `null` without an approved display name; the heading then reads "Profil". */
  name: string | null;
  role?: string;
  location?: string;
  summary?: string;
  facts: Partial<Record<FactId, string>>;
  strengths: Strength[];
  samples: WorkSample[];
  stations: JourneyStation[];
}

/** At most this many strengths and work samples appear, as in the design: three strengths and two work samples. */
export const MAX_STRENGTHS = 3;
export const MAX_SAMPLES = 2;

// Fictional sample profile. It appears only without a CV file of your own, marked with the "Beispieldaten" pill. Both
// languages have the same entries with the same IDs in the same order; only the texts differ.
const SAMPLE: Record<Language, Omit<ProfileContent, "sample" | "name">> = {
  de: {
    role: "Projektleitung Software",
    location: "Beispielstadt",
    summary: "Fiktives Profil: zehn Jahre Erfahrung in der Leitung von Softwareprojekten, zuletzt für Kartenwerkzeuge und Automatisierung.",
    facts: { role: "Projektleitung Software", available: "ab 01.03.2027", workMode: "Hybrid, Beispielstadt", languages: "Deutsch, Englisch" },
    strengths: [
      { id: "teams", title: "Teams führen", text: "Sechs Personen, klare Ziele, wenig Meetings.", evidence: "Beispiel GmbH" },
      { id: "werkzeuge", title: "Aus Daten Werkzeuge bauen", text: "Vom Prototyp bis zum Betrieb.", evidence: "Atlas" },
      { id: "ablaeufe", title: "Abläufe automatisieren", text: "Aufgaben, die niemand mehr von Hand tut.", evidence: "Notizfluss" },
    ],
    samples: [
      { id: "atlas", title: "Atlas", subtitle: "Kartenwerkzeug · 2024" },
      { id: "notizfluss", title: "Notizfluss", subtitle: "Kommandozeile · 2023" },
    ],
    stations: [
      {
        id: "abitur",
        kind: "school",
        title: "Abitur",
        place: "Beispiel-Gymnasium, Beispielstadt",
        from: "2004-08",
        to: "2013-06",
        text: "Mathe-AG, erste Programme auf dem Schulrechner und der Wunsch, Dinge zu bauen, die andere nutzen.",
        skills: ["Neugier", "Python (erste Schritte)"],
      },
      {
        id: "studium",
        kind: "study",
        title: "B. Sc. Informatik",
        place: "Beispiel-Hochschule",
        from: "2013-10",
        to: "2018-03",
        text: "Schwerpunkt Softwaretechnik. Abschlussarbeit über Kartendaten, daraus wurde das Projekt Atlas.",
        skills: ["Python", "Teamarbeit"],
      },
      {
        id: "entwicklung",
        kind: "job",
        title: "Softwareentwicklung",
        place: "Muster AG",
        from: "2018-04",
        to: "2022-03",
        text: "Backend-Dienste für Kartenwerkzeuge, vom Prototyp bis zum Betrieb.",
        skills: ["Python", "TypeScript"],
      },
      {
        id: "projektleitung",
        kind: "job",
        title: "Projektleitung",
        place: "Beispiel GmbH",
        from: "2022-04",
        text: "Leitung eines Teams von sechs Personen, Einführung von Automatisierung in Abläufen.",
        skills: ["Scrum", "Teamführung"],
      },
    ],
  },
  en: {
    role: "Software project lead",
    location: "Sample City",
    summary: "Fictional profile: ten years of experience leading software projects, most recently for map tools and automation.",
    facts: { role: "Software project lead", available: "from 1 March 2027", workMode: "Hybrid, Sample City", languages: "German, English" },
    strengths: [
      { id: "teams", title: "Leading teams", text: "Six people, clear goals, few meetings.", evidence: "Beispiel GmbH" },
      { id: "werkzeuge", title: "Turning data into tools", text: "From prototype to production.", evidence: "Atlas" },
      { id: "ablaeufe", title: "Automating workflows", text: "Tasks nobody does by hand any more.", evidence: "Notizfluss" },
    ],
    samples: [
      { id: "atlas", title: "Atlas", subtitle: "Map tool · 2024" },
      { id: "notizfluss", title: "Notizfluss", subtitle: "Command line · 2023" },
    ],
    stations: [
      {
        id: "abitur",
        kind: "school",
        title: "A levels (Abitur)",
        place: "Beispiel-Gymnasium, Sample City",
        from: "2004-08",
        to: "2013-06",
        text: "Maths club, first programs on the school computer and the wish to build things other people use.",
        skills: ["Curiosity", "Python (first steps)"],
      },
      {
        id: "studium",
        kind: "study",
        title: "B. Sc. Computer Science",
        place: "Beispiel-Hochschule",
        from: "2013-10",
        to: "2018-03",
        text: "Focus on software engineering. Thesis on map data, which grew into the project Atlas.",
        skills: ["Python", "Teamwork"],
      },
      {
        id: "entwicklung",
        kind: "job",
        title: "Software development",
        place: "Muster AG",
        from: "2018-04",
        to: "2022-03",
        text: "Backend services for map tools, from prototype to production.",
        skills: ["Python", "TypeScript"],
      },
      {
        id: "projektleitung",
        kind: "job",
        title: "Project lead",
        place: "Beispiel GmbH",
        from: "2022-04",
        text: "Leading a team of six people, introducing automation into workflows.",
        skills: ["Scrum", "Team leadership"],
      },
    ],
  },
};

/** The fictional sample profile in a language, under the example name from the CV data template. */
export function sampleProfile(language: Language): ProfileContent {
  return { sample: true, name: EXAMPLE_NAME, ...SAMPLE[language] };
}

/**
 * Profile for the name the build has taken from the CV data. Without a file of your own the marked sample profile
 * appears. A file of your own publishes nothing but the approved display name so far, so the profile then shows only
 * that name (or the heading "Profil") and omits facts, strengths, work samples and the journey without a gap.
 */
export function profileFor(language: Language, startName: StartName): ProfileContent {
  if (startName.kind === "example") return sampleProfile(language);
  return { sample: false, name: startName.kind === "approved" ? startName.displayName : null, facts: {}, strengths: [], samples: [], stations: [] };
}

const KIND_ORDER: Record<StationKind, number> = { school: 0, apprenticeship: 1, study: 1, job: 2 };

/**
 * Order of the journey: by start month, so school with its degree comes first, then apprenticeship or studies, then
 * every further station. Stations with the same start month follow school, education and work in this order; otherwise
 * they keep the order of the data.
 */
export function orderStations(stations: readonly JourneyStation[]): JourneyStation[] {
  return [...stations].sort((a, b) => a.from.localeCompare(b.from) || KIND_ORDER[a.kind] - KIND_ORDER[b.kind]);
}

/** Year of a month in the format `YYYY-MM`. */
export function yearOf(month: string): string {
  return month.slice(0, 4);
}
