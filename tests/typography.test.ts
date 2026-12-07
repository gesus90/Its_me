import { beforeAll, describe, expect, test } from "bun:test";

const ROOT = new URL("..", import.meta.url);
let css = "";

beforeAll(async () => {
  css = await Bun.file(new URL("src/styles.css", ROOT)).text();
});

/** Returns all rules with exactly this selector in `source`, including nested blocks. */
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

/** Returns the first rule with exactly this selector. */
function rule(selector: string, source = css): string {
  const [first] = rules(selector, source);
  if (first === undefined) throw new Error(`Regel fehlt: ${selector}`);
  return first;
}

/** Declarations of a rule without nested blocks, as a map from property to value. */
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

/** Rules of the smartphone tier (app width below 560px). */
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
    // Relative to Arial, Outfit 500 runs narrower than 400; with the same adjustment the sample prompts would wrap.
    const [regular, medium] = fallbacks.map((face) => Number.parseFloat(face["size-adjust"]));
    expect(medium).toBeLessThan(regular);
    for (const face of fallbacks) {
      // Only installed fonts via local(), each Arial or a metric-compatible font.
      expect(face.src.split(/,\s*/).every((source) => /^local\("[^"]+"\)$/.test(source))).toBe(true);
      expect(face.src).toMatch(/^local\("Arial( Bold)?"\)/);
      const size = Number.parseFloat(face["size-adjust"]) / 100;
      expect(size).toBeGreaterThan(0.9);
      expect(size).toBeLessThan(1.05);
      // After size-adjust, ascent and descent match those of Outfit (1000 and 260 per 1000).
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

  test("weitere Fragen, Quellentitel und Navigation haben die vorgegebenen Größen und Stärken", () => {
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
    // In the profile: role and location, labels of facts and proof, numbers, evidence, subtitles, detail labels, source
    // link and chat entry of work samples, the label and the meta line of the journey, the labels and the skills of the
    // stations. In the projects: label and skills of a project, the kinds of media, field labels, the media counter on
    // the cover and in the panel, role and year in the panel, language label and text of the code, the link below an
    // embed and the small entries of the preview strip.
    expect(mono).toEqual([
      ".lang button",
      ".pill",
      ".eyebrow",
      ".cat,\n.tag",
      ".cite",
      ".ok",
      ".use",
      ".profile-role",
      ".fact dt,\n.proof-label",
      ".strength-number",
      ".evidence,\n.evidence-text",
      ".work-sub",
      ".work-details dt",
      ".work-source,\n.work-ask",
      ".journey-eyebrow",
      ".journey-meta",
      ".station-kind",
      ".station-skills",
      ".foot a,\n.foot .mode",
      ".ph",
      ".project-label",
      ".project-skills",
      ".project-kinds",
      ".project-facts dt,\n.pm-fields dt,\n.pm-links h3",
      ".project-count",
      ".project-panel .pm-meta",
      ".pm-lang",
      ".pm-code pre",
      ".project-panel .pm-count",
      ".pm-open",
      ".pm-thumb-code",
      ".pm-thumb-embed",
      ".contact-form .contact-count",
    ]);
    // The privacy sentence in the footer is body text; only the links in it are labels.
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
    // The sample question cards and their 32px spacing below the subtitle are gone; the area stays free. Only the further
    // questions below an answer remain, with their own spacing.
    expect(css).not.toMatch(/(^|\n)\.sug \{/);
    expect(css).not.toMatch(/\.hero \.(sug|chips?)\b/);
    expect(declarations(rule(".log + .sug"))).toEqual({ "margin-top": "8px", "padding-bottom": "24px" });
    // The column stays at most 760px wide and centered.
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
    // On a single line the height comes from min-height, not from line height and padding.
    expect(16 + 2 * 4 + 2 * 1).toBeLessThanOrEqual(28);
    expect(declarations(rule(".dot"))).toEqual({ flex: "none", width: "6px", height: "6px", "border-radius": "999px", background: "var(--success)" });
    // The sample data pill differs only in its yellow dot.
    expect(declarations(rule(".dot-sample"))).toEqual({ background: "var(--sample)" });
    expect(declarations(rule(":root"))).toMatchObject({ "--success": "#34d399", "--sample": "#fbbf24" });
  });

  test("Name und Punkt bilden im Titel eine Einheit, die vor dem Namen umbricht und nie gekürzt wird", () => {
    expect(declarations(rule(".hero .name"))).toEqual({ display: "inline-block", "max-width": "100%", "overflow-wrap": "anywhere" });
    // On the smartphone the name always starts the second line, independent of a few pixels of font width.
    expect(declarations(rule("  .hero .name", rule("@container app (max-width: 559px)")))).toEqual({ display: "block" });
    expect(css).not.toMatch(/text-overflow:\s*ellipsis/);
    // Only the name carries the gradient, as before only the word "mich".
    expect(declarations(rule(".spec"))).toMatchObject({ background: "var(--spec)", "background-clip": "text" });
  });

  test("die weiteren Fragen unter einer Antwort behalten Raster, Abstand, Rundung und Innenabstand", () => {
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
    // The caret follows the font and size of the field so that it sits exactly at the insertion point.
    expect(declarations(rule(".caret-line"))).toMatchObject({ "font-size": declarations(rule(".cm input"))["font-size"], "white-space": "pre", "pointer-events": "none" });
    // Wider by the caret width on the right so that the caret is not clipped at the right edge of the field.
    expect(declarations(rule(".caret-line")).inset).toBe(`0 -${declarations(rule(".caret")).width} 0 0`);
    expect(rule(".caret", rule("@media (prefers-reduced-motion: reduce)", css.slice(css.indexOf("@keyframes caret-blink"))))).toContain("animation: none;");
    const forced = rule("@media (forced-colors: active)");
    expect(forced).toContain("caret-color: auto;");
    expect(rule("  .caret-line", forced)).toContain("display: none;");
  });

  test("Datenschutzsatz mit Schloss in der Textschrift 12/18 px, darunter getrennt die Links in der Etikettenschrift", () => {
    expect(declarations(rule(".foot"))).toEqual({ margin: "10px 0 0", color: "var(--mfg)", "text-align": "center" });
    expect(declarations(rule(".privacy"))).toMatchObject({ "justify-content": "center", gap: "6px", "font-size": "12px", "line-height": "18px" });
    expect(declarations(rule(".legal"))).toMatchObject({ "flex-wrap": "wrap", "align-items": "center", "justify-content": "center", gap: "0 16px" });
    expect(declarations(rule(".foot a,\n.foot .mode"))).toEqual({ padding: "4px 0", font: "500 11.5px/16px var(--font-mono)" });
    expect(declarations(rule(".foot a"))).toMatchObject({ "text-decoration": "none" });
    expect(declarations(rule(".foot a:hover,\n.foot a:focus-visible"))).toEqual({ "text-decoration": "underline" });
    // Without the input field outside the chat, the line with the links keeps no spacing to a field above it.
    expect(declarations(rule(".composer > .foot:first-child,\n.foot > .legal:first-child"))).toEqual({ "margin-top": "0" });
  });
});

describe("Sprachumschalter", () => {
  test("ist eine Pille wie die Navigation: 44px hoch mit 36px hohen, mindestens 44px breiten Knöpfen in Geist Mono 600 13px", () => {
    expect(declarations(rule(".lang"))).toEqual({
      display: "inline-flex",
      gap: "4px",
      padding: "3px",
      border: "1px solid var(--border)",
      "border-radius": "999px",
      background: "color-mix(in srgb, var(--surface) 72%, transparent)",
      "-webkit-backdrop-filter": "blur(12px)",
      "backdrop-filter": "blur(12px)",
    });
    const button = declarations(rule(".lang button"));
    expect(button).toMatchObject({ "min-width": "44px", height: "36px", padding: "0 10px", "border-radius": "999px", color: "var(--mfg)" });
    expect(button).toMatchObject({ font: "600 13px/16px var(--font-mono)", "letter-spacing": "0.04em", "text-transform": "uppercase", "white-space": "nowrap" });
    // Border 1px + padding 3px + button 36px on each side: 44px in total, the buttons 4px inside the outer edge.
    expect(2 * 1 + 2 * 3 + 36).toBe(44);
  });

  test("aktiv gefüllt, sonst gedämpft, beim Überfahren hervorgehoben und mit 2px-Fokusring in var(--primary)", () => {
    expect(declarations(rule(':root'))["--hover"]).toBe("#1d1f25");
    expect(declarations(rule('.lang button[aria-pressed="true"]'))).toEqual({ background: "var(--muted)", color: "var(--fg)" });
    expect(declarations(rule('.lang button[aria-pressed="false"]:hover'))).toEqual({ background: "var(--hover)", color: "var(--fg)" });
    expect(declarations(rule(".lang button:focus-visible"))).toEqual({ outline: "2px solid var(--primary)", "outline-offset": "2px" });
  });

  test("in der Fußzeile kompakt: 32px hoch, Knöpfe 26px hoch und mindestens 34px breit, 12px neben den Links", () => {
    expect(declarations(rule(".lang-foot"))).toEqual({ gap: "2px", padding: "2px", "margin-left": "-4px" });
    expect(declarations(rule(".lang-foot button"))).toEqual({ "min-width": "34px", height: "26px", padding: "0 8px", "font-size": "11.5px" });
    expect(2 * 1 + 2 * 2 + 26).toBe(32);
    expect(16 - 4).toBe(12);
  });

  test("ab 700px App-Breite oben rechts neben der mittigen Navigation, darunter in der Fußzeile", () => {
    expect(declarations(rule(".lang-top"))).toEqual({ display: "none" });
    const wide = rule("@container app (min-width: 700px)");
    expect(declarations(rule("  .top", wide))).toEqual({ display: "grid", "grid-template-columns": "1fr auto 1fr", "align-items": "center" });
    expect(declarations(rule("  .top .nav", wide))).toEqual({ "grid-column": "2" });
    expect(declarations(rule("  .lang-top", wide))).toEqual({ display: "inline-flex", "grid-column": "3", "justify-self": "end" });
    expect(declarations(rule("  .lang-foot", wide))).toEqual({ display: "none" });
    // The header padding keeps the switch 24px from the right edge.
    expect(declarations(rule(".top"))).toMatchObject({ padding: "16px 24px 8px" });
  });
});
