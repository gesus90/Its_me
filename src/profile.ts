import { EXAMPLE_NAME } from "./demoData";
import type { Language } from "./language";
import type { StartName } from "./startName";

/** Kinds of a station on the journey "Von der Schule bis heute"; the kind decides the label and the order among equal starts. */
export const STATION_KINDS = ["school", "study", "apprenticeship", "job"] as const;
export type StationKind = (typeof STATION_KINDS)[number];

/**
 * One station of the journey. Months follow the CV data format `YYYY-MM`. Stations from a CV file of your own carry a
 * neutral ID such as `station-2` instead of their record ID.
 */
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
   * Address of the AI image of this station. Images come only from the image skill of the project, which the person
   * approves one by one, and are always marked "KI-Bild"; without one the station stays text with its year.
   */
  image?: string;
  /** `true` only if the station is approved for the public chat; only then it offers "Frag mich dazu". */
  chat: boolean;
}

/** Facts below the profile head, in this order. */
export const FACT_IDS = ["role", "available", "workMode", "languages"] as const;
export type FactId = (typeof FACT_IDS)[number];

/** Project or employer that demonstrates a strength. */
export interface Evidence {
  title: string;
  /** `true` only if the evidence is approved for the public chat; only then it offers a prepared question. */
  chat: boolean;
}

/** A strength with the project or station that demonstrates it. */
export interface Strength {
  title: string;
  /** Short text on what the strength stands for; without it the line is omitted. */
  text?: string;
  /** Without evidence the line is omitted. */
  evidence?: Evidence;
}

/**
 * A work sample: a row with title and short description (and year), and as details your own role, your contribution,
 * the result and a publishable source address. Whatever is missing is omitted; without any of them there are no details.
 */
export interface WorkSample {
  title: string;
  summary: string;
  year?: number;
  role?: string;
  contribution?: string;
  result?: string;
  /** Publishable https address about the project. */
  source?: string;
  /** `true` only if the project is approved for the public chat; only then it offers a prepared question. */
  chat: boolean;
  /**
   * Stable ID of the project under "Projekte". If that project is shown on the site, the row opens its detail panel, the
   * same one the project list opens, instead of details of its own.
   */
  project?: string;
}

/**
 * The public part of a CV file of your own, as the build writes it into the root element (`PROFILE_ATTRIBUTE`): only
 * fields and records approved for the profile (`server/profilePage.ts`). Every field is optional; whatever is missing is
 * omitted without a gap.
 */
export interface PublicProfile {
  /** Target role, shown under the name. */
  role?: string;
  location?: string;
  summary?: string;
  facts: Partial<Record<FactId, string>>;
  strengths: Strength[];
  samples: WorkSample[];
  /** Stations of the journey with a kind, in the order of the file; the view orders them (`orderStations`). */
  stations: JourneyStation[];
}

/** Content of the "Profil" view: the main profile at the top and the journey below it. */
export interface ProfileContent extends PublicProfile {
  /** `true` for the fictional sample profile, which carries the "Beispieldaten" pill. */
  sample: boolean;
  /** Name of the person, or `null` without an approved display name; the heading then reads "Profil". */
  name: string | null;
}

/** At most this many strengths and work samples appear, as in the design: three strengths and two work samples. */
export const MAX_STRENGTHS = 3;
export const MAX_SAMPLES = 2;
/** At most this many stations and skills per station are read from the public profile. */
export const MAX_STATIONS = 40;
export const MAX_STATION_SKILLS = 12;

const STATION_ID = /^station-[1-9][0-9]{0,2}$/;
const JOURNEY_IMAGE = /^\.\/journey-[0-9a-f]{8}\.png$/;
const MONTH = /^\d{4}-(?:0[1-9]|1[0-2])$/;

/**
 * Address of an approved AI image of the journey in the build, relative to the page. `hash` is the start of a hex hash
 * of the content, so that a new image gets a new address and the address names neither the station nor the person.
 */
export function journeyImageAddress(hash: string): string {
  const address = `./journey-${hash}.png`;
  if (!JOURNEY_IMAGE.test(address)) throw new Error("Die Adresse eines Bildes der Reise braucht einen Hash aus acht Hexadezimalziffern.");
  return address;
}

/** Attribute of the root element that carries the public profile from the prerendered HTML to React. */
export const PROFILE_ATTRIBUTE = "data-profile";

