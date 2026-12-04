import { describe, expect, test } from "bun:test";
import { deflateSync } from "node:zlib";
import { decodePng, encodePng, MAX_PIXELS, type RgbaImage } from "./png";

// Reading and writing the one kind of PNG the AI images of the journey use: 8 bits per channel with alpha (RGBA).

/** A small image with varied pixels, so that every PNG filter has something to predict. */
function sample(width = 6, height = 5): RgbaImage {
  const data = new Uint8Array(width * height * 4);
  for (let index = 0; index < data.length; index++) data[index] = (index * 37 + ((index >> 2) % 7) * 91) % 256;
  return { width, height, data };
}

function chunk(type: string, data: Uint8Array | number[]): Uint8Array {
  const bytes = new Uint8Array(12 + data.length);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, data.length);
  bytes.set(new TextEncoder().encode(type), 4);
  bytes.set(data, 8);
  view.setUint32(8 + data.length, Bun.hash.crc32(bytes.subarray(4, 8 + data.length)));
  return bytes;
}

function header(width: number, height: number, depth = 8, colour = 6, compression = 0, filter = 0, interlace = 0): Uint8Array {
  const bytes = new Uint8Array(13);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  bytes.set([depth, colour, compression, filter, interlace], 8);
  return bytes;
}

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function file(...chunks: Uint8Array[]): Uint8Array {
  return new Uint8Array([...SIGNATURE, ...chunks.flatMap((part) => Array.from(part))]);
}

function paeth(left: number, up: number, upLeft: number): number {
  const estimate = left + up - upLeft;
  const [toLeft, toUp, toUpLeft] = [Math.abs(estimate - left), Math.abs(estimate - up), Math.abs(estimate - upLeft)];
  if (toLeft <= toUp && toLeft <= toUpLeft) return left;
  return toUp <= toUpLeft ? up : upLeft;
}

/** Encodes the rows with the given filter per row, as other encoders do, to check that every filter is undone. */
function filtered(image: RgbaImage, filters: number[]): Uint8Array {
  const stride = image.width * 4;
  const raw: number[] = [];
  for (let y = 0; y < image.height; y++) {
    const filter = filters[y % filters.length];
    raw.push(filter);
    for (let x = 0; x < stride; x++) {
      const at = (dx: number, dy: number) => (x + dx >= 0 && y + dy >= 0 ? image.data[(y + dy) * stride + x + dx] : 0);
      const [value, left, up, upLeft] = [at(0, 0), at(-4, 0), at(0, -1), at(-4, -1)];
      const predicted = [0, left, up, (left + up) >> 1, paeth(left, up, upLeft)][filter];
      raw.push((value - predicted + 256) % 256);
    }
  }
  return file(chunk("IHDR", header(image.width, image.height)), chunk("IDAT", deflateSync(new Uint8Array(raw))), chunk("IEND", []));
}

