import { decodePng, type RgbaImage } from "./png";

/**
 * Checks of an AI image for a station of the journey before it can be approved and before the build delivers it. The
 * requirements follow the design of the journey and of the portrait on the start page: a cut-out colour image without a
 * filter, 3:2, at least 1800 × 1200 px, a transparent PNG with head and hands uncut and room above the head. The pose
 * itself is judged by the person in the preview; these checks find what can be measured on the pixels.
 */

/** Smallest accepted size; the journey shows the image at up to 440 × 293 CSS pixels, also on 3x screens. */
export const STATION_IMAGE_MIN = { width: 1800, height: 1200 } as const;
/** Room above the head as a share of the image height. */
export const HEAD_ROOM = 0.08;
/** Free margin on the left and right as a share of the image width; nothing may touch these edges. */
export const SIDE_MARGIN = 0.02;
/** At least this share of the image is fully transparent, otherwise it is not cut out. */
export const MIN_TRANSPARENT = 0.2;
/** A pixel with an alpha value above this counts as visible. */
export const VISIBLE_ALPHA = 8;
/** Distance between the strongest and weakest colour channel from which an opaque pixel counts as coloured. */
export const COLOURFUL_CHROMA = 24;
/** At least this share of the opaque pixels is coloured, otherwise the image looks grey or filtered. */
export const MIN_COLOURFUL = 0.1;
/** Largest mean difference per colour channel between the edge of the figure and the pixels two to four steps inside. */
export const MAX_FRINGE = 48;

/** Result of the checks: the size, or every requirement the image does not meet, as German messages. */
export type ImageCheck = { ok: true; width: number; height: number } | { ok: false; problems: string[] };

/** Checks the file of an AI image: format and size from the PNG, then the pixels (`analyseImage`). */
export function checkStationImage(bytes: Uint8Array): ImageCheck {
  const decoded = decodePng(bytes);
  if (!decoded.ok) return { ok: false, problems: [decoded.message] };
  const { width, height } = decoded.image;
  const size = `${width} × ${height} px`;
  const problems: string[] = [];
  if (Math.abs(width / height - 1.5) > 0.015) problems.push(`Das Bild muss im Format 3:2 sein, es hat ${size}.`);
  if (width < STATION_IMAGE_MIN.width || height < STATION_IMAGE_MIN.height) {
    problems.push(`Das Bild muss mindestens ${STATION_IMAGE_MIN.width} × ${STATION_IMAGE_MIN.height} px groß sein, es hat ${size}.`);
  }
  problems.push(...analyseImage(decoded.image));
  return problems.length === 0 ? { ok: true, width, height } : { ok: false, problems };
}

function percent(share: number): string {
  return `${Math.floor(share * 1000) / 10} %`;
}

/**
 * Checks the pixels, independent of the size: the alpha channel (cut out, nothing visible above the head and at the
 * sides), colour instead of grey and the edges for colour fringes. Returns the German messages of all unmet rules.
 */
export function analyseImage(image: RgbaImage): string[] {
  const { width, height, data } = image;
  const total = width * height;
  let transparent = 0;
  let opaque = 0;
  let colourful = 0;
  let top = height;
  let left = width;
  let right = -1;
  for (let index = 0; index < total; index++) {
    const offset = index * 4;
    const alpha = data[offset + 3];
    if (alpha === 0) transparent++;
    if (alpha <= VISIBLE_ALPHA) continue;
    const x = index % width;
    top = Math.min(top, (index - x) / width);
    left = Math.min(left, x);
    right = Math.max(right, x);
    if (alpha < 250) continue;
    opaque++;
    const [red, green, blue] = [data[offset], data[offset + 1], data[offset + 2]];
    if (Math.max(red, green, blue) - Math.min(red, green, blue) >= COLOURFUL_CHROMA) colourful++;
  }
  if (right < 0) return ["Das Bild enthält keine sichtbare Figur."];

  const problems: string[] = [];
  if (transparent / total < MIN_TRANSPARENT) {
    problems.push(`Das Bild ist nicht freigestellt: Höchstens ${percent(transparent / total)} der Fläche sind vollständig transparent, nötig sind ${percent(MIN_TRANSPARENT)}.`);
  }
  if (top < Math.ceil(height * HEAD_ROOM)) {
    problems.push(`Über dem Kopf fehlt Luft: Die Figur beginnt bei ${percent(top / height)} der Bildhöhe, nötig sind mindestens ${percent(HEAD_ROOM)}.`);
  }
  const margin = Math.ceil(width * SIDE_MARGIN);
  if (left < margin || right > width - 1 - margin) {
    problems.push(`Die Figur stößt an den linken oder rechten Rand; Kopf und Hände müssen unbeschnitten sein, mit ${percent(SIDE_MARGIN)} Rand.`);
  }
  if (opaque === 0 || colourful / opaque < MIN_COLOURFUL) problems.push("Das Bild wirkt grau oder gefiltert; es muss farbig und ohne Filter sein.");
  const fringe = edgeContrast(image);
  if (fringe !== null && fringe > MAX_FRINGE) {
    problems.push(`Die Kanten haben einen Farbsaum: Der Rand der Figur weicht im Mittel um ${fringe} von der Farbe dahinter ab, erlaubt sind ${MAX_FRINGE}.`);
  }
  return problems;
}

/**
 * Largest mean difference of a colour channel between the edge of the figure and the band directly inside it. The edge
 * are the visible pixels next to an invisible one; the band are the visible pixels two to four steps further inside. A
 * cut-out with a halo of the former background, such as a light seam or a green shimmer, has an edge in another colour
 * than the figure behind it. `null` if the image has no such edge or no band.
 */
export function edgeContrast(image: RgbaImage): number | null {
  const { width, height, data } = image;
  const total = width * height;
  const visible = (index: number) => data[index * 4 + 3] > VISIBLE_ALPHA;
  const distance = new Uint8Array(total);
  const queue = new Int32Array(total);
  let tail = 0;
  for (let index = 0; index < total; index++) {
    if (!visible(index)) continue;
    const x = index % width;
    const nextToInvisible = (x > 0 && !visible(index - 1)) || (x < width - 1 && !visible(index + 1)) || (index >= width && !visible(index - width)) || (index < total - width && !visible(index + width));
    if (nextToInvisible) {
      distance[index] = 1;
      queue[tail++] = index;
    }
  }
  for (let head = 0; head < tail; head++) {
    const index = queue[head];
    if (distance[index] >= 4) continue;
    const x = index % width;
    for (const next of [x > 0 ? index - 1 : -1, x < width - 1 ? index + 1 : -1, index - width, index + width]) {
      if (next < 0 || next >= total || distance[next] !== 0 || !visible(next)) continue;
      distance[next] = distance[index] + 1;
      queue[tail++] = next;
    }
  }
  const sums = { edge: [0, 0, 0, 0], inner: [0, 0, 0, 0] };
  for (let head = 0; head < tail; head++) {
    const index = queue[head];
    const sum = distance[index] === 1 ? sums.edge : sums.inner;
    for (let channel = 0; channel < 3; channel++) sum[channel] += data[index * 4 + channel];
    sum[3]++;
  }
  if (sums.edge[3] === 0 || sums.inner[3] === 0) return null;
  return Math.round(Math.max(...[0, 1, 2].map((channel) => Math.abs(sums.edge[channel] / sums.edge[3] - sums.inner[channel] / sums.inner[3]))));
}
