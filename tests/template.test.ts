import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { DEMO_ANSWERS } from "../src/demoData";
import { WORK_SAMPLES } from "../src/experience";
import { LANGUAGES } from "../src/language";
import { documentText, EXAMPLE_START_NAME } from "../src/startName";

// The repository is a cloneable template. These tests keep the template name consistent in every visible place and
// prevent personal repository addresses or paths of a specific machine from entering the template.
const ROOT = resolve(import.meta.dir, "..");
const SITE_NAME = "Its me!";
const BINARY = /\.(woff2?|png|jpe?g|gif|ico|webp)$/;

/** All files Git tracks, including new files that are staged. */
function trackedFiles() {
  const result = Bun.spawnSync({ cmd: ["git", "ls-files", "-z", "--cached"], cwd: ROOT, stdout: "pipe", stderr: "pipe" });
  if (result.exitCode !== 0) throw new Error(`git ls-files: ${result.stderr.toString()}`);
  return result.stdout
    .toString()
    .split("\0")
    .filter((path) => path !== "");
}

/** All tracked text files except this test file, which itself contains the patterns being searched for. */
function trackedTextFiles() {
  return trackedFiles().filter((path) => path !== "tests/template.test.ts" && !BINARY.test(path) && existsSync(join(ROOT, path)));
}

/** Every image of a Markdown text in order, Markdown images and HTML `<img>` tags, with alternative text and address. */
function markdownImages(markdown: string) {
  return Array.from(markdown.matchAll(/!\[([^\]]*)\]\(([^)\s]*)\)|<img\b([^>]*)>/g), (match) => {
    const tag = match[3];
    if (tag === undefined) return { alt: match[1], src: match[2] };
    const attribute = (name: string) => new RegExp(`\\b${name}="([^"]*)"`).exec(tag)?.[1] ?? "";
    return { alt: attribute("alt"), src: attribute("src") };
  });
}

/** Relative addresses of all links and images of a Markdown text, without their fragment. */
function relativeTargets(markdown: string) {
  const targets = [
    ...Array.from(markdown.matchAll(/\]\(([^)\s]+)\)/g), (match) => match[1]),
    ...Array.from(markdown.matchAll(/\b(?:src|href)="([^"]+)"/g), (match) => match[1]),
  ];
  return targets.filter((target) => !/^[a-z][a-z\d+.-]*:/i.test(target) && !target.startsWith("#")).map((target) => target.split("#")[0]);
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

  test("die Konfiguration beschreibt die Einrichtung eines eigenen Klons", () => {
    // The README stays short; the steps for your own clone live in docs/Configuration.md, which the README links.
    const docs = readFileSync(join(ROOT, "docs/Configuration.md"), "utf8");
    const section = /^## \d+\. Setting up your own clone\n([\s\S]*?)(?=^## |(?![\s\S]))/m.exec(docs)?.[1] ?? "";
    expect(section).toContain("git clone <repository-url> its-me");
    expect(section).toContain("`<owner>/its-me`");
    expect(section).toContain("bun ci\n   bun run dev\n");
    expect(section).toContain("`server/examples/cv.example.jsonl`");
  });
});

