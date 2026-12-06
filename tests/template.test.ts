import { afterAll, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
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
  const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as {
    packageManager: string;
    scripts: Record<string, string>;
    dependencies: Record<string, string>;
    devDependencies: Record<string, string>;
  };
  // The badges are Shields.io `flat` badges stored as SVG files in docs/badges/, so viewing the README loads nothing
  // from a badge service. Each shows the technology with its brand-coloured logo on the left and the version on the
  // right. The versions are read here, independently of scripts/badges.mjs, from the files that pin them, so a version
  // update without regenerated badges and alternative texts fails this test.
  const versions: Record<string, string | undefined> = {
    bun: /^bun@(.+)$/.exec(pkg.packageManager)?.[1],
    react: pkg.dependencies.react ?? pkg.devDependencies.react,
    typescript: pkg.dependencies.typescript ?? pkg.devDependencies.typescript,
    qdrant: /^\s*image: qdrant\/qdrant:v(\S+)$/m.exec(readFileSync(join(ROOT, "compose.yaml"), "utf8"))?.[1],
  };
  const BADGES = [
    { name: "bun", label: "Bun", role: "runtime and package manager", logoColor: "fbf0df" },
    { name: "react", label: "React", role: "UI library", logoColor: "61dafb" },
    { name: "typescript", label: "TypeScript", role: "programming language", logoColor: "3178c6" },
    { name: "qdrant", label: "Qdrant", role: "vector database", logoColor: "dc244c" },
  ];

  test("die README beginnt mit dem Banner aus docs/ und einem beschreibenden Alternativtext", () => {
    const [banner] = markdownImages(readme);
    expect(readme).toStartWith(`![${banner.alt}](${banner.src})\n`);
    expect(banner.src).toBe("./docs/banner.png");
    expect(banner.alt).toStartWith(`${SITE_NAME} – `);
    expect(banner.alt.split(/\s+/).length).toBeGreaterThanOrEqual(8);
    expect(readFileSync(join(ROOT, "docs/banner.png")).subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  });

  test("die README zeigt unter dem Banner genau die lokalen Badges für Bun, React, TypeScript und Qdrant mit Version im Alternativtext", () => {
    for (const { name } of BADGES) expect({ name, version: versions[name] }).toEqual({ name, version: expect.stringMatching(/^\d+\.\d+\.\d+$/) });
    expect(markdownImages(readme).slice(1)).toEqual(BADGES.map(({ name, label, role }) => ({ alt: `${label} ${versions[name]} ${role}`, src: `./docs/badges/${name}.svg` })));
    expect(readme).not.toMatch(/dark[- ]?mode[^\n]*\.svg|shields\.io|badgen/i);
  });

  test("jedes Badge ist ein abgerundetes Shields.io-Badge im Stil flat: Name links, Version aus package.json oder compose.yaml rechts", () => {
    for (const { name, label, logoColor } of BADGES) {
      const svg = readFileSync(join(ROOT, "docs/badges", `${name}.svg`), "utf8");
      const version = versions[name] ?? "fehlt";
      const shown = `${label}: ${version}`;
      expect({ name, label: /aria-label="([^"]*)"/.exec(svg)?.[1], title: /<title>([^<]*)<\/title>/.exec(svg)?.[1] }).toEqual({ name, label: shown, title: shown });
      // The visible texts are the ones without the shadow opacity; the name comes first, the version to its right.
      const texts = Array.from(svg.matchAll(/<text x="(\d+)" y="\d+" textLength="\d+">([^<]*)<\/text>/g), (match) => ({ x: Number(match[1]), text: match[2] }));
      expect({ name, texts: texts.map((text) => text.text) }).toEqual({ name, texts: [label, version] });
      // Left segment in #17181d, version segment in #2b2d34 directly after it, rounded by the clip path of the flat style.
      const segments = /<rect width="(\d+)" height="20" fill="#17181d"\/><rect x="(\d+)" width="(\d+)" height="20" fill="#2b2d34"\/>/.exec(svg);
      const left = Number(segments?.[1]);
      expect({ name, segments: segments !== null && segments[2] === segments[1] }).toEqual({ name, segments: true });
      expect({ name, versionRight: texts[1].x / 10 > left && texts[0].x / 10 < left }).toEqual({ name, versionRight: true });
      const clip = /<clipPath id="r"><rect width="(\d+)" height="20" rx="(\d+)"\/><\/clipPath>/.exec(svg);
      expect({ name, width: Number(clip?.[1]), rounded: Number(clip?.[2]) > 0 }).toEqual({ name, width: left + Number(segments?.[3]), rounded: true });
      expect(svg).toStartWith(`<svg xmlns="http://www.w3.org/2000/svg" width="${clip?.[1]}" height="20" role="img"`);
      // The only reference is the embedded logo, drawn in the brand colour; nothing leaves the file.
      const references = Array.from(svg.matchAll(/\bhref="([^"]*)"/g), (match) => match[1]);
      expect({ name, references: references.map((reference) => reference.split(",")[0]) }).toEqual({ name, references: ["data:image/svg+xml;base64"] });
      const logo = Buffer.from(references[0].split(",")[1], "base64").toString("utf8");
      expect({ name, brand: logo.includes(`fill="#${logoColor}"`), title: logo.includes(`<title>${label}</title>`) }).toEqual({ name, brand: true, title: true });
      for (const part of [svg, logo]) {
        expect({ name, external: /<script|@import|url\((?!#)|\bhref=(?!"data:)/i.test(part) || part.replaceAll('xmlns="http://www.w3.org/2000/svg"', "").includes("://") }).toEqual({ name, external: false });
      }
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

describe("Badges neu erzeugen (scripts/badges.mjs)", () => {
  // The script runs on a fictional project in a temporary directory and fetches from a simulated badge service on
  // 127.0.0.1, so the test reaches no external server and never touches docs/badges/ of the repository.
  const SCRIPT = join(ROOT, "scripts/badges.mjs");
  const TEMP = mkdtempSync(join(tmpdir(), "its-me-badges-"));
  afterAll(() => rmSync(TEMP, { recursive: true, force: true }));
  const OLD = "<svg>alt</svg>";
  const PACKAGE = { packageManager: "bun@9.8.7", dependencies: { react: "21.0.4" }, devDependencies: { typescript: "7.1.0" } };
  const COMPOSE = "services:\n  qdrant:\n    image: qdrant/qdrant:v2.3.4\n  backend:\n    image: oven/bun:9.8.7-slim\n  copy:\n    image: \"qdrant/qdrant:v2.3.4\"\n";
  const EXPECTED = [
    "/badge/Bun-9.8.7-2b2d34?style=flat&logo=bun&logoColor=fbf0df&labelColor=17181d",
    "/badge/React-21.0.4-2b2d34?style=flat&logo=react&logoColor=61dafb&labelColor=17181d",
    "/badge/TypeScript-7.1.0-2b2d34?style=flat&logo=typescript&logoColor=3178c6&labelColor=17181d",
    "/badge/Qdrant-2.3.4-2b2d34?style=flat&logo=qdrant&logoColor=dc244c&labelColor=17181d",
  ];
  let projects = 0;

  /** A fictional project with package.json, compose.yaml and an outdated badge set. */
  function project(files: { "package.json"?: string; "compose.yaml"?: string | null } = {}) {
    const dir = join(TEMP, `projekt-${(projects += 1)}`);
    mkdirSync(join(dir, "docs", "badges"), { recursive: true });
    writeFileSync(join(dir, "package.json"), files["package.json"] ?? JSON.stringify(PACKAGE));
    if (files["compose.yaml"] !== null) writeFileSync(join(dir, "compose.yaml"), files["compose.yaml"] ?? COMPOSE);
    for (const name of ["bun", "react", "typescript", "qdrant"]) writeFileSync(join(dir, "docs", "badges", `${name}.svg`), OLD);
    return dir;
  }

  /** A badge as the simulated service draws it, with the label, the version and the logo in the requested colour. */
  function fakeBadge(label: string, version: string, logoColor: string, extra = "") {
    const logo = Buffer.from(`<svg fill="#${logoColor}" role="img" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><title>${label}</title><path d="M0 0h24v24H0z"/></svg>`).toString("base64");
    return `<svg xmlns="http://www.w3.org/2000/svg" width="90" height="20" role="img" aria-label="${label}: ${version}"><title>${label}: ${version}</title><clipPath id="r"><rect width="90" height="20" rx="3"/></clipPath><g clip-path="url(#r)"><rect width="50" height="20" fill="#17181d"/></g><image x="5" y="3" width="14" height="14" href="data:image/svg+xml;base64,${logo}"/>${extra}<text>${label}</text><text>${version}</text></svg>`;
  }

  /** The simulated badge service; `change` replaces the answer for one label. */
  function serve(change: (label: string, version: string, logoColor: string) => Response | undefined = () => undefined) {
    const requests: string[] = [];
    const server = Bun.serve({
      hostname: "127.0.0.1",
      port: 0,
      fetch(request) {
        const url = new URL(request.url);
        requests.push(url.pathname + url.search);
        const [label, version] = decodeURIComponent(url.pathname.replace("/badge/", "")).split("-");
        const logoColor = url.searchParams.get("logoColor") ?? "";
        return change(label, version, logoColor) ?? new Response(fakeBadge(label, version, logoColor), { headers: { "content-type": "image/svg+xml;charset=utf-8" } });
      },
    });
    return { url: `http://127.0.0.1:${server.port}/`, requests, stop: () => server.stop(true) };
  }

  // Asynchronous, because the simulated service runs in this process and has to answer while the script runs.
  async function run(dir: string, url: string) {
    const child = Bun.spawn({ cmd: [process.execPath, SCRIPT, dir, url], cwd: ROOT, stdout: "pipe", stderr: "pipe" });
    const [stdout, stderr, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
    return { code, output: stdout + stderr };
  }

  const badgeFiles = (dir: string) => ["bun", "react", "typescript", "qdrant"].map((name) => readFileSync(join(dir, "docs", "badges", `${name}.svg`), "utf8"));

  test("liest Bun aus packageManager, React und TypeScript aus den Abhängigkeiten und Qdrant aus compose.yaml und schreibt vier flat-Badges", async () => {
    const server = serve();
    const dir = project();
    try {
      const result = await run(dir, server.url);
      expect(result.code).toBe(0);
      expect(server.requests).toEqual(EXPECTED);
      expect(badgeFiles(dir)).toEqual([
        fakeBadge("Bun", "9.8.7", "fbf0df"),
        fakeBadge("React", "21.0.4", "61dafb"),
        fakeBadge("TypeScript", "7.1.0", "3178c6"),
        fakeBadge("Qdrant", "2.3.4", "dc244c"),
      ]);
      expect(result.output).toContain("Badges: Bun 9.8.7 aus package.json (packageManager) nach docs/badges/bun.svg geschrieben.");
      expect(result.output).toContain("Badges: Qdrant 2.3.4 aus compose.yaml (qdrant/qdrant) nach docs/badges/qdrant.svg geschrieben.");
      expect(result.output).toContain("Badges: 4 Badges im Stil flat unter docs/badges/ geschrieben.");
      expect(readdirSync(join(dir, "docs", "badges")).sort()).toEqual(["bun.svg", "qdrant.svg", "react.svg", "typescript.svg"]);
    } finally {
      server.stop();
    }
  });

  test.each([
    ["eine Version mit Bereich", { "package.json": JSON.stringify({ ...PACKAGE, packageManager: "bun@^9.8" }) }, 'package.json (packageManager) nennt keine exakt festgelegte Version (gefunden: "^9.8").'],
    ["fehlendes TypeScript", { "package.json": JSON.stringify({ ...PACKAGE, devDependencies: {} }) }, "package.json (typescript) nennt keine exakt festgelegte Version (gefunden: null)."],
    ["kein Qdrant-Image", { "compose.yaml": "services:\n  backend:\n    image: oven/bun:9.8.7-slim\n" }, "compose.yaml (qdrant/qdrant) nennt keine exakt festgelegte Version (gefunden: null)."],
    ["zwei Qdrant-Versionen", { "compose.yaml": `${COMPOSE}  other:\n    image: qdrant/qdrant:v2.4.0\n` }, "compose.yaml nennt mehrere Qdrant-Versionen (2.3.4, 2.4.0)."],
    ["fehlende compose.yaml", { "compose.yaml": null }, "compose.yaml fehlt unter "],
    ["ungültiges package.json", { "package.json": "{" }, "package.json ist kein gültiges JSON."],
  ])("%s stoppt vor jeder Anfrage und lässt die Badges unverändert", async (_case, files, message) => {
    const server = serve();
    const dir = project(files);
    try {
      const result = await run(dir, server.url);
      expect(result.code).toBe(1);
      expect(result.output).toContain(`Badges: ${message}`);
      expect(result.output).toContain("Nichts wurde geschrieben.");
      expect(server.requests).toEqual([]);
      expect(badgeFiles(dir)).toEqual([OLD, OLD, OLD, OLD]);
    } finally {
      server.stop();
    }
  });

  const svg = (body: string) => new Response(body, { headers: { "content-type": "image/svg+xml" } });
  test.each([
    ["einen Serverfehler", () => new Response("fehlt", { status: 500 }), "Qdrant konnte nicht geladen werden (HTTP 500)."],
    ["kein SVG", () => new Response("<html></html>", { headers: { "content-type": "text/html" } }), "Qdrant ist kein SVG (text/html)."],
    ["eine andere Version", (label: string, _version: string, color: string) => svg(fakeBadge(label, "0.0.1", color)), "Qdrant nennt nicht „Qdrant: 2.3.4“."],
    ["einen externen Verweis", (label: string, version: string, color: string) => svg(fakeBadge(label, version, color, '<image href="https://example.org/logo.svg"/>')), "Qdrant enthält einen externen Verweis oder kein eingebettetes Logo."],
    ["ein Logo ohne Markenfarbe", (label: string, version: string) => svg(fakeBadge(label, version, "ffffff")), "Qdrant zeigt das Logo nicht in der Markenfarbe #dc244c."],
  ])("ein Badge-Dienst, der für Qdrant %s liefert, lässt alle vier Badges unverändert", async (_case, answer, message) => {
    const server = serve((label, version, color) => (label === "Qdrant" ? answer(label, version, color) : undefined));
    const dir = project();
    try {
      const result = await run(dir, server.url);
      expect(result.code).toBe(1);
      expect(result.output).toContain(`Badges: ${message} Nichts wurde geschrieben.`);
      expect(server.requests).toEqual(EXPECTED);
      expect(badgeFiles(dir)).toEqual([OLD, OLD, OLD, OLD]);
      expect(readdirSync(join(dir, "docs", "badges")).filter((file) => file.endsWith(".part"))).toEqual([]);
    } finally {
      server.stop();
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
