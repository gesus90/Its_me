import { randomBytes } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";
import { assess, readReply, type Outcome } from "./benchmarkAssess";
import { EXAMPLE_CV_FILE, EXAMPLE_FACTS_FILE, indexRecords, planCases, QUESTION_SET_FILE, readFacts, readQuestionSet, type BenchmarkCase } from "./benchmarkInput";
import {
  attemptReport,
  caseReport,
  compareReports,
  fingerprintOf,
  markdownReport,
  readReport,
  REPORT_FORMAT,
  REPORT_VERSION,
  skippedReport,
  summarize,
  summaryLines,
  type AttemptReport,
  type BenchmarkReport,
  type BenchmarkSettings,
} from "./benchmarkReport";
import { readChatConfig, type AnswerModelConfig } from "./chatConfig";
import { CHAT_PATH, createChatHandler, MAX_BODY_BYTES } from "./chatServer";
import type { Environment } from "./config";
import { homeOf, WORKING_TREE } from "./ragConfig";
import { sha256 } from "./ragEntries";
import { RAG_EXIT, runRag } from "./ragImport";
import { deleteCollection } from "./ragIndex";
import { formatSourceProblem, readSources, type SourcesResult } from "./ragSources";
import type { Log } from "./start";

/**
 * Local chat benchmark (`bun server/chatBenchmark.ts`): asks the versioned fictional question set through the real chat
 * API with an explicitly named local answer model, assesses every reply and writes a report outside the repository.
 * Every run is isolated: its own copy of the sources in a temporary directory, its own Qdrant collection, its own chat
 * API on a free port of 127.0.0.1; afterwards the collection and the copy are removed. The production collection, the
 * data directory and a running chat API stay untouched.
 */

/**
 * Exit codes: done without a failed case, outage of a service, configuration or call invalid, input invalid (question
 * set, facts or sources), reports not comparable, done with at least one failed case.
 */
export const BENCHMARK_EXIT = { ok: 0, service: 1, config: 2, input: 3, incomparable: 4, failed: 5 } as const;

const PREFIX = "Benchmark:";

export const USAGE = [
  "Aufruf: bun server/chatBenchmark.ts <befehl> (in compose.yaml: docker compose --profile benchmark run --rm --no-TTY chat-benchmark <befehl>)",
  "  init                                    Benchmark-Ordner für Fakten und Berichte außerhalb des Repositorys anlegen; vorhandene Dateien bleiben.",
  "  run --endpoint <url> --model <id> [--data fictional|local] [--repeat <1-10>]",
  "                                          Fragenkatalog isoliert gegen die Chat-API mit diesem lokalen Antwortmodell stellen.",
  "  compare <bericht.json> <bericht.json> …  Läufe mit gleichem Fingerabdruck vergleichen.",
];

/** Repetitions of the whole question set after the first requests. */
export const DEFAULT_REPEAT = 1;
export const MAX_REPEAT = 10;
export const REPORTS_DIR = "reports";
export const FACTS_FILE = "facts.json";
/** Name of the source file with the fictional records in the temporary data directory. */
export const FICTIONAL_SOURCE = "cv.jsonl";
/** Prefix of the collection of a run; a random suffix keeps it apart from every other collection. */
export const COLLECTION_PREFIX = "its-me-benchmark-";

/** Variables the benchmark passes on to the import and the chat API. Model address and model ID come only from the call. */
const PASSED = [
  "HOME",
  "QDRANT_URL",
  "QDRANT_API_KEY",
  "QDRANT_TIMEOUT_MS",
  "EMBEDDING_URL",
  "EMBEDDING_MODEL",
  "EMBEDDING_TIMEOUT_MS",
  "RAG_DATA_DIR",
  "CHAT_MODEL_API_KEY",
  "CHAT_MODEL_TIMEOUT_MS",
  "CHAT_MIN_SCORE",
  "CHAT_FAQ_SCORE",
  "CHAT_SOURCE_LANGUAGE",
];

