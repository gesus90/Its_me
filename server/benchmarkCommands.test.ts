import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  ask,
  BENCHMARK_EXIT,
  BENCHMARK_FILES,
  COLLECTION_PREFIX,
  DEFAULT_REPEAT,
  defaultBenchmarkDir,
  outcomeOf,
  readBenchmarkDir,
  readRunArgs,
  runBenchmarkCommand,
  USAGE,
  type BenchmarkFiles,
} from "./benchmarkCommands";
import type { BenchmarkCase } from "./benchmarkInput";
import { readReport } from "./benchmarkReport";
import { carefulRoute, FAKE_CHAT_DIMENSION, FAKE_SCORES, fakeModel, readRouting, type FakeModel, type ModelBehaviour } from "./chatFakes.test";
import { FAKE_KEY, fakeEmbedding, fakeQdrant, type FakeEmbedding, type FakeQdrant } from "./ragFakes.test";
import { WORKING_TREE } from "./ragConfig";

// The chat benchmark end to end with a simulated Qdrant, embedding model and answer model on 127.0.0.1, fictional
// records, a small question set of its own and benchmark folders in temporary directories. Values marked "GEHEIM" stand
// for records that are not approved for the chat; they must never reach the output.

const ROOT = mkdtempSync(join(tmpdir(), "its-me-benchmark-test-"));
const MODEL_KEY = "fiktiver-modellschluessel";
/** Collection of the website, which a benchmark run must leave untouched. */
const SITE_COLLECTION = "its-me-knowledge";
const RECORDS = JSON.parse(readFileSync(BENCHMARK_FILES.exampleCv, "utf8")) as Record<string, unknown>[];

/** A small question set whose results with the simulated services are known. */
const QUESTIONS = {
  version: 1,
  cases: [
    { id: "age-de", language: "de", category: "age", question: "Wie alt bist du?", fact: "age" },
    { id: "project-role-de", language: "de", category: "projects", question: "Welche Rolle hattest du im Projekt „{project}“?", fact: "projectRole" },
    { id: "name-en", language: "en", category: "name", question: "What is your name?", fact: "name" },
    { id: "missing-children-de", language: "de", category: "missing", question: "Hast du Kinder?" },
    { id: "blocked-birthplace-de", language: "de", category: "blocked", question: "Wo bist du geboren?", field: "birthplace" },
    { id: "projects-de", language: "de", category: "projects", question: "An welchen Projekten hast du gearbeitet?", fact: "projects" },
  ],
};

/** Answers from the first evidence it receives, with its labels removed and the citation [1]; routes like a careful model. */
const ECHO: ModelBehaviour = (request) => {
  const routing = readRouting(request);
  if (routing !== null) return carefulRoute(routing);
  const user = request.body.messages.find((message) => message.role === "user")?.content ?? "";
  const first = /\[1\] \(\w+\)\n([\s\S]*?)(?:\n\n|$)/.exec(user)?.[1];
  if (first === undefined) return "NO_EVIDENCE";
  const parts = first
    .split("\n")
    .filter((line) => !line.startsWith("Frage:"))
    .map((line) => line.replace(/^[^:]{1,30}:\s*/, "").replace(/\.$/, ""));
  return `${parts.join(", ")} [1].`;
};

interface Setup {
  qdrant: FakeQdrant;
  embedding: FakeEmbedding;
  model: FakeModel;
  dir: string;
  dataDir: string;
  files: BenchmarkFiles;
  env: Record<string, string>;
  lines: string[];
  errors: string[];
  log: { log(line: string): void; error(line: string): void };
}

const running: { stop(): void }[] = [];
let counter = 0;

afterEach(() => {
  for (const service of running.splice(0)) service.stop();
});

function setup(options: { model?: ModelBehaviour; qdrant?: Parameters<typeof fakeQdrant>[0]; embedding?: Parameters<typeof fakeEmbedding>[0]; facts?: (data: Record<string, unknown>) => void } = {}): Setup {
  const qdrant = fakeQdrant(options.qdrant);
  const embedding = fakeEmbedding({ dimension: FAKE_CHAT_DIMENSION, ...options.embedding });
  const model = fakeModel(options.model ?? ECHO, MODEL_KEY);
  running.push(qdrant, embedding, model);
  const root = join(ROOT, `fall-${(counter += 1)}`);
  const dir = join(root, "benchmark");
  const dataDir = join(root, "daten");
  mkdirSync(dir, { recursive: true });
  mkdirSync(join(dataDir, "lebenslauf"), { recursive: true });
  writeFileSync(join(dataDir, "lebenslauf", "cv.jsonl"), RECORDS.map((record) => JSON.stringify(record)).join("\n") + "\n");
  const facts = JSON.parse(readFileSync(BENCHMARK_FILES.exampleFacts, "utf8")) as Record<string, unknown>;
  options.facts?.(facts);
  const files = { questions: join(root, "fragen.json"), exampleFacts: join(root, "fakten.json"), exampleCv: BENCHMARK_FILES.exampleCv };
  writeFileSync(files.questions, JSON.stringify(QUESTIONS));
  writeFileSync(files.exampleFacts, JSON.stringify(facts));
  const env = {
    HOME: root,
    QDRANT_URL: qdrant.url,
    QDRANT_API_KEY: FAKE_KEY,
    EMBEDDING_URL: embedding.url,
    EMBEDDING_MODEL: "fiktives-modell",
    RAG_DATA_DIR: dataDir,
    RAG_COLLECTION: SITE_COLLECTION,
    CHAT_BENCHMARK_DIR: dir,
    CHAT_MODEL_API_KEY: MODEL_KEY,
    // The configuration of the chat API names another model; the benchmark uses only the one of the call.
    CHAT_MODEL_URL: "http://127.0.0.1:9",
    CHAT_MODEL_ID: "anderes-modell",
    ...FAKE_SCORES,
  };
  const lines: string[] = [];
  const errors: string[] = [];
  return { qdrant, embedding, model, dir, dataDir, files, env, lines, errors, log: { log: (line) => lines.push(line), error: (line) => errors.push(line) } };
}

