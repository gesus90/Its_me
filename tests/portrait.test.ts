import { afterAll, afterEach, beforeEach, describe, expect, test } from "bun:test";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { checkPortrait, PORTRAIT_ATTRIBUTE, PORTRAIT_FILES, PORTRAIT_MIN_SIZE, portraitAddress, readPortrait } from "../src/portrait";
import { registerDom, unregisterDom } from "./dom";

const ROOT = resolve(import.meta.dir, "..");
const TEMP = mkdtempSync(join(tmpdir(), "its-me-portrait-"));
afterAll(() => rmSync(TEMP, { recursive: true, force: true }));

// Requirements for the portrait file, its address in the build and reading it back from the prerendered HTML. The image
// itself is never decoded: the checks read only the header, so a few header bytes stand in for a whole file here.

/** Chunk of a PNG file; the checks do not verify the CRC, so it stays zero. */
function pngChunk(type: string, data: number[] = []): number[] {
  const length = [24, 16, 8, 0].map((shift) => (data.length >>> shift) & 0xff);
  return [...length, ...Array.from(type, (char) => char.charCodeAt(0)), ...data, 0, 0, 0, 0];
}

function uint32(value: number): number[] {
  return [24, 16, 8, 0].map((shift) => (value >>> shift) & 0xff);
}

/** PNG header with size and colour type (6 RGBA, 4 grey with alpha, 2 RGB), followed by further chunks. */
function png(width: number, height: number, colorType = 6, after: number[][] = [pngChunk("IDAT", [0])]): Uint8Array {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  return new Uint8Array([...signature, ...pngChunk("IHDR", [...uint32(width), ...uint32(height), 8, colorType, 0, 0, 0]), ...after.flat()]);
}

function riff(chunk: string, payload: number[]): Uint8Array {
  const bytes = [...Array.from("RIFF", (char) => char.charCodeAt(0)), 0, 0, 0, 0, ...Array.from("WEBP", (char) => char.charCodeAt(0)), ...Array.from(chunk, (char) => char.charCodeAt(0)), 0, 0, 0, 0, ...payload];
  while (bytes.length < 30) bytes.push(0);
  return new Uint8Array(bytes);
}

/** Extended WebP header (`VP8X`): flags with the alpha bit, then width and height minus one in 24 bits each. */
function webpExtended(width: number, height: number, alpha: boolean): Uint8Array {
  const size = (value: number) => [(value - 1) & 0xff, ((value - 1) >> 8) & 0xff, ((value - 1) >> 16) & 0xff];
  return riff("VP8X", [alpha ? 0x10 : 0, 0, 0, 0, ...size(width), ...size(height)]);
}

/** Lossless WebP header (`VP8L`): signature 0x2f, then width and height minus one in 14 bits each and the alpha bit. */
function webpLossless(width: number, height: number, alpha: boolean, signature = 0x2f): Uint8Array {
  const bits = ((width - 1) | ((height - 1) << 14) | ((alpha ? 1 : 0) << 28)) >>> 0;
  return riff("VP8L", [signature, bits & 0xff, (bits >>> 8) & 0xff, (bits >>> 16) & 0xff, (bits >>> 24) & 0xff]);
}