/** Versioned input files; tests replace them with their own fictional files. */
export interface BenchmarkFiles {
  questions: string;
  exampleFacts: string;
  exampleCv: string;
}

export const BENCHMARK_FILES: BenchmarkFiles = { questions: QUESTION_SET_FILE, exampleFacts: EXAMPLE_FACTS_FILE, exampleCv: EXAMPLE_CV_FILE };

/** A valid call of `run`. */
export interface RunArgs {
  endpoint: string;
  model: string;
  data: "fictional" | "local";
  repeat: number;
}

/** Entry point of the benchmark: reads the command and runs it; the result is the exit code. */
export async function runBenchmarkCommand(args: string[], env: Environment, log: Log, files: BenchmarkFiles = BENCHMARK_FILES): Promise<number> {
  const [command, ...rest] = args;
  if (command === "init" && rest.length === 0) return init(env, log, files);
  const runArgs = command === "run" ? readRunArgs(rest) : null;
  if (runArgs !== null) return run(env, runArgs, log, files);
  if (command === "compare" && rest.length >= 2) return compare(rest, log);
  for (const line of USAGE) log.error(line);
  return BENCHMARK_EXIT.config;
}

/**
 * Reads the options of `run`: `--endpoint` and `--model` are required, because the benchmark never takes the answer
 * model from the configuration of the chat API; `--data` chooses the fictional example or your own facts and sources,
 * `--repeat` the number of repeated passes.
 */
export function readRunArgs(args: string[]): RunArgs | null {
  const options = new Map<string, string>();
  for (let index = 0; index < args.length; index += 2) {
    const [name, value] = [args[index], args[index + 1]];
    if (!["--endpoint", "--model", "--data", "--repeat"].includes(name) || value === undefined || value.trim() === "" || options.has(name)) return null;
    options.set(name, value.trim());
  }
  const endpoint = options.get("--endpoint");
  const model = options.get("--model");
  const data = options.get("--data") ?? "fictional";
  const repeat = options.get("--repeat") ?? String(DEFAULT_REPEAT);
  if (endpoint === undefined || model === undefined || (data !== "fictional" && data !== "local") || !/^\d{1,2}$/.test(repeat)) return null;
  const count = Number(repeat);
  return count >= 1 && count <= MAX_REPEAT ? { endpoint, model, data, repeat: count } : null;
}

/** Default benchmark folder if `CHAT_BENCHMARK_DIR` is not set, next to the data directory of the import. */
export function defaultBenchmarkDir(home: string): string {
  return join(home, ".local", "share", "its-me", "benchmark");
}

/**
 * Benchmark folder from `CHAT_BENCHMARK_DIR` (absolute, relative or starting with `~/`), otherwise the default. It holds
 * your own facts file and the reports, so it must lie outside the Git working tree.
 */
export function readBenchmarkDir(env: Environment, workingTree: string = WORKING_TREE, home: string = homeOf(env)): { ok: true; dir: string } | { ok: false; message: string } {
  const raw = env.CHAT_BENCHMARK_DIR?.trim() ?? "";
  const dir = raw === "" ? defaultBenchmarkDir(home) : resolve(raw === "~" || raw.startsWith("~/") ? join(home, raw.slice(1)) : raw);
  const inside = relative(workingTree, dir);
  if (inside === "" || (!inside.startsWith("..") && !isAbsolute(inside))) {
    return { ok: false, message: "CHAT_BENCHMARK_DIR liegt im Git-Arbeitsbaum. Fakten und Berichte gehören an einen Ort außerhalb des Repositorys, zum Beispiel ~/.local/share/its-me/benchmark." };
  }
  return { ok: true, dir };
}

