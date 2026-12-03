import { beforeAll, describe, expect, test } from "bun:test";

let css = "";

beforeAll(async () => {
  css = await Bun.file(new URL("../src/styles.css", import.meta.url)).text();
});

/** Returns all rules with exactly this selector, including nested blocks. */
function rules(selector: string): string[] {
  const found: string[] = [];
  for (let start = css.indexOf(`${selector} {`); start !== -1; start = css.indexOf(`${selector} {`, start + 1)) {
    let depth = 0;
    for (let index = css.indexOf("{", start); index < css.length; index += 1) {
      if (css[index] === "{") depth += 1;
      if (css[index] === "}") {
        depth -= 1;
        if (depth === 0) {
          found.push(css.slice(start, index + 1));
          break;
        }
      }
    }
  }
  return found;
}

/** Returns the first rule with exactly this selector. */
function rule(selector: string): string {
  const [first] = rules(selector);
  if (first === undefined) throw new Error(`Regel fehlt: ${selector}`);
  return first;
}

function hexToRgb(hex: string): string {
  return [1, 3, 5].map((offset) => Number.parseInt(hex.slice(offset, offset + 2), 16)).join(" ");
}

/**
 * The three blobs: the center rests at a point relative to the window (`center`, in percent from the named sides), and
 * the paths run from `from` to `to` in vw and vh (DESIGN.md, section 7).
 */
const GLOWS = [
  {
    name: "blue",
    hex: "#4285f4",
    alpha: "14%",
    size: [1000, 700],
    anchor: { x: "left", y: "top" },
    center: [35, 40],
    seconds: 28,
    from: "translate3d(-30vw, -35vh, 0) scale(1)",
    to: "translate3d(55vw, 40vh, 0) scale(1.15)",
  },
  {
    name: "violet",
    hex: "#9b72cb",
    alpha: "10%",
    size: [900, 620],
    anchor: { x: "right", y: "top" },
    center: [30, 35],
    seconds: 34,
    from: "translate3d(25vw, -30vh, 0) scale(1.1)",
    to: "translate3d(-55vw, 45vh, 0) scale(0.95)",
  },
  {
    name: "coral",
    hex: "#d96570",
    alpha: "5%",
    size: [900, 520],
    anchor: { x: "left", y: "bottom" },
    center: [30, 30],
    seconds: 40,
    from: "translate3d(-20vw, 25vh, 0) scale(1)",
    to: "translate3d(70vw, -30vh, 0) scale(1.12)",
  },
] as const;

