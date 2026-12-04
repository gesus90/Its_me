import { describe, expect, test } from "bun:test";
import { encodePng, type RgbaImage } from "./png";
import { analyseImage, checkStationImage, edgeContrast, HEAD_ROOM, MAX_FRINGE, MIN_TRANSPARENT, SIDE_MARGIN, STATION_IMAGE_MIN } from "./timelineImage";
import { renderPlaceholder } from "./timelinePlaceholder";

// Checks of the AI images on fictional pixel images: small images for the rules on the pixels, which work with shares of
// the size, and full-size images for format and size.

type Rgba = [number, number, number, number];

/** An image of the given size, transparent except where `paint` returns a colour. */
function image(width: number, height: number, paint: (x: number, y: number) => Rgba | null): RgbaImage {
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const colour = paint(x, y);
      if (colour !== null) data.set(colour, (y * width + x) * 4);
    }
  }
  return { width, height, data };
}

const BLUE: Rgba = [66, 133, 244, 255];

/** A coloured block in the middle with room above it and at the sides, ending at the bottom edge like a body. */
function figure(x0 = 100, x1 = 200, top = 40, colour: Rgba = BLUE, width = 300, height = 200): RgbaImage {
  return image(width, height, (x, y) => (x >= x0 && x < x1 && y >= top ? colour : null));
}

describe("Prüfung der Pixel", () => {
  test("eine freigestellte, farbige Figur mit Luft über dem Kopf und an den Seiten besteht", () => {
    expect(analyseImage(figure())).toEqual([]);
    expect([HEAD_ROOM, SIDE_MARGIN, MIN_TRANSPARENT, MAX_FRINGE]).toEqual([0.08, 0.02, 0.2, 48]);
  });

  test("ohne sichtbare Figur gibt es nur diese Meldung", () => {
    expect(analyseImage(image(30, 20, () => [255, 0, 0, 8]))).toEqual(["Das Bild enthält keine sichtbare Figur."]);
  });

  test("ein nicht freigestelltes Bild fällt durch", () => {
    const filled = image(300, 200, (x, y) => (x >= 10 && x < 290 && y >= 20 ? BLUE : [20, 20, 20, 1]));
    expect(analyseImage(filled)).toEqual(["Das Bild ist nicht freigestellt: Höchstens 0 % der Fläche sind vollständig transparent, nötig sind 20 %."]);
  });

  test("zu wenig Luft über dem Kopf und eine Figur am Rand fallen durch", () => {
    expect(analyseImage(figure(100, 200, 10))).toEqual(["Über dem Kopf fehlt Luft: Die Figur beginnt bei 5 % der Bildhöhe, nötig sind mindestens 8 %."]);
    const side = "Die Figur stößt an den linken oder rechten Rand; Kopf und Hände müssen unbeschnitten sein, mit 2 % Rand.";
    expect(analyseImage(figure(5, 100))).toEqual([side]);
    expect(analyseImage(figure(200, 295))).toEqual([side]);
    // Faint pixels at the edge are invisible and do not count.
    expect(analyseImage(image(300, 200, (x, y) => (x >= 100 && x < 200 && y >= 40 ? BLUE : x === 0 ? [255, 255, 255, 8] : null)))).toEqual([]);
  });

  test("ein graues oder nur halbtransparentes Bild wirkt gefiltert", () => {
    const grey = "Das Bild wirkt grau oder gefiltert; es muss farbig und ohne Filter sein.";
    expect(analyseImage(figure(100, 200, 40, [128, 128, 140, 255]))).toEqual([grey]);
    expect(analyseImage(figure(100, 200, 40, [66, 133, 244, 200]))).toEqual([grey]);
  });

  test("ein heller Saum um die Figur ist ein Farbrand", () => {
    const seam = image(300, 200, (x, y) => {
      if (x < 100 || x >= 200 || y < 40) return null;
      return x < 102 || x >= 198 || y < 42 ? [250, 250, 250, 160] : BLUE;
    });
    expect(edgeContrast(seam)).toBe(122);
    expect(analyseImage(seam)).toEqual(["Die Kanten haben einen Farbsaum: Der Rand der Figur weicht im Mittel um 122 von der Farbe dahinter ab, erlaubt sind 48."]);
    expect(edgeContrast(figure())).toBe(0);
    // A figure that reaches the left and right edge has its band there as well.
    expect(edgeContrast(image(10, 10, (x, y) => (y >= 3 ? BLUE : null)))).toBe(0);
  });

  test("ohne Kante oder ohne Band dahinter gibt es keinen Wert für den Farbrand", () => {
    expect(edgeContrast(image(10, 10, () => BLUE))).toBeNull();
    expect(edgeContrast(image(10, 10, (x) => (x === 5 ? BLUE : null)))).toBeNull();
  });
});

describe("Prüfung der Datei", () => {
  test("der Platzhalter in 3:2 mit 1800 × 1200 px besteht", () => {
    expect(checkStationImage(encodePng(renderPlaceholder("open-hands", 1)))).toEqual({ ok: true, width: 1800, height: 1200 });
    expect(STATION_IMAGE_MIN).toEqual({ width: 1800, height: 1200 });
  });

  test("keine PNG-Datei, falsches Format und zu kleine Bilder fallen durch", () => {
    expect(checkStationImage(new TextEncoder().encode("kein Bild"))).toEqual({ ok: false, problems: ["Die Datei ist keine PNG-Datei."] });
    const square = figure(500, 1300, 200, BLUE, 1800, 1800);
    expect(checkStationImage(encodePng(square))).toEqual({ ok: false, problems: ["Das Bild muss im Format 3:2 sein, es hat 1800 × 1800 px."] });
    expect(checkStationImage(encodePng(figure()))).toEqual({ ok: false, problems: ["Das Bild muss mindestens 1800 × 1200 px groß sein, es hat 300 × 200 px."] });
  });
});
