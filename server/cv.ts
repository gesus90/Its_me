/**
 * Format and validation of the CV data: a JSONL file in UTF-8, each line a complete JSON record with the field
 * `type`. Structure, required fields and types are described in docs/CVData.md.
 */

/** Record types, in the order in which messages and documentation list them. */
export const RECORD_TYPES = ["profile", "station", "skill", "project", "faq"] as const;
export type RecordType = (typeof RECORD_TYPES)[number];

/**
 * Approval of a record for the public chat. Only with `publish.chat: true` does the RAG import embed the record and store
 * it in Qdrant; without an explicit `true` it stays internal.
 */
export interface ChatPublish {
  chat: boolean;
}

/**
 * Fields of the profile record that the "Profil" view may show, each with an approval of its own in `publish` under the
 * same name. The order is the order of the documentation.
 */
export const PROFILE_FIELDS = ["targetRole", "location", "summary", "availability", "workMode", "languages"] as const;
export type ProfileField = (typeof PROFILE_FIELDS)[number];

/**
 * Approvals of the profile: the display name for the start page title, every field from `PROFILE_FIELDS` for the
 * "Profil" view and the record for the public chat. Without an explicit `true` a field stays internal.
 */
export interface Publish extends ChatPublish, Record<ProfileField, boolean> {
  displayName: boolean;
}

/**
 * Approvals of a station, skill or project: `profile` for the "Profil" view and `chat` for the public chat, independent
 * of each other. Without an explicit `true` the record stays internal.
 */
export interface RecordPublish extends ChatPublish {
  profile: boolean;
}

/**
 * The single profile of the file. Only approved fields can become public: `displayName` on the start page with
 * `publish.displayName: true`, every field from `PROFILE_FIELDS` in the "Profil" view with its own approval. `strengths`
 * and `workSamples` choose skills and projects for the view by their IDs, in this order. `line` is the line number in
 * the file, used only in messages of the import.
 */
export interface Profile {
  id: string;
  line: number;
  name: string;
  displayName: string | null;
  publish: Publish;
  title: string;
  targetRole: string | null;
  location: string | null;
  summary: string;
  availability: string | null;
  workMode: string | null;
  languages: string | null;
  strengths: string[];
  workSamples: string[];
}

/**
 * Kinds of a station on the journey "Von der Schule bis heute": school with its degree, studies, apprenticeship and
 * work. They decide the label, the order among equal starts and the pose of the AI image of the station.
 */
export const STATION_KINDS = ["school", "study", "apprenticeship", "job"] as const;
export type StationKind = (typeof STATION_KINDS)[number];

/**
 * Career station; without `to` it is ongoing. Months in the format `YYYY-MM`. Only a station with a `kind` can appear
 * on the journey of the "Profil" view and get an AI image.
 */
export interface Station {
  id: string;
  line: number;
  publish: RecordPublish;
  kind: StationKind | null;
  title: string;
  organization: string;
  location: string | null;
  from: string;
  to: string | null;
  description: string;
}

/**
 * Skill. As a strength in the profile, `summary` says briefly what it stands for and `evidence` lists the IDs of the
 * projects and stations that demonstrate it; one project can demonstrate several strengths.
 */
export interface Skill {
  id: string;
  line: number;
  publish: RecordPublish;
  name: string;
  category: string | null;
  summary: string | null;
  evidence: string[];
}

/**
 * Project; `skills` lists IDs of skills from the same file. As a work sample, `role`, `contribution` and `result` name
 * your own responsibility, what you did and what came of it; `sourceUrl` is a publishable https address about it.
 */
export interface Project {
  id: string;
  line: number;
  publish: RecordPublish;
  title: string;
  summary: string;
  role: string | null;
  year: number | null;
  skills: string[];
  contribution: string | null;
  result: string | null;
  sourceUrl: string | null;
}

export interface Faq {
  id: string;
  line: number;
  publish: ChatPublish;
  question: string;
  answer: string;
}

/** Fully validated records of a file. They exist only if every line is valid. */
export interface Cv {
  profile: Profile;
  stations: Station[];
  skills: Skill[];
  projects: Project[];
  faq: Faq[];
}

/**
 * Error in a file. `line` is the line number starting at 1 (`null` for the whole file), `field` the name or path of
 * the field. Messages never name a value from the file, so that no CV data ends up in logs.
 */
