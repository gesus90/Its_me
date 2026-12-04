import { createHash } from "node:crypto";
import { chmod, mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import { dirname, extname, join } from "node:path";
import { describePublicProfile, type PublicProfile } from "./profilePage";
import { describeStartPageName, loadStartPage, type StartPageName } from "./startPage";
import { MANIFEST_FILE, readManifest } from "./timelineManifest";

/**
 * The production data store (`SITE_DATA_DIR`). It keeps approved content and private originals apart:
 * - `published/` holds exactly what a release may use: the CV file with its approvals (`cv.jsonl`), the approved main
 *   portrait (`portrait.webp` or `portrait.png`) and the approved images of the journey with their approvals
 *   (`timeline/`, written by `publish-timeline`). The production build reads a copy of it and never writes into it.
 * - `private/` holds the private originals, for example source documents, reference photos and the working folder of
 *   the image tool. No release and no build reads it; only the backup includes it.
 * Its data revision is the SHA-256 over the paths and checksums of all files in `published/`; a release is bound to it.
 */

export const PUBLISHED_DIR = "published";
export const PRIVATE_DIR = "private";
export const CV_NAME = "cv.jsonl";
export const TIMELINE_NAME = "timeline";

/**
 * File names of the approved main portrait, in the order the build looks for them. They equal `PORTRAIT_FILES` in
 * `src/portrait.ts`; the backend containers see only `server/`, so this module cannot import it (a frontend test
 * compares both).
 */
export const PORTRAIT_NAMES = ["portrait.webp", "portrait.png"] as const;

/** The only entries `published/` may contain; everything else, including hidden files and links, stops a release. */
const ALLOWED_FILES = [/^cv\.jsonl$/, /^portrait\.(webp|png)$/, /^timeline\/manifest\.json$/, /^timeline\/variants\/v-[0-9a-f]{12}\.png$/];
const ALLOWED_DIRS = new Set([TIMELINE_NAME, `${TIMELINE_NAME}/variants`]);

/** A file of the published area with its checksum. The bytes stay in memory, so the copy for the build is exactly what was checked. */
export interface DataFile {
  path: string;
  size: number;
  sha256: string;
  bytes: Uint8Array;
}

export type ScanResult = { ok: true; files: DataFile[] } | { ok: false; message: string };

/** What a release built from a checked data state shows, described without values except the approved display name. */
export interface DataSummary {
  /** SHA-256 over the paths and checksums of all published files. */
  revision: string;
  files: DataFile[];
  name: StartPageName;
  profile: PublicProfile | null;
  /** File name of the approved main portrait, or `null`. */
  portrait: string | null;
  images: number;
}

export type DataCheck = { ok: true; summary: DataSummary } | { ok: false; message: string };

export function sha256(bytes: Uint8Array | string): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export function errorCode(error: unknown): string {
  return String((error as { code?: unknown }).code);
}

/** The first 16 hex digits of a data revision, as they appear in release IDs and messages. */
export function shortRevision(revision: string): string {
  return revision.slice(0, 16);
}

/** Data revision of a set of files: independent of the order in which they were read, changed by every byte and every rename. */
export function dataRevision(files: readonly Pick<DataFile, "path" | "sha256">[]): string {
  return sha256([...files].sort((a, b) => (a.path < b.path ? -1 : 1)).map((file) => `${file.path}\0${file.sha256}\n`).join(""));
}

/** Kind of an entry that does not belong into `published/`, for messages that never name the file itself. */
function entryKind(path: string, isFile: boolean, isDirectory: boolean): string {
  if (isDirectory) return "Ordner";
  if (!isFile) return "Verknüpfung oder Sonderdatei";
  return extname(path) === "" ? "Datei ohne Endung" : `Datei mit Endung ${extname(path).toLowerCase()}`;
}

/**
 * Reads every file of the published area with its checksum. A missing folder, an unreadable entry or any entry outside
 * the allowed layout ends the scan; the message names counts and kinds, never file names.
 */
export async function scanPublished(dir: string): Promise<ScanResult> {
  const files: DataFile[] = [];
  const unexpected: string[] = [];
  const walk = async (folder: string): Promise<string | null> => {
    const entries = await readdir(join(dir, folder), { withFileTypes: true }).catch((error: unknown) => errorCode(error));
    if (typeof entries === "string") return entries;
    for (const entry of entries) {
      const path = folder === "" ? entry.name : `${folder}/${entry.name}`;
      if (entry.isDirectory() && ALLOWED_DIRS.has(path)) {
        const failed = await walk(path);
        if (failed !== null) return failed;
      } else if (entry.isFile() && ALLOWED_FILES.some((pattern) => pattern.test(path))) {
        const bytes = new Uint8Array(await readFile(join(dir, path)));
        files.push({ path, size: bytes.length, sha256: sha256(bytes), bytes });
      } else {
        unexpected.push(entryKind(path, entry.isFile(), entry.isDirectory()));
      }
    }
    return null;
  };
  const failed = await walk("");
  if (failed === "ENOENT") return { ok: false, message: `Der Ordner ${PUBLISHED_DIR} fehlt im Datenbestand. Zuerst init ausführen und die freigegebenen Inhalte dort ablegen.` };
  if (failed !== null) return { ok: false, message: `Der Ordner ${PUBLISHED_DIR} ist nicht vollständig lesbar (${failed}).` };
  if (unexpected.length > 0) {
    return {
      ok: false,
      message: `Der Ordner ${PUBLISHED_DIR} enthält ${unexpected.length} ${unexpected.length === 1 ? "nicht zulässigen Eintrag" : "nicht zulässige Einträge"} (${[...new Set(unexpected)].sort().join(", ")}). Dorthin gehören nur ${CV_NAME}, ${PORTRAIT_NAMES.join(" oder ")} und ${TIMELINE_NAME}/ aus publish-timeline; private Originale gehören nach ${PRIVATE_DIR}/.`,
    };
  }
  files.sort((a, b) => (a.path < b.path ? -1 : 1));
  return { ok: true, files };
}

/** Writes the checked files into a private folder for the build, readable only for the owner. */
export async function writeSnapshot(files: readonly DataFile[], target: string): Promise<void> {
  for (const file of files) {
    const path = join(target, file.path);
    await mkdir(dirname(path), { recursive: true, mode: 0o700 });
    await writeFile(path, file.bytes, { mode: 0o600 });
  }
}

/**
 * Checks a copy of the published area as the production build will see it: the CV file must exist and be valid (no
 * fallback to the fictional template), at most one main portrait, the images of the journey only with their approvals,
 * every approved image unchanged, valid and at a station on the journey. Any gap stops the release instead of
 * delivering a page with sample data, a hidden station's image or a changed picture.
 */
export async function checkSnapshot(snapshot: string, files: DataFile[]): Promise<DataCheck> {
  const paths = new Set(files.map((file) => file.path));
  if (!paths.has(CV_NAME)) {
    return { ok: false, message: `Die Lebenslaufdatei ${CV_NAME} fehlt im Ordner ${PUBLISHED_DIR}. Ohne sie bricht die Veröffentlichung ab, statt eine Seite mit Beispieldaten auszuliefern.` };
  }
  const portraits = PORTRAIT_NAMES.filter((name) => paths.has(name));
  if (portraits.length > 1) return { ok: false, message: `Im Ordner ${PUBLISHED_DIR} liegen ${PORTRAIT_NAMES.join(" und ")}. Freigegeben ist genau ein Hauptporträt; das andere gehört nach ${PRIVATE_DIR}/.` };
  const timeline = files.filter((file) => file.path.startsWith(`${TIMELINE_NAME}/`));
  if (timeline.length > 0) {
    const problem = await checkTimeline(join(snapshot, TIMELINE_NAME), timeline);
    if (problem !== null) return { ok: false, message: `Bilder der Reise: ${problem}` };
  }
  const start = await loadStartPage({ CV_FILE: join(snapshot, CV_NAME), TIMELINE_DIR: timeline.length > 0 ? join(snapshot, TIMELINE_NAME) : "" });
  if (!start.ok) return { ok: false, message: start.message };
  if (start.outsideImages > 0) {
    return {
      ok: false,
      message: `Bilder der Reise: ${start.outsideImages} ${start.outsideImages === 1 ? "freigegebenes Bild gehört" : "freigegebene Bilder gehören"} zu keiner Station der Reise (Station ohne Art oder ohne Freigabe für das Profil). publish-timeline erneut ausführen.`,
    };
  }
  return { ok: true, summary: { revision: dataRevision(files), files, name: start.name, profile: start.profile, portrait: portraits[0] ?? null, images: start.images.length } };
}

/** The published images of the journey carry only approved variants, each with its entry in the manifest. */
async function checkTimeline(dir: string, files: DataFile[]): Promise<string | null> {
  if (!files.some((file) => file.path === `${TIMELINE_NAME}/${MANIFEST_FILE}`)) return `Der Ordner ${TIMELINE_NAME} enthält Bilder, aber kein Manifest mit ihren Freigaben. publish-timeline erneut ausführen.`;
  const manifest = await readManifest(dir);
  if (!manifest.ok) return manifest.message;
  const drafts = manifest.manifest.variants.filter((variant) => variant.status !== "approved").length;
  if (drafts > 0) return `Das Manifest enthält ${drafts} nicht freigegebene ${drafts === 1 ? "Variante" : "Varianten"}. publish-timeline übernimmt nur freigegebene Bilder.`;
  const approved = new Set(manifest.manifest.variants.map((variant) => `${TIMELINE_NAME}/variants/${variant.id}.png`));
  const loose = files.filter((file) => file.path.endsWith(".png") && !approved.has(file.path)).length;
  if (loose > 0) return `${loose} ${loose === 1 ? "Bild hat" : "Bilder haben"} keine Freigabe im Manifest. publish-timeline erneut ausführen.`;
  return null;
}

/**
 * Checks that the data store is accessible only for its owner, reads the published area, writes the copy for the build
 * into `snapshot` and checks it. The data store itself is only read.
 */
export async function readDataState(dataDir: string, snapshot: string): Promise<DataCheck> {
  const info = await stat(dataDir).catch((error: unknown) => errorCode(error));
  if (typeof info === "string") {
    return { ok: false, message: info === "ENOENT" ? "Der Datenbestand fehlt. Zuerst init ausführen und die freigegebenen Inhalte ablegen." : `Der Datenbestand ist nicht lesbar (${info}).` };
  }
  if ((info.mode & 0o077) !== 0) {
    return { ok: false, message: `Der Datenbestand ist für andere Konten zugänglich (Modus ${(info.mode & 0o777).toString(8)}). Er muss mit chmod 700 nur für sein Konto lesbar sein.` };
  }
  const scan = await scanPublished(join(dataDir, PUBLISHED_DIR));
  if (!scan.ok) return scan;
  await mkdir(snapshot, { recursive: true, mode: 0o700 });
  await chmod(snapshot, 0o700);
  await writeSnapshot(scan.files, snapshot);
  return checkSnapshot(snapshot, scan.files);
}

/** Lines that describe a checked data state: revision, title, profile, portrait and images, without values from the CV file. */
export function describeData(summary: DataSummary): string[] {
  const images = summary.images === 0 ? "keine" : `${summary.images} ${summary.images === 1 ? "freigegebenes Bild" : "freigegebene Bilder"}`;
  return [
    `Datenstand ${shortRevision(summary.revision)}: ${summary.files.length} ${summary.files.length === 1 ? "Datei" : "Dateien"} im Ordner ${PUBLISHED_DIR}.`,
    `- Titel der Startseite: ${describeStartPageName(summary.name)}.`,
    `- Profil: ${describePublicProfile(summary.profile)}.`,
    `- Hauptporträt: ${summary.portrait === null ? "keines" : `${summary.portrait} (Format und Transparenz prüft der Build)`}.`,
    `- Bilder der Reise: ${images}.`,
  ];
}
