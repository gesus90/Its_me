import { afterAll, describe, expect, test } from "bun:test";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { logger } from "./siteFixtures.test";
import {
  acquireLock,
  activate,
  buildCommand,
  buildSite,
  checkOutput,
  COMMIT_FILE,
  describeRelease,
  isComplete,
  isReleaseId,
  listReleases,
  LOCK_LINK,
  pointTo,
  publishModes,
  readPointer,
  RELEASE_FILE,
  releaseId,
  stageName,
} from "./siteRelease";

// Releases, build and switch in temporary hosting directories outside the working tree.
const ROOT = mkdtempSync(join(tmpdir(), "its-me-site-release-"));
afterAll(() => rmSync(ROOT, { recursive: true, force: true }));

const COMMIT = "a".repeat(40);
const OTHER = "b".repeat(40);
const ID = `${COMMIT}-${"1".repeat(16)}`;
const SECOND = `${COMMIT}-${"2".repeat(16)}`;

let counter = 0;
function site(): string {
  const dir = join(ROOT, `site-${(counter += 1)}`);
  mkdirSync(join(dir, "releases"), { recursive: true });
  return dir;
}

/** A finished release: page and the file that names its ID (the commit for releases from before the binding). */
function release(dir: string, id: string, marker: string = id): void {
  mkdirSync(join(dir, "releases", id), { recursive: true });
  writeFileSync(join(dir, "releases", id, "index.html"), "<!doctype html>");
  writeFileSync(join(dir, "releases", id, id.includes("-") ? RELEASE_FILE : COMMIT_FILE), `${marker}\n`);
}

describe("Release-IDs", () => {
  test("binden Commit und Datenrevision; ältere Releases tragen nur den Commit", () => {
    expect(releaseId(COMMIT, "1".repeat(64))).toBe(ID);
    expect(isReleaseId(ID)).toBe(true);
    expect(isReleaseId(COMMIT)).toBe(true);
    for (const id of ["", "../x", `${COMMIT}-123`, `${COMMIT.toUpperCase()}`, `${ID}-x`, `releases/${ID}`]) expect(isReleaseId(id)).toBe(false);
    expect(describeRelease(ID)).toBe("Code aaaaaaaaaaaa, Daten 1111111111111111");
    expect(describeRelease(COMMIT)).toBe("Code aaaaaaaaaaaa, ohne gebundenen Datenstand (älteres Release)");
    expect(stageName()).toMatch(/^\.stage-[0-9a-f]{12}$/);
  });
});