export interface Problem {
  line: number | null;
  field: string | null;
  message: string;
}

/** Validation result: all records, or the first errors and their total count, but never a partial set. */
export type CvResult = { ok: true; cv: Cv } | { ok: false; problems: Problem[]; total: number };

/** Maximum number of reported errors, so that a completely wrong file does not flood the log. */
export const MAX_PROBLEMS = 20;

/** Maximum length of the display name. It sits on a single line of the title and the log. */
export const MAX_LINE_LENGTH = 80;

/** Maximum length of a source address, so that a link stays a reference and not a container for content. */
export const MAX_URL_LENGTH = 2000;

type Kind = "id" | "text" | "line" | "month" | "year" | "ids" | "url" | "publish" | "stationKind";
type FieldSpec = { kind: Kind; required: boolean };

const required = (kind: Kind): FieldSpec => ({ kind, required: true });
const optional = (kind: Kind): FieldSpec => ({ kind, required: false });

/** Allowed fields per type besides `type`. Unknown fields are errors, so that typos do not go unnoticed. */
const SCHEMA: Record<RecordType, Record<string, FieldSpec>> = {
  profile: {
    id: required("id"),
    name: required("text"),
    displayName: optional("line"),
    publish: optional("publish"),
    title: required("text"),
    targetRole: optional("text"),
    location: optional("text"),
    summary: required("text"),
    availability: optional("text"),
    workMode: optional("text"),
    languages: optional("text"),
    strengths: optional("ids"),
    workSamples: optional("ids"),
  },
  station: {
    id: required("id"),
    kind: optional("stationKind"),
    title: required("text"),
    organization: required("text"),
    location: optional("text"),
    from: required("month"),
    to: optional("month"),
    description: required("text"),
    publish: optional("publish"),
  },
  skill: {
    id: required("id"),
    name: required("text"),
    category: optional("text"),
    summary: optional("text"),
    evidence: optional("ids"),
    publish: optional("publish"),
  },
  project: {
    id: required("id"),
    title: required("text"),
    summary: required("text"),
    role: optional("text"),
    year: optional("year"),
    skills: optional("ids"),
    contribution: optional("text"),
    result: optional("text"),
    sourceUrl: optional("url"),
    publish: optional("publish"),
  },
  faq: { id: required("id"), question: required("text"), answer: required("text"), publish: optional("publish") },
};

/**
 * Approvals per type inside `publish`: the profile approves its display name and each of its profile fields, station,
 * skill and project approve the whole record for the "Profil" view, and every type approves the record for the chat.
 */
const PUBLISH_KEYS: Record<RecordType, readonly string[]> = {
  profile: ["displayName", "chat", ...PROFILE_FIELDS],
  station: ["chat", "profile"],
  skill: ["chat", "profile"],
  project: ["chat", "profile"],
  faq: ["chat"],
};

/** Lists of IDs and the types their entries must refer to, with the message for a reference that leads nowhere. */
const REFERENCES: { type: RecordType; field: string; targets: readonly RecordType[]; message: string; unique: boolean }[] = [
  { type: "project", field: "skills", targets: ["skill"], message: "verweist auf keine Fähigkeit in dieser Datei.", unique: false },
  { type: "profile", field: "strengths", targets: ["skill"], message: "verweist auf keine Fähigkeit in dieser Datei.", unique: true },
  { type: "profile", field: "workSamples", targets: ["project"], message: "verweist auf kein Projekt in dieser Datei.", unique: true },
  { type: "skill", field: "evidence", targets: ["project", "station"], message: "verweist auf kein Projekt und keine Station in dieser Datei.", unique: true },
];

const MESSAGES: Record<Kind, string> = {
  id: "muss eine ID aus Kleinbuchstaben, Ziffern und einzelnen Bindestrichen sein.",
  text: "muss ein nicht leerer Text sein.",
  line: `muss ein nicht leerer, einzeiliger Text mit höchstens ${MAX_LINE_LENGTH} Zeichen sein.`,
  month: "muss ein Monat im Format JJJJ-MM sein.",
  year: "muss eine ganze Jahreszahl von 1900 bis 2100 sein.",
  ids: "muss eine Liste von IDs sein.",
  url: `muss eine https-Adresse ohne Zugangsdaten und Leerzeichen mit höchstens ${MAX_URL_LENGTH} Zeichen sein.`,
  publish: "muss ein Objekt sein, zum Beispiel {\"chat\": true}.",
  stationKind: `muss eine dieser Arten sein: ${STATION_KINDS.join(", ")}.`,
};

