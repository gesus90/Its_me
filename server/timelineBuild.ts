import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Environment } from "./config";
import type { JourneyStation } from "./profilePage";
import { VARIANTS_DIR } from "./timelineCommands";
import { readTimelineDir } from "./timelineConfig";
import { checkStationImage } from "./timelineImage";
import { readManifest } from "./timelineManifest";

/**
 * The approved AI images for the build. Only a variant the person has approved one by one reaches the site, and only at
 * the station it was made for, through the station ID: the build maps the record ID from the manifest to the neutral ID
 * of the station on the journey. Drafts, discarded variants, reference photos and the manifest itself never leave the
 * folder from `TIMELINE_DIR`.
 */

/** An approved image for a station of the journey, under the neutral station ID (`station-2`). */
export interface JourneyImage {
  station: string;
  /** Technical ID of the variant, for the messages of the build. */
  variant: string;
  bytes: Uint8Array;
}

export type JourneyImagesResult = { ok: true; images: JourneyImage[]; outside: number } | { ok: false; message: string };

/**
 * The approved images for the stations of the journey. Without `TIMELINE_DIR` the build reads no folder at all, so a
 * build on another machine or in CI never depends on local images. Every approved file must still match the checksum
 * in the manifest and meet every requirement (`checkStationImage`); otherwise the build stops instead of delivering a
 * changed or broken image. `outside` counts approved images whose station is not on the journey (not approved for the
 * profile or without a kind); they stay out.
 */
export async function approvedJourneyImages(env: Environment, stations: readonly JourneyStation[]): Promise<JourneyImagesResult> {
  if ((env.TIMELINE_DIR?.trim() ?? "") === "") return { ok: true, images: [], outside: 0 };
  const dir = readTimelineDir(env);
  if (!dir.ok) return { ok: false, message: dir.message };
  const manifest = await readManifest(dir.dir);
  if (!manifest.ok) return { ok: false, message: manifest.message };
  const images: JourneyImage[] = [];
  let outside = 0;
  for (const variant of manifest.manifest.variants.filter((entry) => entry.status === "approved")) {
    const station = stations.find((entry) => entry.record === variant.station);
    if (station === undefined) {
      outside++;
      continue;
    }
    const bytes = await readFile(join(dir.dir, VARIANTS_DIR, `${variant.id}.png`)).catch(() => null);
    if (bytes === null) return { ok: false, message: `Die Datei des freigegebenen Bildes ${variant.id} fehlt.` };
    if (createHash("sha256").update(bytes).digest("hex") !== variant.sha256) return { ok: false, message: `Das freigegebene Bild ${variant.id} weicht von der Prüfsumme im Manifest ab.` };
    const check = checkStationImage(new Uint8Array(bytes));
    if (!check.ok) return { ok: false, message: `Das freigegebene Bild ${variant.id} erfüllt die Anforderungen nicht. ${check.problems.join(" ")}` };
    images.push({ station: station.station.id, variant: variant.id, bytes: new Uint8Array(bytes) });
  }
  return { ok: true, images, outside };
}