describe("Build-Befehl", () => {
  const SCRIPT = "bun build ./index.html --outdir=dist --minify && bun scripts/prerender.mjs";

  test("übernimmt den Befehl aus package.json mit anderem Ausgabeordner und Porträtordner", () => {
    expect(buildCommand(SCRIPT, "../ziel", "../kopie")).toBe("bun build ./index.html --outdir='../ziel' --minify && bun scripts/prerender.mjs '../ziel' '../kopie'");
    expect(buildCommand(SCRIPT, "a b", "it's")).toBe(`bun build ./index.html --outdir='a b' --minify && bun scripts/prerender.mjs 'a b' 'it'\\''s'`);
  });

  test("ein geänderter Befehl wird nicht geraten", () => {
    expect(buildCommand("bun build ./index.html --outdir=out && bun scripts/prerender.mjs", "x", "y")).toBeNull();
    expect(buildCommand("bun build ./index.html --outdir=dist", "x", "y")).toBeNull();
  });

  /** A working tree whose build script writes what it received, so the test sees paths and environment of the build. */
  function workingTree(script: string | null): string {
    const dir = join(ROOT, `baum-${(counter += 1)}`);
    mkdirSync(join(dir, "scripts"), { recursive: true });
    if (script !== null) writeFileSync(join(dir, "package.json"), JSON.stringify({ scripts: { build: script } }));
    writeFileSync(
      join(dir, "scripts", "build.mjs"),
      [
        'import { mkdirSync, writeFileSync } from "node:fs";',
        'const out = process.argv.find((arg) => arg.startsWith("--outdir=")).slice(9);',
        "mkdirSync(out, { recursive: true });",
        'writeFileSync(`${out}/index.html`, "<!doctype html>");',
        'if (process.argv.includes("--fehler")) { console.error("Fiktiver Fehler"); process.exit(3); }',
      ].join("\n"),
    );
    writeFileSync(
      join(dir, "scripts", "prerender.mjs"),
      [
        'import { writeFileSync } from "node:fs";',
        "const [out, assets] = process.argv.slice(2);",
        'writeFileSync(`${out}/umgebung.json`, JSON.stringify({ out, assets, cv: process.env.CV_FILE, timeline: process.env.TIMELINE_DIR, chat: process.env.CHAT_MODE, key: process.env.IMAGE_API_KEY ?? null }));',
        'console.log("Vorrendern: fiktiv");',
        'console.error("Hinweis: fiktiv");',
      ].join("\n"),
    );
    return dir;
  }

  const inputs = { cvFile: "/srv/kopie/cv.jsonl", timelineDir: "", assetsDir: join(ROOT, "kopie") };
  const env = { PATH: process.env.PATH, HOME: process.env.HOME, IMAGE_API_KEY: "GEHEIMER-SCHLUESSEL" };

  test("baut im Arbeitsbaum mit den Pfaden der Datenkopie und ohne weitere Umgebung", async () => {
    const tree = workingTree("bun scripts/build.mjs --outdir=dist && bun scripts/prerender.mjs");
    const out = join(ROOT, `ausgabe-${counter}`);
    const log = logger();
    expect(await buildSite(tree, out, inputs, env, log.log)).toEqual({ ok: true });
    const seen = JSON.parse(readFileSync(join(out, "umgebung.json"), "utf8")) as Record<string, string | null>;
    expect(seen).toEqual({ out: `../ausgabe-${counter}`, assets: "../kopie", cv: "/srv/kopie/cv.jsonl", timeline: "", chat: "api", key: null });
    expect(log.lines).toEqual(["  Vorrendern: fiktiv", "  Hinweis: fiktiv"]);
  });

  test("meldet einen fehlgeschlagenen Build mit seinem Exit-Code", async () => {
    const tree = workingTree("bun scripts/build.mjs --outdir=dist --fehler && bun scripts/prerender.mjs");
    const log = logger();
    expect(await buildSite(tree, join(ROOT, `ausgabe-${counter}`), inputs, { PATH: process.env.PATH }, log.log)).toEqual({ ok: false, message: "Der Build ist fehlgeschlagen (Exit-Code 3)." });
    expect(log.lines).toEqual(["  Fiktiver Fehler"]);
  });

  test("ohne package.json oder mit unerwartetem Befehl baut es nicht", async () => {
    for (const tree of [workingTree(null), workingTree("bun build ./index.html --outdir=out"), workingTree("")]) {
      expect(await buildSite(tree, join(ROOT, "nie"), inputs, {}, logger().log)).toEqual({ ok: false, message: "Der Build-Befehl in package.json fehlt oder hat nicht die erwartete Form." });
    }
    const numeric = join(ROOT, `baum-${(counter += 1)}`);
    mkdirSync(numeric);
    writeFileSync(join(numeric, "package.json"), JSON.stringify({ scripts: { build: 1 } }));
    expect(await buildSite(numeric, join(ROOT, "nie"), inputs, {}, logger().log)).toMatchObject({ ok: false });
    expect(existsSync(join(ROOT, "nie"))).toBe(false);
  });
});

