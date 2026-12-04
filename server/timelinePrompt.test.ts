import { describe, expect, test } from "bun:test";
import { STATION_KINDS } from "./cv";
import { encodePng } from "./png";
import { checkStationImage } from "./timelineImage";
import { PLACEHOLDER_MODEL, PLACEHOLDER_SIZE, renderPlaceholder } from "./timelinePlaceholder";
import { POSE_LABELS, POSES, poseOf, promptFor } from "./timelinePrompt";

// Poses, prompts and the local placeholder of the image tool.

describe("Pose und Prompt je Station", () => {
  test("die Pose folgt der Art der Station; eine laufende Station zeigt heute mit offenen Händen", () => {
    expect(STATION_KINDS.map((kind) => poseOf({ kind, to: "2020-01" }))).toEqual(["backpack", "book", "tool", "laptop"]);
    for (const kind of STATION_KINDS) expect(poseOf({ kind, to: null })).toBe("open-hands");
    expect(Object.keys(POSE_LABELS)).toEqual([...POSES]);
    expect(POSE_LABELS["open-hands"]).toBe("offene Hände");
  });

  test("der Prompt verlangt Freistellung, Farbe ohne Filter, 3:2, Kopf und Hände und nennt keine persönlichen Daten", () => {
    const prompt = promptFor("backpack", 2, 3);
    for (const part of ["reference photos", "fully transparent background", "without shadow, frame, text or filter", "3:2", "Head and both hands fully visible", "at least 8 % empty space above the head", "backpack", "Variant 2 of 3"]) {
      expect(prompt).toContain(part);
    }
    // Every pose has its own scene; the prompts differ only in it.
    expect(new Set(POSES.map((pose) => promptFor(pose, 1, 1))).size).toBe(POSES.length);
    for (const [pose, word] of [["book", "book"], ["tool", "tool"], ["laptop", "laptop"], ["open-hands", "open, spread hands"]] as const) expect(promptFor(pose, 1, 1)).toContain(word);
  });
});

describe("Lokaler Platzhalter", () => {
  test("jede Pose und jede Variante ist ein freigestelltes 3:2-Bild, das alle Prüfungen besteht", () => {
    for (const pose of POSES) {
      for (const variant of [1, 2, 3, 4]) expect({ pose, variant, check: checkStationImage(encodePng(renderPlaceholder(pose, variant))) }).toEqual({ pose, variant, check: { ok: true, width: 1800, height: 1200 } });
    }
    expect(PLACEHOLDER_SIZE).toEqual({ width: 1800, height: 1200 });
    expect(PLACEHOLDER_MODEL).toBe("platzhalter-silhouette-1");
  });

  test("Posen und Varianten unterscheiden sich sichtbar", () => {
    const hash = (bytes: Uint8Array) => new Bun.CryptoHasher("sha256").update(bytes).digest("hex");
    const images = POSES.flatMap((pose) => [1, 2].map((variant) => hash(renderPlaceholder(pose, variant).data)));
    expect(new Set(images).size).toBe(images.length);
  });
});