function folderLabel(env: Environment): string {
  return (env.CHAT_BENCHMARK_DIR?.trim() ?? "") === "" ? "Der Benchmark-Ordner (Standard ~/.local/share/its-me/benchmark)" : "Der Benchmark-Ordner aus CHAT_BENCHMARK_DIR";
}

/**
 * Creates the benchmark folder with `reports/` (only for the owner) and puts the fictional example facts there as
 * `facts.json`, unless that file exists. Existing files stay unchanged.
 */
async function init(env: Environment, log: Log, files: BenchmarkFiles): Promise<number> {
  const location = readBenchmarkDir(env);
  if (!location.ok) {
    log.error(`${PREFIX} Konfiguration unvollständig. ${location.message}`);
    return BENCHMARK_EXIT.config;
  }
  const label = folderLabel(env);
  const facts = join(location.dir, FACTS_FILE);
  try {
    await mkdir(join(location.dir, REPORTS_DIR), { recursive: true, mode: 0o700 });
    if (await isFile(facts)) log.log(`${PREFIX} ${label} enthält bereits ${FACTS_FILE}; die Datei bleibt unverändert.`);
    else {
      await writeFile(facts, await readFile(files.exampleFacts), { mode: 0o600, flag: "wx" });
      log.log(`${PREFIX} ${label} ist bereit. ${FACTS_FILE} ist eine Vorlage mit fiktiven Werten; vor einem Lauf mit --data local die eigenen freigegebenen Fakten eintragen (docs/Tests.md, Abschnitt 5.8).`);
    }
  } catch (error) {
    log.error(`${PREFIX} ${label} konnte nicht angelegt werden (${errorCode(error)}).`);
    return BENCHMARK_EXIT.config;
  }
  log.log(`${PREFIX} Berichte landen in ${REPORTS_DIR}/ des Benchmark-Ordners. Nächster Schritt: run --endpoint <url> --model <id>.`);
  return BENCHMARK_EXIT.ok;
}

