import { afterAll, describe, expect, test } from "bun:test";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

// Prüft scripts/measure-coverage.mjs an kleinen Messprojekten in einem temporären Git-Repository. Die Skripte laufen dort
// unverändert, damit Ausweisung, Bereichstrennung und Abbruchregeln genau so geprüft werden, wie die CI sie nutzt.
const ROOT = resolve(import.meta.dir, "..");
const SCRIPTS = ["coverage-config.mjs", "coverage-preload.mjs", "measure-coverage.mjs"];
const NESTED_TIMEOUT = 60_000;

interface Totals {
  total: number;
  covered: number;
  pct: number;
}

interface AreaResult {
  status: string;
  files: number;
  tested: number;
  totals: Record<"statements" | "branches" | "functions" | "lines", Totals> | null;
  incomplete: { file: string; metrics: string[] }[];
}

interface Summary {
  commit: string;
  dirty: boolean;
  areas: Record<"frontend" | "backend", AreaResult>;
}

const projects: string[] = [];

afterAll(() => {
  for (const project of projects) rmSync(project, { recursive: true, force: true });
});

function git(cwd: string, ...args: string[]) {
  const result = Bun.spawnSync({
    cmd: ["git", "-c", "user.name=Messprojekt", "-c", "user.email=messprojekt@example.invalid", "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", ...args],
    cwd,
    stdout: "pipe",
    stderr: "pipe",
  });
  if (result.exitCode !== 0) throw new Error(`git ${args.join(" ")}: ${result.stderr.toString()}`);
  return result.stdout.toString().trim();
}

/** Legt ein Messprojekt mit den Messskripten, den installierten Paketen und den angegebenen Dateien an. */
function createProject(files: Record<string, string>) {
  const project = realpathSync(mkdtempSync(join(tmpdir(), "homepage-abdeckung-")));
  projects.push(project);
  mkdirSync(join(project, "scripts"));
  for (const script of SCRIPTS) copyFileSync(join(ROOT, "scripts", script), join(project, "scripts", script));
  symlinkSync(join(ROOT, "node_modules"), join(project, "node_modules"), "dir");
  writeFileSync(join(project, ".gitignore"), "node_modules\ncoverage/\n");
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(project, path)), { recursive: true });
    writeFileSync(join(project, path), content);
  }
  git(project, "init", "--quiet");
  git(project, "add", "--all");
  git(project, "commit", "--quiet", "--message", "Messprojekt");
  return project;
}

/** Führt die Messung im Messprojekt aus und liest `coverage/summary.json`, falls sie geschrieben wurde. */
function measure(project: string) {
  const run = Bun.spawnSync({ cmd: [process.execPath, "scripts/measure-coverage.mjs"], cwd: project, stdout: "pipe", stderr: "pipe" });
  const summaryFile = join(project, "coverage", "summary.json");
  return {
    exitCode: run.exitCode,
    output: `${run.stdout.toString()}\n${run.stderr.toString()}`,
    summary: existsSync(summaryFile) ? (JSON.parse(readFileSync(summaryFile, "utf8")) as Summary) : null,
  };
}

const FRONTEND = {
  "src/rechnen.ts": "export function verdoppeln(zahl: number): number {\n  return zahl > 0 ? zahl * 2 : 0;\n}\n",
  "tests/rechnen.test.ts":
    'import { expect, test } from "bun:test";\nimport { verdoppeln } from "../src/rechnen";\n\ntest("verdoppelt positive Zahlen", () => {\n  expect(verdoppeln(2)).toBe(4);\n  expect(verdoppeln(-1)).toBe(0);\n});\n',
};