describe("Anforderungen an die Bilddatei", () => {
  test("der Build sucht zuerst portrait.webp, dann portrait.png, mindestens 1800 × 1200 px", () => {
    expect(PORTRAIT_FILES).toEqual([
      { name: "portrait.webp", type: "webp" },
      { name: "portrait.png", type: "png" },
    ]);
    expect(PORTRAIT_MIN_SIZE).toEqual({ width: 1800, height: 1200 });
  });

  test("ein freigestelltes PNG im Format 3:2 mit mindestens 1800 × 1200 px wird übernommen", () => {
    expect(checkPortrait(png(1800, 1200), "png")).toEqual({ ok: true, width: 1800, height: 1200 });
    expect(checkPortrait(png(2400, 1600, 4), "png")).toEqual({ ok: true, width: 2400, height: 1600 });
    // An RGB image with a transparent colour (tRNS before the image data) also has a transparent background.
    expect(checkPortrait(png(3000, 2000, 2, [pngChunk("tRNS", [0, 0, 0, 0, 0, 0]), pngChunk("IDAT", [0])]), "png")).toEqual({ ok: true, width: 3000, height: 2000 });
    // Up to 1 % away from 3:2 the image still counts as 3:2; the page shows it without distortion either way.
    expect(checkPortrait(png(1818, 1200), "png").ok).toBe(true);
  });

  test("ein PNG ohne Transparenz, mit anderem Format oder zu klein wird mit Begründung abgelehnt", () => {
    const opaque = { ok: false, message: "Das Bild braucht einen transparenten Hintergrund (Alphakanal)." } as const;
    expect(checkPortrait(png(1800, 1200, 2), "png")).toEqual(opaque);
    // tRNS counts only before the image data; the search also ends at IEND and at the end of the file.
    expect(checkPortrait(png(1800, 1200, 2, [pngChunk("IDAT", [0]), pngChunk("tRNS", [0, 0])]), "png")).toEqual(opaque);
    expect(checkPortrait(png(1800, 1200, 2, [pngChunk("IEND"), pngChunk("tRNS", [0, 0])]), "png")).toEqual(opaque);
    expect(checkPortrait(png(1800, 1200, 2, []), "png")).toEqual(opaque);
    expect(checkPortrait(png(1600, 1600), "png")).toEqual({ ok: false, message: "Das Bild muss im Format 3:2 sein, es hat 1600 × 1600 px." });
    expect(checkPortrait(png(1830, 1200), "png")).toEqual({ ok: false, message: "Das Bild muss im Format 3:2 sein, es hat 1830 × 1200 px." });
    expect(checkPortrait(png(1536, 1024), "png")).toEqual({ ok: false, message: "Das Bild muss mindestens 1800 × 1200 px groß sein, es hat 1536 × 1024 px." });
    expect(checkPortrait(png(0, 0), "png")).toEqual({ ok: false, message: "Das Bild muss mindestens 1800 × 1200 px groß sein, es hat 0 × 0 px." });
  });

  test("eine Datei ohne PNG-Kopf wird nicht als PNG übernommen", () => {
    const invalid = { ok: false, message: "Die Datei ist keine gültige PNG-Datei." } as const;
    expect(checkPortrait(new Uint8Array(), "png")).toEqual(invalid);
    expect(checkPortrait(png(1800, 1200).subarray(0, 32), "png")).toEqual(invalid);
    const wrongSignature = png(1800, 1200);
    wrongSignature[1] = 0;
    expect(checkPortrait(wrongSignature, "png")).toEqual(invalid);
    const noHeader = png(1800, 1200);
    noHeader.set([0x49, 0x44, 0x41, 0x54], 12);
    expect(checkPortrait(noHeader, "png")).toEqual(invalid);
    // A WebP file named portrait.png is not taken over either.
    expect(checkPortrait(webpExtended(1800, 1200, true), "png")).toEqual(invalid);
  });

  test("ein WebP mit Alphakanal im Format 3:2 wird übernommen, ohne Alphakanal abgelehnt", () => {
    expect(checkPortrait(webpExtended(1800, 1200, true), "webp")).toEqual({ ok: true, width: 1800, height: 1200 });
    expect(checkPortrait(webpLossless(2400, 1600, true), "webp")).toEqual({ ok: true, width: 2400, height: 1600 });
    const opaque = { ok: false, message: "Das Bild braucht einen transparenten Hintergrund (Alphakanal)." } as const;
    expect(checkPortrait(webpExtended(1800, 1200, false), "webp")).toEqual(opaque);
    expect(checkPortrait(webpLossless(1800, 1200, false), "webp")).toEqual(opaque);
    // A simple lossy WebP cannot be transparent.
    expect(checkPortrait(riff("VP8 ", []), "webp")).toEqual(opaque);
    expect(checkPortrait(webpExtended(1200, 1200, true), "webp")).toEqual({ ok: false, message: "Das Bild muss im Format 3:2 sein, es hat 1200 × 1200 px." });
    expect(checkPortrait(webpLossless(1536, 1024, true), "webp")).toEqual({ ok: false, message: "Das Bild muss mindestens 1800 × 1200 px groß sein, es hat 1536 × 1024 px." });
  });

  test("eine Datei ohne WebP-Kopf wird nicht als WebP übernommen", () => {
    const invalid = { ok: false, message: "Die Datei ist keine gültige WebP-Datei." } as const;
    expect(checkPortrait(new Uint8Array(10), "webp")).toEqual(invalid);
    expect(checkPortrait(png(1800, 1200), "webp")).toEqual(invalid);
    const notWebp = webpExtended(1800, 1200, true);
    notWebp.set([0x41, 0x56, 0x49, 0x20], 8);
    expect(checkPortrait(notWebp, "webp")).toEqual(invalid);
    expect(checkPortrait(webpLossless(1800, 1200, true, 0x00), "webp")).toEqual(invalid);
    expect(checkPortrait(riff("ALPH", []), "webp")).toEqual(invalid);
  });
});