const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MONTH = /^\d{4}-(?:0[1-9]|1[0-2])$/;
/** Control characters and line separators that have no place in single-line text. */
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;
/** Field names a message may mention. Other keys could themselves carry content. */
const PRINTABLE_FIELD = /^[A-Za-z][A-Za-z0-9_]{0,39}$/;

type Fields = Record<string, unknown>;
interface Parsed {
  line: number;
  type: RecordType;
  fields: Fields;
}

/** Validates a whole file and returns the records only if no line and no cross-reference has an error. */
export function parseCv(bytes: Uint8Array): CvResult {
  const problems: Problem[] = [];
  const records: Parsed[] = [];
  const ids = new Map<string, number>();
  let profileLine: number | null = null;

  splitLines(bytes).forEach((raw, index) => {
    const line = index + 1;
    const fields = readLine(raw, line, problems);
    if (fields === null) return;
    const type = checkRecord(fields, line, problems);
    if (type === null) return;

    const id = fields.id as string;
    const first = ids.get(id);
    if (first !== undefined) {
      problems.push({ line, field: "id", message: `kommt schon in Zeile ${first} vor.` });
      return;
    }
    ids.set(id, line);
    if (type === "profile") {
      if (profileLine !== null) {
        problems.push({ line, field: "type", message: `zweites Profil. Die Datei darf nur eines enthalten, das erste steht in Zeile ${profileLine}.` });
        return;
      }
      profileLine = line;
    }
    records.push({ line, type, fields });
  });

  // Check cross-references only once all lines are valid; otherwise skipped lines would cause follow-up errors.
  if (problems.length === 0) checkReferences(records, profileLine, problems);
  if (problems.length > 0) return { ok: false, problems: problems.slice(0, MAX_PROBLEMS), total: problems.length };
  return { ok: true, cv: build(records) };
}

/** A message as text, such as `Zeile 3, Feld „from“: muss ein Monat im Format JJJJ-MM sein.` */
export function formatProblem(problem: Problem): string {
  if (problem.line === null) return `Datei: ${problem.message}`;
  if (problem.field === null) return `Zeile ${problem.line}: ${problem.message}`;
  return `Zeile ${problem.line}, Feld „${problem.field}“: ${problem.message}`;
}

/** Splits at every line break (`\n`); a trailing `\r` is removed when the line is read. */
function splitLines(bytes: Uint8Array): Uint8Array[] {
  const lines: Uint8Array[] = [];
  let start = 0;
  for (let end = bytes.indexOf(0x0a); end !== -1; end = bytes.indexOf(0x0a, start)) {
    lines.push(bytes.subarray(start, end));
    start = end + 1;
  }
  lines.push(bytes.subarray(start));
  return lines;
}

/** Reads a line as a JSON object. Empty lines yield `null` without an error. */
function readLine(raw: Uint8Array, line: number, problems: Problem[]): Fields | null {
  let text: string;
  try {
    // The decoder strips a leading byte order mark; invalid byte sequences are an error instead of a replacement character.
    text = new TextDecoder("utf-8", { fatal: true }).decode(raw).replace(/\r$/, "");
  } catch {
    problems.push({ line, field: null, message: "ist kein gültiges UTF-8." });
    return null;
  }
  if (text.trim() === "") return null;

  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    // The JSON.parse message quotes parts of the line and is therefore not passed on.
    problems.push({ line, field: null, message: "ist kein gültiges JSON. Jede Zeile muss ein vollständiges JSON-Objekt sein." });
    return null;
  }
  if (!isFields(value)) {
    problems.push({ line, field: null, message: "muss ein JSON-Objekt sein, keine Liste und kein einzelner Wert." });
    return null;
  }
  return value;
}