describe("Abdeckung je Bereich", () => {
  test(
    "weist einen Bereich ohne messbare Dateien als „kein Anwendungscode“ aus",
    () => {
      const project = createProject(FRONTEND);
      const { exitCode, output, summary } = measure(project);

      expect(exitCode).toBe(0);
      expect(output).toContain("Abdeckung Backend (server/): kein Anwendungscode.");
      expect(output).toContain("- Backend: kein Anwendungscode, keine messbaren Dateien unter server/");
      expect(output).not.toContain("Backend: 0 Dateien");
      expect(summary?.commit).toBe(git(project, "rev-parse", "HEAD"));
      expect(summary?.dirty).toBe(false);
      expect(summary?.areas.backend).toMatchObject({ status: "kein Anwendungscode", files: 0, tested: 0, totals: null, incomplete: [] });
      expect(summary?.areas.frontend.status).toBe("gemessen");
      for (const metric of ["statements", "branches", "functions", "lines"] as const) {
        expect(summary?.areas.frontend.totals?.[metric].pct).toBe(100);
      }
    },
    NESTED_TIMEOUT,
  );

  test(
    "bezieht ungetestete Dateien mit leeren Zählern ein und bricht unter der Schwelle ab",
    () => {
      const project = createProject({ ...FRONTEND, "src/ungetestet.ts": "export function ungetestet(): string {\n  return \"nie geladen\";\n}\n" });
      const { exitCode, output, summary } = measure(project);

      expect(exitCode).toBe(1);
      expect(summary?.areas.frontend).toMatchObject({ status: "gemessen", files: 2, tested: 1 });
      expect(summary?.areas.frontend.incomplete).toEqual([{ file: "src/ungetestet.ts", metrics: ["statements", "functions", "lines"] }]);
      expect(summary?.areas.frontend.totals?.functions).toEqual({ total: 2, covered: 1, pct: 50 });
      expect(readFileSync(join(project, "coverage/lcov.info"), "utf8")).toContain("SF:src/ungetestet.ts");
      expect(output).toContain("Frontend: Funktionen 50 % unter der Schwelle von 100 %");
    },
    NESTED_TIMEOUT,
  );

  test(
    "misst das Backend getrennt vom Frontend, sobald unter server/ Code liegt",
    () => {
      const project = createProject({
        ...FRONTEND,
        "server/antwort.ts": "export function antwort(frage: string): string {\n  return frage.length > 0 ? \"Antwort\" : \"Keine Frage\";\n}\n",
        "server/antwort.test.ts":
          'import { expect, test } from "bun:test";\nimport { antwort } from "./antwort";\n\ntest("beantwortet Fragen", () => {\n  expect(antwort("Wer?")).toBe("Antwort");\n});\n',
      });
      const { exitCode, output, summary } = measure(project);

      expect(exitCode).toBe(1);
      expect(summary?.areas.frontend.totals?.branches.pct).toBe(100);
      expect(summary?.areas.backend).toMatchObject({ status: "gemessen", files: 1, tested: 1, incomplete: [{ file: "server/antwort.ts", metrics: ["branches"] }] });
      expect(summary?.areas.backend.totals?.branches).toEqual({ total: 2, covered: 1, pct: 50 });
      expect(output).toContain("Backend: Verzweigungen 50 % unter der Schwelle von 100 %");
      expect(output).not.toContain("Frontend: Verzweigungen");
      const lcov = readFileSync(join(project, "coverage/lcov.info"), "utf8");
      expect(lcov).toContain("SF:src/rechnen.ts");
      expect(lcov).toContain("SF:server/antwort.ts");
      expect(lcov).toContain("BRH:1");
    },
    NESTED_TIMEOUT,
  );

  test(
    "bricht ab, wenn Code außerhalb der Messbereiche ohne begründete Ausnahme liegt",
    () => {
      const project = createProject({ ...FRONTEND, "lib/helfer.ts": "export const HELFER = 1;\n" });
      const { exitCode, output, summary } = measure(project);

      expect(exitCode).not.toBe(0);
      expect(output).toContain("Code außerhalb der Messbereiche und ohne begründete Ausnahme: lib/helfer.ts");
      expect(summary).toBeNull();
    },
    NESTED_TIMEOUT,
  );
});
