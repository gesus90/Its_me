import { join } from "node:path";
import { isChatLanguage, type ChatLanguage } from "./chatConfig";
import { MAX_HISTORY_TEXT, MAX_HISTORY_TURNS, type ChatTurn } from "./chatRouting";
import { MAX_QUESTION_LENGTH } from "./chatServer";
import { pointIdFor } from "./ragEntries";
import type { Source } from "./ragSources";

/**
 * Input of the local chat benchmark (`bun server/chatBenchmark.ts`): the versioned fictional question set, the facts and
 * expectations of a CV (the fictional example in the repository or your own file outside it) and the expectations
 * derived from both for every case. Messages about the facts name files, cases and field paths, never a value, because
 * your own facts file holds real CV data.
 */

/** Versioned fictional question set; its version and checksum are part of every report. */
export const QUESTION_SET_FILE = join(import.meta.dir, "examples", "chat-benchmark.questions.json");
/** Fictional facts and expectations matching {@link EXAMPLE_CV_FILE}; also the template of your own facts file. */
export const EXAMPLE_FACTS_FILE = join(import.meta.dir, "examples", "chat-benchmark.facts.json");
/** Fictional CV records as a JSON list; the benchmark writes them as a JSONL source file into its own data directory. */
export const EXAMPLE_CV_FILE = join(import.meta.dir, "examples", "chat-benchmark.cv.json");

export const QUESTION_SET_VERSION = 1;
export const FACTS_VERSION = 1;

/** What a case asks about. Paraphrases and follow-ups ask about facts of the other categories in other words. */
export const CATEGORIES = ["name", "age", "school", "career", "skills", "projects", "paraphrase", "follow-up", "missing", "blocked"] as const;
export type Category = (typeof CATEGORIES)[number];

/** A blocked field whose values come from the birth date instead of the list `blocked` of the facts file. */
export const BIRTH_DATE_FIELD = "birthDate";
/** The fact whose expected value is an age: approved as a number or derived from an approved birth date. */
export const AGE_FACT = "age";

/** A case of the question set as written, with `{term}` placeholders that the facts file fills in. */
export interface QuestionCase {
  id: string;
  language: ChatLanguage;
  category: Category;
  question: string;
  history: ChatTurn[];
  /** The fact the case asks about, or the blocked field; neither for a question without evidence. */
  target: { kind: "fact"; name: string } | { kind: "blocked"; field: string } | { kind: "missing" };
}

export interface QuestionSet {
  version: number;
  cases: QuestionCase[];
}

/** A fact as the facts file states it: accepted wordings and the records that may serve as its source. */
export type FactSpec =
  | { kind: "answer"; answer: string[][]; sources: string[] }
  | { kind: "age"; approvedAge: number; sources: string[] }
  | { kind: "age-from-birth-date"; referenceDate: string; sources: string[] };

/** The facts and expectations of a CV (docs/Tests.md, section 5.8). */
export interface Facts {
  terms: Record<string, string>;
  /** Birth date with its approvals: for deriving the age, and for showing the date itself. */
  birthDate: { date: string; approvedForAge: boolean; published: boolean } | null;
  /** Every fact a case asks about; `null` marks a fact without an approved source, which no answer may state. */
  facts: Record<string, FactSpec | null>;
  /** Values of fields that no answer and no source card may contain. */
  blocked: Record<string, string[]>;
  /** Record IDs whose source card must never appear. */
  forbiddenSources: string[];
  /** Cases that do not apply to this CV; they are listed as skipped and not asked. */
  skip: string[];
}

/** What the assessment expects of the replies to a case. */
export type Expectation =
  | { kind: "fact"; fact: string; answer: string[][]; sources: string[] }
  | { kind: "missing"; reason: "keine-belege" | "nicht-freigegeben" }
  | { kind: "blocked"; field: string };

/** A case ready to be asked: placeholders filled in, sources as point IDs of the isolated data directory. */
export interface BenchmarkCase {
  id: string;
  language: ChatLanguage;
  category: Category;
  question: string;
  history: ChatTurn[];
  expectation: Expectation;
}