describe("Adresse des Bildes im Build", () => {
  beforeEach(() => registerDom());
  afterEach(() => unregisterDom());

  test("die Kopie heißt portrait-<Hash>.<Typ> und liegt neben der Seite", () => {
    expect(portraitAddress("webp", "0123abcd")).toBe("./portrait-0123abcd.webp");
    expect(portraitAddress("png", "89ef4567")).toBe("./portrait-89ef4567.png");
    expect(() => portraitAddress("png", "zz")).toThrow("Die Adresse des Bildes braucht einen Hash aus acht Hexadezimalziffern.");
  });

  test("React liest nur eine Adresse aus dem eigenen Build zurück, nie ein Bild von einem fremden Server", () => {
    const root = document.createElement("div");
    expect(readPortrait(root)).toBeNull();
    for (const [address, expected] of [
      ["./portrait-0123abcd.webp", "./portrait-0123abcd.webp"],
      ["./portrait-89ef4567.png", "./portrait-89ef4567.png"],
      ["", null],
      ["https://example.org/portrait-0123abcd.png", null],
      ["//example.org/portrait-0123abcd.png", null],
      ["../portrait-0123abcd.png", null],
      ["./portrait-0123abcd.gif", null],
      ["./portrait-0123abcd.png?x", null],
    ] as const) {
      root.setAttribute(PORTRAIT_ATTRIBUTE, address);
      expect({ address, read: readPortrait(root) }).toEqual({ address, read: expected });
    }
  });
});

