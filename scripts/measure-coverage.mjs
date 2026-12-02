import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import libCoverage from "istanbul-lib-coverage";
import { createInstrumenter } from "istanbul-lib-instrument";
import libReport from "istanbul-lib-report";
import reports from "istanbul-reports";
import { AREAS, EXCEPTIONS, INSTRUMENTER_OPTIONS, METRICS, PRELOAD_TARGET, STATUS, THRESHOLDS, isMeasurable, loaderFor } from "./coverage-config.mjs";

// Misst Frontend und Backend getrennt im selben Lauf auf demselben Commit, jeweils über alle messbaren Dateien des
// Bereichs, auch über solche, die kein Test lädt. Ergebnis: coverage/<bereich>/ und coverage/summary.json.
const OUTPUT = "coverage";
const LABELS = { statements: "Anweisungen", branches: "Verzweigungen", functions: "Funktionen", lines: "Zeilen" };

function git(...args) {
  const result = Bun.spawnSync({ cmd: ["git", ...args], stdout: "pipe", stderr: "pipe" });
  if (result.exitCode !== 0) throw new Error(`git ${args.join(" ")} ist fehlgeschlagen: ${result.stderr.toString().trim()}`);
  return result.stdout.toString().trim();
}

/** Alle Code-Dateien im Arbeitsbaum, die Git verfolgt oder nicht ignoriert. */
function codeFiles() {
  return git("ls-files", "--cached", "--others", "--exclude-standard")
    .split("\n")
    .filter((file) => file !== "" && existsSync(file) && loaderFor(file) !== undefined);
}

function areaOf(file) {
  return AREAS.find((area) => file.startsWith(`${area.source}/`));
}

function percent(covered, total) {
  return total === 0 ? 100 : Math.floor((covered / total) * 10000) / 100;
}

function measureArea(area, files, combined) {
  const directory = join(OUTPUT, area.name);
  rmSync(directory, { recursive: true, force: true });
  mkdirSync(directory, { recursive: true });
  const result = { label: area.label, source: `${area.source}/`, status: files.length === 0 ? STATUS.noCode : STATUS.measured, files: files.length, tested: 0, testsRun: false, totals: null, incomplete: [] };
  if (files.length === 0) return result;

  const raw = join(directory, "raw.json");
  const testDirectory = `${area.tests.replace(/^\.\//, "")}/`;
  const tests = codeFiles().filter((file) => file.startsWith(testDirectory) && !isMeasurable(file));
  const coverageMap = libCoverage.createCoverageMap({});
  if (tests.length > 0) {
    // Der Testlauf erfährt Bereich und Ziel über eine Datei statt über Umgebungsvariablen, die Skripte nicht lesen.
    writeFileSync(PRELOAD_TARGET, JSON.stringify({ source: area.source, output: raw }));
    const run = Bun.spawnSync({ cmd: [process.execPath, "test", area.tests, "--preload", "./scripts/coverage-preload.mjs"], stdout: "inherit", stderr: "inherit" });
    rmSync(PRELOAD_TARGET);
    if (run.exitCode !== 0) throw new Error(`Die Tests des Bereichs ${area.label} sind fehlgeschlagen.`);
    coverageMap.merge(JSON.parse(readFileSync(raw, "utf8")));
    rmSync(raw);
    result.testsRun = true;
  }

  // Dateien, die kein Test geladen hat, kommen mit leeren Zählern in den Bericht statt stillschweigend zu fehlen.
  const loaded = new Set(coverageMap.files());
  result.tested = files.filter((file) => loaded.has(resolve(file))).length;
  const instrumenter = createInstrumenter(INSTRUMENTER_OPTIONS);
  for (const file of files) {
    if (loaded.has(resolve(file))) continue;
    instrumenter.instrumentSync(readFileSync(file, "utf8"), resolve(file));
    coverageMap.addFileCoverage(instrumenter.lastFileCoverage());
  }

  combined.merge(coverageMap);
  const context = libReport.createContext({ dir: directory, coverageMap, defaultSummarizer: "flat" });
  console.log(`\nAbdeckung ${area.label} (${area.source}/)`);
  for (const report of ["text", "lcovonly", "json-summary"]) reports.create(report).execute(context);

  const summary = coverageMap.getCoverageSummary();
  result.totals = Object.fromEntries(METRICS.map((metric) => [metric, { total: summary[metric].total, covered: summary[metric].covered, pct: percent(summary[metric].covered, summary[metric].total) }]));
  for (const file of coverageMap.files()) {
    const fileSummary = coverageMap.fileCoverageFor(file).toSummary();
    const below = METRICS.filter((metric) => percent(fileSummary[metric].covered, fileSummary[metric].total) < 100);
    if (below.length > 0) result.incomplete.push({ file: relative(process.cwd(), file), metrics: below });
  }
  return result;
}

const commit = git("rev-parse", "HEAD");
const files = codeFiles();
const outside = files.filter((file) => areaOf(file) === undefined && !EXCEPTIONS.some((exception) => exception.pattern.test(file)));
if (outside.length > 0) {
  throw new Error(`Code außerhalb der Messbereiche und ohne begründete Ausnahme: ${outside.join(", ")}`);
}

const areas = {};
const problems = [];
const combined = libCoverage.createCoverageMap({});
for (const area of AREAS) {
  const measurable = files.filter((file) => areaOf(file) === area && isMeasurable(file));
  const result = measureArea(area, measurable, combined);
  areas[area.name] = result;
  if (measurable.length === 0) {
    if (area.required) problems.push(`${area.label}: ${STATUS.noCode} unter ${area.source}/`);
    console.log(`\nAbdeckung ${area.label} (${area.source}/): ${STATUS.noCode}. Die Messung greift, sobald dort messbarer Code liegt.`);
    continue;
  }
  for (const metric of METRICS) {
    if (result.totals[metric].pct < THRESHOLDS[metric]) {
      problems.push(`${area.label}: ${LABELS[metric]} ${result.totals[metric].pct} % unter der Schwelle von ${THRESHOLDS[metric]} %`);
    }
  }
}

reports.create("lcovonly").execute(libReport.createContext({ dir: OUTPUT, coverageMap: combined }));
if (git("rev-parse", "HEAD") !== commit) throw new Error("HEAD hat sich während der Messung geändert.");
const summary = { commit, dirty: git("status", "--porcelain") !== "", thresholds: THRESHOLDS, areas, exceptions: EXCEPTIONS.map(({ pattern, reason }) => ({ pattern: pattern.source, reason })) };
writeFileSync(join(OUTPUT, "summary.json"), `${JSON.stringify(summary, null, 2)}\n`);

console.log(`\nAbdeckung auf Commit ${commit}${summary.dirty ? " mit lokalen Änderungen" : ""}`);
for (const result of Object.values(areas)) {
  if (result.status === STATUS.noCode) {
    console.log(`- ${result.label}: ${STATUS.noCode}, keine messbaren Dateien unter ${result.source}`);
    continue;
  }
  const values = METRICS.map((metric) => `${LABELS[metric]} ${result.totals[metric].pct} %`).join(", ");
  console.log(`- ${result.label}: ${result.files} ${result.files === 1 ? "Datei" : "Dateien"}, davon ${result.tested} von Tests geladen. ${values}`);
  for (const { file, metrics } of result.incomplete) console.log(`  unvollständig: ${file} (${metrics.map((metric) => LABELS[metric]).join(", ")})`);
}

if (problems.length > 0) {
  console.error(`\nAbdeckung unter den Schwellen:\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
