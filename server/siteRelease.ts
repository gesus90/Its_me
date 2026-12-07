import { randomBytes } from "node:crypto";
import { chmod, lstat, readdir, readFile, readlink, rename, rm, stat, symlink, unlink } from "node:fs/promises";
import { extname, join, relative } from "node:path";
import type { Environment } from "./config";
import { errorCode } from "./siteData";
import type { Log } from "./start";

/**
 * Releases in the hosting directory (`SITE_DIR`): every release is a folder `releases/<id>` with the finished static
 * build, and the link `current` points at the one the web server delivers (its web root is `SITE_DIR/current`). A
 * release ID binds the release to its code and its data: `<commit>-<data revision>`, the 40 hex digits of the Git commit
 * and the first 16 hex digits of the data revision. A data change with an unchanged commit therefore gets a release of
 * its own. Releases from before this binding carry only the commit; they can still be the target of a rollback.
 */

export const RELEASES_DIR = "releases";
export const CURRENT_LINK = "current";
/** The release that was active before the last switch; `rollback` without a target returns to it. */
export const PREVIOUS_LINK = "previous";
export const LOCK_LINK = ".release-lock";
/** Files every release carries in its web root: the Git commit and the release ID, for the check after the switch. */
export const COMMIT_FILE = "deployment-commit.txt";
export const RELEASE_FILE = "deployment-release.txt";

const RELEASE_ID = /^[0-9a-f]{40}(?:-[0-9a-f]{16})?$/;

/** The only files a build may contain: the page, its bundles and fonts, and the hashed copies of approved images. */
const OUTPUT_FILES = [/^index\.html$/, /^favicon-z6wj4qdb\.svg$/, /^[\w-]+\.js$/, /^[\w-]+\.css$/, /^[\w-]+\.woff2$/, /^portrait-[0-9a-f]{8}\.(webp|png)$/, /^journey-[0-9a-f]{8}\.png$/];

/** The only variables of the release tool's environment the build receives besides `CV_FILE`, `TIMELINE_DIR` and `CHAT_MODE`. */
const PASSED_VARIABLES = ["PATH", "HOME", "TMPDIR"];

export type Outcome = { ok: true } | { ok: false; message: string };

/** Paths of the data copy the production build reads; nothing else comes from the data store. */
export interface BuildInputs {
  cvFile: string;
  /** Folder with the approved images of the journey, or an empty string without images. */
  timelineDir: string;
  /** Folder in which the build looks for the main portrait. */
  assetsDir: string;
}

/** Runs the static build into `out`. The release tool replaces it in its tests. */
export type Builder = (workingTree: string, out: string, inputs: BuildInputs, env: Environment, log: Log) => Promise<Outcome>;

export function isReleaseId(value: string): boolean {
  return RELEASE_ID.test(value);
}

export function releaseId(commit: string, revision: string): string {
  return `${commit}-${revision.slice(0, 16)}`;
}

/** Commit and data revision of a release ID; releases from before the binding have no data revision. */
export function describeRelease(id: string): string {
  const [commit, data] = id.split("-");
  return `Code ${commit.slice(0, 12)}, ${data === undefined ? "ohne gebundenen Datenstand (älteres Release)" : `Daten ${data}`}`;
}

function random(): string {
  return randomBytes(6).toString("hex");
}

