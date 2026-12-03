import { afterAll, describe, expect, test } from "bun:test";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { EXAMPLE_NAME, SECTIONS, USES_DEMO_DATA } from "../src/demoData";

// Template and protection of the CV data from the site's point of view. Validation of the records themselves belongs to
// the backend (server/cv.test.ts). Here the point is that the site shows the template's example name as such and that
// neither a file of your own nor the template ends up in Git or the static build.
const ROOT = resolve(import.meta.dir, "..");
const TEMPLATE = "server/examples/cv.example.jsonl";
const DOCS = "docs/CVData.md";
const TEMP = mkdtempSync(join(tmpdir(), "its-me-cvdata-"));

type Line = Record<string, unknown>;

function templateLines(): Line[] {
  return readFileSync(join(ROOT, TEMPLATE), "utf8")
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => JSON.parse(line) as Line);
}

function run(cmd: string[], cwd: string, env: Record<string, string | undefined> = process.env) {
  const result = Bun.spawnSync({ cmd, cwd, env, stdout: "pipe", stderr: "pipe" });
  if (result.exitCode !== 0) throw new Error(`${cmd.join(" ")}: ${result.stderr.toString()}`);
  return result.stdout.toString();
}

function filesBelow(directory: string): string[] {
  return readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));
}

afterAll(() => rmSync(TEMP, { recursive: true, force: true }));

describe("Vorlage der Lebenslaufdaten", () => {
  test("jede Zeile ist ein vollständiger JSON-Datensatz in UTF-8, alle Typen kommen vor", () => {
    const bytes = readFileSync(join(ROOT, TEMPLATE));
    expect(new TextDecoder("utf-8", { fatal: true }).decode(bytes)).toEndWith("}\n");
    const types = templateLines().map((line) => line.type);
    expect(new Set(types)).toEqual(new Set(["profile", "station", "skill", "project", "faq"]));
    expect(types.filter((type) => type === "profile")).toHaveLength(1);
  });

  test("die Vorlage ist fiktiv und gibt den Beispielnamen nicht zur Veröffentlichung frei", () => {
    const profile = templateLines().find((line) => line.type === "profile");
    expect(profile).toMatchObject({ name: EXAMPLE_NAME, displayName: EXAMPLE_NAME, publish: { displayName: false } });
    for (const line of templateLines()) {
      const text = JSON.stringify(line);
      expect(text).not.toMatch(/@|https?:\/\/|\+?\d[\d ()/-]{7,}\d/);
    }
  });

  test("die Seite zeigt Beispieldaten gekennzeichnet und den Beispielnamen der Vorlage", () => {
    expect(USES_DEMO_DATA).toBe(true);
    expect(SECTIONS.de.profil.eyebrow).toBe("Profil · Beispieldaten");
    expect(SECTIONS.de.profil.text).toStartWith(`${EXAMPLE_NAME} ist ein fiktiver Beispielname.`);
    expect(SECTIONS.en.profil.eyebrow).toBe("Profile · Sample data");
    expect(SECTIONS.en.profil.text).toStartWith(`${EXAMPLE_NAME} is a fictional sample name.`);
  });

  test("die Dokumentation nennt jeden Typ und jedes Feld der Vorlage", () => {
    const docs = readFileSync(join(ROOT, DOCS), "utf8");
    for (const line of templateLines()) {
      for (const field of Object.keys(line)) expect({ type: line.type, field, documented: docs.includes(`\`${field}\``) }).toEqual({ type: line.type, field, documented: true });
      expect(docs).toContain(`\`${String(line.type)}\``);
    }
    expect(docs).toContain("CV_FILE");
    expect(docs).toContain(TEMPLATE);
  });
});

describe("Lebenslaufdaten bleiben außerhalb von Git und Build", () => {
  // A copy of the files Git would pick up, with a fictional file of your own in the working tree (data/cv.jsonl) and
  // another one outside it that CV_FILE points to during the build. The build runs via `bun run build`, exactly as in CI.
  const copy = join(TEMP, "abbild");
  const outside = join(TEMP, "ausserhalb", "cv.jsonl");
  const MARKERS = ["FIKTIV-LOKAL-7f3a", "FIKTIV-AUSSERHALB-91c2"];

  test(
    "eine eigene Datei im Arbeitsbaum oder außerhalb fehlt in Git und im statischen Build, die Vorlage nur im Build",
    () => {
      const files = run(["git", "ls-files", "-z", "--cached", "--others", "--exclude-standard"], ROOT)
        .split("\0")
        .filter((path) => path !== "" && existsSync(join(ROOT, path)));
      expect(files).toContain(TEMPLATE);
      for (const path of files) {
        mkdirSync(dirname(join(copy, path)), { recursive: true });
        cpSync(join(ROOT, path), join(copy, path));
      }
      symlinkSync(join(ROOT, "node_modules"), join(copy, "node_modules"));
      const profile = (marker: string) => JSON.stringify({ type: "profile", id: "profil", name: marker, displayName: marker, publish: { displayName: true }, title: marker, summary: marker }) + "\n";
      mkdirSync(join(copy, "data"));
      writeFileSync(join(copy, "data", "cv.jsonl"), profile(MARKERS[0]));
      mkdirSync(dirname(outside));
      writeFileSync(outside, profile(MARKERS[1]));

      // Git picks up the template, but not your own file under data/.
      run(["git", "init", "--quiet"], copy);
      run(["git", "add", "--all"], copy);
      const staged = run(["git", "ls-files"], copy).split("\n");
      expect(staged).toContain(TEMPLATE);
      expect(staged.filter((path) => path.endsWith(".jsonl"))).toEqual([TEMPLATE]);

      run([process.execPath, "run", "build"], copy, { ...process.env, CV_FILE: outside });
      const built = filesBelow(join(copy, "dist"));
      expect(built.some((path) => path.endsWith("index.html"))).toBe(true);
      expect(built.filter((path) => /\.(jsonl|env|snapshot)$/.test(path))).toEqual([]);
      // Longer texts that only appear in the template. Short names such as "TypeScript" also appear on the site.
      const templateOnly = templateLines().flatMap((line) => [line.summary, line.description, line.answer].filter((text) => typeof text === "string"));
      expect(templateOnly.length).toBeGreaterThan(4);
      for (const path of built) {
        const content = readFileSync(path, "utf8");
        for (const marker of MARKERS) expect({ path, marker, found: content.includes(marker) }).toEqual({ path, marker, found: false });
        for (const text of templateOnly) expect({ path, text, found: content.includes(text) }).toEqual({ path, text, found: false });
      }
    },
    60_000,
  );
});
