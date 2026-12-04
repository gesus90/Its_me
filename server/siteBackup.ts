import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { dataRevision, errorCode, PUBLISHED_DIR, scanPublished, sha256 } from "./siteData";

/**
 * Backup and restore of the whole production data store: the published area with the CV file and its approvals, the
 * main portrait and the images of the journey with their manifest, and the private originals. A backup is a new folder
 * with a copy of every file in `data/` and `backup.json`, which lists path, size and SHA-256 of each file and the data
 * revision of the published area. A restore checks every file against that list first and writes into a new, separate
 * folder; neither ever overwrites an existing folder.
 */

export const BACKUP_FILE = "backup.json";
export const BACKUP_DATA = "data";
export const BACKUP_VERSION = 1;

export interface BackupEntry {
  path: string;
  size: number;
  sha256: string;
}

export interface BackupManifest {
  version: number;
  createdAt: string;
  /** Data revision of the published area, or `null` if it does not have the layout a release accepts. */
  revision: string | null;
  files: BackupEntry[];
}

interface TreeFile {
  path: string;
  bytes: Uint8Array;
}

type TreeResult = { ok: true; files: TreeFile[] } | { ok: false; message: string };
export type BackupResult = { ok: true; manifest: BackupManifest } | { ok: false; message: string };
/** Result of a restore: the list of the backup and the data revision the restored published area actually has. */
export type RestoreResult = { ok: true; manifest: BackupManifest; revision: string | null } | { ok: false; message: string };

/** Every regular file below `dir` with its path relative to it. Links and special files stop the read. */
async function readTree(dir: string): Promise<TreeResult> {
  const files: TreeFile[] = [];
  let others = 0;
  const walk = async (folder: string): Promise<void> => {
    for (const entry of await readdir(join(dir, folder), { withFileTypes: true })) {
      const path = folder === "" ? entry.name : `${folder}/${entry.name}`;
      if (entry.isDirectory()) await walk(path);
      else if (entry.isFile()) files.push({ path, bytes: new Uint8Array(await readFile(join(dir, path))) });
      else others++;
    }
  };
  const failed = await walk("").then(
    () => null,
    (error: unknown) => errorCode(error),
  );
  if (failed !== null) return { ok: false, message: `Ein Ordner oder eine Datei ist nicht lesbar (${failed}).` };
  if (others > 0) return { ok: false, message: `${others} ${others === 1 ? "Eintrag ist" : "Einträge sind"} weder Ordner noch Datei (zum Beispiel symbolische Verknüpfungen).` };
  files.sort((a, b) => (a.path < b.path ? -1 : 1));
  return { ok: true, files };
}

/** Creates `target` as a new folder only for the owner; an existing folder is never reused. */
async function createFolder(target: string): Promise<string | null> {
  await mkdir(dirname(target), { recursive: true, mode: 0o700 });
  return mkdir(target, { mode: 0o700 }).then(
    () => null,
    (error: unknown) => errorCode(error),
  );
}

async function writeTree(target: string, files: readonly TreeFile[]): Promise<void> {
  for (const file of files) {
    const path = join(target, file.path);
    await mkdir(dirname(path), { recursive: true, mode: 0o700 });
    await writeFile(path, file.bytes, { mode: 0o600 });
  }
}

async function revisionOf(dataDir: string): Promise<string | null> {
  const scan = await scanPublished(join(dataDir, PUBLISHED_DIR));
  return scan.ok ? dataRevision(scan.files) : null;
}

function isEntry(value: unknown): value is BackupEntry {
  const entry = value as Partial<BackupEntry> | null;
  return typeof entry === "object" && entry !== null && typeof entry.path === "string" && entry.path !== "" && Number.isInteger(entry.size) && typeof entry.sha256 === "string" && /^[0-9a-f]{64}$/.test(entry.sha256);
}

