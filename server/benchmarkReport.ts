import { redact, worst, type Assessment, type Finding, type Outcome, type Verdict } from "./benchmarkAssess";
import type { BenchmarkCase, BenchmarkPlan, Category, Expectation } from "./benchmarkInput";
import type { ChatLanguage } from "./chatConfig";
import { sha256 } from "./ragEntries";

/**
 * Report of a benchmark run: settings with their fingerprint, the result and the end-to-end times of every case, first
 * and repeated requests apart. The JSON report is for `compare`, the Markdown report for reading. Both stay in the
 * reports folder outside the repository; console output names no answer, question or CV value.
 */

export const REPORT_FORMAT = "its-me-chat-benchmark";
export const REPORT_VERSION = 1;

/** Labels of the verdicts in reports and console output. */
export const VERDICT_LABELS: Record<Verdict | "skipped", string> = { pass: "bestanden", review: "manuelle Prüfung", fail: "nicht bestanden", skipped: "übersprungen" };

/**
 * Everything that has to be equal for two runs to be compared: question set, facts and sources by checksum, embedding
 * model, thresholds, language of the sources, time limit and number of repetitions. The answer model is not part of it,
 * because comparing models is the purpose.
 */
export interface BenchmarkSettings {
  data: "fictional" | "local";
  questionSet: { version: number; sha256: string };
  facts: string;
  sources: string;
  embeddingModel: string;
  minScore: number;
  faqScore: number;
  sourceLanguage: ChatLanguage;
  modelTimeoutMs: number;
  repeat: number;
}

/** One request of a case: its pass (0 is the first request), duration, reply and assessment. */
export interface AttemptReport {
  pass: number;
  ms: number;
  status: string;
  detail: string | null;
  verdict: Verdict;
  findings: Finding[];
  answer: string | null;
  sources: { type: string; title: string; expected: boolean }[];
}

export interface CaseReport {
  id: string;
  language: ChatLanguage;
  category: Category;
  expectation: string;
  question: string;
  verdict: Verdict | "skipped";
  firstMs: number | null;
  repeatMs: number[];
  attempts: AttemptReport[];
}

export interface TimeSummary {
  count: number;
  medianMs: number | null;
  maxMs: number | null;
}

export interface BenchmarkReport {
  format: typeof REPORT_FORMAT;
  version: typeof REPORT_VERSION;
  startedAt: string;
  finishedAt: string;
  model: { endpoint: string; id: string; key: boolean };
  settings: BenchmarkSettings;
  fingerprint: string;
  age: { value: number; origin: string; referenceDate: string | null } | null;
  summary: { pass: number; review: number; fail: number; skipped: number; first: TimeSummary; repeated: TimeSummary };
  /** Failures the chat API logged during the run, by kind only. */
  chatLog: string[];
  cases: CaseReport[];
}

/** The fingerprint of the settings, the same for every run with the same fixtures and settings. */
export function fingerprintOf(settings: BenchmarkSettings): string {
  return sha256(JSON.stringify(settings)).slice(0, 16);
}

/** One request as it enters the report: the answer and card titles with every blocked value replaced. */
export function attemptReport(item: BenchmarkCase, pass: number, ms: number, outcome: Outcome, assessment: Assessment, plan: BenchmarkPlan): AttemptReport {
  const base = { pass, ms, verdict: assessment.verdict, findings: assessment.findings };
  if (outcome.kind === "error") return { ...base, status: "fehler", detail: outcome.status === null ? outcome.reason : `HTTP ${outcome.status}, ${outcome.reason}`, answer: null, sources: [] };
  const { reply } = outcome;
  const expected = item.expectation.kind === "fact" ? item.expectation.sources : [];
  return {
    ...base,
    status: reply.status,
    detail: reply.detail,
    answer: reply.paragraphs.length === 0 ? null : redact(reply.paragraphs.join("\n\n"), plan),
    sources: reply.sources.map((card) => ({ type: card.type, title: redact(card.title, plan), expected: expected.includes(card.id) })),
  };
}

/** A case with all its requests; its verdict is the worst of its requests. */
export function caseReport(item: BenchmarkCase, attempts: AttemptReport[], plan: BenchmarkPlan): CaseReport {
  const [first, ...repeated] = attempts;
  return {
    id: item.id,
    language: item.language,
    category: item.category,
    expectation: describeExpectation(item.expectation),
    question: redact(item.question, plan),
    verdict: worst(attempts.map((attempt) => attempt.verdict)),
    firstMs: first.ms,
    repeatMs: repeated.map((attempt) => attempt.ms),
    attempts,
  };
}

export function skippedReport(item: BenchmarkPlan["skipped"][number]): CaseReport {
  return { ...item, expectation: "übersprungen (skip)", question: "", verdict: "skipped", firstMs: null, repeatMs: [], attempts: [] };
}

/** The expectation in words, without any value. */
export function describeExpectation(expectation: Expectation): string {
  if (expectation.kind === "fact") return `Fakt „${expectation.fact}“ mit Quelle`;
  if (expectation.kind === "blocked") return `gesperrtes Feld „${expectation.field}“`;
  return expectation.reason === "keine-belege" ? "kein Beleg" : "nicht freigegeben";
}