describe("README", () => {
  // The README is a short English entry page: the banner, the technology badges, one sentence, the quick start with the
  // Bun version and the local address, and links to the documentation, which holds every detail.
  const readme = readFileSync(join(ROOT, "README.md"), "utf8");
  const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as { packageManager: string; scripts: Record<string, string> };
  // The badges are local SVG files, so the README loads nothing from a badge service. They name the technology without
  // a version, so a version update never leaves an outdated badge behind; the quick start names the Bun version, which
  // is compared with package.json below. Their text keeps its natural width: no textLength stretches or squeezes it.
  const BADGES: Record<string, string> = { bun: "Bun", react: "React", typescript: "TypeScript", qdrant: "Qdrant" };

  test("die README beginnt mit dem Banner aus docs/ und einem beschreibenden Alternativtext", () => {
    const [banner] = markdownImages(readme);
    expect(readme).toStartWith(`![${banner.alt}](${banner.src})\n`);
    expect(banner.src).toBe("./docs/banner.png");
    expect(banner.alt).toStartWith(`${SITE_NAME} – `);
    expect(banner.alt.split(/\s+/).length).toBeGreaterThanOrEqual(8);
    expect(readFileSync(join(ROOT, "docs/banner.png")).subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  });

  test("die README zeigt unter dem Banner genau die lokalen Badges für Bun, React, TypeScript und Qdrant", () => {
    expect(markdownImages(readme).slice(1)).toEqual(Object.entries(BADGES).map(([name, label]) => ({ alt: label, src: `./docs/badges/${name}.svg` })));
    expect(readme).not.toMatch(/dark[- ]?mode[^\n]*\.svg|shields\.io|badgen/i);
  });

  test("jedes Badge ist ein abgerundetes SVG ohne externe Verweise, nennt nur die Technik ohne Version und streckt keine Schrift", () => {
    for (const [name, label] of Object.entries(BADGES)) {
      const svg = readFileSync(join(ROOT, "docs/badges", `${name}.svg`), "utf8");
      const names = { label: /aria-label="([^"]*)"/.exec(svg)?.[1], title: /<title>([^<]*)<\/title>/.exec(svg)?.[1], text: />([^<]*)<\/text>/.exec(svg)?.[1] };
      expect({ name, ...names }).toEqual({ name, label, title: label, text: label });
      const rect = /<rect [^>]*height="([\d.]+)"[^>]*rx="([\d.]+)"/.exec(svg);
      expect({ name, rounded: rect !== null && Number(rect[2]) * 2 >= Number(rect[1]) }).toEqual({ name, rounded: true });
      expect({ name, external: /href|url\(|@import|<script/i.test(svg) }).toEqual({ name, external: false });
      expect({ name, stretched: /textLength|lengthAdjust/i.test(svg) }).toEqual({ name, stretched: false });
    }
  });

  test("die README nennt die Bun-Version, die zwei Befehle und die Adresse des Entwicklungsservers aus package.json", () => {
    expect(/^Requires \[Bun\]\(https:\/\/[^)\s]+\) (\S+)\.$/m.exec(readme)?.[1]).toBe(pkg.packageManager.replace("bun@", ""));
    expect(Array.from(readme.matchAll(/^```sh\n([\s\S]*?)^```$/gm), (match) => match[1])).toEqual(["bun ci\nbun run dev\n"]);
    const port = /--port=(\d+)/.exec(pkg.scripts.dev)?.[1];
    const host = /--host=(\S+)/.exec(pkg.scripts.dev)?.[1];
    expect({ port: port !== undefined, host: host !== undefined }).toEqual({ port: true, host: true });
    expect(readme).toContain(`Open http://${host}:${port}. The demo uses fictional data.`);
  });

  test("die README verlinkt die Dokumentation, und jeder relative Verweis zeigt auf eine eingecheckte Datei im Repository", () => {
    const links = Array.from(readme.matchAll(/(?<!!)\[[^\]]+\]\(([^)\s]+)\)/g), (match) => match[1]);
    for (const doc of ["./docs/CVData.md", "./docs/Configuration.md", "./docs/Tests.md"]) expect(links).toContain(doc);
    // A file that exists only locally would appear as a broken link or image on GitHub.
    const tracked = new Set(trackedFiles());
    const targets = relativeTargets(readme).map((target) => relative(ROOT, resolve(ROOT, target)));
    // Markdown images, HTML images and Markdown links are all found.
    for (const target of ["docs/banner.png", "docs/badges/qdrant.svg", "docs/Tests.md"]) expect(targets).toContain(target);
    expect(targets.filter((target) => target.startsWith("..") || !tracked.has(target) || !existsSync(join(ROOT, target)))).toEqual([]);
  });

  test("die README ist kurz und englisch und hält persönliche Daten und Zugangsdaten aus Git", () => {
    expect(Array.from(readme.matchAll(/^#+ .*$/gm), (match) => match[0])).toEqual(["## Quick start", "## Make it yours"]);
    // One sentence describes the project, directly below the badges.
    expect(readme.split("</p>\n\n")[1]?.split("\n")[0]).toMatch(/^A [^.!?]+\.$/);
    expect(readme).toContain("Keep personal data and credentials outside Git.");
    expect(readme).not.toMatch(/[äöüÄÖÜß„“]/);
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
