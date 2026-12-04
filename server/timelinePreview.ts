import { createHash } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Environment } from "./config";
import { cvFailureLines, loadCv } from "./cvFile";
import { hasKind, stationOf, type PublicStation } from "./profilePage";
import { VARIANTS_DIR } from "./timelineCommands";
import { readTimelineDir } from "./timelineConfig";
import { readManifest } from "./timelineManifest";

/**
 * Data for the preview of the image tool (`scripts/timeline-preview.mjs`): every station with a kind and its variants
 * that are not discarded, drafts and the approved one alike. The preview lies in the folder from `TIMELINE_DIR`, outside
 * the working tree, and shows each variant with the real styles of the journey at 390 and 1440 px.
 */

export const PREVIEW_DIR = "preview";

export interface PreviewVariant {
  id: string;
  status: "draft" | "approved";
  problems: string[];
  model: string;
  prompt: string;
  /** Content of the image file, or `null` if it is missing or no longer matches the checksum of the manifest. */
  bytes: Uint8Array | null;
}

export interface PreviewStation {
  /** Record ID of the station, as the image tool names it. */
  record: string;
  station: PublicStation;
  variants: PreviewVariant[];
}

export type PreviewData = { ok: true; dir: string; stations: PreviewStation[] } | { ok: false; message: string };

/** Loads stations and variants for the preview from the server configuration (`TIMELINE_DIR`, `CV_FILE`). */
export async function loadTimelinePreview(env: Environment = process.env): Promise<PreviewData> {
  const dir = readTimelineDir(env);
  if (!dir.ok) return { ok: false, message: `Konfiguration unvollständig. ${dir.message}` };
  const cv = await loadCv(env);
  if (!cv.ok) return { ok: false, message: cvFailureLines(cv).join("\n") };
  const manifest = await readManifest(dir.dir);
  if (!manifest.ok) return { ok: false, message: manifest.message };
  const stations: PreviewStation[] = [];
  for (const station of cv.cv.stations.filter(hasKind)) {
    const variants: PreviewVariant[] = [];
    for (const variant of manifest.manifest.variants) {
      if (variant.station !== station.id || variant.status === "discarded") continue;
      const file = await readFile(join(dir.dir, VARIANTS_DIR, `${variant.id}.png`)).catch(() => null);
      const intact = file !== null && createHash("sha256").update(file).digest("hex") === variant.sha256;
      variants.push({
        id: variant.id,
        status: variant.status,
        problems: intact ? variant.problems : [...variant.problems, "Die Datei fehlt oder weicht von der Prüfsumme im Manifest ab."],
        model: variant.model,
        prompt: variant.prompt,
        bytes: intact ? new Uint8Array(file) : null,
      });
    }
    stations.push({ record: station.id, station: stationOf(cv.cv, station, station.id), variants });
  }
  return { ok: true, dir: dir.dir, stations };
}

/**
 * Replaces the preview folder with the given files, readable only for the owner. Earlier previews are removed first, so
 * a discarded variant does not linger there.
 */
export async function writePreview(dir: string, files: ReadonlyMap<string, Uint8Array | string>): Promise<string> {
  const target = join(dir, PREVIEW_DIR);
  await rm(target, { recursive: true, force: true });
  await mkdir(target, { recursive: true, mode: 0o700 });
  for (const [name, content] of files) await writeFile(join(target, name), content, { mode: 0o600 });
  return target;
}
