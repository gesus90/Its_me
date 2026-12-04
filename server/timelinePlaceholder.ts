import type { RgbaImage } from "./png";
import type { Pose } from "./timelinePrompt";

/**
 * Local placeholder for the image service: a coloured silhouette in the pose of the station (backpack, book, tool,
 * laptop or open hands), cut out in 3:2 with 1800 × 1200 px. It sends nothing anywhere and never looks at the reference
 * photos, so the whole workflow of plan, consent, checks, preview, approval and build can be tried and tested with
 * fictional data. It is clearly not a portrait of anybody.
 */

/** Name of the placeholder "model" in the manifest. */
export const PLACEHOLDER_MODEL = "platzhalter-silhouette-1";

export const PLACEHOLDER_SIZE = { width: 1800, height: 1200 } as const;

type Colour = readonly [number, number, number];

const SKIN: readonly Colour[] = [
  [224, 172, 138],
  [176, 122, 92],
];
const SHIRTS: readonly Colour[] = [
  [66, 133, 244],
  [155, 114, 203],
  [217, 101, 112],
  [52, 168, 83],
];
const HAIR: Colour = [74, 52, 40];
const DARK: Colour = [52, 56, 66];
const LIGHT: Colour = [196, 202, 212];
const PROP: Colour = [251, 188, 4];

class Canvas {
  readonly data: Uint8Array;

  constructor(
    readonly width: number,
    readonly height: number,
  ) {
    this.data = new Uint8Array(width * height * 4);
  }

  /** Fills every pixel inside the bounding box for which `inside` holds. */
  private fill(x0: number, y0: number, x1: number, y1: number, colour: Colour, inside: (x: number, y: number) => boolean): void {
    for (let y = Math.max(0, Math.floor(y0)); y < Math.min(this.height, Math.ceil(y1)); y++) {
      for (let x = Math.max(0, Math.floor(x0)); x < Math.min(this.width, Math.ceil(x1)); x++) {
        if (!inside(x + 0.5, y + 0.5)) continue;
        const offset = (y * this.width + x) * 4;
        this.data.set([colour[0], colour[1], colour[2], 255], offset);
      }
    }
  }

  rect(x0: number, y0: number, x1: number, y1: number, colour: Colour): void {
    this.fill(x0, y0, x1, y1, colour, () => true);
  }

  circle(cx: number, cy: number, r: number, colour: Colour, below = -Infinity): void {
    this.fill(cx - r, Math.max(cy - r, below), cx + r, cy + r, colour, (x, y) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r);
  }

  /** A thick line with round ends, for arms. */
  capsule(ax: number, ay: number, bx: number, by: number, r: number, colour: Colour): void {
    const dx = bx - ax;
    const dy = by - ay;
    const length = dx * dx + dy * dy;
    this.fill(Math.min(ax, bx) - r, Math.min(ay, by) - r, Math.max(ax, bx) + r, Math.max(ay, by) + r, colour, (x, y) => {
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / length));
      return (x - ax - t * dx) ** 2 + (y - ay - t * dy) ** 2 <= r * r;
    });
  }
}

/**
 * Draws the placeholder for a pose. `variant` (from 1) shifts the figure slightly and changes skin and shirt colour, so
 * that the variants of a station can be told apart in the preview.
 */
export function renderPlaceholder(pose: Pose, variant: number): RgbaImage {
  const { width, height } = PLACEHOLDER_SIZE;
  const canvas = new Canvas(width, height);
  const shift = ((variant - 1) % 3) * 40 - 40;
  const cx = width / 2 + shift;
  const skin = SKIN[(variant - 1) % SKIN.length];
  const shirt = SHIRTS[(variant - 1) % SHIRTS.length];
  const hand = (x: number, y: number) => canvas.circle(x, y, 52, skin);
  const arm = (side: -1 | 1, toX: number, toY: number) => canvas.capsule(cx + side * 200, 590, toX, toY, 58, shirt);

  // A backpack hangs behind one shoulder, so it is drawn before the body.
  if (pose === "backpack") canvas.rect(cx + 190, 600, cx + 390, 960, DARK);
  canvas.circle(cx - 200, 600, 90, shirt);
  canvas.circle(cx + 200, 600, 90, shirt);
  canvas.rect(cx - 220, 520, cx + 220, height, shirt);
  canvas.rect(cx - 40, 430, cx + 40, 530, skin);
  // Hair on top, the face below it; the top of the hair lies at about 15 % of the height.
  canvas.circle(cx, 320, 136, HAIR);
  canvas.circle(cx, 345, 118, skin, 290);

  if (pose === "open-hands") {
    // Hands open and spread at about 85 % of the height, presenting what lies below.
    arm(-1, cx - 470, 1000);
    arm(1, cx + 470, 1000);
    hand(cx - 470, 1010);
    hand(cx + 470, 1010);
  } else if (pose === "backpack") {
    canvas.rect(cx + 120, 540, cx + 160, 900, DARK);
    arm(-1, cx - 300, 1020);
    arm(1, cx + 300, 1020);
    hand(cx - 300, 1030);
    hand(cx + 300, 1030);
  } else if (pose === "book") {
    arm(-1, cx - 150, 820);
    arm(1, cx + 150, 820);
    canvas.rect(cx - 160, 700, cx + 160, 900, PROP);
    canvas.rect(cx - 4, 700, cx + 4, 900, DARK);
    hand(cx - 165, 830);
    hand(cx + 165, 830);
  } else if (pose === "tool") {
    arm(-1, cx - 120, 840);
    arm(1, cx + 120, 800);
    canvas.capsule(cx - 260, 980, cx + 260, 660, 26, LIGHT);
    canvas.circle(cx + 270, 650, 60, LIGHT);
    hand(cx - 120, 850);
    hand(cx + 120, 800);
  } else {
    arm(-1, cx - 170, 900);
    arm(1, cx + 170, 900);
    canvas.rect(cx - 200, 640, cx + 200, 880, DARK);
    canvas.rect(cx - 180, 660, cx + 180, 860, LIGHT);
    canvas.rect(cx - 240, 880, cx + 240, 920, DARK);
    hand(cx - 170, 905);
    hand(cx + 170, 905);
  }
  return { width, height, data: canvas.data };
}