describe("Prüfung des Builds", () => {
  function output(files: Record<string, string>): string {
    const dir = join(ROOT, `build-${(counter += 1)}`);
    mkdirSync(dir, { recursive: true });
    for (const [name, content] of Object.entries(files)) writeFileSync(join(dir, name), content);
    return dir;
  }
  const PAGE = { "index.html": "<!doctype html>", "index-abc123.js": "", "index-abc123.css": "", "Outfit-x1.woff2": "", "portrait-0123abcd.webp": "", "journey-89abcdef.png": "" };

  test("lässt nur Seite, Bundles, Schriften und gehashte Kopien freigegebener Bilder zu", async () => {
    expect(await checkOutput(output(PAGE))).toEqual({ ok: true });
  });

  test("Lebenslaufdatei, Manifest, Referenzfoto, Ordner oder eine weitere Seite stoppen die Veröffentlichung", async () => {
    const dir = output({ ...PAGE, "cv.jsonl": "{}", "manifest.json": "{}", "referenz.jpg": "", "zweite.html": "" });
    mkdirSync(join(dir, "variants"));
    expect(await checkOutput(dir)).toEqual({ ok: false, message: "Der Build enthält 5 nicht zulässige Dateien (.html, .jpg, .json, .jsonl, Ordner) und wird nicht veröffentlicht." });
    expect(await checkOutput(output({ ...PAGE, LIESMICH: "" }))).toEqual({ ok: false, message: "Der Build enthält 1 nicht zulässige Datei (ohne Endung) und wird nicht veröffentlicht." });
  });

  test("ohne oder mit leerer Startseite wird nichts veröffentlicht", async () => {
    const message = { ok: false, message: "Der Build enthält keine Startseite und wird nicht veröffentlicht." };
    expect(await checkOutput(output({ "index-abc123.js": "" }))).toEqual(message);
    expect(await checkOutput(output({ "index.html": "" }))).toEqual(message);
    expect(await checkOutput(join(ROOT, "gibt-es-nicht"))).toEqual(message);
  });

  test("ein Release ist unabhängig von der umask für den Webserver lesbar", async () => {
    const dir = output({ "index.html": "x", "index-abc123.js": "y" });
    chmodSync(dir, 0o700);
    chmodSync(join(dir, "index.html"), 0o600);
    await publishModes(dir);
    expect(statSync(dir).mode & 0o777).toBe(0o755);
    expect(statSync(join(dir, "index.html")).mode & 0o777).toBe(0o644);
    expect(statSync(join(dir, "index-abc123.js")).mode & 0o777).toBe(0o644);
  });
});

describe("Releases und Umschalten", () => {
  test("vollständig ist ein Release nur mit Seite und der Datei, die genau seine ID nennt", async () => {
    const dir = site();
    release(dir, ID);
    release(dir, COMMIT);
    release(dir, SECOND, ID);
    release(dir, OTHER);
    rmSync(join(dir, "releases", OTHER, "index.html"));
    expect(await isComplete(dir, ID)).toBe(true);
    expect(await isComplete(dir, COMMIT)).toBe(true);
    expect(await isComplete(dir, SECOND)).toBe(false);
    expect(await isComplete(dir, OTHER)).toBe(false);
    expect(await isComplete(dir, `${OTHER}-${"3".repeat(16)}`)).toBe(false);
  });

  test("current und previous werden gelesen und als Verknüpfung in einem Schritt ersetzt", async () => {
    const dir = site();
    release(dir, ID);
    release(dir, SECOND);
    expect(await readPointer(dir, "current")).toEqual({ ok: true, id: null });
    await activate(dir, ID, null);
    expect(readlinkSync(join(dir, "current"))).toBe(`releases/${ID}`);
    expect(existsSync(join(dir, "previous"))).toBe(false);
    await activate(dir, SECOND, ID);
    expect(await readPointer(dir, "current")).toEqual({ ok: true, id: SECOND });
    expect(await readPointer(dir, "previous")).toEqual({ ok: true, id: ID });
    await activate(dir, SECOND, SECOND);
    expect(await readPointer(dir, "previous")).toEqual({ ok: true, id: ID });
    await pointTo(dir, "previous", SECOND);
    expect(await readPointer(dir, "previous")).toEqual({ ok: true, id: SECOND });
  });

  test("ein current, das kein Link ist oder auf kein Release zeigt, wird nicht angefasst", async () => {
    const dir = site();
    mkdirSync(join(dir, "current"));
    expect(await readPointer(dir, "current")).toEqual({ ok: false, message: "current im Hosting-Verzeichnis ist keine symbolische Verknüpfung. Nichts wurde umgeschaltet." });
    for (const target of ["/srv/anderswo", `releases/${ID}`, "releases/../.."]) {
      rmSync(join(dir, "previous"), { force: true });
      symlinkSync(target, join(dir, "previous"));
      expect(await readPointer(dir, "previous")).toEqual({ ok: false, message: "previous im Hosting-Verzeichnis zeigt auf kein Release. Nichts wurde umgeschaltet." });
    }
  });

  test("die Liste nennt Releases mit dem neuesten zuerst und übergeht Zwischenstände", async () => {
    const dir = site();
    release(dir, ID);
    release(dir, SECOND);
    release(dir, COMMIT);
    mkdirSync(join(dir, "releases", ".stage-0123456789ab"));
    mkdirSync(join(dir, "releases", "fremd"));
    writeFileSync(join(dir, "releases", OTHER), "keine Release-Datei");
    rmSync(join(dir, "releases", SECOND, RELEASE_FILE));
    utimesSync(join(dir, "releases", COMMIT), new Date("2026-01-01"), new Date("2026-01-01"));
    utimesSync(join(dir, "releases", ID), new Date("2026-03-01"), new Date("2026-03-01"));
    utimesSync(join(dir, "releases", SECOND), new Date("2026-03-01"), new Date("2026-03-01"));
    const entries = await listReleases(dir);
    expect(entries.map(({ id, complete }) => ({ id, complete }))).toEqual([
      { id: ID, complete: true },
      { id: SECOND, complete: false },
      { id: COMMIT, complete: true },
    ]);
  });
});

