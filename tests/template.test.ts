import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { DEMO_ANSWERS } from "../src/demoData";
import { WORK_SAMPLES } from "../src/experience";
import { LANGUAGES } from "../src/language";
import { documentText, EXAMPLE_START_NAME } from "../src/startName";

// The repository is a cloneable template. These tests keep the template name consistent in every visible place and
// prevent personal repository addresses or paths of a specific machine from entering the template.
const ROOT = resolve(import.meta.dir, "..");
const SITE_NAME = "Its me!";
const BINARY = /\.(woff2?|png|jpe?g|gif|ico|webp)$/;

/** All tracked text files except this test file, which itself contains the patterns being searched for. */
function trackedTextFiles() {
  const result = Bun.spawnSync({ cmd: ["git", "ls-files", "-z", "--cached"], cwd: ROOT, stdout: "pipe", stderr: "pipe" });
  if (result.exitCode !== 0) throw new Error(`git ls-files: ${result.stderr.toString()}`);
  return result.stdout
    .toString()
    .split("\0")
    .filter((path) => path !== "" && path !== "tests/template.test.ts" && !BINARY.test(path) && existsSync(join(ROOT, path)));
}

describe("Name der Vorlage", () => {
  test("Paketname, Dokumenttitel, Demo-Quelle, Antwort zu Projekten und erste Arbeitsprobe verwenden „Its me!“", () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as { name: string };
    expect(pkg.name).toBe("its-me");
    expect(readFileSync(join(ROOT, "bun.lock"), "utf8")).toContain('"name": "its-me"');

    const title = /<title>([^<]*)<\/title>/.exec(readFileSync(join(ROOT, "index.html"), "utf8"))?.[1] ?? "";
    expect(title).toStartWith(`${SITE_NAME} – `);

    for (const language of LANGUAGES) {
      for (const name of [EXAMPLE_START_NAME, { kind: "approved", displayName: "Anna Muster" } as const, { kind: "neutral" } as const]) {
        expect(documentText(language, name).title).toStartWith(`${SITE_NAME} – `);
      }
      const siteSources = DEMO_ANSWERS[language].flatMap((answer) => answer.sources).filter((source) => source.id === "its-me");
      expect(siteSources.length).toBeGreaterThan(0);
      for (const source of siteSources) expect(source.title).toBe(SITE_NAME);
      // In the answer about projects, the site itself is the first source, a project approved only for the chat.
      expect(DEMO_ANSWERS[language].find((answer) => answer.id === "projekte")?.sources[0].title).toBe(SITE_NAME);
      expect(WORK_SAMPLES[language][0].id).toBe("its-me");
      expect(WORK_SAMPLES[language][0].title).toBe(SITE_NAME);
    }
  });

  test("die README beschreibt die Einrichtung eines eigenen Klons", () => {
    const readme = readFileSync(join(ROOT, "README.md"), "utf8");
    expect(readme).toStartWith("# Its me\n");
    expect(readme).toContain("## Set up your own clone");
    expect(readme).toContain("git clone <repository-url> its-me");
    expect(readme).toContain("`<owner>/its-me`");
  });
});

describe("Badges der README", () => {
  // The badges are local SVG files, so the README loads nothing from a badge service. Their versions are taken from the
  // configuration that actually runs; a version update without the matching badge fails here. Qdrant runs as an internal
  // service, and the chat API answers from it (RAG), so its badge says so.
  const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as {
    packageManager: string;
    dependencies: Record<string, string>;
    devDependencies: Record<string, string>;
  };
  const qdrantImage = /image:\s*qdrant\/qdrant:v(\d+\.\d+\.\d+)/.exec(readFileSync(join(ROOT, "compose.yaml"), "utf8"))?.[1];
  const expected: Record<string, string> = {
    bun: `Bun ${pkg.packageManager.replace("bun@", "")}`,
    react: `React ${pkg.dependencies.react}`,
    typescript: `TypeScript ${pkg.devDependencies.typescript}`,
    qdrant: `Qdrant ${qdrantImage} · RAG chat`,
  };

  test("die README zeigt genau die lokalen Badges für Bun, React, TypeScript und Qdrant", () => {
    const readme = readFileSync(join(ROOT, "README.md"), "utf8");
    const badges = Array.from(readme.matchAll(/!\[([^\]]*)\]\(([^)]*)\)/g), ([, alt, src]) => ({ alt, src }));
    expect(qdrantImage).toBeDefined();
    expect(badges).toEqual(Object.entries(expected).map(([name, label]) => ({ alt: label, src: `./docs/badges/${name}.svg` })));
    expect(readme).not.toMatch(/dark[- ]?mode[^\n]*\.svg|shields\.io|badgen/i);
  });

  test("jedes Badge ist ein abgerundetes SVG ohne externe Verweise und nennt die konfigurierte Version", () => {
    for (const [name, label] of Object.entries(expected)) {
      const svg = readFileSync(join(ROOT, "docs/badges", `${name}.svg`), "utf8");
      expect({ name, label: /aria-label="([^"]*)"/.exec(svg)?.[1] }).toEqual({ name, label });
      expect({ name, text: />([^<]*)<\/text>/.exec(svg)?.[1] }).toEqual({ name, text: label });
      const rect = /<rect [^>]*height="([\d.]+)"[^>]*rx="([\d.]+)"/.exec(svg);
      expect({ name, rounded: rect !== null && Number(rect[2]) * 2 >= Number(rect[1]) }).toEqual({ name, rounded: true });
      expect({ name, external: /href|url\(|@import|<script/i.test(svg) }).toEqual({ name, external: false });
    }
  });
});

describe("Neutrale Vorlage", () => {
  test("eingecheckte Dateien enthalten weder den früheren Projektnamen noch persönliche Repository-Adressen oder Rechnerpfade", () => {
    const files = trackedTextFiles();
    expect(files).toContain("README.md");
    expect(files).toContain("src/demoData.ts");

    const rules: [string, RegExp][] = [
      ["früherer Projektname", /home-?page/i],
      // The default data directory of the RAG import (~/.local/share/its-me/data) is an application path, not a repository address.
      ["Repository-Adresse mit festem Besitzer statt <owner>", /(?<!<owner>|\.local\/share)\/its[-_]me\b/i],
      ["Pfad eines bestimmten Rechners", /(?:^|[\s"'`(=])\/(?:home|Users)\/[\w.-]+/m],
      ["Windows-Benutzerpfad", /\b[A-Za-z]:\\Users\\/],
    ];
    const findings = files.flatMap((path) => {
      const text = readFileSync(join(ROOT, path), "utf8");
      return rules.filter(([, pattern]) => pattern.test(text)).map(([rule]) => `${path}: ${rule}`);
    });

    expect(findings).toEqual([]);
  });
});