/** Runs the question set once in isolation; see the module comment. */
async function run(env: Environment, args: RunArgs, log: Log, files: BenchmarkFiles): Promise<number> {
  const location = readBenchmarkDir(env);
  if (!location.ok) {
    log.error(`${PREFIX} Konfiguration unvollständig. ${location.message}`);
    return BENCHMARK_EXIT.config;
  }
  if (!(await isDirectory(location.dir))) {
    log.error(`${PREFIX} ${folderLabel(env)} fehlt. Ihn mit „init“ anlegen.`);
    return BENCHMARK_EXIT.config;
  }
  const passed = Object.fromEntries(PASSED.flatMap((key) => (env[key] === undefined ? [] : [[key, env[key]]])));
  const chatEnv: Environment = { ...passed, CHAT_MODEL_URL: args.endpoint, CHAT_MODEL_ID: args.model, CHAT_HOST: "127.0.0.1", CHAT_PORT: "0" };
  const read = readChatConfig(chatEnv);
  if (!read.ok) {
    log.error(`${PREFIX} Konfiguration unvollständig. ${read.message}`);
    return BENCHMARK_EXIT.config;
  }
  // `--endpoint` is required and never empty, so the configuration always has an answer model.
  const model = read.config.model as AnswerModelConfig;

  const questionsText = await readText(files.questions);
  const set = questionsText === null ? null : readQuestionSet(questionsText);
  if (set === null || !set.ok) return problems(log, set === null ? ["Der Fragenkatalog ist nicht lesbar."] : set.problems);
  const factsLabel = args.data === "fictional" ? "Beispielfakten" : FACTS_FILE;
  const factsText = await readText(args.data === "fictional" ? files.exampleFacts : join(location.dir, FACTS_FILE));
  if (factsText === null) return problems(log, [`${factsLabel} fehlt oder ist nicht lesbar. Mit „init“ anlegen und die eigenen freigegebenen Fakten eintragen.`]);
  const facts = readFacts(factsText, factsLabel);
  if (!facts.ok) return problems(log, facts.problems);

  const work = await mkdtemp(join(tmpdir(), "its-me-benchmark-"));
  const collection = `${COLLECTION_PREFIX}${randomBytes(4).toString("hex")}`;
  const config = { ...read.config, dataDir: work, collection };
  let server: { stop(force?: boolean): void; url: URL } | null = null;
  // Only a run that reached the import has a collection to remove; an invalid input sends nothing to Qdrant.
  let importing = false;
  try {
    const copied = args.data === "fictional" ? await writeFictional(files.exampleCv, work) : await copySources(read.config.dataDir, read.config.embedding.model, work);
    if (copied !== null) return problems(log, copied);
    const sources = await readSources(work, config.embedding.model);
    if (!sources.ok) return problems(log, sourceProblems(sources));
    const plan = planCases(set.value, facts.value, indexRecords(sources.sources), factsLabel);
    if (!plan.ok) return problems(log, plan.problems);

    importing = true;
    const imported = await importSources({ ...chatEnv, RAG_DATA_DIR: work, RAG_COLLECTION: collection }, log);
    if (imported !== BENCHMARK_EXIT.ok) return imported;
    const entries = sources.sources.reduce((total, source) => total + source.entries.length, 0);
    log.log(`${PREFIX} ${entries} freigegebene Einträge in die eigene Collection „${collection}“ importiert; der Index der Website bleibt unverändert.`);

    // The handler logs only failures, by kind and without content; they go into the report.
    const chatLog: string[] = [];
    const record = (line: string): void => {
      chatLog.push(line);
    };
    server = Bun.serve({ hostname: "127.0.0.1", port: 0, maxRequestBodySize: MAX_BODY_BYTES, fetch: createChatHandler(config, { log: record, error: record }) });
    const url = new URL(CHAT_PATH, server.url).href;
    // The chat API answers within the time limit of the model plus search; the client waits a little longer.
    const timeoutMs = model.timeoutMs + config.embedding.timeoutMs + config.qdrant.timeoutMs + 5000;
    const startedAt = new Date().toISOString();
    const attempts = new Map<string, AttemptReport[]>(plan.value.cases.map((item) => [item.id, []]));
    for (let pass = 0; pass <= args.repeat; pass += 1) {
      log.log(`${PREFIX} Durchlauf ${pass + 1} von ${args.repeat + 1} (${pass === 0 ? "erste Anfragen" : "wiederholte Anfragen"}) mit ${plan.value.cases.length} Fällen.`);
      for (const item of plan.value.cases) {
        const { ms, outcome } = await ask(url, item, timeoutMs);
        attempts.get(item.id)?.push(attemptReport(item, pass, ms, outcome, assess(item, outcome, plan.value), plan.value));
      }
    }

    const settings: BenchmarkSettings = {
      data: args.data,
      questionSet: { version: set.value.version, sha256: sha256(questionsText as string) },
      facts: sha256(factsText),
      sources: sha256(sources.sources.map((source) => `${source.file}\0${source.sha256}`).join("\n")),
      embeddingModel: config.embedding.model,
      minScore: config.minScore,
      faqScore: config.faqScore,
      sourceLanguage: config.sourceLanguage,
      modelTimeoutMs: model.timeoutMs,
      repeat: args.repeat,
    };
    const byId = new Map(plan.value.cases.map((item) => [item.id, item]));
    const cases = set.value.cases.map((item) => {
      const planned = byId.get(item.id);
      return planned === undefined ? skippedReport({ id: item.id, language: item.language, category: item.category }) : caseReport(planned, attempts.get(item.id) as AttemptReport[], plan.value);
    });
    const report: BenchmarkReport = {
      format: REPORT_FORMAT,
      version: REPORT_VERSION,
      startedAt,
      finishedAt: new Date().toISOString(),
      model: { endpoint: model.url, id: model.model, key: model.apiKey !== null },
      settings,
      fingerprint: fingerprintOf(settings),
      age: plan.value.age,
      summary: summarize(cases),
      chatLog,
      cases,
    };
    for (const line of summaryLines(report)) log.log(line);
    const written = await writeReport(location.dir, report);
    if (written === null) {
      log.error(`${PREFIX} Der Bericht konnte nicht in ${REPORTS_DIR}/ geschrieben werden.`);
      return BENCHMARK_EXIT.config;
    }
    log.log(`${PREFIX} Bericht in ${REPORTS_DIR}/${written}.md und ${REPORTS_DIR}/${written}.json des Benchmark-Ordners (nur für dich lesbar, nicht in Git).`);
    return report.summary.fail > 0 ? BENCHMARK_EXIT.failed : BENCHMARK_EXIT.ok;
  } finally {
    server?.stop(true);
    const removed = importing ? await deleteCollection(config.qdrant, collection) : null;
    if (removed !== null && !removed.ok && removed.status !== 404) log.error(`${PREFIX} Die eigene Collection „${collection}“ konnte nicht entfernt werden (${removed.reason}). Sie enthält nur Einträge dieses Laufs und kann über die Qdrant-API entfernt werden.`);
    await rm(work, { recursive: true, force: true });
  }
}