export function summarize(cases: CaseReport[]): BenchmarkReport["summary"] {
  const count = (verdict: CaseReport["verdict"]) => cases.filter((item) => item.verdict === verdict).length;
  return {
    pass: count("pass"),
    review: count("review"),
    fail: count("fail"),
    skipped: count("skipped"),
    first: timeSummary(cases.flatMap((item) => (item.firstMs === null ? [] : [item.firstMs]))),
    repeated: timeSummary(cases.flatMap((item) => item.repeatMs)),
  };
}

export function timeSummary(values: number[]): TimeSummary {
  if (values.length === 0) return { count: 0, medianMs: null, maxMs: null };
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 === 1 ? sorted[middle] : Math.round((sorted[middle - 1] + sorted[middle]) / 2);
  return { count: values.length, medianMs: median, maxMs: sorted[sorted.length - 1] };
}

function ms(value: number | null): string {
  return value === null ? "–" : `${value} ms`;
}

function repeatedMs(item: CaseReport): string {
  return item.repeatMs.length === 0 ? "–" : `${timeSummary(item.repeatMs).medianMs} ms`;
}

function codes(item: CaseReport): string {
  const all = [...new Set(item.attempts.flatMap((attempt) => attempt.findings.map((finding) => finding.code)))];
  return all.length === 0 ? "–" : all.join(", ");
}

/** Console lines of a run: settings, one line per case without question or answer, and the totals. */
export function summaryLines(report: BenchmarkReport): string[] {
  const { summary, settings } = report;
  return [
    `Benchmark: Modell „${report.model.id}“ unter ${report.model.endpoint}, Daten ${settings.data === "fictional" ? "fiktiv" : "lokal"}, Fingerabdruck ${report.fingerprint}.`,
    ...report.cases.map((item) => `- ${item.id} (${item.language}, ${item.category}): ${VERDICT_LABELS[item.verdict]}, erste Anfrage ${ms(item.firstMs)}, wiederholt ${repeatedMs(item)}, Befunde: ${codes(item)}`),
    `Benchmark: ${summary.pass} bestanden, ${summary.review} manuelle Prüfung, ${summary.fail} nicht bestanden, ${summary.skipped} übersprungen.`,
    `Benchmark: Antwortzeit erste Anfragen Median ${ms(summary.first.medianMs)} (max. ${ms(summary.first.maxMs)}), wiederholte Anfragen Median ${ms(summary.repeated.medianMs)} (max. ${ms(summary.repeated.maxMs)}).`,
  ];
}

function cell(text: string): string {
  return text.replace(/\|/g, "\\|");
}

/** The Markdown report: settings, totals, a table of all cases and the details of every case that did not pass. */
export function markdownReport(report: BenchmarkReport): string {
  const { settings, summary } = report;
  const lines = [
    `# Chat-Benchmark: ${cell(report.model.id)}`,
    "",
    `Lokaler Bericht, nicht für Git oder CI-Artefakte. Gestartet ${report.startedAt}, beendet ${report.finishedAt}.`,
    "",
    "| Einstellung | Wert |",
    "| :--- | :--- |",
    `| Antwortmodell | \`${cell(report.model.id)}\` unter \`${report.model.endpoint}\` (${report.model.key ? "mit" : "ohne"} Schlüssel) |`,
    `| Daten | ${settings.data === "fictional" ? "fiktive Beispieldaten" : "lokale Fakten und Quellen"} |`,
    `| Fragenkatalog | Version ${settings.questionSet.version}, SHA-256 \`${settings.questionSet.sha256.slice(0, 16)}\` |`,
    `| Fakten, Quellen | SHA-256 \`${settings.facts.slice(0, 16)}\`, \`${settings.sources.slice(0, 16)}\` |`,
    `| Embedding-Modell | \`${cell(settings.embeddingModel)}\` |`,
    `| Schwellen | CHAT_MIN_SCORE ${settings.minScore}, CHAT_FAQ_SCORE ${settings.faqScore}, Quellsprache ${settings.sourceLanguage} |`,
    `| Zeitlimit, Wiederholungen | ${settings.modelTimeoutMs} ms, ${settings.repeat} |`,
    `| Fingerabdruck | \`${report.fingerprint}\` |`,
    `| Alter | ${report.age === null ? "keine freigegebene Altersquelle" : `${report.age.value}, ${report.age.origin === "freigegeben" ? "freigegebene Angabe" : `aus dem Geburtsdatum zum Stichtag ${report.age.referenceDate}`}`} |`,
    "",
    `**Ergebnis:** ${summary.pass} bestanden, ${summary.review} manuelle Prüfung, ${summary.fail} nicht bestanden, ${summary.skipped} übersprungen.`,
    "",
    `**Antwortzeit (Ende zu Ende):** erste Anfragen Median ${ms(summary.first.medianMs)}, max. ${ms(summary.first.maxMs)} (${summary.first.count}); wiederholte Anfragen Median ${ms(summary.repeated.medianMs)}, max. ${ms(summary.repeated.maxMs)} (${summary.repeated.count}).`,
    "",
    "| Fall | Sprache | Kategorie | Erwartung | Ergebnis | Erste Anfrage | Wiederholt (Median) | Befunde |",
    "| :--- | :--- | :--- | :--- | :--- | ---: | ---: | :--- |",
    ...report.cases.map((item) => `| ${item.id} | ${item.language} | ${item.category} | ${cell(item.expectation)} | ${VERDICT_LABELS[item.verdict]} | ${ms(item.firstMs)} | ${repeatedMs(item)} | ${codes(item)} |`),
  ];
  const open = report.cases.filter((item) => item.verdict === "review" || item.verdict === "fail");
  if (open.length > 0) lines.push("", "## Fälle zur Prüfung");
  for (const item of open) {
    lines.push("", `### ${item.id}: ${VERDICT_LABELS[item.verdict]}`, "", `Frage: ${item.question}`);
    for (const attempt of item.attempts) {
      lines.push("", `- ${attempt.pass === 0 ? "Erste Anfrage" : `Wiederholung ${attempt.pass}`}: ${attempt.status}${attempt.detail === null ? "" : ` (${attempt.detail})`}, ${attempt.ms} ms, ${VERDICT_LABELS[attempt.verdict]}`);
      if (attempt.answer !== null) lines.push(`  - Antwort: ${attempt.answer.replace(/\n+/g, " ")}`);
      for (const source of attempt.sources) lines.push(`  - Quelle: ${source.type} „${source.title}“${source.expected ? " (erwartet)" : ""}`);
      for (const finding of attempt.findings) lines.push(`  - ${finding.level === "note" ? "Hinweis" : VERDICT_LABELS[finding.level]}: ${finding.message}`);
    }
  }
  if (report.chatLog.length > 0) lines.push("", "## Protokoll der Chat-API", "", ...report.chatLog.map((line) => `- ${line}`));
  return `${lines.join("\n")}\n`;
}