// Fictional sample profile. It appears only without a CV file of your own, marked with the "Beispieldaten" pill. Both
// languages have the same entries with the same IDs in the same order; only the texts differ.
const SAMPLE: Record<Language, Omit<ProfileContent, "sample" | "name">> = {
  de: {
    role: "Projektleitung Software",
    location: "Beispielstadt",
    summary: "Fiktives Profil: zehn Jahre Erfahrung in der Leitung von Softwareprojekten, zuletzt für Kartenwerkzeuge und Automatisierung.",
    facts: { role: "Projektleitung Software", available: "ab 01.03.2027", workMode: "Hybrid, Beispielstadt", languages: "Deutsch, Englisch" },
    strengths: [
      { title: "Teams führen", text: "Sechs Personen, klare Ziele, wenig Meetings.", evidence: { title: "Beispiel GmbH", chat: true } },
      { title: "Aus Daten Werkzeuge bauen", text: "Vom Prototyp bis zum Betrieb.", evidence: { title: "Atlas", chat: true } },
      { title: "Abläufe automatisieren", text: "Aufgaben, die niemand mehr von Hand tut.", evidence: { title: "Notizfluss", chat: true } },
    ],
    samples: [
      {
        title: "Atlas",
        summary: "Kartenwerkzeug",
        year: 2024,
        role: "Projektleitung und Entwicklung",
        contribution: "Fiktiv: Kartendaten aus drei Quellen zusammengeführt und die Oberfläche für Planungsteams entworfen.",
        result: "Fiktiv: Planungen dauern statt zwei Tagen zwei Stunden.",
        chat: true,
        project: "atlas",
      },
      {
        title: "Notizfluss",
        summary: "Kommandozeile",
        year: 2023,
        role: "Entwicklung",
        contribution: "Fiktiv: ein Werkzeug, das Notizen aus Besprechungen in Aufgaben verwandelt.",
        result: "Fiktiv: im Team täglich genutzt, keine Aufgabe geht mehr verloren.",
        chat: true,
        project: "notizfluss",
      },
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
        chat: true,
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
        chat: true,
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
        chat: true,
      },
      {
        id: "projektleitung",
        kind: "job",
        title: "Projektleitung",
        place: "Beispiel GmbH",
        from: "2022-04",
        text: "Leitung eines Teams von sechs Personen, Einführung von Automatisierung in Abläufen.",
        skills: ["Scrum", "Teamführung"],
        chat: true,
      },
    ],
  },
  en: {
    role: "Software project lead",
    location: "Sample City",
    summary: "Fictional profile: ten years of experience leading software projects, most recently for map tools and automation.",
    facts: { role: "Software project lead", available: "from 1 March 2027", workMode: "Hybrid, Sample City", languages: "German, English" },
    strengths: [
      { title: "Leading teams", text: "Six people, clear goals, few meetings.", evidence: { title: "Beispiel GmbH", chat: true } },
      { title: "Turning data into tools", text: "From prototype to production.", evidence: { title: "Atlas", chat: true } },
      { title: "Automating workflows", text: "Tasks nobody does by hand any more.", evidence: { title: "Notizfluss", chat: true } },
    ],
    samples: [
      {
        title: "Atlas",
        summary: "Map tool",
        year: 2024,
        role: "Project lead and development",
        contribution: "Fictional: merged map data from three sources and designed the interface for planning teams.",
        result: "Fictional: plans take two hours instead of two days.",
        chat: true,
        project: "atlas",
      },
      {
        title: "Notizfluss",
        summary: "Command line",
        year: 2023,
        role: "Development",
        contribution: "Fictional: a tool that turns meeting notes into tasks.",
        result: "Fictional: used daily by the team, no task gets lost any more.",
        chat: true,
        project: "notizfluss",
      },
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
        chat: true,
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
        chat: true,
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
        chat: true,
      },
      {
        id: "projektleitung",
        kind: "job",
        title: "Project lead",
        place: "Beispiel GmbH",
        from: "2022-04",
        text: "Leading a team of six people, introducing automation into workflows.",
        skills: ["Scrum", "Team leadership"],
        chat: true,
      },
    ],
  },
};

/** The fictional sample profile in a language, under the example name from the CV data template. */
export function sampleProfile(language: Language): ProfileContent {
  return { sample: true, name: EXAMPLE_NAME, ...SAMPLE[language] };
}

/** A public profile without any approved field, strength, work sample or station. */
export const EMPTY_PROFILE: PublicProfile = { facts: {}, strengths: [], samples: [], stations: [] };

/**
 * Profile for the name and the public profile the build has taken from the CV data. Without a file of your own the
 * marked sample profile appears. With a file of your own the profile shows its approved name (or the heading "Profil")
 * and only what the file approves for the profile, including the stations with a kind and their approved AI images;
 * whatever is missing is omitted without a gap. Texts from your own file appear as written in both languages.
 */