describe("Sperre des Hosting-Verzeichnisses", () => {
  test("nur ein Lauf hält die Sperre; danach ist sie wieder frei", async () => {
    const dir = site();
    const first = await acquireLock(dir);
    expect(first.ok).toBe(true);
    expect(readlinkSync(join(dir, LOCK_LINK))).toBe(String(process.pid));
    expect(await acquireLock(dir)).toEqual({ ok: false, message: "Ein anderer Lauf des Release-Werkzeugs ändert gerade das Hosting-Verzeichnis. Nichts wurde umgeschaltet." });
    if (first.ok) await first.release();
    expect(existsSync(join(dir, LOCK_LINK))).toBe(false);
    const again = await acquireLock(dir);
    expect(again.ok).toBe(true);
    if (again.ok) {
      await again.release();
      await again.release();
    }
  });

  test("eine Sperre eines beendeten oder unbekannten Prozesses wird ersetzt, die eines fremden laufenden nicht", async () => {
    const dir = site();
    for (const holder of ["2147483646", "kaputt"]) {
      symlinkSync(holder, join(dir, LOCK_LINK));
      const lock = await acquireLock(dir, 4242);
      expect(lock.ok).toBe(true);
      expect(readlinkSync(join(dir, LOCK_LINK))).toBe("4242");
      if (lock.ok) await lock.release();
    }
    // Process 1 always runs; for another account kill(1, 0) answers EPERM, which also counts as running.
    symlinkSync("1", join(dir, LOCK_LINK));
    expect(await acquireLock(dir)).toMatchObject({ ok: false });
  });

  test("eine Datei an der Stelle der Sperre und ein fehlendes Verzeichnis werden gemeldet", async () => {
    const dir = site();
    writeFileSync(join(dir, LOCK_LINK), "");
    expect(await acquireLock(dir)).toMatchObject({ ok: false, message: "Ein anderer Lauf des Release-Werkzeugs ändert gerade das Hosting-Verzeichnis. Nichts wurde umgeschaltet." });
    expect(await acquireLock(join(ROOT, "fehlt"))).toEqual({ ok: false, message: "Das Hosting-Verzeichnis ist nicht beschreibbar (ENOENT). Nichts wurde umgeschaltet." });
  });
});