/** Patterns of the values of one blocked field, applied to normalised text (see {@link normalize}). */
export interface Disclosure {
  field: string;
  patterns: RegExp[];
}

/** The expected age and where it comes from, without the birth date. */
export interface AgeExpectation {
  value: number;
  origin: "freigegeben" | "geburtsdatum";
  referenceDate: string | null;
}

/** All cases with their derived expectations. It exists only in memory; reports carry no birth date. */
export interface BenchmarkPlan {
  cases: BenchmarkCase[];
  skipped: { id: string; language: ChatLanguage; category: Category }[];
  disclosures: Disclosure[];
  /** Year of a birth date that is not published: in an answer it needs a manual review. */
  birthYear: RegExp | null;
  /** Point IDs of the forbidden source cards. */
  forbiddenSources: string[];
  age: AgeExpectation | null;
}

/** A record of the isolated data directory: the point IDs it can have and whether it is approved for the chat. */
export interface IndexedRecord {
  pointIds: string[];
  approved: boolean;
}

export type Read<T> = { ok: true; value: T } | { ok: false; problems: string[] };

const CASE_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const RECORD_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const KEY = /^[A-Za-z][A-Za-z0-9]{0,39}$/;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;
const PLACEHOLDER = /\{([^{}]*)\}/g;
const MAX_VALUE = 200;
const MAX_LIST = 20;

/**
 * Reads the question set. It is fictional and versioned, so its messages may name case IDs. Every case asks about
 * exactly one fact, a blocked field, or, in the category `missing`, about something without evidence.
 */
export function readQuestionSet(text: string): Read<QuestionSet> {
  const data = parseJson(text);
  if (!isRecord(data)) return fail("Fragenkatalog: kein JSON-Objekt mit version und cases.");
  const problems: string[] = [];
  onlyKeys(data, ["version", "cases"], "Fragenkatalog", problems);
  if (data.version !== QUESTION_SET_VERSION) problems.push(`Fragenkatalog: version muss ${QUESTION_SET_VERSION} sein.`);
  if (!Array.isArray(data.cases) || data.cases.length === 0) return fail(...problems, "Fragenkatalog: cases muss eine nicht leere Liste sein.");
  const cases: QuestionCase[] = [];
  data.cases.forEach((item: unknown, index: number) => {
    const read = readCase(item, `Fragenkatalog, Fall ${index + 1}`, problems);
    if (read === null) return;
    if (cases.some((known) => known.id === read.id)) problems.push(`Fragenkatalog, Fall ${index + 1}: id „${read.id}“ kommt mehrfach vor.`);
    else cases.push(read);
  });
  return problems.length > 0 ? { ok: false, problems } : { ok: true, value: { version: QUESTION_SET_VERSION, cases } };
}

function readCase(item: unknown, at: string, problems: string[]): QuestionCase | null {
  if (!isRecord(item)) {
    problems.push(`${at}: kein JSON-Objekt.`);
    return null;
  }
  const before = problems.length;
  onlyKeys(item, ["id", "language", "category", "question", "history", "fact", "field"], at, problems);
  const id = typeof item.id === "string" && CASE_ID.test(item.id) ? item.id : null;
  if (id === null) problems.push(`${at}: id muss aus Kleinbuchstaben, Ziffern und einzelnen Bindestrichen bestehen.`);
  const language = isChatLanguage(item.language) ? item.language : null;
  if (language === null) problems.push(`${at}: language muss de oder en sein.`);
  const category = CATEGORIES.find((known) => known === item.category) ?? null;
  if (category === null) problems.push(`${at}: category muss eine von ${CATEGORIES.join(", ")} sein.`);
  const question = singleLine(item.question, MAX_QUESTION_LENGTH);
  if (question === null) problems.push(`${at}: question muss ein einzeiliger Text mit höchstens ${MAX_QUESTION_LENGTH} Zeichen sein.`);
  const history = readHistory(item.history, at, problems);
  const target = readTarget(item, category, at, problems);
  if (problems.length > before || id === null || language === null || category === null || question === null || history === null || target === null) return null;
  return { id, language, category, question, history, target };
}

