import { extname } from "node:path";

/**
 * Coverage areas. Each area is measured and evaluated separately, both in the same run on the same commit.
 * `required` demands measurable code. The backend under `server/` is measured as soon as it contains measurable code;
 * without it, it counts as "kein Anwendungscode" (no application code). Frontend tests live under `tests/`, backend
 * tests as `*.test.*` under `server/`.
 */
export const AREAS = [
  { name: "frontend", label: "Frontend", source: "src", tests: "./tests", required: true },
  { name: "backend", label: "Backend", source: "server", tests: "./server", required: false },
];

/**
 * Thresholds per area in percent. Set after the first complete measurement, which yielded 100 % for all four metrics in
 * the frontend. They apply unchanged to the backend as soon as it has measurable code.
 */
export const THRESHOLDS = { statements: 100, branches: 100, functions: 100, lines: 100 };

/**
 * Status of an area in the output and in `coverage/summary.json`. An area without measurable files is explicitly
 * reported as "kein Anwendungscode" (no application code) so it does not look like a measured area at 100 %.
 */
export const STATUS = { measured: "gemessen", noCode: "kein Anwendungscode" };

/** File through which scripts/measure-coverage.mjs passes the area and output file to the test run. */
export const PRELOAD_TARGET = "coverage/preload-target.json";

/** Metrics in the order in which reports and checks list them. */
export const METRICS = /** @type {const} */ (["statements", "branches", "functions", "lines"]);

/**
 * Code outside the coverage areas that is deliberately not measured. Everything else must lie within a coverage area
 * so that no application code silently drops out of the measurement.
 */
export const EXCEPTIONS = [
  { pattern: /^tests\//, reason: "Unit- und Komponententests samt Test-Hilfen" },
  { pattern: /^e2e\//, reason: "Browser-E2E-Tests" },
  { pattern: /^scripts\//, reason: "Build- und Prüfwerkzeuge; die Logik des Vorrenderns liegt gemessen in src/staticPage.tsx" },
  { pattern: /^(eslint\.config\.mjs|playwright\.config\.ts)$/, reason: "Werkzeugkonfiguration" },
];

const LOADERS = { ".ts": "ts", ".mts": "ts", ".cts": "ts", ".tsx": "tsx", ".js": "js", ".mjs": "js", ".cjs": "js", ".jsx": "jsx" };

/** Bun loader for a source file, or `undefined` if the file is not JavaScript or TypeScript code. */
export function loaderFor(file) {
  return LOADERS[extname(file)];
}

/** Executable code that belongs in the measurement: no test files and no pure type declarations. */
export function isMeasurable(file) {
  return loaderFor(file) !== undefined && !/\.d\.[cm]?ts$/.test(file) && !/\.(test|spec)\.[cm]?[jt]sx?$/.test(file);
}

/** Istanbul parses TypeScript and JSX directly so that report positions point to the source file. */
export const INSTRUMENTER_OPTIONS = {
  esModules: true,
  parserPlugins: ["typescript", "jsx"],
  produceSourceMap: false,
  coverageVariable: "__coverage__",
};