/** Relative luminance of an sRGB color (WCAG 2.2). */
function luminance(rgb: readonly number[]): number {
  const [r, g, b] = rgb.map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(first: readonly number[], second: readonly number[]): number {
  const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

/** Reads a custom property from the stylesheet as RGB and alpha (`#rrggbb` or `rgb(r g b / a%)`). */
function token(name: string): { rgb: number[]; alpha: number } {
  const value = new RegExp(`${name}: ([^;]+);`).exec(css)?.[1] ?? "";
  if (value.startsWith("#")) return { rgb: hexToRgb(value).split(" ").map(Number), alpha: 1 };
  const match = /^rgb\((\d+) (\d+) (\d+) \/ (\d+)%\)$/.exec(value);
  if (match === null) throw new Error(`Farbe nicht lesbar: ${name}`);
  return { rgb: match.slice(1, 4).map(Number), alpha: Number(match[4]) / 100 };
}

/** The background where the centers of all three blobs lie on top of each other, in paint order. */
function brightestBackground(): number[] {
  return ["--glow-blue", "--glow-violet", "--glow-coral"].reduce((base, name) => {
    const { rgb, alpha } = token(name);
    return base.map((channel, index) => channel * (1 - alpha) + rgb[index] * alpha);
  }, token("--background").rgb);
}

describe("Hintergrundebene", () => {
  test("liegt abgeschnitten und ohne Klickfläche unter Kopfzeile, Chat und Quellenpanel", () => {
    const layer = rule(".bg");
    for (const declaration of ["position: absolute;", "inset: 0;", "z-index: 0;", "overflow: hidden;", "pointer-events: none;"]) {
      expect(layer).toContain(declaration);
    }
    const frame = rule(".frame");
    expect(frame).toContain("position: relative;");
    expect(frame).toContain("z-index: 1;");
  });

  test("die Farbflächen nutzen nur die Verlaufsfarben der Seite als weiche Kreisverläufe", () => {
    const spec = /--spec: linear-gradient\(([^;]+)\);/.exec(css)?.[1] ?? "";
    for (const glow of GLOWS) {
      expect(spec).toContain(glow.hex);
      expect(css).toContain(`--glow-${glow.name}: rgb(${hexToRgb(glow.hex)} / ${glow.alpha});`);
      const element = rule(`.glow-${glow.name}`);
      expect(element).toContain(`background: radial-gradient(closest-side, var(--glow-${glow.name}), transparent 70%);`);
      expect(element).toContain(`width: calc(${glow.size[0]}px * var(--k));`);
      expect(element).toContain(`height: calc(${glow.size[1]}px * var(--k));`);
    }
    expect(rule(".glow")).toContain("border-radius: 50%;");
    // The glows carry no blur filter. The only blur in the stylesheet is the backdrop blur of the language switch,
    // which blurs the background behind the pill, not the glows themselves.
    const languageSwitch = rule(".lang");
    expect(languageSwitch).toContain("backdrop-filter: blur(12px);");
    expect(css.replace(languageSwitch, "")).not.toMatch(/filter\s*:|blur\(/);
    // The only URLs in the stylesheet are the two local font files; the layer loads nothing else.
    expect(css.match(/url\(/g)).toHaveLength(2);
  });

  test("legt den Mittelpunkt jeder Fläche auf einen Punkt relativ zum Fenster", () => {
    for (const glow of GLOWS) {
      const element = rule(`.glow-${glow.name}`);
      // Half the blob size moves the center onto the point, so the size of the blob does not shift its path.
      expect(element).toContain(`${glow.anchor.x}: calc(${glow.center[0]}% - ${glow.size[0] / 2}px * var(--k));`);
      expect(element).toContain(`${glow.anchor.y}: calc(${glow.center[1]}% - ${glow.size[1] / 2}px * var(--k));`);
    }
  });

  test("animiert nur transform auf Wegen in vw und vh mit unterschiedlich langen, wechselnden Loops", () => {
    expect(rule(".glow")).toContain("will-change: transform;");
    for (const glow of GLOWS) {
      const element = rule(`.glow-${glow.name}`);
      // The base rule carries the initial frame, which stays in place with reduced motion as well.
      expect(element).toContain(`transform: ${glow.from};`);
      expect(element).toContain(`animation: drift-${glow.name} ${glow.seconds}s ease-in-out infinite alternate;`);

      const keyframes = rule(`@keyframes drift-${glow.name}`);
      expect(keyframes).toContain(`transform: ${glow.to};`);
      const properties = Array.from(keyframes.matchAll(/([a-z-]+)\s*:/g), (match) => match[1]);
      expect(properties).toEqual(["transform"]);

      // Paths relative to the window, not to the blob itself, so they are equally far on every target size.
      for (const frame of [glow.from, glow.to]) {
        const offsets = /translate3d\(([^,]+), ([^,]+), 0\)/.exec(frame)?.slice(1) ?? [];
        expect(offsets.map((offset) => offset.replace(/^-?[\d.]+/, ""))).toEqual(["vw", "vh"]);
      }
    }
    expect(new Set(GLOWS.map((glow) => glow.seconds)).size).toBe(GLOWS.length);
  });

  test("hält Text auch dort lesbar, wo die Mitten aller drei Flächen übereinanderliegen", () => {
    const background = brightestBackground();
    // Text colors on the background, including the small gray texts (subtitle, privacy line, labels, footer links).
    for (const name of ["--mfg", "--ph", "--fg"]) {
      expect(contrast(token(name).rgb, background), name).toBeGreaterThanOrEqual(4.5);
    }
    // The gradient word "mich" belongs to the large title, which needs 3 : 1 (WCAG 2.2, large text). Its darkest point
    // lies between two stops of --spec, which the browser interpolates in sRGB.
    const stops = Array.from((/--spec: linear-gradient\(([^;]+)\);/.exec(css)?.[1] ?? "").matchAll(/#[0-9a-f]{6}/g), ([hex]) => hexToRgb(hex).split(" ").map(Number));
    expect(stops).toHaveLength(3);
    const darkest = stops.slice(1).flatMap((stop, index) => Array.from({ length: 101 }, (_, step) => stop.map((channel, c) => stops[index][c] + ((channel - stops[index][c]) * step) / 100))).reduce((dark, color) => (luminance(color) < luminance(dark) ? color : dark));
    expect(contrast(darkest, background)).toBeGreaterThanOrEqual(3);
    expect(contrast(darkest, token("--background").rgb)).toBeGreaterThanOrEqual(4.5);
  });

  test("steht bei reduzierter Bewegung still", () => {
    const reduced = rules("@media (prefers-reduced-motion: reduce)").filter((block) => block.includes(".glow"));
    expect(reduced).toHaveLength(1);
    expect(reduced[0]).toMatch(/\.glow \{\s*animation: none;\s*\}/);
  });

  test("verkleinert die Flächen auf Tablet und Smartphone", () => {
    expect(rule(".bg")).toContain("--k: 1;");
    expect(rule("@container app (min-width: 560px) and (max-width: 1279px)")).toMatch(/\.bg \{\s*--k: 0\.85;\s*\}/);
    expect(rule("@container app (max-width: 559px)")).toMatch(/\.bg \{\s*--k: 0\.7;\s*\}/);
  });
});