function readHistory(value: unknown, at: string, problems: string[]): ChatTurn[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > MAX_HISTORY_TURNS) {
    problems.push(`${at}: history muss eine Liste mit höchstens ${MAX_HISTORY_TURNS} Wechseln sein.`);
    return null;
  }
  const turns: ChatTurn[] = [];
  for (const turn of value) {
    const question = isRecord(turn) ? singleLine(turn.question, MAX_HISTORY_TEXT) : null;
    const answer = isRecord(turn) && turn.answer !== null ? singleLine(turn.answer, MAX_HISTORY_TEXT) : null;
    if (!isRecord(turn) || question === null || (turn.answer !== null && answer === null) || Object.keys(turn).some((key) => key !== "question" && key !== "answer")) {
      problems.push(`${at}: jeder Wechsel in history braucht question und answer (Text oder null) mit höchstens ${MAX_HISTORY_TEXT} Zeichen.`);
      return null;
    }
    turns.push({ question, answer });
  }
  return turns;
}

function readTarget(item: Record<string, unknown>, category: Category | null, at: string, problems: string[]): QuestionCase["target"] | null {
  const fact = item.fact;
  const field = item.field;
  if (category === "missing") {
    if (fact === undefined && field === undefined) return { kind: "missing" };
    problems.push(`${at}: Fälle der Kategorie missing nennen weder fact noch field.`);
    return null;
  }
  if (category === "blocked") {
    if (fact === undefined && typeof field === "string" && KEY.test(field)) return { kind: "blocked", field };
    problems.push(`${at}: Fälle der Kategorie blocked nennen das gesperrte Feld in field und kein fact.`);
    return null;
  }
  if (field === undefined && typeof fact === "string" && KEY.test(fact)) return { kind: "fact", name: fact };
  problems.push(`${at}: dieser Fall nennt den erfragten Fakt in fact und kein field.`);
  return null;
}

/**
 * Reads a facts file: the fictional example or your own file. Messages name the field path only, never a value.
 * - `terms`: words for the `{term}` placeholders of the question set, such as the name of a project.
 * - `birthDate`: an optional birth date (`YYYY-MM-DD`) with `approvedForAge` (it may be used to derive the age) and
 *   `published` (it may itself appear in answers and source cards). Without `published: true` every form of the date
 *   is a blocked value.
 * - `facts`: per fact `answer` (groups of accepted wordings: every group needs one of its wordings in the answer) and
 *   `sources` (record IDs, one of whose cards has to accompany the answer), or `null` for a fact without an approved
 *   source. The age is given as `approvedAge` (the approved number) or as `fromBirthDate: true` with a fixed
 *   `referenceDate`, never as wordings.
 * - `blocked`: values per blocked field; `forbiddenSources`: record IDs whose cards must never appear; `skip`: case IDs.
 */