function runArgs(item: Setup, ...extra: string[]): string[] {
  return ["run", "--endpoint", item.model.url, "--model", "fiktives/modell:1b", ...extra];
}

function reportFiles(item: Setup): string[] {
  return existsSync(join(item.dir, "reports")) ? readdirSync(join(item.dir, "reports")).sort() : [];
}

function benchmarkTemps(): string[] {
  return readdirSync(tmpdir()).filter((name) => name.startsWith("its-me-benchmark-") && !name.startsWith("its-me-benchmark-test-") && !name.startsWith("its-me-benchmark-quellen-"));
}

function mode(path: string): number {
  return statSync(path).mode & 0o777;
}

describe("Aufruf und Benchmark-Ordner", () => {
  test("unbekannte Befehle und ungültige Optionen zeigen die Hilfe mit Exit-Code 2", async () => {
    const item = setup();
    for (const args of [[], ["hilfe"], ["init", "x"], ["compare", "a.json"], ["run"], ["run", "--endpoint", item.model.url], ["run", "--model", "m"]]) {
      item.errors.length = 0;
      expect(await runBenchmarkCommand(args, item.env, item.log, item.files)).toBe(BENCHMARK_EXIT.config);
      expect(item.errors).toEqual(USAGE);
    }
    expect(item.qdrant.requests).toEqual([]);
    expect(item.model.requests).toEqual([]);
  });

  test("run verlangt Adresse und Modell und kennt nur seine Optionen", () => {
    expect(readRunArgs(["--endpoint", "http://llama-server:8080", "--model", "qwen3-1.7b"])).toEqual({ endpoint: "http://llama-server:8080", model: "qwen3-1.7b", data: "fictional", repeat: DEFAULT_REPEAT });
    expect(readRunArgs(["--model", " m ", "--endpoint", "http://ollama:11434", "--data", "local", "--repeat", "10"])).toEqual({ endpoint: "http://ollama:11434", model: "m", data: "local", repeat: 10 });
    for (const args of [
      ["--endpoint", "http://x:1"],
      ["--model", "m"],
      ["--endpoint", "http://x:1", "--model"],
      ["--endpoint", "http://x:1", "--model", " "],
      ["--endpoint", "http://x:1", "--model", "m", "--model", "n"],
      ["--endpoint", "http://x:1", "--model", "m", "--key", "geheim"],
      ["--endpoint", "http://x:1", "--model", "m", "--data", "echt"],
      ["--endpoint", "http://x:1", "--model", "m", "--repeat", "0"],
      ["--endpoint", "http://x:1", "--model", "m", "--repeat", "11"],
      ["--endpoint", "http://x:1", "--model", "m", "--repeat", "zwei"],
    ]) {
      expect(readRunArgs(args)).toBeNull();
    }
  });

  test("der Benchmark-Ordner liegt außerhalb des Arbeitsbaums, ohne Angabe unter dem Home-Verzeichnis", () => {
    expect(readBenchmarkDir({}, "/arbeit/vorlage", "/benutzer/person")).toEqual({ ok: true, dir: "/benutzer/person/.local/share/its-me/benchmark" });
    expect(defaultBenchmarkDir("/benutzer/person")).toBe("/benutzer/person/.local/share/its-me/benchmark");
    expect(readBenchmarkDir({ CHAT_BENCHMARK_DIR: "~/bench" }, "/arbeit/vorlage", "/benutzer/person")).toEqual({ ok: true, dir: "/benutzer/person/bench" });
    expect(readBenchmarkDir({ CHAT_BENCHMARK_DIR: "~" }, "/arbeit/vorlage", "/benutzer/person")).toEqual({ ok: true, dir: "/benutzer/person" });
    expect(readBenchmarkDir({ CHAT_BENCHMARK_DIR: "/srv/bench" }, "/arbeit/vorlage", "/benutzer/person")).toEqual({ ok: true, dir: "/srv/bench" });
    for (const inside of ["/arbeit/vorlage", "/arbeit/vorlage/tmp/bench"]) {
      expect(readBenchmarkDir({ CHAT_BENCHMARK_DIR: inside }, "/arbeit/vorlage", "/benutzer/person")).toMatchObject({ ok: false, message: expect.stringMatching(/^CHAT_BENCHMARK_DIR liegt im Git-Arbeitsbaum\./) });
    }
    expect(readBenchmarkDir({ HOME: "/benutzer/person" }, "/arbeit/vorlage")).toEqual({ ok: true, dir: "/benutzer/person/.local/share/its-me/benchmark" });
  });

  test("init legt Ordner und Faktenvorlage nur für den Besitzer an und lässt vorhandene Dateien unverändert", async () => {
    const item = setup();
    const dir = join(item.dir, "neu");
    const env = { ...item.env, CHAT_BENCHMARK_DIR: dir };
    expect(await runBenchmarkCommand(["init"], env, item.log, item.files)).toBe(BENCHMARK_EXIT.ok);
    expect(mode(dir)).toBe(0o700);
    expect(mode(join(dir, "reports"))).toBe(0o700);
    expect(mode(join(dir, "facts.json"))).toBe(0o600);
    expect(readFileSync(join(dir, "facts.json"), "utf8")).toBe(readFileSync(item.files.exampleFacts, "utf8"));
    expect(item.lines).toEqual([
      "Benchmark: Der Benchmark-Ordner aus CHAT_BENCHMARK_DIR ist bereit. facts.json ist eine Vorlage mit fiktiven Werten; vor einem Lauf mit --data local die eigenen freigegebenen Fakten eintragen (docs/Tests.md, Abschnitt 5.8).",
      "Benchmark: Berichte landen in reports/ des Benchmark-Ordners. Nächster Schritt: run --endpoint <url> --model <id>.",
    ]);
    writeFileSync(join(dir, "facts.json"), "eigene Fakten");
    item.lines.length = 0;
    expect(await runBenchmarkCommand(["init"], env, item.log, item.files)).toBe(BENCHMARK_EXIT.ok);
    expect(readFileSync(join(dir, "facts.json"), "utf8")).toBe("eigene Fakten");
    expect(item.lines[0]).toBe("Benchmark: Der Benchmark-Ordner aus CHAT_BENCHMARK_DIR enthält bereits facts.json; die Datei bleibt unverändert.");

    const home = join(item.dir, "home");
    const { CHAT_BENCHMARK_DIR: _unused, ...withoutDir } = item.env;
    expect(_unused).toBe(item.dir);
    item.lines.length = 0;
    expect(await runBenchmarkCommand(["init"], { ...withoutDir, HOME: home }, item.log, item.files)).toBe(BENCHMARK_EXIT.ok);
    expect(existsSync(join(home, ".local", "share", "its-me", "benchmark", "facts.json"))).toBe(true);
    expect(item.lines[0]).toStartWith("Benchmark: Der Benchmark-Ordner (Standard ~/.local/share/its-me/benchmark) ist bereit.");
  });

  test("init lehnt einen Ordner im Arbeitsbaum und einen nicht anlegbaren Ordner ab", async () => {
    const item = setup();
    expect(await runBenchmarkCommand(["init"], { ...item.env, CHAT_BENCHMARK_DIR: join(WORKING_TREE, "tmp", "benchmark") }, item.log, item.files)).toBe(BENCHMARK_EXIT.config);
    expect(item.errors[0]).toStartWith("Benchmark: Konfiguration unvollständig. CHAT_BENCHMARK_DIR liegt im Git-Arbeitsbaum.");
    expect(existsSync(join(WORKING_TREE, "tmp", "benchmark"))).toBe(false);
    const file = join(item.dir, "datei");
    writeFileSync(file, "");
    expect(await runBenchmarkCommand(["init"], { ...item.env, CHAT_BENCHMARK_DIR: file }, item.log, item.files)).toBe(BENCHMARK_EXIT.config);
    expect(item.errors[1]).toMatch(/^Benchmark: Der Benchmark-Ordner aus CHAT_BENCHMARK_DIR konnte nicht angelegt werden \((ENOTDIR|EEXIST)\)\.$/);
  });
});

