import { extname } from "node:path";

/**
 * Messbereiche der Abdeckung. Jeder Bereich wird getrennt gemessen und bewertet, beide im selben Lauf auf demselben Commit.
 * `required` verlangt messbaren Code. Das Backend unter `server/` wird gemessen, sobald dort messbarer Code liegt; ohne
 * ihn gilt es als „kein Anwendungscode“. Testdateien liegen beim Frontend unter `tests/`, beim Backend als `*.test.*` unter `server/`.
 */
export const AREAS = [
  { name: "frontend", label: "Frontend", source: "src", tests: "./tests", required: true },
  { name: "backend", label: "Backend", source: "server", tests: "./server", required: false },
];

/**
 * Schwellen je Bereich in Prozent. Festgelegt nach der ersten vollständigen Messung, die im Frontend für alle vier Werte
 * 100 % ergab. Sie gelten unverändert für das Backend, sobald es messbaren Code gibt.
 */
export const THRESHOLDS = { statements: 100, branches: 100, functions: 100, lines: 100 };

/**
 * Status eines Bereichs in Ausgabe und `coverage/summary.json`. Ein Bereich ohne messbare Dateien wird ausdrücklich als
 * „kein Anwendungscode“ ausgewiesen, damit er nicht wie ein gemessener Bereich mit 100 % aussieht.
 */
export const STATUS = { measured: "gemessen", noCode: "kein Anwendungscode" };

/** Datei, über die scripts/measure-coverage.mjs dem Testlauf Bereich und Ausgabedatei mitteilt. */
export const PRELOAD_TARGET = "coverage/preload-target.json";

/** Metriken in der Reihenfolge, in der Berichte und Prüfungen sie nennen. */
export const METRICS = /** @type {const} */ (["statements", "branches", "functions", "lines"]);

/**
 * Code außerhalb der Messbereiche, der bewusst nicht gemessen wird. Alles andere muss in einem Messbereich liegen,
 * damit kein Anwendungscode unbemerkt aus der Messung fällt.
 */
export const EXCEPTIONS = [
  { pattern: /^tests\//, reason: "Unit- und Komponententests samt Test-Hilfen" },
  { pattern: /^e2e\//, reason: "Browser-E2E-Tests" },
  { pattern: /^scripts\//, reason: "Build- und Prüfwerkzeuge; die Logik des Vorrenderns liegt gemessen in src/staticPage.tsx" },
  { pattern: /^(eslint\.config\.mjs|playwright\.config\.ts)$/, reason: "Werkzeugkonfiguration" },
];

const LOADERS = { ".ts": "ts", ".mts": "ts", ".cts": "ts", ".tsx": "tsx", ".js": "js", ".mjs": "js", ".cjs": "js", ".jsx": "jsx" };

/** Bun-Loader für eine Quelldatei oder `undefined`, wenn die Datei kein JavaScript- oder TypeScript-Code ist. */
export function loaderFor(file) {
  return LOADERS[extname(file)];
}

/** Ausführbarer Code, der in die Messung gehört: keine Testdateien und keine reinen Typdeklarationen. */
export function isMeasurable(file) {
  return loaderFor(file) !== undefined && !/\.d\.[cm]?ts$/.test(file) && !/\.(test|spec)\.[cm]?[jt]sx?$/.test(file);
}

/** Istanbul liest TypeScript und JSX direkt, damit die Positionen im Bericht auf die Quelldatei zeigen. */
export const INSTRUMENTER_OPTIONS = {
  esModules: true,
  parserPlugins: ["typescript", "jsx"],
  produceSourceMap: false,
  coverageVariable: "__coverage__",
};