export function profileFor(language: Language, startName: StartName, data: PublicProfile | null = null): ProfileContent {
  if (startName.kind === "example") return sampleProfile(language);
  return { sample: false, name: startName.kind === "approved" ? startName.displayName : null, ...(data ?? EMPTY_PROFILE) };
}

/**
 * The public profile from untrusted data, such as the root attribute of the prerendered HTML. It keeps only the known
 * fields with valid values, at most three strengths and two work samples, source addresses only with https and images
 * of the journey only as addresses from `journeyImageAddress`, never from another server; a strength needs a title, a
 * work sample a title and a short description, and a station a neutral ID, a kind, title, place, start month and text.
 * Everything else is dropped, so the view never shows more than the build approved and never breaks on damaged data.
 * The build passes its profile through the same function, so that the browser renders exactly what the HTML contains.
 */
export function parsePublicProfile(value: unknown): PublicProfile {
  const data = fields(value);
  const facts = fields(data.facts);
  return {
    ...optional("role", text(data.role)),
    ...optional("location", text(data.location)),
    ...optional("summary", text(data.summary)),
    facts: Object.fromEntries(
      FACT_IDS.flatMap((id) => {
        const value = text(facts[id]);
        return value === undefined ? [] : [[id, value] as const];
      }),
    ),
    strengths: list(data.strengths).flatMap(readStrength).slice(0, MAX_STRENGTHS),
    samples: list(data.samples).flatMap(readSample).slice(0, MAX_SAMPLES),
    stations: list(data.stations)
      .flatMap(readStation)
      .filter((station, index, all) => all.findIndex((other) => other.id === station.id) === index)
      .slice(0, MAX_STATIONS),
  };
}

/** The public profile the build has written into the root element, or `null` without one or with unreadable JSON. */
export function readProfile(root: Element): PublicProfile | null {
  const raw = root.getAttribute(PROFILE_ATTRIBUTE);
  if (raw === null) return null;
  try {
    return parsePublicProfile(JSON.parse(raw));
  } catch {
    return null;
  }
}

function readStrength(value: unknown): Strength[] {
  const strength = fields(value);
  const title = text(strength.title);
  if (title === undefined) return [];
  const evidence = fields(strength.evidence);
  const evidenceTitle = text(evidence.title);
  return [{ title, ...optional("text", text(strength.text)), ...(evidenceTitle === undefined ? {} : { evidence: { title: evidenceTitle, chat: evidence.chat === true } }) }];
}

function readSample(value: unknown): WorkSample[] {
  const sample = fields(value);
  const title = text(sample.title);
  const summary = text(sample.summary);
  if (title === undefined || summary === undefined) return [];
  return [
    {
      title,
      summary,
      ...optional("year", Number.isInteger(sample.year) ? (sample.year as number) : undefined),
      ...optional("role", text(sample.role)),
      ...optional("contribution", text(sample.contribution)),
      ...optional("result", text(sample.result)),
      ...optional("source", httpsAddress(sample.source)),
      chat: sample.chat === true,
    },
  ];
}

function readStation(value: unknown): JourneyStation[] {
  const station = fields(value);
  const id = text(station.id);
  const kind = STATION_KINDS.find((entry) => entry === station.kind);
  const title = text(station.title);
  const place = text(station.place);
  const from = month(station.from);
  const body = text(station.text);
  if (id === undefined || !STATION_ID.test(id) || kind === undefined || title === undefined || place === undefined || from === undefined || body === undefined) return [];
  const to = month(station.to);
  const image = text(station.image);
  return [
    {
      id,
      kind,
      title,
      place,
      from,
      ...optional("to", to !== undefined && to >= from ? to : undefined),
      text: body,
      skills: list(station.skills).flatMap((skill) => text(skill) ?? []).slice(0, MAX_STATION_SKILLS),
      ...optional("image", image !== undefined && JOURNEY_IMAGE.test(image) ? image : undefined),
      chat: station.chat === true,
    },
  ];
}

function month(value: unknown): string | undefined {
  return typeof value === "string" && MONTH.test(value) ? value : undefined;
}

/** An https address as text, otherwise `undefined`; other schemes such as `javascript:` never become a link. */
function httpsAddress(value: unknown): string | undefined {
  const address = text(value);
  return address !== undefined && URL.parse(address)?.protocol === "https:" ? address : undefined;
}

/** Host of a source address for the visible link text, such as "example.org". */
export function sourceHost(address: string): string {
  return URL.parse(address)?.host ?? address;
}

function fields(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() !== "" ? value : undefined;
}

function optional<K extends string, V>(key: K, value: V | undefined): Partial<Record<K, V>> {
  return value === undefined ? {} : ({ [key]: value } as Record<K, V>);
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