/** A path inside a single-quoted shell word. */
function quote(value: string): string {
  return `'${value.replaceAll("'", `'\\''`)}'`;
}

/**
 * The build command from `package.json` with another output directory and the portrait folder as arguments of the
 * pre-rendering, exactly as the browser tests use it. `null` if the command no longer has the expected form.
 */
export function buildCommand(script: string, out: string, assets: string): string | null {
  if (!script.includes("--outdir=dist") || !script.includes("scripts/prerender.mjs")) return null;
  return script.replace("--outdir=dist", `--outdir=${quote(out)}`).replace("scripts/prerender.mjs", `scripts/prerender.mjs ${quote(out)} ${quote(assets)}`);
}

/**
 * The production build: the build command from `package.json` in the working tree of the release, with `CV_FILE`,
 * `TIMELINE_DIR` and the portrait folder pointing at the checked data copy and `CHAT_MODE=api`. It receives only `PATH`,
 * `HOME` and `TMPDIR` besides them, so keys of other tools never reach the build. Its output (file names and the messages of the
 * pre-rendering, which name at most the approved display name) goes to the log.
 */
export const buildSite: Builder = async (workingTree, out, inputs, env, log) => {
  const manifest = await readFile(join(workingTree, "package.json"), "utf8")
    .then((text) => JSON.parse(text) as { scripts?: { build?: unknown } })
    .catch(() => null);
  const script = manifest?.scripts?.build;
  // Relative to the working tree, so that messages naming these folders stay short and, where working tree and copy lie
  // below the same temporary folder, do not spell out the account.
  const command = typeof script === "string" ? buildCommand(script, relative(workingTree, out), relative(workingTree, inputs.assetsDir)) : null;
  if (command === null) return { ok: false, message: "Der Build-Befehl in package.json fehlt oder hat nicht die erwartete Form." };
  const child = Bun.spawn({
    cmd: ["sh", "-c", command],
    cwd: workingTree,
    // A production page answers only through the chat API from approved sources, never with the demo answers.
    env: { ...Object.fromEntries(PASSED_VARIABLES.flatMap((name) => (env[name] === undefined ? [] : [[name, env[name]]]))), CV_FILE: inputs.cvFile, TIMELINE_DIR: inputs.timelineDir, CHAT_MODE: "api" },
    stdout: "pipe",
    stderr: "pipe",
  });
  const [output, errors, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
  for (const line of output.split("\n").filter((entry) => entry.trim() !== "")) log.log(`  ${line}`);
  for (const line of errors.split("\n").filter((entry) => entry.trim() !== "")) log.error(`  ${line}`);
  return code === 0 ? { ok: true } : { ok: false, message: `Der Build ist fehlgeschlagen (Exit-Code ${code}).` };
};

/**
 * Checks the finished build before it becomes a release: exactly the page, its bundles and fonts and hashed copies of
 * approved images, flat in one folder. A CV file, a manifest, a reference photo or any other file stops the release.
 */
export async function checkOutput(out: string): Promise<Outcome> {
  const entries = await readdir(out, { withFileTypes: true }).catch(() => []);
  const foreign = entries.filter((entry) => !entry.isFile() || !OUTPUT_FILES.some((pattern) => pattern.test(entry.name)));
  if (foreign.length > 0) {
    const kinds = [...new Set(foreign.map((entry) => (entry.isFile() ? extname(entry.name).toLowerCase() || "ohne Endung" : "Ordner")))].sort();
    return { ok: false, message: `Der Build enthält ${foreign.length} nicht zulässige ${foreign.length === 1 ? "Datei" : "Dateien"} (${kinds.join(", ")}) und wird nicht veröffentlicht.` };
  }
  const page = await stat(join(out, "index.html")).catch(() => null);
  if (page === null || page.size === 0) return { ok: false, message: "Der Build enthält keine Startseite und wird nicht veröffentlicht." };
  return { ok: true };
}

/** Makes a release readable for the web server: the folder `755`, its files `644`, independent of the umask. */
export async function publishModes(dir: string): Promise<void> {
  await chmod(dir, 0o755);
  for (const name of await readdir(dir)) await chmod(join(dir, name), 0o644);
}

/** Whether `releases/<id>` is a finished release: a page and the file that names exactly this ID. */
export async function isComplete(siteDir: string, id: string): Promise<boolean> {
  const dir = join(siteDir, RELEASES_DIR, id);
  const marker = await readFile(join(dir, id.includes("-") ? RELEASE_FILE : COMMIT_FILE), "utf8").catch(() => "");
  const page = await stat(join(dir, "index.html")).catch(() => null);
  return marker.trim() === id && page !== null && page.size > 0;
}

export type PointerResult = { ok: true; id: string | null } | { ok: false; message: string };

/** The release a link points at: `null` without the link, an error if it is no link or points elsewhere. */
export async function readPointer(siteDir: string, name: string): Promise<PointerResult> {
  const path = join(siteDir, name);
  const info = await lstat(path).catch(() => null);
  if (info === null) return { ok: true, id: null };
  if (!info.isSymbolicLink()) return { ok: false, message: `${name} im Hosting-Verzeichnis ist keine symbolische Verknüpfung. Nichts wurde umgeschaltet.` };
  const target = await readlink(path);
  const id = target.startsWith(`${RELEASES_DIR}/`) ? target.slice(RELEASES_DIR.length + 1) : "";
  if (!isReleaseId(id) || (await stat(join(siteDir, RELEASES_DIR, id)).catch(() => null)) === null) {
    return { ok: false, message: `${name} im Hosting-Verzeichnis zeigt auf kein Release. Nichts wurde umgeschaltet.` };
  }
  return { ok: true, id };
}

/** Points a link at a release in one step: a new link under a temporary name replaces the old one with `rename`. */
export async function pointTo(siteDir: string, name: string, id: string): Promise<void> {
  const temporary = join(siteDir, `.${name}-${random()}`);
  await symlink(`${RELEASES_DIR}/${id}`, temporary);
  await rename(temporary, join(siteDir, name));
}

/**
 * Makes `id` the delivered release. The web server sees either the old or the new release, never a mixture. The
 * release active before becomes `previous`, so a rollback can return to it.
 */
export async function activate(siteDir: string, id: string, before: string | null): Promise<void> {
  await pointTo(siteDir, CURRENT_LINK, id);
  if (before !== null && before !== id) await pointTo(siteDir, PREVIOUS_LINK, before);
}

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    // EPERM: the process exists but belongs to another account.
    return errorCode(error) === "EPERM";
  }
}

export type LockResult = { ok: true; release(): Promise<void> } | { ok: false; message: string };

/**
 * Only one release tool may change the hosting directory at a time. The lock is a symbolic link whose target is the
 * process ID, created in one step; a lock left behind by a process that no longer runs is replaced.
 */
export async function acquireLock(siteDir: string, pid: number = process.pid): Promise<LockResult> {
  const path = join(siteDir, LOCK_LINK);
  const busy = { ok: false as const, message: "Ein anderer Lauf des Release-Werkzeugs ändert gerade das Hosting-Verzeichnis. Nichts wurde umgeschaltet." };
  const holder = await readlink(path).catch(() => null);
  if (holder !== null && /^[1-9]\d*$/.test(holder) && isAlive(Number(holder))) return busy;
  if (holder !== null) await rm(path, { force: true });
  const failed = await symlink(String(pid), path).then(
    () => null,
    (error: unknown) => errorCode(error),
  );
  if (failed === "EEXIST") return busy;
  if (failed !== null) return { ok: false, message: `Das Hosting-Verzeichnis ist nicht beschreibbar (${failed}). Nichts wurde umgeschaltet.` };
  return { ok: true, release: () => unlink(path).catch(() => undefined) };
}

/** A release in the hosting directory for the list: its ID, whether it is complete, and its time. */
export interface ReleaseEntry {
  id: string;
  complete: boolean;
  modified: number;
}

/** All releases, newest first. Unfinished folders of a stopped build start with a dot and are not releases. */
export async function listReleases(siteDir: string): Promise<ReleaseEntry[]> {
  const names = (await readdir(join(siteDir, RELEASES_DIR), { withFileTypes: true })).filter((entry) => entry.isDirectory() && isReleaseId(entry.name)).map((entry) => entry.name);
  const entries = await Promise.all(names.map(async (id) => ({ id, complete: await isComplete(siteDir, id), modified: (await stat(join(siteDir, RELEASES_DIR, id))).mtimeMs })));
  return entries.sort((a, b) => b.modified - a.modified || a.id.localeCompare(b.id));
}

/** A temporary name next to the releases for a build in progress; it starts with a dot so it is never taken for a release. */
export function stageName(): string {
  return `.stage-${random()}`;
}