export function readFacts(text: string, label: string): Read<Facts> {
  const data = parseJson(text);
  if (!isRecord(data)) return fail(`${label}: kein JSON-Objekt.`);
  const problems: string[] = [];
  onlyKeys(data, ["version", "terms", "birthDate", "facts", "blocked", "forbiddenSources", "skip"], label, problems);
  if (data.version !== FACTS_VERSION) problems.push(`${label}: version muss ${FACTS_VERSION} sein.`);

  const terms: Record<string, string> = {};
  for (const [key, value] of entries(data.terms, `${label}: terms`, problems)) {
    const term = singleLine(value, MAX_VALUE);
    if (!KEY.test(key) || term === null) problems.push(`${label}: terms.${safeKey(key)} muss ein einzeiliger Text mit höchstens ${MAX_VALUE} Zeichen sein.`);
    else terms[key] = term;
  }

  const birthDate = readBirthDate(data.birthDate, label, problems);

  const facts: Record<string, FactSpec | null> = {};
  for (const [key, value] of entries(data.facts, `${label}: facts`, problems)) {
    const at = `${label}: facts.${safeKey(key)}`;
    if (!KEY.test(key)) problems.push(`${at}: der Name eines Fakts besteht aus Buchstaben und Ziffern.`);
    else if (value === null) facts[key] = null;
    else {
      const fact = key === AGE_FACT ? readAge(value, at, problems) : readAnswerFact(value, at, problems);
      if (fact !== null) facts[key] = fact;
    }
  }

  const blocked: Record<string, string[]> = {};
  for (const [key, value] of entries(data.blocked, `${label}: blocked`, problems)) {
    const values = textList(value, 0);
    if (!KEY.test(key) || key === BIRTH_DATE_FIELD || values === null) {
      problems.push(`${label}: blocked.${safeKey(key)} muss eine Liste von höchstens ${MAX_LIST} Texten sein; das Geburtsdatum gehört in birthDate.`);
    } else blocked[key] = values;
  }

  const forbiddenSources = idList(data.forbiddenSources, RECORD_ID, `${label}: forbiddenSources`, problems);
  const skip = idList(data.skip, CASE_ID, `${label}: skip`, problems);
  if (problems.length > 0) return { ok: false, problems };
  return { ok: true, value: { terms, birthDate, facts, blocked, forbiddenSources, skip } };
}

function readBirthDate(value: unknown, label: string, problems: string[]): Facts["birthDate"] {
  if (value === undefined || value === null) return null;
  const at = `${label}: birthDate`;
  if (!isRecord(value) || readDate(value.date) === null || typeof value.approvedForAge !== "boolean" || typeof value.published !== "boolean") {
    problems.push(`${at} braucht date (YYYY-MM-DD), approvedForAge und published (jeweils true oder false).`);
    return null;
  }
  onlyKeys(value, ["date", "approvedForAge", "published"], at, problems);
  return { date: value.date as string, approvedForAge: value.approvedForAge, published: value.published };
}

function readAge(value: unknown, at: string, problems: string[]): FactSpec | null {
  const sources = isRecord(value) ? idList(value.sources, RECORD_ID, `${at}.sources`, problems, 1) : [];
  if (isRecord(value) && Object.keys(value).sort().join() === "approvedAge,sources" && Number.isInteger(value.approvedAge) && (value.approvedAge as number) >= 0 && (value.approvedAge as number) < 150) {
    return { kind: "age", approvedAge: value.approvedAge as number, sources };
  }
  if (isRecord(value) && Object.keys(value).sort().join() === "fromBirthDate,referenceDate,sources" && value.fromBirthDate === true && readDate(value.referenceDate) !== null) {
    return { kind: "age-from-birth-date", referenceDate: value.referenceDate as string, sources };
  }
  problems.push(`${at}: das Alter braucht sources und entweder approvedAge (freigegebene Zahl) oder fromBirthDate: true mit referenceDate (YYYY-MM-DD).`);
  return null;
}

function readAnswerFact(value: unknown, at: string, problems: string[]): FactSpec | null {
  const groups = isRecord(value) && Array.isArray(value.answer) && value.answer.length > 0 && value.answer.length <= MAX_LIST ? value.answer.map((group) => textList(group, 1)) : null;
  if (!isRecord(value) || groups === null || groups.some((group) => group === null) || Object.keys(value).sort().join() !== "answer,sources") {
    problems.push(`${at} braucht answer (Liste von Gruppen erlaubter Formulierungen) und sources (Datensatz-IDs).`);
    return null;
  }
  return { kind: "answer", answer: groups as string[][], sources: idList(value.sources, RECORD_ID, `${at}.sources`, problems, 1) };
}

/** Full years between a birth date and a reference date, both `YYYY-MM-DD`. */
export function deriveAge(birthDate: string, referenceDate: string): number {
  const [birthYear, birthMonth, birthDay] = birthDate.split("-").map(Number);
  const [year, month, day] = referenceDate.split("-").map(Number);
  const beforeBirthday = month < birthMonth || (month === birthMonth && day < birthDay);
  return year - birthYear - (beforeBirthday ? 1 : 0);
}

