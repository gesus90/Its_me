import { beforeAll, describe, expect, test } from "bun:test";

const ROOT = new URL("..", import.meta.url);
let css = "";

beforeAll(async () => {
  css = await Bun.file(new URL("src/styles.css", ROOT)).text();
});

/** Liefert alle Regeln mit genau diesem Selektor in `source` einschließlich verschachtelter Blöcke. */
function rules(selector: string, source = css): string[] {
  const found: string[] = [];
  for (let start = source.indexOf(`${selector} {`); start !== -1; start = source.indexOf(`${selector} {`, start + 1)) {
    let depth = 0;
    for (let index = source.indexOf("{", start); index < source.length; index += 1) {
      if (source[index] === "{") depth += 1;
      if (source[index] === "}") {
        depth -= 1;
        if (depth === 0) {
          found.push(source.slice(start, index + 1));
          break;
        }
      }
    }
  }
  return found;
}

/** Liefert die erste Regel mit genau diesem Selektor. */
function rule(selector: string, source = css): string {
  const [first] = rules(selector, source);
  if (first === undefined) throw new Error(`Regel fehlt: ${selector}`);
  return first;
}

/** Deklarationen einer Regel ohne verschachtelte Blöcke als Zuordnung von Eigenschaft zu Wert. */
function declarations(block: string): Record<string, string> {
  const body = block.slice(block.indexOf("{") + 1, block.lastIndexOf("}")).replace(/\/\*[\s\S]*?\*\//g, "");
  return Object.fromEntries(
    body
      .split(";")
      .map((declaration) => declaration.trim())
      .filter((declaration) => declaration.includes(":"))
      .map((declaration) => [declaration.slice(0, declaration.indexOf(":")).trim(), declaration.slice(declaration.indexOf(":") + 1).trim()]),
  );
}

/** Regeln der Smartphone-Stufe (App-Breite unter 560px). */
function phone(selector: string): Record<string, string> {
  return declarations(rule(`  ${selector.replaceAll("\n", "\n  ")}`, rule("@container app (max-width: 559px)")));
}

describe("Schriften", () => {
  test("nur Outfit und Geist Mono werden mit font-display: swap aus fonts/ geladen", async () => {
    const faces = rules("@font-face").map(declarations);
    const loaded = faces.filter((face) => face.src.includes("url("));
    expect(loaded).toEqual([
      { "font-family": '"Outfit"', "font-style": "normal", "font-weight": "400 700", "font-display": "swap", src: 'url("../fonts/Outfit.woff2") format("woff2")' },
      { "font-family": '"Geist Mono"', "font-style": "normal", "font-weight": "400 600", "font-display": "swap", src: 'url("../fonts/GeistMono.woff2") format("woff2")' },
    ]);

    const files = Array.from(new Bun.Glob("*").scanSync({ cwd: new URL("fonts", ROOT).pathname })).sort();
    expect(files).toEqual(["GeistMono.woff2", "OFL-GeistMono.txt", "OFL-Outfit.txt", "Outfit.woff2"]);
    for (const [font, license, authors] of [
      ["Outfit.woff2", "OFL-Outfit.txt", "The Outfit Project Authors"],
      ["GeistMono.woff2", "OFL-GeistMono.txt", "The Geist Project Authors"],
    ]) {
      const bytes = new Uint8Array(await Bun.file(new URL(`fonts/${font}`, ROOT)).arrayBuffer());
      expect(new TextDecoder().decode(bytes.subarray(0, 4))).toBe("wOF2");
      const text = await Bun.file(new URL(`fonts/${license}`, ROOT)).text();
      expect(text).toContain(authors);
      expect(text).toContain("SIL Open Font License, Version 1.1");
    }
  });

  test("bis Outfit geladen ist, steht eine lokale, auf Outfit angepasste Ersatzschrift bereit, ohne dass etwas geladen wird", () => {
    const fallbacks = rules("@font-face").map(declarations).filter((face) => !face.src.includes("url("));
    expect(fallbacks.map((face) => [face["font-family"], face["font-weight"]])).toEqual([
      ['"Outfit Fallback"', "400"],
      ['"Outfit Fallback"', "500"],
      ['"Outfit Fallback"', "600"],
      ['"Outfit Fallback"', "700"],
    ]);
    // Outfit 500 läuft im Verhältnis zu Arial schmaler als 400; mit derselben Anpassung brächen die Beispielfragen um.
    const [regular, medium] = fallbacks.map((face) => Number.parseFloat(face["size-adjust"]));
    expect(medium).toBeLessThan(regular);
    for (const face of fallbacks) {
      // Nur installierte Schriften über local(), jeweils Arial oder eine maßgleiche Schrift.
      expect(face.src.split(/,\s*/).every((source) => /^local\("[^"]+"\)$/.test(source))).toBe(true);
      expect(face.src).toMatch(/^local\("Arial( Bold)?"\)/);
      const size = Number.parseFloat(face["size-adjust"]) / 100;
      expect(size).toBeGreaterThan(0.9);
      expect(size).toBeLessThan(1.05);
      // Ober- und Unterlänge entsprechen nach size-adjust denen von Outfit (1000 und 260 je 1000).
      expect(Math.abs((Number.parseFloat(face["ascent-override"]) / 100) * size - 1)).toBeLessThan(0.002);
      expect(Math.abs((Number.parseFloat(face["descent-override"]) / 100) * size - 0.26)).toBeLessThan(0.002);
      expect(face["line-gap-override"]).toBe("0%");
    }
  });

  test("die Schriftstapel folgen der Vorgabe, und alle Schriften werden über sie gesetzt", async () => {
    expect(declarations(rule(":root"))["--font-sans"]).toBe('"Outfit", "Outfit Fallback", ui-sans-serif, system-ui, sans-serif');
    expect(declarations(rule(":root"))["--font-mono"]).toBe('"Geist Mono", ui-monospace, monospace');

    const withoutFaces = rules("@font-face").reduce((rest, face) => rest.replace(face, ""), css);
    const values = Array.from(withoutFaces.matchAll(/[\s{;]font(?:-family)?: ([^;]+);/g), (match) => match[1]);
    expect(values.length).toBeGreaterThan(0);
    for (const value of values) expect(value).toMatch(/^inherit$|var\(--font-(sans|mono)\)$/);

    const sources = ["index.html", ...Array.from(new Bun.Glob("src/**/*.{ts,tsx,css}").scanSync({ cwd: ROOT.pathname }))];
    for (const file of sources) {
      expect(await Bun.file(new URL(file, ROOT)).text()).not.toMatch(/Space ?Grotesk|Manrope|JetBrains/);
    }
  });
});

describe("Typografie", () => {
  test("der Titel steht in Outfit 600 mit 46/56 px, auf dem Smartphone 32/40 px, und hält mindestens 1,18 Zeilenhöhe", () => {
    const title = declarations(rule(".hero h1,\n.sec h1"));
    expect(title).toEqual({ "font-size": "46px", "font-weight": "600", "line-height": "56px", "letter-spacing": "-0.025em" });
    const small = phone(".hero h1,\n.sec h1");
    expect(small).toEqual({ "font-size": "32px", "line-height": "40px" });
    for (const sizes of [title, small]) {
      expect(Number.parseFloat(sizes["line-height"]) / Number.parseFloat(sizes["font-size"])).toBeGreaterThanOrEqual(1.18);
    }
  });

  test("die Verlaufsfläche des Titels hat oben und unten Luft, ohne die Zeilenhöhe zu ändern", () => {
    expect(declarations(rule(".spec"))).toEqual({
      "margin-block": "-0.1em",
      "padding-block": "0.1em",
      background: "var(--spec)",
      "-webkit-background-clip": "text",
      "background-clip": "text",
      color: "transparent",
      "-webkit-text-fill-color": "transparent",
    });
  });

  test("Fließtext und Untertitel stehen in Outfit 400 mit 16/26 px, auf dem Smartphone 15/24 px", () => {
    expect(declarations(rule("body")).font).toBe("400 16px/26px var(--font-sans)");
    expect(phone(".frame")).toEqual({ "font-size": "15px", "line-height": "24px" });
    expect(rule(".lead")).not.toMatch(/font|line-height/);
  });

  test("Beispielfragen, Quellentitel und Navigation haben die vorgegebenen Größen und Stärken", () => {
    expect(declarations(rule(".chip .q"))).toEqual({ "font-size": "14px", "font-weight": "500", "line-height": "21px" });
    expect(declarations(rule(".sc b"))).toEqual({ "font-weight": "600" });
    expect(declarations(rule(".sc"))).toMatchObject({ "font-size": "14px", "line-height": "20px" });
    expect(declarations(rule(".nav button"))).toMatchObject({ "font-size": "14px", "font-weight": "600" });
    expect(phone(".nav button")).toMatchObject({ "font-size": "13px" });
  });

  test("Etiketten stehen in Geist Mono 500 mit 11 bis 12 px, in Großbuchstaben und mit 0,06 bis 0,14 em Laufweite", () => {
    for (const selector of [".eyebrow", ".cat,\n.tag", ".ok", ".ph"]) {
      const label = declarations(rule(selector));
      expect(label.font).toMatch(/^500 1[12]px\/\d+px var\(--font-mono\)$/);
      expect(label["text-transform"]).toBe("uppercase");
      const tracking = Number.parseFloat(label["letter-spacing"]);
      expect(tracking).toBeGreaterThanOrEqual(0.06);
      expect(tracking).toBeLessThanOrEqual(0.14);
    }
  });

  test("Geist Mono steht nur an Etiketten, Marken und Ziffern, nie im Fließtext", () => {
    const mono = Array.from(css.matchAll(/([^{}]+)\{([^{}]*)\}/g))
      .filter((match) => match[2].includes("var(--font-mono)"))
      .map((match) => match[1].replace(/\/\*[\s\S]*?\*\//g, "").trim());
    expect(mono).toEqual([".pill", ".eyebrow", ".cat,\n.tag", ".cite", ".ok", ".use", ".foot a,\n.foot .mode", ".ph"]);
    // Der Datenschutzsatz in der Fußzeile ist Text; nur die Links darin sind Etiketten.
    expect(rule(".foot")).not.toContain("--font-mono");
    expect(rule(".privacy")).not.toContain("--font-mono");
  });
});

describe("Startansicht nach Entwurf", () => {
  test("der Titelblock steht mittig mit den vorgegebenen Abständen, der Untertitel höchstens 34 em breit", () => {
    expect(declarations(rule(".hero"))).toEqual({ padding: "clamp(40px, 13vh, 130px) 0 32px", "text-align": "center" });
    expect(declarations(rule(".pills"))).toMatchObject({ "justify-content": "center", gap: "8px", "margin-bottom": "20px", "flex-wrap": "wrap" });
    expect(declarations(rule(".lead"))).toMatchObject({ margin: "16px 0 0", color: "var(--mfg)" });
    expect(declarations(rule(".hero .lead"))).toEqual({ "max-width": "34em", "margin-inline": "auto" });
    expect(declarations(rule(".sug"))).toEqual({ "margin-top": "32px" });
    // Die Spalte bleibt höchstens 760px breit und mittig.
    expect(declarations(rule(".col"))).toMatchObject({ "max-width": "760px", margin: "0 auto" });
  });

  test("beide Pillen sind 28px hoch, gerundet, mit Rahmen, Fläche und grünem 6px-Punkt in 8px Abstand", () => {
    expect(declarations(rule(".pill"))).toEqual({
      display: "inline-flex",
      "align-items": "center",
      gap: "8px",
      "min-height": "28px",
      margin: "0",
      padding: "4px 12px",
      border: "1px solid var(--border)",
      "border-radius": "999px",
      background: "var(--surface)",
      color: "var(--mfg)",
      font: "500 12px/16px var(--font-mono)",
    });
    // Einzeilig ergibt sich die Höhe aus min-height, nicht aus Zeile und Polster.
    expect(16 + 2 * 4 + 2 * 1).toBeLessThanOrEqual(28);
    expect(declarations(rule(".dot"))).toEqual({ flex: "none", width: "6px", height: "6px", "border-radius": "999px", background: "var(--success)" });
  });

  test("die Beispielfragen behalten Raster, Abstand, Rundung und Innenabstand", () => {
    expect(declarations(rule(".chips,\n.cards"))).toMatchObject({ gap: "12px" });
    expect(declarations(rule(".chip"))).toMatchObject({ padding: "14px 18px", "border-radius": "20px", "text-align": "left" });
    expect(declarations(rule("  .chips", rule("@container app (min-width: 560px)")))).toEqual({ "grid-template-columns": "repeat(3, minmax(0, 1fr))" });
  });

  test("der Senden-Knopf ist ein heller Kreis mit dunklem Pfeil und nur beim Laden blass", () => {
    expect(declarations(rule(".send"))).toMatchObject({ width: "44px", height: "44px", "border-radius": "999px", background: "var(--ink)", color: "var(--inkfg)" });
    expect(declarations(rule(".send:disabled"))).toEqual({ opacity: "1", cursor: "default" });
    expect(declarations(rule(".cm.busy .send:disabled"))).toEqual({ opacity: "0.5", cursor: "not-allowed" });
  });

  test("der Textcursor ist 2 × 22 px groß mit dem Verlauf Blau, Grün, Gelb, Rot", () => {
    expect(declarations(rule(":root"))["--caret"]).toBe("linear-gradient(#4285f4, #34a853 35%, #fbbc04 65%, #ea4335)");
    expect(declarations(rule(".caret"))).toMatchObject({ width: "2px", height: "22px", background: "var(--caret)" });
    expect(declarations(rule(".cm input"))["caret-color"]).toBe("transparent");
    // Der Cursor folgt Schrift und Größe des Felds, damit er genau an der Einfügemarke steht.
    expect(declarations(rule(".caret-line"))).toMatchObject({ "font-size": declarations(rule(".cm input"))["font-size"], "white-space": "pre", "pointer-events": "none" });
    // Rechts um die Cursorbreite größer, damit der Cursor am rechten Feldrand nicht abgeschnitten wird.
    expect(declarations(rule(".caret-line")).inset).toBe(`0 -${declarations(rule(".caret")).width} 0 0`);
    expect(rule(".caret", rule("@media (prefers-reduced-motion: reduce)", css.slice(css.indexOf("@keyframes caret-blink"))))).toContain("animation: none;");
    const forced = rule("@media (forced-colors: active)");
    expect(forced).toContain("caret-color: auto;");
    expect(rule("  .caret-line", forced)).toContain("display: none;");
  });

  test("Datenschutzsatz mit Schloss in der Textschrift 12/18 px, darunter getrennt die Links in der Etikettenschrift", () => {
    expect(declarations(rule(".foot"))).toEqual({ margin: "10px 0 0", color: "var(--mfg)", "text-align": "center" });
    expect(declarations(rule(".privacy"))).toMatchObject({ "justify-content": "center", gap: "6px", "font-size": "12px", "line-height": "18px" });
    expect(declarations(rule(".legal"))).toMatchObject({ "justify-content": "center", gap: "0 16px" });
    expect(declarations(rule(".foot a,\n.foot .mode"))).toEqual({ padding: "4px 0", font: "500 11.5px/16px var(--font-mono)" });
    expect(declarations(rule(".foot a"))).toMatchObject({ "text-decoration": "none" });
    expect(declarations(rule(".foot a:hover,\n.foot a:focus-visible"))).toEqual({ "text-decoration": "underline" });
  });
});