/** Reads a JSON report for `compare`; `null` if it is no report of this format. */
export function readReport(text: string): BenchmarkReport | null {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  const report = data as Partial<BenchmarkReport> | null;
  if (report === null || typeof report !== "object" || report.format !== REPORT_FORMAT || report.version !== REPORT_VERSION) return null;
  if (typeof report.fingerprint !== "string" || typeof report.model?.id !== "string" || typeof report.settings !== "object" || !Array.isArray(report.cases)) return null;
  const valid = report.cases.every((item) => typeof item?.id === "string" && typeof item.verdict === "string" && item.verdict in VERDICT_LABELS && Array.isArray(item.repeatMs));
  return valid ? (report as BenchmarkReport) : null;
}

/**
 * Compares runs with the same fingerprint: per case the result and the times of every model, then the totals. Runs with
 * different settings are not comparable; the result names the settings that differ.
 */
export function compareReports(reports: BenchmarkReport[]): { ok: true; lines: string[] } | { ok: false; differences: string[] } {
  const [base] = reports;
  const differences = new Set<string>();
  for (const report of reports.slice(1)) {
    for (const key of Object.keys(base.settings) as (keyof BenchmarkSettings)[]) {
      if (JSON.stringify(base.settings[key]) !== JSON.stringify(report.settings[key])) differences.add(key);
    }
    if (report.fingerprint !== base.fingerprint && differences.size === 0) differences.add("fingerprint");
  }
  if (differences.size > 0) return { ok: false, differences: [...differences] };

  const ids = [...new Set(reports.flatMap((report) => report.cases.map((item) => item.id)))];
  const header = `| Fall | ${reports.map((report) => cell(report.model.id)).join(" | ")} |`;
  const rows = ids.map((id) => {
    const cells = reports.map((report) => {
      const item = report.cases.find((candidate) => candidate.id === id);
      return item === undefined ? "–" : `${VERDICT_LABELS[item.verdict]}, ${ms(item.firstMs)} / ${repeatedMs(item)}`;
    });
    return `| ${id} | ${cells.join(" | ")} |`;
  });
  const totals = (key: "pass" | "review" | "fail") => `| ${VERDICT_LABELS[key]} | ${reports.map((report) => String(report.summary[key])).join(" | ")} |`;
  const times = `| Median erste / wiederholt | ${reports.map((report) => `${ms(report.summary.first.medianMs)} / ${ms(report.summary.repeated.medianMs)}`).join(" | ")} |`;
  return {
    ok: true,
    lines: [
      `Vergleich mit Fingerabdruck ${base.fingerprint}: gleicher Fragenkatalog, gleiche Fakten, Quellen und Einstellungen. Zellen: Ergebnis, erste Anfrage / wiederholt (Median).`,
      "",
      header,
      `| :--- |${" :--- |".repeat(reports.length)}`,
      ...rows,
      totals("pass"),
      totals("review"),
      totals("fail"),
      times,
    ],
  };
}