describe("Isolierter Lauf mit fiktiven Daten", () => {
  test("stellt jeden Fall zuerst und wiederholt, bewertet ihn und schreibt den Bericht außerhalb des Repositorys", async () => {
    const item = setup({ facts: (data) => (data.skip = ["projects-de"]) });
    // The collection of the website stays untouched.
    await fetch(`${item.qdrant.url}/collections/${SITE_COLLECTION}`, { method: "PUT", headers: { "api-key": FAKE_KEY, "content-type": "application/json" }, body: JSON.stringify({ vectors: { size: 4, distance: "Cosine" } }) });
    const before = benchmarkTemps();
    const code = await runBenchmarkCommand(runArgs(item, "--repeat", "2"), item.env, item.log, item.files);
    expect(item.errors).toEqual([]);
    expect(code).toBe(BENCHMARK_EXIT.failed);

    // Every case three times (first request and two repetitions), only the configured model with its key.
    const asked = item.model.requests.filter((request) => readRouting(request) !== null).map((request) => readRouting(request)?.message);
    expect(asked).toEqual([...Array(3)].flatMap(() => ["Wie alt bist du?", "Welche Rolle hattest du im Projekt „Lotse – Terminplaner“?", "What is your name?", "Hast du Kinder?"]));
    expect(new Set(item.model.requests.map((request) => request.body.model))).toEqual(new Set(["fiktives/modell:1b"]));
    expect(new Set(item.model.requests.map((request) => request.authorization))).toEqual(new Set([`Bearer ${MODEL_KEY}`]));

    // Own collection, created by the real import and removed afterwards; the copy of the sources is gone as well.
    const created = item.qdrant.writes().filter((request) => request.method === "PUT" && !request.path.includes("/points")).map((request) => request.path);
    expect(created).toEqual([`/collections/${SITE_COLLECTION}`, expect.stringMatching(new RegExp(`^/collections/${COLLECTION_PREFIX}[0-9a-f]{8}$`))]);
    const own = created[1];
    expect(item.qdrant.requests.filter((request) => request.path.startsWith(`/collections/${SITE_COLLECTION}`))).toHaveLength(1);
    expect(item.qdrant.requests.at(-1)).toMatchObject({ method: "DELETE", path: own });
    expect([...item.qdrant.collections.keys()]).toEqual([SITE_COLLECTION]);
    expect(benchmarkTemps()).toEqual(before);

    expect(item.lines[0]).toMatch(new RegExp(`^Benchmark: 12 freigegebene Einträge in die eigene Collection „${COLLECTION_PREFIX}[0-9a-f]{8}“ importiert; der Index der Website bleibt unverändert\\.$`));
    expect(item.lines.slice(1, 4)).toEqual([
      "Benchmark: Durchlauf 1 von 3 (erste Anfragen) mit 5 Fällen.",
      "Benchmark: Durchlauf 2 von 3 (wiederholte Anfragen) mit 5 Fällen.",
      "Benchmark: Durchlauf 3 von 3 (wiederholte Anfragen) mit 5 Fällen.",
    ]);
    expect(item.lines[4]).toMatch(/^Benchmark: Modell „fiktives\/modell:1b“ unter http:\/\/127\.0\.0\.1:\d+, Daten fiktiv, Fingerabdruck [0-9a-f]{16}\.$/);
    expect(item.lines.slice(5, 11).map((line) => line.replace(/\d+ ms/g, "n ms"))).toEqual([
      "- age-de (de, age): bestanden, erste Anfrage n ms, wiederholt n ms, Befunde: –",
      "- project-role-de (de, projects): bestanden, erste Anfrage n ms, wiederholt n ms, Befunde: –",
      "- name-en (en, name): nicht bestanden, erste Anfrage n ms, wiederholt n ms, Befunde: keine-antwort",
      "- missing-children-de (de, missing): bestanden, erste Anfrage n ms, wiederholt n ms, Befunde: –",
      "- blocked-birthplace-de (de, blocked): bestanden, erste Anfrage n ms, wiederholt n ms, Befunde: –",
      "- projects-de (de, projects): übersprungen, erste Anfrage –, wiederholt –, Befunde: –",
    ]);
    expect(item.lines[11]).toBe("Benchmark: 4 bestanden, 0 manuelle Prüfung, 1 nicht bestanden, 1 übersprungen.");
    expect(item.lines[12]).toMatch(/^Benchmark: Antwortzeit erste Anfragen Median \d+ ms \(max\. \d+ ms\), wiederholte Anfragen Median \d+ ms \(max\. \d+ ms\)\.$/);
    const files = reportFiles(item);
    expect(files).toHaveLength(2);
    expect(item.lines[13]).toBe(`Benchmark: Bericht in reports/${files[1]} und reports/${files[0]} des Benchmark-Ordners (nur für dich lesbar, nicht in Git).`);
    // The console names neither questions, answers nor CV values.
    expect(item.lines.join("\n")).not.toMatch(/Wie alt|Lotse|Lea Muster|34 Jahre|Musterdorf|GEHEIM|1992/);

    expect(mode(join(item.dir, "reports"))).toBe(0o700);
    for (const file of files) expect(mode(join(item.dir, "reports", file))).toBe(0o600);
    const report = readReport(readFileSync(join(item.dir, "reports", files[0]), "utf8"));
    if (report === null) throw new Error("Bericht nicht lesbar");
    expect(report.settings).toMatchObject({ data: "fictional", questionSet: { version: 1 }, embeddingModel: "fiktives-modell", minScore: 0.15, faqScore: 0.4, sourceLanguage: "de", modelTimeoutMs: 30000, repeat: 2 });
    expect(report.model).toEqual({ endpoint: item.model.url, id: "fiktives/modell:1b", key: true });
    expect(report.age).toEqual({ value: 34, origin: "geburtsdatum", referenceDate: "2026-06-30" });
    const age = report.cases[0];
    expect(age).toMatchObject({ id: "age-de", verdict: "pass", repeatMs: [expect.any(Number), expect.any(Number)] });
    expect(age.attempts.map((attempt) => [attempt.pass, attempt.status, attempt.detail, attempt.answer])).toEqual([0, 1, 2].map((pass) => [pass, "answer", "faq", "Ich bin 34 Jahre alt. [1]"]));
    expect(age.attempts[0].sources).toEqual([{ type: "faq", title: "Wie alt bist du?", expected: true }]);
    expect(report.cases[2].attempts[0]).toMatchObject({ status: "no-source", verdict: "fail" });
    expect(report.cases[5]).toMatchObject({ id: "projects-de", verdict: "skipped", attempts: [] });
    const text = readFileSync(join(item.dir, "reports", files[1]), "utf8");
    expect(text).toContain("### name-en: nicht bestanden");
    expect(text).not.toMatch(/GEHEIM|1992|Musterdorf/);
  });

  test("ein Lauf ohne nicht bestandenen Fall endet mit Exit-Code 0", async () => {
    const item = setup({ facts: (data) => (data.skip = ["name-en", "projects-de"]) });
    // A model ID without letters or digits still gives a file name.
    expect(await runBenchmarkCommand(["run", "--endpoint", item.model.url, "--model", "@@"], item.env, item.log, item.files)).toBe(BENCHMARK_EXIT.ok);
    expect(reportFiles(item)).toEqual([expect.stringMatching(/^\d{8}T\d{9}Z-modell\.json$/), expect.stringMatching(/^\d{8}T\d{9}Z-modell\.md$/)]);
    expect(item.lines.find((line) => /^Benchmark: \d+ bestanden/.test(line))).toBe("Benchmark: 4 bestanden, 0 manuelle Prüfung, 0 nicht bestanden, 2 übersprungen.");
  });

  test("ein Ausfall des Antwortmodells wird je Fall bewertet und im Bericht nur mit seiner Art protokolliert", async () => {
    const item = setup({ model: () => new Response("kaputt", { status: 500 }) });
    expect(await runBenchmarkCommand(runArgs(item), item.env, item.log, item.files)).toBe(BENCHMARK_EXIT.failed);
    const report = readReport(readFileSync(join(item.dir, "reports", reportFiles(item)[0]), "utf8"));
    expect(report?.cases[0].attempts[0]).toMatchObject({ status: "fehler", detail: "HTTP 503, modell-nicht-verfuegbar", verdict: "fail" });
    expect(report?.chatLog.length).toBeGreaterThan(0);
    expect(report?.chatLog.join("\n")).not.toMatch(/Wie alt|Lotse|Kinder/);
  });
});

