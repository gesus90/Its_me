import type { Cv, Profile, Project, Skill, Station, StationKind } from "./cv";

/** At most this many strengths and work samples appear in the first version of the profile. */
export const MAX_STRENGTHS = 3;
export const MAX_WORK_SAMPLES = 2;

/** Project or station that demonstrates a strength: the project title or the organisation of the station. */
export interface PublicEvidence {
  title: string;
  /** `true` only if the evidence itself is approved for the public chat; only then the site offers a prepared question. */
  chat: boolean;
}

export interface PublicStrength {
  /** Name of the skill. */
  title: string;
  /** What the strength stands for, from the `summary` of the skill. */
  text?: string;
  /** The first project or station from `evidence` that is approved for the profile itself. */
  evidence?: PublicEvidence;
}

/** A project as a work sample: what it is, your own role, contribution and result, and a publishable source address. */
export interface PublicWorkSample {
  title: string;
  summary: string;
  year?: number;
  role?: string;
  contribution?: string;
  result?: string;
  source?: string;
  /** `true` only if the project is approved for the public chat; only then the site offers a prepared question. */
  chat: boolean;
}

/**
 * A station on the journey "Von der Schule bis heute": a station with a kind that is approved for the profile. Its ID is
 * neutral (`station-1`, `station-2`, … in the order of the file) instead of the record ID, so that no record ID reaches
 * the site; the build alone knows which record it belongs to (`journeyStations`).
 */
export interface PublicStation {
  id: string;
  kind: StationKind;
  /** Role or degree. */
  title: string;
  /** Organisation and, if present, location. */
  place: string;
  from: string;
  to?: string;
  /** The description of the station. */
  text: string;
  /** Names of the skills approved for the profile that name the station as evidence. */
  skills: string[];
  /** Address of the approved AI image in the build; only the build sets it (`scripts/prerender.mjs`). */
  image?: string;
  /** `true` only if the station is approved for the public chat; only then the site offers "Frag mich dazu". */
  chat: boolean;
}

/** A station of the journey together with the ID of the record it comes from. The record ID stays on the build machine. */
export interface JourneyStation {
  record: string;
  station: PublicStation;
}

/**
 * Everything of a CV file of your own that the "Profil" view may show. It contains only fields and records explicitly
 * approved for the profile, never record IDs, the full name or the internal title, and no field that is missing in the
 * file: optional values are omitted instead of being empty. The build writes it into the delivered HTML.
 */
export interface PublicProfile {
  /** Target role, shown under the name and as the first fact. */
  role?: string;
  location?: string;
  summary?: string;
  facts: { role?: string; available?: string; workMode?: string; languages?: string };
  strengths: PublicStrength[];
  samples: PublicWorkSample[];
  stations: PublicStation[];
}

/**
 * The public profile of a validated file. A profile field appears only with its own approval in `publish`; strengths
 * and work samples follow the order of `strengths` and `workSamples` in the profile, but only skills and projects with
 * `publish.profile: true` count, up to three strengths and two work samples. The approval for the chat neither replaces
 * nor implies the approval for the profile; it only decides whether evidence and work samples offer a prepared question.
 */
export function publicProfile(cv: Cv): PublicProfile {
  const { profile } = cv;
  const role = approvedField(profile, "targetRole");
  return {
    ...optional("role", role),
    ...optional("location", approvedField(profile, "location")),
    ...optional("summary", approvedField(profile, "summary")),
    facts: {
      ...optional("role", role),
      ...optional("available", approvedField(profile, "availability")),
      ...optional("workMode", approvedField(profile, "workMode")),
      ...optional("languages", approvedField(profile, "languages")),
    },
    strengths: chosen(profile.strengths, cv.skills)
      .slice(0, MAX_STRENGTHS)
      .map((skill) => strengthOf(skill, cv)),
    samples: chosen(profile.workSamples, cv.projects).slice(0, MAX_WORK_SAMPLES).map(sampleOf),
    stations: journeyStations(cv).map((entry) => entry.station),
  };
}

/**
 * The stations of the journey: every station with a kind and `publish.profile: true`, in the order of the file, with a
 * neutral ID. A station without a kind cannot be placed on the journey and stays out, even with an approval.
 */