/** Validates the type and fields of a record and returns the type if everything is valid. */
function checkRecord(fields: Fields, line: number, problems: Problem[]): RecordType | null {
  if (!Object.hasOwn(fields, "type")) {
    problems.push({ line, field: "type", message: "fehlt." });
    return null;
  }
  const type = RECORD_TYPES.find((entry) => entry === fields.type);
  if (type === undefined) {
    problems.push({ line, field: "type", message: `muss einer dieser Typen sein: ${RECORD_TYPES.join(", ")}.` });
    return null;
  }

  const before = problems.length;
  const schema = SCHEMA[type];
  for (const key of Object.keys(fields)) {
    if (key !== "type" && !Object.hasOwn(schema, key)) problems.push(unknownField(line, key, `für den Typ „${type}“`));
  }
  for (const [key, spec] of Object.entries(schema)) {
    if (!Object.hasOwn(fields, key)) {
      if (spec.required) problems.push({ line, field: key, message: "fehlt." });
      continue;
    }
    checkValue(fields[key], spec.kind, line, key, problems, type);
  }
  if (type === "station" && problems.length === before && typeof fields.to === "string" && fields.to < (fields.from as string)) {
    problems.push({ line, field: "to", message: "liegt vor dem Monat in „from“." });
  }
  return problems.length === before ? type : null;
}

function checkValue(value: unknown, kind: Kind, line: number, field: string, problems: Problem[], type: RecordType): void {
  switch (kind) {
    case "id":
      if (typeof value !== "string" || !ID.test(value)) problems.push({ line, field, message: MESSAGES.id });
      return;
    case "text":
      if (typeof value !== "string" || value.trim() === "") problems.push({ line, field, message: MESSAGES.text });
      return;
    case "line":
      // Without control characters the name can neither fake log lines nor break the title onto a new line.
      if (typeof value !== "string" || value.trim() === "" || CONTROL.test(value) || value.trim().length > MAX_LINE_LENGTH) {
        problems.push({ line, field, message: MESSAGES.line });
      }
      return;
    case "month":
      if (typeof value !== "string" || !MONTH.test(value)) problems.push({ line, field, message: MESSAGES.month });
      return;
    case "year":
      if (!Number.isInteger(value) || (value as number) < 1900 || (value as number) > 2100) problems.push({ line, field, message: MESSAGES.year });
      return;
    case "ids":
      if (!Array.isArray(value)) {
        problems.push({ line, field, message: MESSAGES.ids });
        return;
      }
      value.forEach((entry, index) => checkValue(entry, "id", line, `${field}[${index}]`, problems, type));
      return;
    case "url":
      if (!isSourceUrl(value)) problems.push({ line, field, message: MESSAGES.url });
      return;
    case "publish":
      checkPublish(value, line, field, problems, PUBLISH_KEYS[type]);
      return;
    case "stationKind":
      if (!STATION_KINDS.some((kind) => kind === value)) problems.push({ line, field, message: MESSAGES.stationKind });
      return;
  }
}

function checkPublish(value: unknown, line: number, field: string, problems: Problem[], allowed: readonly string[]): void {
  if (!isFields(value)) {
    problems.push({ line, field, message: MESSAGES.publish });
    return;
  }
  for (const [key, entry] of Object.entries(value)) {
    if (!allowed.includes(key)) problems.push(unknownField(line, key, `in „${field}“`, field));
    else if (typeof entry !== "boolean") problems.push({ line, field: `${field}.${key}`, message: "muss true oder false sein." });
  }
}

function unknownField(line: number, key: string, where: string, parent?: string): Problem {
  if (!PRINTABLE_FIELD.test(key)) return { line, field: parent ?? null, message: `enthält ein unbekanntes Feld ${where}.` };
  return { line, field: parent === undefined ? key : `${parent}.${key}`, message: `ist kein bekanntes Feld ${where}.` };
}

/**
 * Exactly one profile, and every ID in a list refers to a record of the expected type in the same file: skills of a
 * project and strengths of the profile to skills, work samples to projects, evidence of a skill to projects or stations.
 * Strengths, work samples and evidence name every record only once.
 */