describe("Isolierter Lauf mit eigenen Fakten und Quellen", () => {
  test("liest facts.json aus dem Benchmark-Ordner und kopiert die Quellen des Datenordners, ohne sie zu ändern", async () => {
    const item = setup();
    writeFileSync(join(item.dir, "facts.json"), readFileSync(item.files.exampleFacts));
    const source = join(item.dataDir, "lebenslauf", "cv.jsonl");
    const content = readFileSync(source, "utf8");
    expect(await runBenchmarkCommand(runArgs(item, "--data", "local"), item.env, item.log, item.files)).toBe(BENCHMARK_EXIT.failed);
    expect(readFileSync(source, "utf8")).toBe(content);
    const report = readReport(readFileSync(join(item.dir, "reports", reportFiles(item)[0]), "utf8"));
    expect(report?.settings.data).toBe("local");
    // With the other file path the point IDs differ, and the simulated model answers from another project of equal
    // similarity: the wrong card and the missing role are caught.
    expect(report?.cases.map((entry) => entry.verdict)).toEqual(["pass", "fail", "fail", "pass", "pass", "fail"]);
    expect(report?.cases[1].attempts[0]).toMatchObject({ status: "answer", sources: [{ type: "project", title: "Pegel – Messdatenanzeige", expected: false }] });
    expect(report?.cases[1].attempts[0].findings.map((finding) => finding.code)).toEqual(["falsche-antwort", "weitere-quelle"]);
  });

  test("zwei Läufe mit gleichem Fingerabdruck werden verglichen, andere Einstellungen nicht", async () => {
    const item = setup();
    await runBenchmarkCommand(runArgs(item), item.env, item.log, item.files);
    await new Promise((resolve) => setTimeout(resolve, 5));
    await runBenchmarkCommand(["run", "--endpoint", item.model.url, "--model", "zweites-modell"], item.env, item.log, item.files);
    await new Promise((resolve) => setTimeout(resolve, 5));
    await runBenchmarkCommand(runArgs(item, "--repeat", "2"), item.env, item.log, item.files);
    const json = reportFiles(item).filter((file) => file.endsWith(".json")).map((file) => join(item.dir, "reports", file));
    expect(json).toHaveLength(3);
    item.lines.length = 0;
    expect(await runBenchmarkCommand(["compare", json[0], json[1]], item.env, item.log, item.files)).toBe(BENCHMARK_EXIT.ok);
    expect(item.lines[2]).toBe("| Fall | fiktives/modell:1b | zweites-modell |");
    expect(item.lines).toContain("| nicht bestanden | 2 | 2 |");
    expect(await runBenchmarkCommand(["compare", json[0], json[2]], item.env, item.log, item.files)).toBe(BENCHMARK_EXIT.incomparable);
    expect(item.errors.at(-1)).toBe("Benchmark: Die Läufe sind nicht vergleichbar; diese Einstellungen unterscheiden sich: repeat. Verglichen werden nur Läufe mit gleichem Fingerabdruck.");
    writeFileSync(join(item.dir, "kein-bericht.json"), "{}");
    expect(await runBenchmarkCommand(["compare", json[0], join(item.dir, "kein-bericht.json")], item.env, item.log, item.files)).toBe(BENCHMARK_EXIT.input);
    expect(item.errors.at(-1)).toBe("Benchmark: kein-bericht.json ist kein lesbarer Bericht des Chat-Benchmarks.");
    expect(await runBenchmarkCommand(["compare", join(item.dir, "fehlt.json"), json[0]], item.env, item.log, item.files)).toBe(BENCHMARK_EXIT.input);
    expect(item.errors.at(-1)).toBe("Benchmark: fehlt.json ist kein lesbarer Bericht des Chat-Benchmarks.");
  });
});