/**
 * Sends one case to the chat API as the site does and measures the time from sending to the complete reply. An error
 * without an answer of the chat API counts as `nicht-erreichbar` or, after the time limit, `zeitueberschreitung`.
 */
export async function ask(url: string, item: BenchmarkCase, timeoutMs: number): Promise<{ ms: number; outcome: Outcome }> {
  const started = performance.now();
  const body = JSON.stringify({ question: item.question, language: item.language, history: item.history });
  try {
    const response = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body, signal: AbortSignal.timeout(timeoutMs) });
    const data: unknown = await response.json().catch(() => null);
    return { ms: Math.round(performance.now() - started), outcome: outcomeOf(response.status, data) };
  } catch (error) {
    const reason = error instanceof Error && error.name === "TimeoutError" ? "zeitueberschreitung" : "nicht-erreichbar";
    return { ms: Math.round(performance.now() - started), outcome: { kind: "error", status: null, reason } };
  }
}

/** A reply with status `200` that follows the contract, otherwise an error with the reason the chat API named. */
export function outcomeOf(status: number, data: unknown): Outcome {
  const reply = status === 200 ? readReply(data) : null;
  if (reply !== null) return { kind: "reply", reply };
  const reason = (data as { reason?: unknown } | null)?.reason;
  return { kind: "error", status, reason: typeof reason === "string" ? reason : "ungueltige-antwort" };
}

/** Writes the fictional records as one JSONL source file; a problem message if the example is no list of records. */
async function writeFictional(file: string, work: string): Promise<string[] | null> {
  const text = await readText(file);
  const records: unknown = text === null ? null : parse(text);
  if (!Array.isArray(records)) return ["Die fiktiven Lebenslaufdaten des Benchmarks sind keine JSON-Liste von Datensätzen."];
  await writeFile(join(work, FICTIONAL_SOURCE), records.map((record) => JSON.stringify(record)).join("\n") + "\n", { mode: 0o600 });
  return null;
}

/** Copies every source file of your own data directory into the temporary one, keeping its relative path. */
async function copySources(dataDir: string, model: string, work: string): Promise<string[] | null> {
  const found = await readSources(dataDir, model);
  if (!found.ok) return sourceProblems(found);
  if (found.sources.length === 0) return ["Der Datenordner aus RAG_DATA_DIR enthält keine Quellen. Für den eigenen Lebenslauf dort die JSONL-Dateien des Imports ablegen."];
  for (const source of found.sources) {
    const target = join(work, source.file);
    await mkdir(dirname(target), { recursive: true, mode: 0o700 });
    await writeFile(target, await readFile(join(dataDir, source.file)), { mode: 0o600 });
  }
  return null;
}

