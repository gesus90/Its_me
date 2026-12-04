import { deflateSync, inflateSync } from "node:zlib";

/**
 * PNG files with 8 bits per channel and an alpha channel (RGBA), the format of the AI images of the journey. Bun has
 * no image decoder; the checks of the images need the pixels, so this module reads and writes exactly this one kind
 * of PNG with Bun's built-in zlib and CRC-32.
 */

/** Pixels row by row from the top left, four bytes per pixel: red, green, blue, alpha. */
export interface RgbaImage {
  width: number;
  height: number;
  data: Uint8Array;
}

export type PngDecode = { ok: true; image: RgbaImage } | { ok: false; message: string };

/** Largest image the decoder accepts, so that a damaged or hostile file cannot take up arbitrary memory. */
export const MAX_PIXELS = 40_000_000;

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const CHANNELS = 4;

function ascii(bytes: Uint8Array, start: number, length: number): string {
  return String.fromCharCode(...bytes.subarray(start, start + length));
}

function concat(parts: readonly Uint8Array[]): Uint8Array {
  const result = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const result = new Uint8Array(12 + data.length);
  const view = new DataView(result.buffer);
  view.setUint32(0, data.length);
  result.set(new TextEncoder().encode(type), 4);
  result.set(data, 8);
  view.setUint32(8 + data.length, Bun.hash.crc32(result.subarray(4, 8 + data.length)));
  return result;
}

/** Writes an RGBA image as a PNG without filters; zlib compresses the rows. */
export function encodePng(image: RgbaImage): Uint8Array {
  const { width, height, data } = image;
  const stride = width * CHANNELS;
  const raw = new Uint8Array((stride + 1) * height);
  for (let y = 0; y < height; y++) raw.set(data.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  header[8] = 8;
  header[9] = 6;
  return concat([new Uint8Array(SIGNATURE), chunk("IHDR", header), chunk("IDAT", deflateSync(raw)), chunk("IEND", new Uint8Array(0))]);
}

function fail(message: string): PngDecode {
  return { ok: false, message };
}

/**
 * Reads a PNG with 8 bits per channel and an alpha channel, without interlacing. Every other kind of file, a damaged
 * file and an image above `MAX_PIXELS` yield a German message instead of pixels.
 */
export function decodePng(bytes: Uint8Array): PngDecode {
  if (bytes.length < SIGNATURE.length || SIGNATURE.some((value, index) => bytes[index] !== value)) return fail("Die Datei ist keine PNG-Datei.");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let header: Uint8Array | null = null;
  const parts: Uint8Array[] = [];
  for (let offset = SIGNATURE.length; offset + 12 <= bytes.length; ) {
    const length = view.getUint32(offset);
    const type = ascii(bytes, offset + 4, 4);
    if (offset + 12 + length > bytes.length) return fail("Die PNG-Datei ist unvollständig.");
    const data = bytes.subarray(offset + 8, offset + 8 + length);
    if (type === "IEND") break;
    if (type === "IHDR") header = data;
    if (type === "IDAT") parts.push(data);
    offset += 12 + length;
  }
  if (header === null || header.length !== 13) return fail("Die PNG-Datei hat keinen gültigen Kopf (IHDR).");
  const head = new DataView(header.buffer, header.byteOffset, header.byteLength);
  const width = head.getUint32(0);
  const height = head.getUint32(4);
  if (header[8] !== 8 || header[9] !== 6) return fail("Das Bild muss ein PNG mit Alphakanal und 8 Bit je Kanal sein (RGBA).");
  if (header[10] !== 0 || header[11] !== 0 || header[12] !== 0) return fail("Das PNG muss ohne Zeilensprungverfahren (Interlace) mit der üblichen Kompression gespeichert sein.");
  if (width === 0 || height === 0 || width * height > MAX_PIXELS) return fail(`Das Bild ist leer oder größer als ${MAX_PIXELS} Pixel.`);
  if (parts.length === 0) return fail("Die PNG-Datei enthält keine Bilddaten.");

  const stride = width * CHANNELS;
  let raw: Uint8Array;
  try {
    // The limit stops a small file from unpacking into far more data than the image can hold.
    raw = inflateSync(concat(parts), { maxOutputLength: (stride + 1) * height });
  } catch {
    return fail("Die Bilddaten der PNG-Datei sind beschädigt.");
  }
  if (raw.length !== (stride + 1) * height) return fail("Die Bilddaten passen nicht zur Bildgröße.");

  const data = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    if (filter > 4) return fail("Die Bilddaten enthalten eine unbekannte Filterart.");
    unfilterRow(filter, raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)), data, y * stride, stride);
  }
  return { ok: true, image: { width, height, data } };
}

/** Undoes the PNG filter of one row: none, sub, up, average or Paeth, each relative to the left and the upper pixel. */
function unfilterRow(filter: number, row: Uint8Array, data: Uint8Array, start: number, stride: number): void {
  const hasUp = start > 0;
  for (let x = 0; x < stride; x++) {
    const left = x >= CHANNELS ? data[start + x - CHANNELS] : 0;
    const up = hasUp ? data[start - stride + x] : 0;
    const upLeft = hasUp && x >= CHANNELS ? data[start - stride + x - CHANNELS] : 0;
    let predicted = 0;
    if (filter === 1) predicted = left;
    else if (filter === 2) predicted = up;
    else if (filter === 3) predicted = (left + up) >> 1;
    else if (filter === 4) predicted = paeth(left, up, upLeft);
    data[start + x] = (row[x] + predicted) & 0xff;
  }
}

function paeth(left: number, up: number, upLeft: number): number {
  const estimate = left + up - upLeft;
  const toLeft = Math.abs(estimate - left);
  const toUp = Math.abs(estimate - up);
  const toUpLeft = Math.abs(estimate - upLeft);
  if (toLeft <= toUp && toLeft <= toUpLeft) return left;
  return toUp <= toUpLeft ? up : upLeft;
}