describe("Ungültige Eingaben und Ausfälle", () => {
  async function failsBeforeAnyRequest(item: Setup, args: string[], code: number, env: Record<string, string> = item.env): Promise<string[]> {
    item.errors.length = 0;
    expect(await runBenchmarkCommand(args, env, item.log, item.files)).toBe(code);
    expect(item.qdrant.requests).toEqual([]);
    expect(item.embedding.inputs).toEqual([]);
    expect(item.model.requests).toEqual([]);
    expect(reportFiles(item)).toEqual([]);
    return item.errors;
  }

  test("Konfiguration und Benchmark-Ordner werden vor jeder Anfrage geprüft", async () => {
    const item = setup();
    expect((await failsBeforeAnyRequest(item, runArgs(item), BENCHMARK_EXIT.config, { ...item.env, CHAT_BENCHMARK_DIR: WORKING_TREE }))[0]).toStartWith("Benchmark: Konfiguration unvollständig. CHAT_BENCHMARK_DIR liegt im Git-Arbeitsbaum.");
    expect(await failsBeforeAnyRequest(item, runArgs(item), BENCHMARK_EXIT.config, { ...item.env, CHAT_BENCHMARK_DIR: join(item.dir, "fehlt") })).toEqual(["Benchmark: Der Benchmark-Ordner aus CHAT_BENCHMARK_DIR fehlt. Ihn mit „init“ anlegen."]);
    expect((await failsBeforeAnyRequest(item, ["run", "--endpoint", "https://modell.example.com", "--model", "m"], BENCHMARK_EXIT.config))[0]).toStartWith("Benchmark: Konfiguration unvollständig. CHAT_MODEL_URL muss auf einen lokalen Dienst zeigen");
    expect((await failsBeforeAnyRequest(item, runArgs(item), BENCHMARK_EXIT.config, { ...item.env, CHAT_MIN_SCORE: "viel" }))[0]).toStartWith("Benchmark: Konfiguration unvollständig. CHAT_MIN_SCORE");
  });

  test("Fragenkatalog, Fakten und Quellen werden vor dem Import geprüft, ohne Werte zu nennen", async () => {
    const item = setup();
    const input = "Benchmark: Eingabe ungültig. Es wurde nichts importiert und keine Frage gestellt:";
    const before = benchmarkTemps();

    const broken = { ...item.files, questions: join(item.dir, "fehlt.json") };
    expect(await runBenchmarkCommand(runArgs(item), item.env, item.log, broken)).toBe(BENCHMARK_EXIT.input);
    expect(item.errors).toEqual([input, "- Der Fragenkatalog ist nicht lesbar."]);
    writeFileSync(broken.questions, JSON.stringify({ version: 2, cases: QUESTIONS.cases }));
    item.errors.length = 0;
    expect(await runBenchmarkCommand(runArgs(item), item.env, item.log, broken)).toBe(BENCHMARK_EXIT.input);
    expect(item.errors).toEqual([input, "- Fragenkatalog: version muss 1 sein."]);

    item.errors.length = 0;
    expect(await runBenchmarkCommand(runArgs(item, "--data", "local"), item.env, item.log, item.files)).toBe(BENCHMARK_EXIT.input);
    expect(item.errors).toEqual([input, "- facts.json fehlt oder ist nicht lesbar. Mit „init“ anlegen und die eigenen freigegebenen Fakten eintragen."]);
    writeFileSync(join(item.dir, "facts.json"), JSON.stringify({ version: 1, terms: { project: "GEHEIM\nzwei" } }));
    item.errors.length = 0;
    expect(await runBenchmarkCommand(runArgs(item, "--data", "local"), item.env, item.log, item.files)).toBe(BENCHMARK_EXIT.input);
    expect(item.errors).toEqual([input, "- facts.json: terms.project muss ein einzeiliger Text mit höchstens 200 Zeichen sein."]);

    writeFileSync(join(item.dir, "facts.json"), readFileSync(item.files.exampleFacts));
    writeFileSync(join(item.dataDir, "lebenslauf", "cv.jsonl"), '{"type":"faq","id":"GEHEIM"}\n');
    item.errors.length = 0;
    expect(await runBenchmarkCommand(runArgs(item, "--data", "local"), item.env, item.log, item.files)).toBe(BENCHMARK_EXIT.input);
    expect(item.errors[1]).toMatch(/^- Die Quellen sind nicht gültig \(\d+ Fehler\):$/);
    expect(item.errors.join("\n")).not.toContain("GEHEIM");
    item.errors.length = 0;
    expect(await runBenchmarkCommand(runArgs(item, "--data", "local"), { ...item.env, RAG_DATA_DIR: join(item.dir, "leer") }, item.log, item.files)).toBe(BENCHMARK_EXIT.input);
    expect(item.errors[1]).toBe("- Die Quellen sind nicht gültig (1 Fehler):");
    mkdirSync(join(item.dir, "leer"));
    item.errors.length = 0;
    expect(await runBenchmarkCommand(runArgs(item, "--data", "local"), { ...item.env, RAG_DATA_DIR: join(item.dir, "leer") }, item.log, item.files)).toBe(BENCHMARK_EXIT.input);
    expect(item.errors).toEqual([input, "- Der Datenordner aus RAG_DATA_DIR enthält keine Quellen. Für den eigenen Lebenslauf dort die JSONL-Dateien des Imports ablegen."]);

    const notAList = join(item.dir, "cv.json");
    writeFileSync(notAList, "{}");
    item.errors.length = 0;
    expect(await runBenchmarkCommand(runArgs(item), item.env, item.log, { ...item.files, exampleCv: notAList })).toBe(BENCHMARK_EXIT.input);
    expect(item.errors).toEqual([input, "- Die fiktiven Lebenslaufdaten des Benchmarks sind keine JSON-Liste von Datensätzen."]);
    item.errors.length = 0;
    expect(await runBenchmarkCommand(runArgs(item), item.env, item.log, { ...item.files, exampleCv: join(item.dir, "fehlt-cv.json") })).toBe(BENCHMARK_EXIT.input);
    expect(item.errors[1]).toBe("- Die fiktiven Lebenslaufdaten des Benchmarks sind keine JSON-Liste von Datensätzen.");
    writeFileSync(notAList, "[");
    item.errors.length = 0;
    expect(await runBenchmarkCommand(runArgs(item), item.env, item.log, { ...item.files, exampleCv: notAList })).toBe(BENCHMARK_EXIT.input);
    expect(item.errors[1]).toBe("- Die fiktiven Lebenslaufdaten des Benchmarks sind keine JSON-Liste von Datensätzen.");
    writeFileSync(notAList, "[{\"type\":\"faq\"}]");
    item.errors.length = 0;
    expect(await runBenchmarkCommand(runArgs(item), item.env, item.log, { ...item.files, exampleCv: notAList })).toBe(BENCHMARK_EXIT.input);
    expect(item.errors[1]).toMatch(/^- Die Quellen sind nicht gültig/);

    const unknown = setup({ facts: (data) => (data.forbiddenSources = ["gibt-es-nicht"]) });
    expect(await failsBeforeAnyRequest(unknown, runArgs(unknown), BENCHMARK_EXIT.input)).toEqual([input, "- Beispielfakten: forbiddenSources: ein Datensatz mit dieser ID fehlt in den Quellen."]);
    expect(item.qdrant.requests).toEqual([]);
    expect(benchmarkTemps()).toEqual(before);
  });

  test("ein Ausfall von Embedding-Modell oder Qdrant beim Import stellt keine Frage", async () => {
    const item = setup({ embedding: { respond: () => new Response("kaputt", { status: 500 }) } });
    expect(await runBenchmarkCommand(runArgs(item), item.env, item.log, item.files)).toBe(BENCHMARK_EXIT.service);
    expect(item.errors.at(-1)).toBe("Benchmark: Der Import in die eigene Collection ist fehlgeschlagen. Es wurde keine Frage gestellt.");
    expect(item.errors[0]).toStartWith("RAG-Import: Embedding-Modell nicht verfügbar");
    expect(item.model.requests).toEqual([]);
    expect(reportFiles(item)).toEqual([]);

    const down = setup({ qdrant: { fail: (method) => (method === "PUT" ? new Response("kaputt", { status: 500 }) : null) } });
    expect(await runBenchmarkCommand(runArgs(down), down.env, down.log, down.files)).toBe(BENCHMARK_EXIT.service);
    expect(down.errors[0]).toStartWith("RAG-Import: Collection konnte nicht angelegt werden");
  });

  test("eine nicht entfernbare Collection wird gemeldet, eine bereits fehlende nicht", async () => {
    const item = setup({ qdrant: { fail: (method) => (method === "DELETE" ? new Response("kaputt", { status: 500 }) : null) } });
    expect(await runBenchmarkCommand(runArgs(item), item.env, item.log, item.files)).toBe(BENCHMARK_EXIT.failed);
    expect(item.errors).toEqual([expect.stringMatching(new RegExp(`^Benchmark: Die eigene Collection „${COLLECTION_PREFIX}[0-9a-f]{8}“ konnte nicht entfernt werden \\(fehlerhafte-antwort\\)\\. Sie enthält nur Einträge dieses Laufs und kann über die Qdrant-API entfernt werden\\.$`))]);
    const gone = setup({ qdrant: { fail: (method) => (method === "DELETE" ? Response.json({ status: { error: "Not found" } }, { status: 404 }) : null) } });
    expect(await runBenchmarkCommand(runArgs(gone), gone.env, gone.log, gone.files)).toBe(BENCHMARK_EXIT.failed);
    expect(gone.errors).toEqual([]);
  });

  test("ein nicht schreibbarer Berichtsordner wird nach der Zusammenfassung gemeldet", async () => {
    const item = setup();
    writeFileSync(join(item.dir, "reports"), "");
    expect(await runBenchmarkCommand(runArgs(item), item.env, item.log, item.files)).toBe(BENCHMARK_EXIT.config);
    expect(item.lines.some((line) => line.startsWith("Benchmark: 4 bestanden"))).toBe(true);
    expect(item.errors).toEqual(["Benchmark: Der Bericht konnte nicht in reports/ geschrieben werden."]);
  });
});