describe("PNG mit Alphakanal", () => {
  test("geschriebene Bilder werden unverändert gelesen", () => {
    const image = sample();
    expect(decodePng(encodePng(image))).toEqual({ ok: true, image });
  });

  test("jede Filterart der Zeilen wird rückgängig gemacht, auch mit mehreren Datenblöcken und ohne Abschluss", () => {
    const image = sample(7, 6);
    for (const filters of [[0], [1], [2], [3], [4], [4, 3, 2, 1, 0]]) expect(decodePng(filtered(image, filters))).toEqual({ ok: true, image });
    // The image data may be split across several IDAT chunks, and other chunks are skipped.
    const raw = filtered(image, [2]);
    const data = raw.subarray(8 + 25 + 8, raw.length - 12 - 4);
    const split = file(chunk("IHDR", header(7, 6)), chunk("tEXt", new TextEncoder().encode("Kommentar")), chunk("IDAT", data.subarray(0, 10)), chunk("IDAT", data.subarray(10)));
    expect(decodePng(split)).toEqual({ ok: true, image });
  });

  test("andere Dateien und beschädigte PNGs ergeben eine Meldung statt Pixeln", () => {
    const image = sample(2, 2);
    const rows = deflateSync(new Uint8Array(2 * (2 * 4 + 1)));
    const cases: [Uint8Array, string][] = [
      [new Uint8Array([0x89, 0x50]), "Die Datei ist keine PNG-Datei."],
      [new TextEncoder().encode("GIF89a, kein PNG"), "Die Datei ist keine PNG-Datei."],
      [file(chunk("IHDR", header(2, 2))).subarray(0, 19), "Die PNG-Datei hat keinen gültigen Kopf (IHDR)."],
      [file(chunk("IHDR", header(2, 2)).subarray(0, 15)), "Die PNG-Datei ist unvollständig."],
      [file(chunk("IDAT", rows), chunk("IEND", [])), "Die PNG-Datei hat keinen gültigen Kopf (IHDR)."],
      [file(chunk("IHDR", header(2, 2).subarray(0, 12)), chunk("IDAT", rows)), "Die PNG-Datei hat keinen gültigen Kopf (IHDR)."],
      [file(chunk("IHDR", header(2, 2, 16)), chunk("IDAT", rows)), "Das Bild muss ein PNG mit Alphakanal und 8 Bit je Kanal sein (RGBA)."],
      [file(chunk("IHDR", header(2, 2, 8, 2)), chunk("IDAT", rows)), "Das Bild muss ein PNG mit Alphakanal und 8 Bit je Kanal sein (RGBA)."],
      [file(chunk("IHDR", header(2, 2, 8, 6, 1)), chunk("IDAT", rows)), "Das PNG muss ohne Zeilensprungverfahren (Interlace) mit der üblichen Kompression gespeichert sein."],
      [file(chunk("IHDR", header(2, 2, 8, 6, 0, 1)), chunk("IDAT", rows)), "Das PNG muss ohne Zeilensprungverfahren (Interlace) mit der üblichen Kompression gespeichert sein."],
      [file(chunk("IHDR", header(2, 2, 8, 6, 0, 0, 1)), chunk("IDAT", rows)), "Das PNG muss ohne Zeilensprungverfahren (Interlace) mit der üblichen Kompression gespeichert sein."],
      [file(chunk("IHDR", header(0, 2)), chunk("IDAT", rows)), `Das Bild ist leer oder größer als ${MAX_PIXELS} Pixel.`],
      [file(chunk("IHDR", header(2, 0)), chunk("IDAT", rows)), `Das Bild ist leer oder größer als ${MAX_PIXELS} Pixel.`],
      [file(chunk("IHDR", header(10000, 5000)), chunk("IDAT", rows)), `Das Bild ist leer oder größer als ${MAX_PIXELS} Pixel.`],
      [file(chunk("IHDR", header(2, 2)), chunk("IEND", [])), "Die PNG-Datei enthält keine Bilddaten."],
      [file(chunk("IHDR", header(2, 2)), chunk("IDAT", [1, 2, 3, 4])), "Die Bilddaten der PNG-Datei sind beschädigt."],
      [file(chunk("IHDR", header(2, 2)), chunk("IDAT", deflateSync(new Uint8Array(5)))), "Die Bilddaten passen nicht zur Bildgröße."],
      [file(chunk("IHDR", header(2, 2)), chunk("IDAT", deflateSync(new Uint8Array(500)))), "Die Bilddaten der PNG-Datei sind beschädigt."],
      [file(chunk("IHDR", header(2, 2)), chunk("IDAT", deflateSync(new Uint8Array([5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])))), "Die Bilddaten enthalten eine unbekannte Filterart."],
    ];
    for (const [bytes, message] of cases) expect(decodePng(bytes)).toEqual({ ok: false, message });
    expect(decodePng(encodePng(image)).ok).toBe(true);
  });
});