function sourceProblems(result: Extract<SourcesResult, { ok: false }>): string[] {
  return [`Die Quellen sind nicht gültig (${result.total} Fehler):`, ...result.problems.map(formatSourceProblem)];
}

/** The real import with preview and apply into the collection of the run; its output names no source data. */
async function importSources(env: Environment, log: Log): Promise<number> {
  const lines: string[] = [];
  const errors: string[] = [];
  const capture: Log = { log: (line) => lines.push(line), error: (line) => errors.push(line) };
  let code = await runRag(["preview"], env, capture);
  const plan = /^Plan ([0-9a-f]{16}):/m.exec(lines.join("\n"))?.[1];
  if (code === RAG_EXIT.ok && plan !== undefined) code = await runRag(["apply", plan], env, capture);
  if (code === RAG_EXIT.ok) return BENCHMARK_EXIT.ok;
  for (const line of errors) log.error(line);
  // The sources were checked before, so a failure here comes from Qdrant or the embedding model.
  log.error(`${PREFIX} Der Import in die eigene Collection ist fehlgeschlagen. Es wurde keine Frage gestellt.`);
  return BENCHMARK_EXIT.service;
}

/** Writes the JSON and the Markdown report for the owner only; the base name, or `null` on failure. */
async function writeReport(dir: string, report: BenchmarkReport): Promise<string | null> {
  const slug = report.model.id.toLowerCase().replace(/[^a-z0-9.]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "modell";
  const name = `${report.startedAt.replace(/[-:.]/g, "")}-${slug}`;
  try {
    await mkdir(join(dir, REPORTS_DIR), { recursive: true, mode: 0o700 });
    await writeFile(join(dir, REPORTS_DIR, `${name}.json`), `${JSON.stringify(report, null, 2)}\n`, { mode: 0o600, flag: "wx" });
    await writeFile(join(dir, REPORTS_DIR, `${name}.md`), markdownReport(report), { mode: 0o600, flag: "wx" });
    return name;
  } catch {
    return null;
  }
}

/** Compares two or more JSON reports with the same fingerprint (docs/Tests.md, section 5.8). */
async function compare(paths: string[], log: Log): Promise<number> {
  const reports: BenchmarkReport[] = [];
  for (const path of paths) {
    const text = await readText(path);
    const report = text === null ? null : readReport(text);
    if (report === null) {
      log.error(`${PREFIX} ${basename(path)} ist kein lesbarer Bericht des Chat-Benchmarks.`);
      return BENCHMARK_EXIT.input;
    }
    reports.push(report);
  }
  const result = compareReports(reports);
  if (!result.ok) {
    log.error(`${PREFIX} Die Läufe sind nicht vergleichbar; diese Einstellungen unterscheiden sich: ${result.differences.join(", ")}. Verglichen werden nur Läufe mit gleichem Fingerabdruck.`);
    return BENCHMARK_EXIT.incomparable;
  }
  for (const line of result.lines) log.log(line);
  return BENCHMARK_EXIT.ok;
}

function problems(log: Log, lines: string[]): number {
  log.error(`${PREFIX} Eingabe ungültig. Es wurde nichts importiert und keine Frage gestellt:`);
  for (const line of lines) log.error(`- ${line}`);
  return BENCHMARK_EXIT.input;
}

async function readText(path: string): Promise<string | null> {
  return readFile(path, "utf8").catch(() => null);
}

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function isDirectory(path: string): Promise<boolean> {
  return (await stat(path).catch(() => null))?.isDirectory() === true;
}

async function isFile(path: string): Promise<boolean> {
  return (await stat(path).catch(() => null))?.isFile() === true;
}

/** Error code such as `EACCES`; Node's message would name the path. */
function errorCode(error: unknown): string {
  return String((error as { code?: unknown }).code);
}