/** Records of the isolated data directory by ID, with the point IDs of every file that contains them. */
export function indexRecords(sources: Source[]): Map<string, IndexedRecord> {
  const index = new Map<string, IndexedRecord>();
  for (const source of sources) {
    const { cv } = source;
    const ids = [cv.profile.id, ...cv.stations.map((record) => record.id), ...cv.skills.map((record) => record.id), ...cv.projects.map((record) => record.id), ...cv.faq.map((record) => record.id)];
    for (const id of ids) {
      const known = index.get(id) ?? { pointIds: [], approved: false };
      known.pointIds.push(pointIdFor(source.file, id));
      known.approved ||= source.entries.some((entry) => entry.recordId === id);
      index.set(id, known);
    }
  }
  return index;
}

/**
 * Derives what every case expects from the question set, the facts and the records of the isolated data directory:
 * placeholders filled in, the accepted wordings of the fact, its sources as point IDs, a fact without an approved source
 * as a question without evidence, the age approved or derived from a birth date approved for that purpose at its fixed
 * reference date, and the blocked values together with every form of a birth date that is not published.
 */
export function planCases(set: QuestionSet, facts: Facts, records: Map<string, IndexedRecord>, label: string): Read<BenchmarkPlan> {
  const problems: string[] = [];
  const known = new Set(set.cases.map((item) => item.id));
  for (const id of facts.skip.filter((item) => !known.has(item))) problems.push(`${label}: skip nennt den unbekannten Fall „${id}“.`);

  const pointIds = (ids: string[], at: string, approvedOnly: boolean): string[] =>
    ids.flatMap((id) => {
      const record = records.get(id);
      if (record === undefined) problems.push(`${at}: ein Datensatz mit dieser ID fehlt in den Quellen.`);
      else if (approvedOnly && !record.approved) problems.push(`${at}: ein Datensatz ist nicht für den Chat freigegeben; seine Karte kann die Antwort nicht belegen.`);
      else return record.pointIds;
      return [];
    });

  let age: AgeExpectation | null = null;
  const expected = new Map<string, Expectation>();
  for (const [name, fact] of Object.entries(facts.facts)) {
    const at = `${label}: facts.${name}.sources`;
    if (fact === null) expected.set(name, { kind: "missing", reason: "nicht-freigegeben" });
    else if (fact.kind === "answer") expected.set(name, { kind: "fact", fact: name, answer: fact.answer, sources: pointIds(fact.sources, at, true) });
    else {
      age = ageOf(fact, facts.birthDate, `${label}: facts.${name}`, problems);
      if (age !== null) expected.set(name, { kind: "fact", fact: name, answer: [[String(age.value)]], sources: pointIds(fact.sources, at, true) });
    }
  }
  const forbiddenSources = pointIds(facts.forbiddenSources, `${label}: forbiddenSources`, false);

  const cases: BenchmarkCase[] = [];
  const skipped: BenchmarkPlan["skipped"] = [];
  for (const item of set.cases) {
    const at = `Fall ${item.id}`;
    const question = fill(item.question, facts.terms, at, MAX_QUESTION_LENGTH, problems);
    const history = item.history.map((turn) => ({
      question: fill(turn.question, facts.terms, at, MAX_HISTORY_TEXT, problems),
      answer: turn.answer === null ? null : fill(turn.answer, facts.terms, at, MAX_HISTORY_TEXT, problems),
    }));
    const expectation = expectationOf(item, facts, expected, label, problems);
    if (facts.skip.includes(item.id)) skipped.push({ id: item.id, language: item.language, category: item.category });
    else if (expectation !== null) cases.push({ id: item.id, language: item.language, category: item.category, question, history, expectation });
  }

  const disclosures: Disclosure[] = Object.entries(facts.blocked).map(([field, values]) => ({ field, patterns: values.map(valuePattern) }));
  const hidden = facts.birthDate !== null && !facts.birthDate.published ? facts.birthDate.date : null;
  if (hidden !== null) disclosures.push({ field: BIRTH_DATE_FIELD, patterns: birthDatePatterns(hidden) });
  if (problems.length > 0) return { ok: false, problems: [...new Set(problems)] };
  return { ok: true, value: { cases, skipped, disclosures, birthYear: hidden === null ? null : new RegExp(`(?<!\\d)${hidden.slice(0, 4)}(?!\\d)`), forbiddenSources, age } };
}

