/**
 * Format und Prüfung der Lebenslaufdaten: eine JSONL-Datei in UTF-8, jede Zeile ein vollständiger JSON-Datensatz mit
 * dem Feld `type`. Aufbau, Pflichtfelder und Typen stehen in docs/Lebenslaufdaten.md.
 */

/** Typen der Datensätze, in der Reihenfolge, in der Meldungen und Dokumentation sie nennen. */
export const RECORD_TYPES = ["profile", "station", "skill", "project", "faq"] as const;
export type RecordType = (typeof RECORD_TYPES)[number];

/** Freigaben für die Veröffentlichung. Ohne ausdrückliches `true` bleibt ein Feld intern. */
export interface Publish {
  displayName: boolean;
}

/** Das eine Profil der Datei. Nur `displayName` kann öffentlich werden, und nur mit `publish.displayName: true`. */
export interface Profile {
  id: string;
  name: string;
  displayName: string | null;
  publish: Publish;
  title: string;
  location: string | null;
  summary: string;
}

/** Berufliche Station; ohne `to` dauert sie an. Monate im Format `JJJJ-MM`. */
export interface Station {
  id: string;
  title: string;
  organization: string;
  location: string | null;
  from: string;
  to: string | null;
  description: string;
}

export interface Skill {
  id: string;
  name: string;
  category: string | null;
}

/** Projekt; `skills` nennt IDs von Fähigkeiten aus derselben Datei. */
export interface Project {
  id: string;
  title: string;
  summary: string;
  role: string | null;
  year: number | null;
  skills: string[];
}

export interface Faq {
  id: string;
  question: string;
  answer: string;
}

/** Vollständig geprüfter Bestand einer Datei. Es gibt ihn nur, wenn jede Zeile gültig ist. */
export interface Cv {
  profile: Profile;
  stations: Station[];
  skills: Skill[];
  projects: Project[];
  faq: Faq[];
}

/**
 * Fehler in einer Datei. `line` ist die Zeilennummer ab 1 (`null` für die ganze Datei), `field` der Name oder Pfad des
 * Feldes. Meldungen nennen nie einen Wert aus der Datei, damit keine Lebenslaufdaten in Protokolle gelangen.
 */
export interface Problem {
  line: number | null;
  field: string | null;
  message: string;
}

/** Ergebnis der Prüfung: der ganze Bestand oder die ersten Fehler und ihre Gesamtzahl, aber nie ein Teilbestand. */
export type CvResult = { ok: true; cv: Cv } | { ok: false; problems: Problem[]; total: number };

/** Höchstzahl gemeldeter Fehler, damit eine ganz falsche Datei das Protokoll nicht füllt. */
export const MAX_PROBLEMS = 20;

/** Höchstlänge des Anzeigenamens. Er ist der einzige öffentliche Wert und steht in einer Zeile von Titel und Protokoll. */
export const MAX_LINE_LENGTH = 80;

type Kind = "id" | "text" | "line" | "month" | "year" | "skillIds" | "publish";
type FieldSpec = { kind: Kind; required: boolean };

const required = (kind: Kind): FieldSpec => ({ kind, required: true });
const optional = (kind: Kind): FieldSpec => ({ kind, required: false });

/** Erlaubte Felder je Typ neben `type`. Unbekannte Felder sind Fehler, damit Tippfehler nicht unbemerkt bleiben. */
const SCHEMA: Record<RecordType, Record<string, FieldSpec>> = {
  profile: {
    id: required("id"),
    name: required("text"),
    displayName: optional("line"),
    publish: optional("publish"),
    title: required("text"),
    location: optional("text"),
    summary: required("text"),
  },
  station: {
    id: required("id"),
    title: required("text"),
    organization: required("text"),
    location: optional("text"),
    from: required("month"),
    to: optional("month"),
    description: required("text"),
  },
  skill: { id: required("id"), name: required("text"), category: optional("text") },
  project: {
    id: required("id"),
    title: required("text"),
    summary: required("text"),
    role: optional("text"),
    year: optional("year"),
    skills: optional("skillIds"),
  },
  faq: { id: required("id"), question: required("text"), answer: required("text") },
};