function parseManifest(text: string): BackupManifest | null {
  try {
    const value = JSON.parse(text) as Partial<BackupManifest>;
    const valid = value.version === BACKUP_VERSION && typeof value.createdAt === "string" && (value.revision === null || typeof value.revision === "string") && Array.isArray(value.files) && value.files.every(isEntry);
    return valid ? (value as BackupManifest) : null;
  } catch {
    return null;
  }
}

/**
 * Checks a backup: `backup.json` is valid, every listed file exists in `data/` with its size and checksum, and there
 * is no other file. Messages name counts, never paths or contents.
 */
export async function verifyBackup(dir: string): Promise<{ ok: true; manifest: BackupManifest; files: TreeFile[] } | { ok: false; message: string }> {
  const text = await readFile(join(dir, BACKUP_FILE), "utf8").catch(() => null);
  const manifest = text === null ? null : parseManifest(text);
  if (manifest === null) return { ok: false, message: `Die Sicherung hat kein gültiges ${BACKUP_FILE}.` };
  const tree = await readTree(join(dir, BACKUP_DATA));
  if (!tree.ok) return { ok: false, message: `Die Sicherung ist nicht lesbar. ${tree.message}` };
  const listed = new Map(manifest.files.map((entry) => [entry.path, entry]));
  const present = new Set(tree.files.map((file) => file.path));
  const differing = tree.files.filter((file) => {
    const entry = listed.get(file.path);
    return entry === undefined || entry.size !== file.bytes.length || entry.sha256 !== sha256(file.bytes);
  }).length;
  const missing = manifest.files.filter((entry) => !present.has(entry.path)).length;
  if (differing > 0 || missing > 0) {
    return {
      ok: false,
      message: `Die Sicherung ist nicht vollständig: ${differing} ${differing === 1 ? "Datei weicht" : "Dateien weichen"} von ${BACKUP_FILE} ab oder ${differing === 1 ? "ist" : "sind"} nicht verzeichnet, ${missing} ${missing === 1 ? "fehlt" : "fehlen"}.`,
    };
  }
  return { ok: true, manifest, files: tree.files };
}

/** Copies the whole data store into the new folder `target` and writes `backup.json`. */
export async function createBackup(dataDir: string, target: string, now: Date = new Date()): Promise<BackupResult> {
  if ((await stat(dataDir).catch(() => null)) === null) return { ok: false, message: "Der Datenbestand fehlt. Zuerst init ausführen." };
  const tree = await readTree(dataDir);
  if (!tree.ok) return { ok: false, message: `Der Datenbestand wurde nicht gesichert. ${tree.message}` };
  const created = await createFolder(target);
  if (created !== null) return { ok: false, message: `Der Zielordner der Sicherung ließ sich nicht neu anlegen (${created}). Eine Sicherung überschreibt nichts.` };
  await writeTree(join(target, BACKUP_DATA), tree.files);
  const manifest: BackupManifest = {
    version: BACKUP_VERSION,
    createdAt: now.toISOString(),
    revision: await revisionOf(join(target, BACKUP_DATA)),
    files: tree.files.map((file) => ({ path: file.path, size: file.bytes.length, sha256: sha256(file.bytes) })),
  };
  await writeFile(join(target, BACKUP_FILE), `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o600 });
  return { ok: true, manifest };
}

/**
 * Restores a checked backup into the new folder `target` and reports the data revision of the restored published area,
 * computed from the restored files themselves, so that it can be compared with the revision in `backup.json`.
 */
export async function restoreBackup(backup: string, target: string): Promise<RestoreResult> {
  const check = await verifyBackup(backup);
  if (!check.ok) return { ok: false, message: `${check.message} Nichts wurde wiederhergestellt.` };
  const created = await createFolder(target);
  if (created !== null) return { ok: false, message: `Der Zielordner der Wiederherstellung ließ sich nicht neu anlegen (${created}). Eine Wiederherstellung überschreibt nichts.` };
  await writeTree(target, check.files);
  return { ok: true, manifest: check.manifest, revision: await revisionOf(target) };
}