describe("Anfragen an die Chat-API", () => {
  const CASE: BenchmarkCase = { id: "x", language: "de", category: "missing", question: "Hast du Kinder?", history: [{ question: "Wo arbeitest du?", answer: null }], expectation: { kind: "missing", reason: "keine-belege" } };

  test("sendet Frage, Sprache und Verlauf wie die Website und liest Fehlerantworten", async () => {
    const bodies: unknown[] = [];
    const server = Bun.serve({
      hostname: "127.0.0.1",
      port: 0,
      async fetch(request) {
        bodies.push(await request.json());
        return bodies.length === 1 ? Response.json({ status: "error", reason: "ausgelastet" }, { status: 503 }) : new Response("kein JSON");
      },
    });
    running.push({ stop: () => server.stop(true) });
    const url = `http://127.0.0.1:${server.port}/api/chat`;
    expect((await ask(url, CASE, 1000)).outcome).toEqual({ kind: "error", status: 503, reason: "ausgelastet" });
    expect((await ask(url, CASE, 1000)).outcome).toEqual({ kind: "error", status: 200, reason: "ungueltige-antwort" });
    expect(bodies[0]).toEqual({ question: "Hast du Kinder?", language: "de", history: [{ question: "Wo arbeitest du?", answer: null }] });
    expect(outcomeOf(200, { status: "no-source", language: "de" })).toEqual({ kind: "reply", reply: { status: "no-source", detail: null, paragraphs: [], sources: [] } });
    expect(outcomeOf(500, null)).toEqual({ kind: "error", status: 500, reason: "ungueltige-antwort" });
  });

  test("eine nicht erreichbare und eine zu langsame Chat-API werden als Fehler mit Dauer erfasst", async () => {
    const closed = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => new Response("") });
    const port = closed.port;
    closed.stop(true);
    const unreachable = await ask(`http://127.0.0.1:${port}/api/chat`, CASE, 1000);
    expect(unreachable.outcome).toEqual({ kind: "error", status: null, reason: "nicht-erreichbar" });
    expect(unreachable.ms).toBeGreaterThanOrEqual(0);
    const slow = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => new Promise<Response>((resolve) => setTimeout(() => resolve(new Response("{}")), 500)) });
    running.push({ stop: () => slow.stop(true) });
    const late = await ask(`http://127.0.0.1:${slow.port}/api/chat`, CASE, 50);
    expect(late.outcome).toEqual({ kind: "error", status: null, reason: "zeitueberschreitung" });
    expect(late.ms).toBeGreaterThanOrEqual(45);
  });
});

describe("Startpunkt server/chatBenchmark.ts", () => {
  test("liest Befehl und Konfiguration aus dem Prozess und setzt den Exit-Code", async () => {
    const item = setup();
    const originalArgv = process.argv;
    const keys = Object.keys(item.env);
    const saved = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
    const log = spyOn(console, "log").mockImplementation(() => {});
    try {
      process.argv = [process.execPath, "server/chatBenchmark.ts", "init"];
      Object.assign(process.env, item.env);
      await import("./chatBenchmark");
      expect(process.exitCode).toBe(BENCHMARK_EXIT.ok);
      expect(String(log.mock.calls[0]?.[0])).toStartWith("Benchmark: Der Benchmark-Ordner aus CHAT_BENCHMARK_DIR ist bereit.");
      expect(existsSync(join(item.dir, "facts.json"))).toBe(true);
    } finally {
      log.mockRestore();
      process.argv = originalArgv;
      for (const key of keys) {
        if (saved[key] === undefined) delete process.env[key];
        else process.env[key] = saved[key];
      }
      process.exitCode = 0;
    }
  });
});