function checkReferences(records: Parsed[], profileLine: number | null, problems: Problem[]): void {
  if (profileLine === null) {
    problems.push({ line: null, field: null, message: "enthält kein Profil. Genau ein Datensatz muss den Typ „profile“ haben." });
  }
  const types = new Map(records.map((record) => [record.fields.id as string, record.type]));
  for (const record of records) {
    for (const { type, field, targets, message, unique } of REFERENCES) {
      if (record.type !== type) continue;
      const seen = new Set<string>();
      ((record.fields[field] ?? []) as string[]).forEach((ref, index) => {
        const target = types.get(ref);
        if (target === undefined || !targets.includes(target)) problems.push({ line: record.line, field: `${field}[${index}]`, message });
        else if (unique && seen.has(ref)) problems.push({ line: record.line, field: `${field}[${index}]`, message: "kommt in dieser Liste schon vor." });
        seen.add(ref);
      });
    }
  }
}

function build(records: Parsed[]): Cv {
  const of = (type: RecordType) => records.filter((record) => record.type === type).map((record): Fields & { line: number } => ({ ...record.fields, line: record.line }));
  // checkReferences has ensured that there is exactly one profile.
  const [profile] = of("profile");
  return {
    profile: {
      id: profile.id as string,
      line: profile.line,
      name: text(profile.name),
      displayName: optionalText(profile.displayName),
      publish: {
        displayName: approved(profile.publish, "displayName"),
        chat: approved(profile.publish, "chat"),
        ...(Object.fromEntries(PROFILE_FIELDS.map((field) => [field, approved(profile.publish, field)])) as Record<ProfileField, boolean>),
      },
      title: text(profile.title),
      targetRole: optionalText(profile.targetRole),
      location: optionalText(profile.location),
      summary: text(profile.summary),
      availability: optionalText(profile.availability),
      workMode: optionalText(profile.workMode),
      languages: optionalText(profile.languages),
      strengths: ids(profile.strengths),
      workSamples: ids(profile.workSamples),
    },
    stations: of("station").map((fields) => ({
      id: fields.id as string,
      line: fields.line,
      publish: recordPublish(fields.publish),
      kind: (fields.kind as StationKind | undefined) ?? null,
      title: text(fields.title),
      organization: text(fields.organization),
      location: optionalText(fields.location),
      from: fields.from as string,
      to: (fields.to as string | undefined) ?? null,
      description: text(fields.description),
    })),
    skills: of("skill").map((fields) => ({
      id: fields.id as string,
      line: fields.line,
      publish: recordPublish(fields.publish),
      name: text(fields.name),
      category: optionalText(fields.category),
      summary: optionalText(fields.summary),
      evidence: ids(fields.evidence),
    })),
    projects: of("project").map((fields) => ({
      id: fields.id as string,
      line: fields.line,
      publish: recordPublish(fields.publish),
      title: text(fields.title),
      summary: text(fields.summary),
      role: optionalText(fields.role),
      year: (fields.year as number | undefined) ?? null,
      skills: ids(fields.skills),
      contribution: optionalText(fields.contribution),
      result: optionalText(fields.result),
      sourceUrl: optionalText(fields.sourceUrl),
    })),
    faq: of("faq").map((fields) => ({
      id: fields.id as string,
      line: fields.line,
      publish: { chat: approved(fields.publish, "chat") },
      question: text(fields.question),
      answer: text(fields.answer),
    })),
  };
}

/** An approval counts only as an explicit `true`; a missing `publish` object or a missing key approves nothing. */
function approved(publish: unknown, key: string): boolean {
  return isFields(publish) && publish[key] === true;
}

function recordPublish(publish: unknown): RecordPublish {
  return { chat: approved(publish, "chat"), profile: approved(publish, "profile") };
}

function ids(value: unknown): string[] {
  return (value as string[] | undefined) ?? [];
}

/**
 * A publishable source address: https only, without user name or password, without whitespace or control characters
 * and at most `MAX_URL_LENGTH` characters long, so that the link names a public page and carries no access data.
 */
function isSourceUrl(value: unknown): boolean {
  if (typeof value !== "string" || value.length > MAX_URL_LENGTH || /\s/.test(value) || CONTROL.test(value)) return false;
  const url = URL.parse(value);
  return url !== null && url.protocol === "https:" && url.username === "" && url.password === "";
}

function text(value: unknown): string {
  return (value as string).trim();
}

function optionalText(value: unknown): string | null {
  return typeof value === "string" ? value.trim() : null;
}

function isFields(value: unknown): value is Fields {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