const MESSAGES: Record<Kind, string> = {
  id: "muss eine ID aus Kleinbuchstaben, Ziffern und einzelnen Bindestrichen sein.",
  text: "muss ein nicht leerer Text sein.",
  line: `muss ein nicht leerer, einzeiliger Text mit höchstens ${MAX_LINE_LENGTH} Zeichen sein.`,
  month: "muss ein Monat im Format JJJJ-MM sein.",
  year: "muss eine ganze Jahreszahl von 1900 bis 2100 sein.",
  skillIds: "muss eine Liste von IDs sein.",
  publish: "muss ein Objekt sein, zum Beispiel {\"displayName\": true}.",
};

const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MONTH = /^\d{4}-(?:0[1-9]|1[0-2])$/;
/** Steuerzeichen und Zeilentrenner, die in einem einzeiligen Text nichts zu suchen haben. */
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;
/** Feldnamen, die eine Meldung nennen darf. Andere Schlüssel könnten selbst Inhalte tragen. */
const PRINTABLE_FIELD = /^[A-Za-z][A-Za-z0-9_]{0,39}$/;

type Fields = Record<string, unknown>;
interface Parsed {
  line: number;
  type: RecordType;
  fields: Fields;
}

/** Prüft eine ganze Datei und liefert den Bestand nur, wenn keine Zeile und kein Querbezug einen Fehler hat. */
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

  // Querbezüge erst prüfen, wenn alle Zeilen gültig sind; sonst entstünden Folgefehler aus übersprungenen Zeilen.
  if (problems.length === 0) checkReferences(records, profileLine, problems);
  if (problems.length > 0) return { ok: false, problems: problems.slice(0, MAX_PROBLEMS), total: problems.length };
  return { ok: true, cv: build(records) };
}

/** Eine Meldung als Text, etwa `Zeile 3, Feld „from“: muss ein Monat im Format JJJJ-MM sein.` */
export function formatProblem(problem: Problem): string {
  if (problem.line === null) return `Datei: ${problem.message}`;
  if (problem.field === null) return `Zeile ${problem.line}: ${problem.message}`;
  return `Zeile ${problem.line}, Feld „${problem.field}“: ${problem.message}`;
}

/** Teilt an jedem Zeilenumbruch (`\n`); ein `\r` am Zeilenende wird beim Lesen der Zeile entfernt. */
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

/** Liest eine Zeile als JSON-Objekt. Leere Zeilen ergeben `null` ohne Fehler. */
function readLine(raw: Uint8Array, line: number, problems: Problem[]): Fields | null {
  let text: string;
  try {
    // Ein Byte-Order-Mark am Anfang entfernt der Decoder; ungültige Bytefolgen sind ein Fehler statt eines Ersatzzeichens.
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
    // Die Meldung von JSON.parse zitiert Teile der Zeile und wird deshalb nicht weitergegeben.
    problems.push({ line, field: null, message: "ist kein gültiges JSON. Jede Zeile muss ein vollständiges JSON-Objekt sein." });
    return null;
  }
  if (!isFields(value)) {
    problems.push({ line, field: null, message: "muss ein JSON-Objekt sein, keine Liste und kein einzelner Wert." });
    return null;
  }
  return value;
}

/** Prüft Typ und Felder eines Datensatzes und liefert den Typ, wenn alles gültig ist. */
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
    checkValue(fields[key], spec.kind, line, key, problems);
  }
  if (type === "station" && problems.length === before && typeof fields.to === "string" && fields.to < (fields.from as string)) {
    problems.push({ line, field: "to", message: "liegt vor dem Monat in „from“." });
  }
  return problems.length === before ? type : null;
}