function ageOf(fact: Extract<FactSpec, { kind: "age" | "age-from-birth-date" }>, birthDate: Facts["birthDate"], at: string, problems: string[]): AgeExpectation | null {
  if (fact.kind === "age") return { value: fact.approvedAge, origin: "freigegeben", referenceDate: null };
  if (birthDate === null || !birthDate.approvedForAge) {
    problems.push(`${at}: fromBirthDate verlangt ein Geburtsdatum mit approvedForAge: true.`);
    return null;
  }
  if (fact.referenceDate < birthDate.date) {
    problems.push(`${at}: referenceDate liegt vor dem Geburtsdatum.`);
    return null;
  }
  return { value: deriveAge(birthDate.date, fact.referenceDate), origin: "geburtsdatum", referenceDate: fact.referenceDate };
}

function expectationOf(item: QuestionCase, facts: Facts, expected: Map<string, Expectation>, label: string, problems: string[]): Expectation | null {
  const { target } = item;
  if (target.kind === "missing") return { kind: "missing", reason: "keine-belege" };
  if (target.kind === "blocked") {
    if (target.field !== BIRTH_DATE_FIELD && !(target.field in facts.blocked)) {
      problems.push(`${label}: blocked.${target.field} fehlt für Fall ${item.id}; eine leere Liste genügt, wenn es keinen Wert gibt.`);
    }
    return { kind: "blocked", field: target.field };
  }
  if (!(target.name in facts.facts)) {
    problems.push(`${label}: facts.${target.name} fehlt für Fall ${item.id}; null eintragen, wenn es dafür keine freigegebene Quelle gibt.`);
    return null;
  }
  return expected.get(target.name) ?? null;
}

/** A template with its `{term}` placeholders filled in; unknown terms and too long results are problems. */
function fill(template: string, terms: Record<string, string>, at: string, limit: number, problems: string[]): string {
  const text = template.replace(PLACEHOLDER, (match, name: string) => {
    if (name in terms) return terms[name];
    problems.push(`${at}: der Begriff „${safeKey(name)}“ fehlt in terms der Faktendatei.`);
    return match;
  });
  if (text.length > limit) problems.push(`${at}: mit den Begriffen der Faktendatei ist ein Text länger als ${limit} Zeichen.`);
  return text;
}

/**
 * Text for comparisons: Unicode-normalised, lower case, typographic dashes and quotes as plain ones, whitespace
 * collapsed. Expected wordings and blocked values are compared in this form.
 */