export function journeyStations(cv: Cv): JourneyStation[] {
  return cv.stations
    .filter((station): station is KindedStation => hasKind(station) && station.publish.profile)
    .map((station, index) => ({ record: station.id, station: stationOf(cv, station, `station-${index + 1}`) }));
}

/** A station with a kind; only such a station can stand on the journey and get an AI image. */
export type KindedStation = Station & { kind: StationKind };

export function hasKind(station: Station): station is KindedStation {
  return station.kind !== null;
}

/**
 * A station as the journey shows it, with the given ID, whether or not it is approved: title, organisation and location
 * as place, months, description and the names of the skills approved for the profile that name it as evidence. The
 * preview of the image tool uses it for every station with a kind; the site only for approved ones.
 */
export function stationOf(cv: Cv, station: KindedStation, id: string): PublicStation {
  return {
    id,
    kind: station.kind,
    title: station.title,
    place: station.location === null ? station.organization : `${station.organization}, ${station.location}`,
    from: station.from,
    ...optional("to", station.to),
    text: station.description,
    skills: cv.skills.filter((skill) => skill.publish.profile && skill.evidence.includes(station.id)).map((skill) => skill.name),
    chat: station.publish.chat,
  };
}

/**
 * Short description for the messages of the build: which profile fields and how many strengths, work samples and
 * stations of the journey are approved. It names no value from the file. `null` stands for the template, whose
 * fictional sample profile the site shows instead.
 */
export function describePublicProfile(profile: PublicProfile | null): string {
  if (profile === null) return "fiktives Beispielprofil";
  const parts = [
    ...(["role", "location", "summary"] as const).flatMap((field) => (profile[field] === undefined ? [] : [FIELD_LABELS[field]])),
    ...(["available", "workMode", "languages"] as const).flatMap((field) => (profile.facts[field] === undefined ? [] : [FIELD_LABELS[field]])),
    ...(profile.strengths.length === 0 ? [] : [`${profile.strengths.length} ${profile.strengths.length === 1 ? "Stärke" : "Stärken"}`]),
    ...(profile.samples.length === 0 ? [] : [`${profile.samples.length} ${profile.samples.length === 1 ? "Arbeitsprobe" : "Arbeitsproben"}`]),
    ...(profile.stations.length === 0 ? [] : [`${profile.stations.length} ${profile.stations.length === 1 ? "Station" : "Stationen"} der Reise`]),
  ];
  return parts.length === 0 ? "nichts für das Profil freigegeben" : `freigegeben: ${parts.join(", ")}`;
}

const FIELD_LABELS = { role: "Zielrolle", location: "Ort", summary: "Kurzprofil", available: "Verfügbarkeit", workMode: "Arbeitsweise", languages: "Sprachen" } as const;

function approvedField(profile: Profile, field: "targetRole" | "location" | "summary" | "availability" | "workMode" | "languages"): string | null {
  return profile.publish[field] ? profile[field] : null;
}

/** Records named in `ids`, in this order, that are approved for the profile. Validation has ensured that every ID exists. */
function chosen<T extends Skill | Project | Station>(ids: readonly string[], records: readonly T[]): T[] {
  return ids.flatMap((id) => records.filter((record) => record.id === id && record.publish.profile));
}

function strengthOf(skill: Skill, cv: Cv): PublicStrength {
  const evidence = skill.evidence.flatMap((id) => [...chosen([id], cv.projects).map(projectEvidence), ...chosen([id], cv.stations).map(stationEvidence)]);
  return { title: skill.name, ...optional("text", skill.summary), ...(evidence.length === 0 ? {} : { evidence: evidence[0] }) };
}

function projectEvidence(project: Project): PublicEvidence {
  return { title: project.title, chat: project.publish.chat };
}

function stationEvidence(station: Station): PublicEvidence {
  return { title: station.organization, chat: station.publish.chat };
}

function sampleOf(project: Project): PublicWorkSample {
  return {
    title: project.title,
    summary: project.summary,
    ...optional("year", project.year),
    ...optional("role", project.role),
    ...optional("contribution", project.contribution),
    ...optional("result", project.result),
    ...optional("source", project.sourceUrl),
    chat: project.publish.chat,
  };
}

/** An object with the key only if there is a value, so that a missing field leaves no empty entry. */
function optional<K extends string, V>(key: K, value: V | null): Partial<Record<K, V>> {
  return value === null ? {} : ({ [key]: value } as Record<K, V>);
}
