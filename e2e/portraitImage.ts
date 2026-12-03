import { deflateSync } from "node:zlib";

/**
 * Fictional placeholder portrait for the browser tests: a coloured silhouette, no real photo. It meets the requirements
 * for the image file from DESIGN.md (section 4, start view): 3:2 with 1800 × 1200 px, transparent background, open hands
 * with the palms up between 80 % and 91 % of the image height, a hand span of 76 % of the width with 12 % margin on both
 * sides, 15 % room above the head and a soft fade into transparency in the lowest 8 %.
 */
export const PORTRAIT_SIZE = { width: 1800, height: 1200 } as const;

/** Where the hands lie, as a share of the image: top of the fingers, bottom of the palms, outermost fingertips. */
export const HANDS = { top: 0.8, bottom: 0.91, left: 0.12, right: 0.88 } as const;

/** Colour of the hands; nothing else in the lower half of the image has it, so the tests can find them in a screenshot. */
export const HAND_COLOR = [232, 186, 146] as const;

type Rgb = readonly [number, number, number];

const SKIN: Rgb = HAND_COLOR;
const SHIRT: Rgb = [44, 62, 112];
const HAIR: Rgb = [58, 44, 36];

/** Distance of a point from the segment a–b. */
function segmentDistance(x: number, y: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - (ax + t * dx), y - (ay + t * dy));
}

function inEllipse(x: number, y: number, cx: number, cy: number, rx: number, ry: number): boolean {
  return ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
}

/** Four fingers per hand: offset of the base from the middle of the palm and how far the tip leans further outwards. */
const FINGERS = [-70, -25, 20, 65].map((offset, index) => ({ offset, lean: 28 + index * 14 }));
const FINGER_RADIUS = 14;
/** Distance from the middle of the palm to the outermost edge of the outermost finger. */
const OUTER_REACH = 65 + 28 + 3 * 14 + FINGER_RADIUS;

/** One open hand, palm up, mirrored for the right side (`side` −1 left, 1 right); `cx` is the middle of the palm. */
function inHand(x: number, y: number, cx: number, side: number): boolean {
  const { height } = PORTRAIT_SIZE;
  const palmY = height * HANDS.bottom - 45;
  if (inEllipse(x, y, cx, palmY, 100, 45)) return true;
  // The fingers spread upwards and outwards; their tips reach 80 % of the image height, the outermost the edge of the span.
  const fingers = FINGERS.map(({ offset, lean }) => ({ base: cx + side * offset, tip: cx + side * (offset + lean) }));
  const tipY = height * HANDS.top + FINGER_RADIUS;
  if (fingers.some(({ base, tip }) => segmentDistance(x, y, base, palmY - 20, tip, tipY) <= FINGER_RADIUS)) return true;
  // The thumb points towards the body.
  return segmentDistance(x, y, cx - side * 80, palmY + 5, cx - side * 140, palmY - 40) <= 16;
}

/** Colour and opacity of one pixel of the silhouette, or `null` for the transparent background. */
function pixel(x: number, y: number): Rgb | null {
  const { width, height } = PORTRAIT_SIZE;
  const middle = width / 2;
  // The outermost fingertips end exactly at 12 % and 88 % of the width: the palms are placed accordingly.
  const leftHand = width * HANDS.left + OUTER_REACH;
  const rightHand = width - leftHand;
  if (inHand(x, y, leftHand, -1) || inHand(x, y, rightHand, 1)) return SKIN;
  if (inEllipse(x, y, middle, 300, 125, 130) && y < 250) return HAIR;
  if (inEllipse(x, y, middle, 320, 120, 140)) return SKIN;
  if (x > middle - 45 && x < middle + 45 && y > 420 && y < 520) return SKIN;
  // Arms from the shoulders down and out to the wrists, then the body.
  const wristY = height * HANDS.bottom - 60;
  if (segmentDistance(x, y, middle - 230, 600, leftHand + 70, wristY) <= 55) return SHIRT;
  if (segmentDistance(x, y, middle + 230, 600, rightHand - 70, wristY) <= 55) return SHIRT;
  if (inEllipse(x, y, middle, 1150, 330, 640)) return SHIRT;
  return null;
}

const CRC_TABLE = Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set(new TextEncoder().encode(type), 4);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

/** The placeholder portrait as an RGBA PNG file. */
export function portraitPng(): Uint8Array {
  const { width, height } = PORTRAIT_SIZE;
  const fadeStart = height * 0.92;
  const rows = new Uint8Array(height * (1 + width * 4));
  for (let y = 0; y < height; y += 1) {
    const row = y * (1 + width * 4);
    // The lowest 8 % fade into transparency, so the body does not end with a hard edge.
    const fade = y < fadeStart ? 1 : (height - y) / (height - fadeStart);
    for (let x = 0; x < width; x += 1) {
      const color = pixel(x, y);
      if (color === null) continue;
      rows.set([color[0], color[1], color[2], Math.round(255 * fade)], row + 1 + x * 4);
    }
  }
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  header.set([8, 6, 0, 0, 0], 8);
  const parts = [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", header), chunk("IDAT", deflateSync(rows)), chunk("IEND", new Uint8Array())];
  const file = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    file.set(part, offset);
    offset += part.length;
  }
  return file;
}