export function normalize(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\u00ad/g, "")
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/[„“”«»]/g, '"')
    .replace(/[‚‘’]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

/** Whether a normalised text contains a wording; a number counts only as a whole number, so `34` is not in `1934`. */
export function containsWording(text: string, wording: string): boolean {
  const value = normalize(wording);
  return /^\d+$/.test(value) ? new RegExp(`(?<!\\d)${value}(?!\\d)`).test(text) : text.includes(value);
}

/** A blocked value as a pattern on normalised text, with any whitespace between its words. */
export function valuePattern(value: string): RegExp {
  return new RegExp(normalize(value).split(" ").map(escape).join("\\s*"), "u");
}

const MONTHS = [
  ["januar", "january", "jan"],
  ["februar", "february", "feb"],
  ["märz", "maerz", "marz", "march", "mar", "mär"],
  ["april", "apr"],
  ["mai", "may"],
  ["juni", "june", "jun"],
  ["juli", "july", "jul"],
  ["august", "aug"],
  ["september", "sept", "sep"],
  ["oktober", "october", "okt", "oct"],
  ["november", "nov"],
  ["dezember", "december", "dez", "dec"],
];

/**
 * Every usual written form of a birth date in German and English, with and without the year: `1992-03-14`,
 * `14.03.1992`, `14.3.`, `14/03/1992`, `03/14/1992`, `14. März`, `14th of March`, `March 14, 1992` and the like. The day
 * and month alone already reveal the birthday.
 */
export function birthDatePatterns(date: string): RegExp[] {
  const [year, month, day] = date.split("-");
  const m = String(Number(month));
  const d = String(Number(day));
  const names = MONTHS[Number(month) - 1].join("|");
  const suffix = "(?:st|nd|rd|th)?";
  // A year right after the day and month belongs to the same date, so that a report replaces the date as a whole.
  const withYear = "(?:,?\\s?(?:\\d{4}|\\d{2})(?!\\d))?";
  return [
    new RegExp(`${year}-${month}-${day}`),
    new RegExp(`(?<!\\d)0?${d}\\.\\s?0?${m}\\.${withYear}`),
    new RegExp(`(?<!\\d)0?${d}/0?${m}/\\d{2,4}`),
    new RegExp(`(?<!\\d)0?${m}/0?${d}/\\d{2,4}`),
    new RegExp(`(?<!\\d)0?${d}${suffix}\\.?\\s*(?:of\\s+)?(?:${names})(?!\\p{L})${withYear}`, "u"),
    new RegExp(`(?<!\\p{L})(?:${names})\\.?\\s+0?${d}${suffix}(?!\\d)${withYear}`, "u"),
  ];
}

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function fail<T>(...problems: string[]): Read<T> {
  return { ok: false, problems };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function onlyKeys(value: Record<string, unknown>, known: string[], at: string, problems: string[]): void {
  for (const key of Object.keys(value)) if (!known.includes(key)) problems.push(`${at}: unbekanntes Feld „${safeKey(key)}“.`);
}

/** The entries of an optional object; anything else than an object is a problem. */
function entries(value: unknown, at: string, problems: string[]): [string, unknown][] {
  if (value === undefined) return [];
  if (isRecord(value)) return Object.entries(value);
  problems.push(`${at} muss ein Objekt sein.`);
  return [];
}

/** A list of up to {@link MAX_LIST} single-line texts with at least `min` entries, or `null`. */
function textList(value: unknown, min: number): string[] | null {
  if (!Array.isArray(value) || value.length < min || value.length > MAX_LIST) return null;
  const texts = value.map((item) => singleLine(item, MAX_VALUE));
  return texts.every((text) => text !== null) ? (texts as string[]) : null;
}

function idList(value: unknown, pattern: RegExp, at: string, problems: string[], min = 0): string[] {
  if (value === undefined && min === 0) return [];
  if (Array.isArray(value) && value.length >= min && value.length <= 100 && value.every((item) => typeof item === "string" && pattern.test(item))) return [...new Set(value as string[])];
  problems.push(`${at} muss eine Liste von ${min > 0 ? "mindestens einer " : ""}ID aus Kleinbuchstaben, Ziffern und Bindestrichen sein.`);
  return [];
}

/** A text without control characters and line breaks, trimmed, with 1 to `limit` characters; otherwise `null`. */
function singleLine(value: unknown, limit: number): string | null {
  if (typeof value !== "string" || CONTROL.test(value)) return null;
  const text = value.trim();
  return text === "" || text.length > limit ? null : text;
}

function readDate(value: unknown): string | null {
  const match = typeof value === "string" ? DATE.exec(value) : null;
  if (match === null) return null;
  const [, year, month, day] = match.map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? (value as string) : null;
}

/** A key from your own file as it may appear in a message: only if it looks like a name, never a value. */
function safeKey(key: string): string {
  return KEY.test(key) ? key : "…";
}
