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

const GLOWS = [
  { name: "blue", hex: "#4285f4", alpha: "14%", size: ["1000px", "700px"], seconds: 38, from: "translate3d(-6%, 0, 0) scale(1)", to: "translate3d(10%, 8%, 0) scale(1.14)" },
  { name: "violet", hex: "#9b72cb", alpha: "10%", size: ["900px", "620px"], seconds: 46, from: "translate3d(6%, 4%, 0) scale(1.08)", to: "translate3d(-12%, -2%, 0) scale(0.96)" },
  { name: "coral", hex: "#d96570", alpha: "5%", size: ["900px", "520px"], seconds: 54, from: "translate3d(-8%, 0, 0) scale(1)", to: "translate3d(12%, -6%, 0) scale(1.12)" },
] as const;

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
      expect(element).toContain(`width: calc(${glow.size[0]} * var(--k));`);
      expect(element).toContain(`height: calc(${glow.size[1]} * var(--k));`);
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

  test("animiert nur transform mit unterschiedlich langen, wechselnden Loops", () => {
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
    }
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