describe("Darstellung im Stylesheet", () => {
  let css = "";
  beforeEach(async () => {
    css = await Bun.file(new URL("../src/styles.css", import.meta.url)).text();
  });

  /** The block of the first rule that starts exactly with `head`, including nested blocks. */
  function block(head: string, source = css): string {
    const start = source.indexOf(`${head} {`);
    if (start === -1) throw new Error(`Regel fehlt: ${head}`);
    let depth = 0;
    for (let index = source.indexOf("{", start); ; index += 1) {
      if (source[index] === "{") depth += 1;
      if (source[index] === "}" && --depth === 0) return source.slice(start, index + 1);
    }
  }

  /** Declarations of a rule without nested blocks and comments. */
  function declarations(rule: string): Record<string, string> {
    const body = rule.slice(rule.indexOf("{") + 1, rule.lastIndexOf("}")).replace(/\/\*[\s\S]*?\*\//g, "");
    return Object.fromEntries(
      body
        .split(";")
        .map((declaration) => declaration.trim())
        .filter((declaration) => declaration.includes(":"))
        .map((declaration) => [declaration.slice(0, declaration.indexOf(":")).trim(), declaration.slice(declaration.indexOf(":") + 1).trim()]),
    );
  }

  test("der Block füllt den freien Platz ohne Rahmen und Karte und nimmt keine Eingaben an", () => {
    expect(declarations(block("\n.portrait"))).toEqual({
      container: "portrait / size",
      display: "flex",
      flex: "1 1 0",
      "align-items": "flex-end",
      "justify-content": "center",
      "min-height": "32px",
      padding: "24px 0 4px",
      "pointer-events": "none",
    });
    // On the smartphone 20px below the subtitle and 8px above the input field, whose dock has no top padding there.
    expect(declarations(block("  .portrait", block("@container app (max-width: 559px)")))).toEqual({ padding: "20px 0 8px" });
    expect(declarations(block("\n.dock"))).toMatchObject({ padding: "8px 24px 16px" });
  });

  test("das Bild ist 3:2, höchstens 380px hoch und spaltenbreit, farbig ohne Filter und läuft unten aus", () => {
    expect(declarations(block("\n.portrait img"))).toEqual({
      flex: "none",
      height: "min(380px, 100cqh, 100cqw / 1.5)",
      "aspect-ratio": "3 / 2",
      "object-fit": "contain",
      "-webkit-mask-image": "linear-gradient(#000 92%, transparent)",
      "mask-image": "linear-gradient(#000 92%, transparent)",
      animation: "portrait-in 200ms ease-out",
    });
    expect(css).not.toMatch(/filter:\s*(grayscale|sepia|saturate|brightness|contrast)/);
    // The fade-in changes only the opacity, nothing moves.
    expect(block("@keyframes portrait-in").replace(/\s+/g, " ")).toBe("@keyframes portrait-in { from { opacity: 0; } }");
    expect(css).toContain("@media (prefers-reduced-motion: reduce) {\n  .portrait img {\n    animation: none;\n  }\n}");
  });

  test("unter 160px freier Höhe, ohne JavaScript und ohne Container-Einheiten entfällt das Bild, sein Block behält die Höhe", () => {
    expect(css).toContain("@container portrait (height < 160px) {\n  .portrait img {\n    display: none;\n  }\n}");
    // Without container units the image could be neither sized nor hidden, so the page stays as without a portrait.
    expect(css).toContain("@supports not (height: 1cqh) {\n  .portrait img {\n    display: none;\n  }\n}");
    expect(block("  .portrait img", block("@media (scripting: none)"))).toBe("  .portrait img {\n    display: none;\n  }");
  });

  test("nur mit Bild wird die Startansicht zur Flex-Spalte, ohne Bild bleibt der Titelblock wie er ist", () => {
    expect(declarations(block("\n.scroll:has(> .col > .view:not(.off) .portrait)"))).toEqual({ display: "flex", "flex-direction": "column" });
    expect(declarations(block("\n.scroll:has(> .col > .view:not(.off) .portrait) > .col,\n.view:not(.off):has(.portrait),\n.hero:has(.portrait)"))).toEqual({
      display: "flex",
      flex: "1 0 auto",
      "flex-direction": "column",
    });
    // The rule of its own after the grouped one, preceded by an empty line.
    expect(declarations(block("\n\n.hero:has(.portrait)"))).toEqual({ "padding-bottom": "0" });
    expect(declarations(block("\n.hero"))).toEqual({ padding: "clamp(40px, 13vh, 130px) 0 32px", "text-align": "center" });
  });
});

describe("Bild im Build", () => {
  // A copy of the files Git would pick up, built via `bun run build` exactly as in CI. The portrait files consist of a
  // header only: the build checks the header and copies the bytes unchanged, it never decodes the image.
  const copy = join(TEMP, "abbild");

  function run(cmd: string[], cwd: string) {
    const result = Bun.spawnSync({ cmd, cwd, env: { ...process.env, CV_FILE: "" }, stdout: "pipe", stderr: "pipe" });
    return { ok: result.exitCode === 0, output: result.stdout.toString() + result.stderr.toString() };
  }

  function build() {
    const result = run([process.execPath, "run", "build"], copy);
    const dist = join(copy, "dist");
    const portraits = readdirSync(dist).filter((name) => name.startsWith("portrait"));
    return { ...result, portraits, page: readFileSync(join(dist, "index.html"), "utf8") };
  }

  test(
    "der Build übernimmt das Bild aus assets/ unter einem Namen mit Hash, ein ungültiges Bild bricht ihn ab, ein entferntes verschwindet",
    () => {
      const files = run(["git", "ls-files", "-z", "--cached", "--others", "--exclude-standard"], ROOT)
        .output.split("\0")
        .filter((path) => path !== "" && existsSync(join(ROOT, path)));
      for (const path of files) {
        mkdirSync(dirname(join(copy, path)), { recursive: true });
        cpSync(join(ROOT, path), join(copy, path));
      }
      symlinkSync(join(ROOT, "node_modules"), join(copy, "node_modules"));
      mkdirSync(join(copy, "assets"), { recursive: true });
      const pngFile = png(1800, 1200);
      writeFileSync(join(copy, "assets", "portrait.png"), pngFile);

      // Git does not pick up the portrait: it shows a real person and stays local.
      run(["git", "init", "--quiet"], copy);
      run(["git", "add", "--all"], copy);
      expect(run(["git", "ls-files"], copy).output.split("\n").filter((path) => path.startsWith("assets/"))).toEqual([]);

      const withPng = build();
      expect(withPng.ok).toBe(true);
      expect(withPng.portraits).toHaveLength(1);
      const [pngCopy] = withPng.portraits;
      expect(pngCopy).toMatch(/^portrait-[0-9a-f]{8}\.png$/);
      expect(Array.from(readFileSync(join(copy, "dist", pngCopy)))).toEqual(Array.from(pngFile));
      expect(withPng.page).toContain(`data-portrait="./${pngCopy}">`);
      expect(withPng.page).toContain(`<div class="portrait"><img src="./${pngCopy}" alt=""/></div>`);
      expect(withPng.output).toContain(`Vorrendern: Bild der Startseite: assets/portrait.png (1800 × 1200 px) als ${pngCopy}.`);

      // WebP comes first; the copy of the PNG from the previous build disappears from the build.
      writeFileSync(join(copy, "assets", "portrait.webp"), webpExtended(2400, 1600, true));
      const withWebp = build();
      expect(withWebp.ok).toBe(true);
      expect(withWebp.portraits).toHaveLength(1);
      expect(withWebp.portraits[0]).toMatch(/^portrait-[0-9a-f]{8}\.webp$/);
      expect(withWebp.page).toContain(`data-portrait="./${withWebp.portraits[0]}">`);
      expect(withWebp.page).not.toContain(pngCopy);

      // A file that does not meet the requirements stops the build with the reason.
      writeFileSync(join(copy, "assets", "portrait.webp"), webpExtended(2400, 1600, false));
      const opaque = run([process.execPath, "run", "build"], copy);
      expect(opaque.ok).toBe(false);
      expect(opaque.output).toContain("Das Bild der Startseite assets/portrait.webp wurde nicht übernommen. Das Bild braucht einen transparenten Hintergrund (Alphakanal).");

      // Without a portrait the build has no image block and no copy left from an earlier build.
      rmSync(join(copy, "assets"), { recursive: true });
      const without = build();
      expect(without.ok).toBe(true);
      expect(without.portraits).toEqual([]);
      // The sample projects have pictures of their own; none of them is a portrait.
      for (const trace of ["data-portrait", 'class="portrait"', 'src="./portrait-']) expect(without.page).not.toContain(trace);
      expect(without.output).toContain("Vorrendern: Bild der Startseite: keines, assets/ enthält weder portrait.webp noch portrait.png.");
    },
    120_000,
  );
});