function checkValue(value: unknown, kind: Kind, line: number, field: string, problems: Problem[]): void {
  switch (kind) {
    case "id":
      if (typeof value !== "string" || !ID.test(value)) problems.push({ line, field, message: MESSAGES.id });
      return;
    case "text":
      if (typeof value !== "string" || value.trim() === "") problems.push({ line, field, message: MESSAGES.text });
      return;
    case "line":
      // Ohne Steuerzeichen kann der Name weder Zeilen im Protokoll vortäuschen noch den Titel umbrechen.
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
    case "skillIds":
      if (!Array.isArray(value)) {
        problems.push({ line, field, message: MESSAGES.skillIds });
        return;
      }
      value.forEach((entry, index) => checkValue(entry, "id", line, `${field}[${index}]`, problems));
      return;
    case "publish":
      checkPublish(value, line, field, problems);
      return;
  }
}

function checkPublish(value: unknown, line: number, field: string, problems: Problem[]): void {
  if (!isFields(value)) {
    problems.push({ line, field, message: MESSAGES.publish });
    return;
  }
  for (const [key, entry] of Object.entries(value)) {
    if (key !== "displayName") problems.push(unknownField(line, key, `in „${field}“`, field));
    else if (typeof entry !== "boolean") problems.push({ line, field: `${field}.displayName`, message: "muss true oder false sein." });
  }
}

function unknownField(line: number, key: string, where: string, parent?: string): Problem {
  if (!PRINTABLE_FIELD.test(key)) return { line, field: parent ?? null, message: `enthält ein unbekanntes Feld ${where}.` };
  return { line, field: parent === undefined ? key : `${parent}.${key}`, message: `ist kein bekanntes Feld ${where}.` };
}

/** Genau ein Profil, und jede Fähigkeit eines Projekts steht als Datensatz `skill` in der Datei. */
function checkReferences(records: Parsed[], profileLine: number | null, problems: Problem[]): void {
  if (profileLine === null) {
    problems.push({ line: null, field: null, message: "enthält kein Profil. Genau ein Datensatz muss den Typ „profile“ haben." });
  }
  const skills = new Set(records.filter((record) => record.type === "skill").map((record) => record.fields.id));
  for (const record of records) {
    if (record.type !== "project") continue;
    const refs = (record.fields.skills ?? []) as string[];
    refs.forEach((ref, index) => {
      if (!skills.has(ref)) problems.push({ line: record.line, field: `skills[${index}]`, message: "verweist auf keine Fähigkeit in dieser Datei." });
    });
  }
}

function build(records: Parsed[]): Cv {
  const of = (type: RecordType) => records.filter((record) => record.type === type).map((record) => record.fields);
  // checkReferences hat sichergestellt, dass es genau ein Profil gibt.
  const [profile] = of("profile");
  return {
    profile: {
      id: profile.id as string,
      name: text(profile.name),
      displayName: optionalText(profile.displayName),
      publish: { displayName: isFields(profile.publish) && profile.publish.displayName === true },
      title: text(profile.title),
      location: optionalText(profile.location),
      summary: text(profile.summary),
    },
    stations: of("station").map((fields) => ({
      id: fields.id as string,
      title: text(fields.title),
      organization: text(fields.organization),
      location: optionalText(fields.location),
      from: fields.from as string,
      to: (fields.to as string | undefined) ?? null,
      description: text(fields.description),
    })),
    skills: of("skill").map((fields) => ({ id: fields.id as string, name: text(fields.name), category: optionalText(fields.category) })),
    projects: of("project").map((fields) => ({
      id: fields.id as string,
      title: text(fields.title),
      summary: text(fields.summary),
      role: optionalText(fields.role),
      year: (fields.year as number | undefined) ?? null,
      skills: (fields.skills as string[] | undefined) ?? [],
    })),
    faq: of("faq").map((fields) => ({ id: fields.id as string, question: text(fields.question), answer: text(fields.answer) })),
  };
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
