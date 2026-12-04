import { randomBytes } from "node:crypto";
import { chmod, mkdir, mkdtemp, rename, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { Environment } from "./config";
import { cvFailureLines, loadCv } from "./cvFile";
import { journeyStations } from "./profilePage";
import { homeOf, WORKING_TREE } from "./ragConfig";
import { createBackup, restoreBackup } from "./siteBackup";
import { isInside, readSiteConfig, resolvePath, type SiteConfig } from "./siteConfig";
import { CV_NAME, describeData, PRIVATE_DIR, PUBLISHED_DIR, readDataState, shortRevision, TIMELINE_NAME, type DataSummary } from "./siteData";
import {
  acquireLock,
  activate,
  buildSite,
  checkOutput,
  COMMIT_FILE,
  CURRENT_LINK,
  describeRelease,
  isComplete,
  isReleaseId,
  listReleases,
  PREVIOUS_LINK,
  publishModes,
  readPointer,
  RELEASE_FILE,
  releaseId,
  RELEASES_DIR,
  stageName,
  type BuildInputs,
  type Builder,
} from "./siteRelease";
import type { Log } from "./start";
import { approvedJourneyImages } from "./timelineBuild";
import { readTimelineDir } from "./timelineConfig";
import { readManifest, writeManifest } from "./timelineManifest";

/**
 * Commands of the release tool (`bun server/site.ts <command>`). The production build reads a checked copy of the
 * published area of the data store and never writes into the data store; a release is bound to its Git commit and its
 * data revision, and the web root switches only after a build that passed every check. Nothing happens on its own.
 */

/**
 * Exit codes: success, build or switch not possible (build failed, invalid output, incomplete release, hosting
 * directory locked or in an unexpected state, backup or restore failed), configuration or call invalid, data missing,
 * invalid or inconsistent, data revision not the approved one.
 */
export const SITE_EXIT = { ok: 0, failed: 1, config: 2, data: 3, mismatch: 4 } as const;

const PREFIX = "Veröffentlichung:";
const UNCHANGED = "Das aktive Release und der Datenbestand bleiben unverändert.";

export const USAGE = [
  "Aufruf: bun server/site.ts <befehl>",
  "  init                                      Datenbestand mit published/ und private/ nur für das eigene Konto anlegen.",
  "  publish-timeline                          Freigegebene Bilder der Reise samt Freigaben aus TIMELINE_DIR nach published/ übernehmen.",
  "  check [--expect <datenstand>]             Den veröffentlichten Datenstand prüfen und seine Revision zeigen.",
  "  preview <ordner>                          Den Build eines Releases in einen neuen privaten Ordner schreiben.",
  "  deploy <commit> [--expect <datenstand>]   Release aus Commit und Datenstand bauen, prüfen und erst dann umschalten.",
  "  rollback [<release>]                      Auf das vorherige oder ein genanntes vorhandenes Release zurückschalten.",
  "  releases                                  Releases mit Code, Datenstand und aktivem Release zeigen.",
  "  backup <ordner>                           Den ganzen Datenbestand samt Freigaben in einen neuen Ordner sichern.",
  "  restore <sicherung> <ordner>              Eine geprüfte Sicherung in einen neuen, getrennten Ordner wiederherstellen.",
];

/** What the commands need besides the configuration; the tests replace the build and the working tree. */
export interface SiteDeps {
  builder: Builder;
  workingTree: string;
}

const DEFAULT_DEPS: SiteDeps = { builder: buildSite, workingTree: WORKING_TREE };

function count(value: number, one: string, many: string): string {
  return `${value} ${value === 1 ? one : many}`;
}

function codeOf(error: unknown): string {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" ? code : "ohne Fehlercode";
}

/** Entry point. Unknown commands and invalid arguments show the help and end with exit code 2. */
export async function runSite(args: string[], env: Environment, log: Log, deps: SiteDeps = DEFAULT_DEPS): Promise<number> {
  try {
    return await dispatch(args, env, log, deps);
  } catch (error) {
    // Node's messages name paths; the code alone says enough without spelling out the account or the data.
    log.error(`${PREFIX} Unerwarteter Fehler (${codeOf(error)}). Den Stand mit releases und check prüfen.`);
    return SITE_EXIT.failed;
  }
}

/** `--expect <revision>` after a command: `null` without it, `false` if it is malformed. */
function expectation(rest: string[]): string | null | false {
  if (rest.length === 0) return null;
  return rest.length === 2 && rest[0] === "--expect" && /^[0-9a-f]{16}$/.test(rest[1]) ? rest[1] : false;
}

async function dispatch(args: string[], env: Environment, log: Log, deps: SiteDeps): Promise<number> {
  const [command = "", ...rest] = args;
  const expected = expectation(command === "deploy" ? rest.slice(1) : rest);
  const valid =
    (["init", "publish-timeline", "releases"].includes(command) && rest.length === 0) ||
    (command === "check" && expected !== false) ||
    (command === "deploy" && /^[0-9a-f]{40}$/.test(rest[0] ?? "") && expected !== false) ||
    (command === "rollback" && (rest.length === 0 || (rest.length === 1 && isReleaseId(rest[0])))) ||
    (command === "preview" && rest.length === 1) ||
    (command === "backup" && rest.length === 1) ||
    (command === "restore" && rest.length === 2);
  if (!valid) {
    for (const line of USAGE) log.error(line);
    return SITE_EXIT.config;
  }
  const read = readSiteConfig(env, deps.workingTree);
  if (!read.ok) {
    log.error(`${PREFIX} Konfiguration unvollständig. ${read.message}`);
    return SITE_EXIT.config;
  }
  const config = read.config;
  if (command === "init") return init(config, env, log);
  if (command === "publish-timeline") return publishTimeline(config, env, log);
  if (command === "check") return withData(config, expected || null, log, async () => SITE_EXIT.ok);
  if (command === "backup" || command === "restore" || command === "preview") {
    const target = folder(rest[rest.length - 1], env, config, deps.workingTree, log);
    if (target === null) return SITE_EXIT.config;
    if (command === "backup") return backup(config, target, log);
    if (command === "restore") return restore(resolvePath(rest[0], homeOf(env)), target, log);
    return preview(config, target, env, log, deps);
  }
  if (config.siteDir === null) {
    log.error(`${PREFIX} Konfiguration unvollständig. SITE_DIR fehlt: das Hosting-Verzeichnis mit releases/ und dem Link current, den der Webserver ausliefert.`);
    return SITE_EXIT.config;
  }
  if (command === "releases") return releases(config.siteDir, log);
  if (command === "rollback") return locked(config.siteDir, log, () => rollback(config.siteDir as string, rest[0] ?? null, log));
  return locked(config.siteDir, log, () => deploy(config, rest[0], expected || null, env, log, deps));
}

/**
 * A new folder for a preview, a backup or a restore: outside the working tree, outside the data store and the hosting
 * directory, and not containing the data store.
 */
function folder(raw: string, env: Environment, config: SiteConfig, workingTree: string, log: Log): string | null {
  const path = resolvePath(raw, homeOf(env));
  const problem = isInside(workingTree, path)
    ? "liegt im Git-Arbeitsbaum"
    : isInside(config.dataDir, path) || isInside(path, config.dataDir)
      ? "liegt im Datenbestand oder enthält ihn"
      : config.siteDir !== null && isInside(config.siteDir, path)
        ? "liegt im Hosting-Verzeichnis"
        : null;
  if (problem === null) return path;
  log.error(`${PREFIX} Der Zielordner ${problem}. Er gehört an einen eigenen Ort außerhalb von Repository, Datenbestand und Web-Root.`);
  return null;
}

/** Creates the data store with `published/` and `private/`, accessible only for the owner. Existing files stay unchanged. */
async function init(config: SiteConfig, env: Environment, log: Log): Promise<number> {
  for (const path of [config.dataDir, join(config.dataDir, PUBLISHED_DIR), join(config.dataDir, PRIVATE_DIR)]) await mkdir(path, { recursive: true, mode: 0o700 });
  await chmod(config.dataDir, 0o700);
  const label = (env.SITE_DATA_DIR?.trim() ?? "") === "" ? "Der Datenbestand (Standard ~/.local/share/its-me/site)" : "Der Datenbestand aus SITE_DATA_DIR";
  log.log(`${PREFIX} ${label} ist bereit und nur für das eigene Konto zugänglich. Bestehende Dateien bleiben unverändert.`);
  log.log(`${PREFIX} Freigegebene Inhalte gehören nach ${PUBLISHED_DIR}/: ${CV_NAME}, portrait.webp oder portrait.png und ${TIMELINE_NAME}/ über publish-timeline. Private Originale gehören nach ${PRIVATE_DIR}/.`);
  log.log(`${PREFIX} Nächster Schritt: check.`);
  return SITE_EXIT.ok;
}

/**
 * Copies the approved images of the journey from the working folder of the image tool into `published/timeline`,
 * together with a manifest of only these variants and their runs: their approvals, checksums and origin. Drafts,
 * discarded variants, reference photos and the preview stay in the working folder. Only images of stations on the
 * journey of the published CV file are taken over; the old folder is replaced as a whole.
 */
async function publishTimeline(config: SiteConfig, env: Environment, log: Log): Promise<number> {
  const timeline = readTimelineDir(env);
  const published = join(config.dataDir, PUBLISHED_DIR);
  const problem = !timeline.ok ? timeline.message : isInside(published, timeline.dir) ? "TIMELINE_DIR liegt im veröffentlichten Bereich. Der Arbeitsordner mit Referenzfotos und Entwürfen gehört nach private/ oder an einen anderen Ort." : null;
  if (problem !== null || !timeline.ok) {
    log.error(`${PREFIX} Konfiguration unvollständig. ${problem}`);
    return SITE_EXIT.config;
  }
  const cvFile = join(published, CV_NAME);
  if ((await stat(cvFile).catch(() => null)) === null) {
    log.error(`${PREFIX} Die Lebenslaufdatei ${CV_NAME} fehlt im Ordner ${PUBLISHED_DIR}. Ohne sie ist unklar, welche Stationen auf der Reise stehen. Nichts wurde übernommen.`);
    return SITE_EXIT.data;
  }
  const cv = await loadCv({ CV_FILE: cvFile });
  if (!cv.ok) {
    const [first, ...rest] = cvFailureLines(cv);
    log.error(`${PREFIX} ${first}`);
    for (const line of rest) log.error(line);
    return SITE_EXIT.data;
  }
  const manifest = await readManifest(timeline.dir);
  if (!manifest.ok) {
    log.error(`${PREFIX} Bilder der Reise: ${manifest.message} Nichts wurde übernommen.`);
    return SITE_EXIT.data;
  }
  const images = await approvedJourneyImages({ TIMELINE_DIR: timeline.dir }, journeyStations(cv.cv));
  if (!images.ok) {
    log.error(`${PREFIX} Bilder der Reise: ${images.message} Nichts wurde übernommen.`);
    return SITE_EXIT.data;
  }
  const chosen = new Set(images.images.map((image) => image.variant));
  const variants = manifest.manifest.variants.filter((variant) => chosen.has(variant.id));
  const target = join(published, TIMELINE_NAME);
  const suffix = randomBytes(6).toString("hex");
  const fresh = join(published, `.${TIMELINE_NAME}-${suffix}`);
  const old = join(published, `.${TIMELINE_NAME}-alt-${suffix}`);
  if (variants.length > 0) {
    await mkdir(join(fresh, "variants"), { recursive: true, mode: 0o700 });
    for (const image of images.images) await writeFile(join(fresh, "variants", `${image.variant}.png`), image.bytes, { mode: 0o600 });
    await writeManifest(fresh, { version: manifest.manifest.version, runs: manifest.manifest.runs.filter((run) => variants.some((variant) => variant.run === run.id)), variants });
  }
  // The old folder moves aside first, so `published/` never shows a mixture of old and new images.
  const replaced = await rename(target, old).then(
    () => true,
    () => false,
  );
  if (variants.length > 0) await rename(fresh, target);
  if (replaced) await rm(old, { recursive: true, force: true });
  const outside = images.outside === 0 ? "" : ` ${count(images.outside, "freigegebenes Bild gehört", "freigegebene Bilder gehören")} zu keiner Station der Reise und ${images.outside === 1 ? "bleibt" : "bleiben"} draußen.`;
  log.log(`${PREFIX} ${variants.length === 0 ? "Keine freigegebenen Bilder der Reise; der veröffentlichte Bereich enthält keine." : `${count(variants.length, "freigegebenes Bild", "freigegebene Bilder")} der Reise samt Freigaben nach ${PUBLISHED_DIR}/${TIMELINE_NAME} übernommen.`}${outside}`);
  log.log(`${PREFIX} Entwürfe, verworfene Varianten, Referenzfotos und die Vorschau bleiben im Arbeitsordner des Bildwerkzeugs. Nächster Schritt: check.`);
  return SITE_EXIT.ok;
}

function inputsOf(snapshot: string, summary: DataSummary): BuildInputs {
  return { cvFile: join(snapshot, CV_NAME), timelineDir: summary.images > 0 ? join(snapshot, TIMELINE_NAME) : "", assetsDir: snapshot };
}

/**
 * Reads and checks the published data state into a private copy, reports it, compares it with the approved revision
 * and hands the copy to `use`. The copy is removed afterwards; the data store itself is only read.
 */
async function withData(config: SiteConfig, expected: string | null, log: Log, use: (summary: DataSummary, inputs: BuildInputs) => Promise<number>): Promise<number> {
  const snapshot = await mkdtemp(join(tmpdir(), "its-me-site-"));
  try {
    const state = await readDataState(config.dataDir, snapshot);
    if (!state.ok) {
      log.error(`${PREFIX} Datenstand fehlt, ist ungültig oder inkonsistent. ${state.message}`);
      log.error(`${PREFIX} Nichts wurde gebaut oder umgeschaltet. ${UNCHANGED}`);
      return SITE_EXIT.data;
    }
    const [first, ...rest] = describeData(state.summary);
    log.log(`${PREFIX} ${first}`);
    for (const line of rest) log.log(line);
    const revision = shortRevision(state.summary.revision);
    if (expected !== null && expected !== revision) {
      log.error(`${PREFIX} Der Datenstand ${revision} ist nicht der freigegebene Stand ${expected}. Nichts wurde gebaut oder umgeschaltet. ${UNCHANGED}`);
      return SITE_EXIT.mismatch;
    }
    return await use(state.summary, inputsOf(snapshot, state.summary));
  } finally {
    await rm(snapshot, { recursive: true, force: true });
  }
}

/** Builds and checks; on failure the output folder is removed. */
async function buildChecked(out: string, inputs: BuildInputs, env: Environment, log: Log, deps: SiteDeps): Promise<boolean> {
  const built = await deps.builder(deps.workingTree, out, inputs, env, log);
  const checked = built.ok ? await checkOutput(out) : built;
  if (checked.ok) return true;
  log.error(`${PREFIX} ${checked.message}`);
  await rm(out, { recursive: true, force: true });
  return false;
}

/** Writes exactly the build a release of this data state would deliver into a new private folder, for the approval. */
async function preview(config: SiteConfig, target: string, env: Environment, log: Log, deps: SiteDeps): Promise<number> {
  return withData(config, null, log, async (summary, inputs) => {
    await mkdir(dirname(target), { recursive: true, mode: 0o700 });
    const created = await mkdir(target, { mode: 0o700 }).then(
      () => true,
      () => false,
    );
    if (!created) {
      log.error(`${PREFIX} Der Zielordner der Vorschau existiert bereits. Eine Vorschau überschreibt nichts.`);
      return SITE_EXIT.config;
    }
    if (!(await buildChecked(target, inputs, env, log, deps))) return SITE_EXIT.failed;
    const revision = shortRevision(summary.revision);
    log.log(`${PREFIX} Vorschau des Datenstands ${revision} geschrieben, privat und nur für das eigene Konto lesbar.`);
    log.log(`${PREFIX} Ansehen mit: bun scripts/serve-dist.mjs <ordner> 4182, dann http://127.0.0.1:4182/ öffnen. Genau diesen Stand veröffentlichen mit: deploy <commit> --expect ${revision}`);
    return SITE_EXIT.ok;
  });
}

/** Runs `action` while holding the lock of the hosting directory. */
async function locked(siteDir: string, log: Log, action: () => Promise<number>): Promise<number> {
  const lock = await acquireLock(siteDir);
  if (!lock.ok) {
    log.error(`${PREFIX} ${lock.message}`);
    return SITE_EXIT.failed;
  }
  try {
    return await action();
  } finally {
    await lock.release();
  }
}

/**
 * Builds the release of `commit` with the checked data state, or takes over the existing release with the same ID,
 * and switches the web root to it only after every check. On any failure the release active before stays active.
 */
async function deploy(config: SiteConfig, commit: string, expected: string | null, env: Environment, log: Log, deps: SiteDeps): Promise<number> {
  const siteDir = config.siteDir as string;
  const releasesDir = join(siteDir, RELEASES_DIR);
  // The web server has to traverse releases/; a new folder gets 755 independent of the umask.
  if ((await mkdir(releasesDir, { recursive: true, mode: 0o755 })) !== undefined) await chmod(releasesDir, 0o755);
  const current = await readPointer(siteDir, CURRENT_LINK);
  if (!current.ok) {
    log.error(`${PREFIX} ${current.message}`);
    return SITE_EXIT.failed;
  }
  const kept = current.id === null ? "Es bleibt bei keiner ausgelieferten Seite; der Datenbestand bleibt unverändert." : `Release ${current.id} bleibt aktiv; der Datenbestand bleibt unverändert.`;
  return withData(config, expected, log, async (summary, inputs) => {
    const id = releaseId(commit, summary.revision);
    const release = join(releasesDir, id);
    if ((await stat(release).catch(() => null)) !== null) {
      if (!(await isComplete(siteDir, id))) {
        log.error(`${PREFIX} Release ${id} existiert, ist aber unvollständig. Es wird nicht überschrieben; den Ordner prüfen und entfernen. ${kept}`);
        return SITE_EXIT.failed;
      }
      log.log(`${PREFIX} Release ${id} gibt es bereits mit demselben Code und Datenstand; es wird ohne neuen Build übernommen.`);
    } else {
      const stage = join(releasesDir, stageName());
      await mkdir(stage, { mode: 0o700 });
      try {
        const out = join(stage, "site");
        log.log(`${PREFIX} Build für Release ${id} (${describeRelease(id)}).`);
        if (!(await buildChecked(out, inputs, env, log, deps))) {
          log.error(`${PREFIX} Release ${id} wurde nicht angelegt. ${kept}`);
          return SITE_EXIT.failed;
        }
        await writeFile(join(out, COMMIT_FILE), `${commit}\n`);
        await writeFile(join(out, RELEASE_FILE), `${id}\n`);
        await publishModes(out);
        await rename(out, release);
      } finally {
        await rm(stage, { recursive: true, force: true });
      }
    }
    await activate(siteDir, id, current.id);
    const before = current.id === null ? "Vorher war kein Release aktiv." : current.id === id ? "Es war bereits aktiv." : `Vorher aktiv: ${current.id}; zurück mit: rollback.`;
    log.log(`${PREFIX} Release ${id} ist aktiv (${describeRelease(id)}). ${before}`);
    return SITE_EXIT.ok;
  });
}

/** Switches back to the previous release or to a named existing one; nothing is built and the data store is not read. */
async function rollback(siteDir: string, requested: string | null, log: Log): Promise<number> {
  const current = await readPointer(siteDir, CURRENT_LINK);
  const previous = requested === null ? await readPointer(siteDir, PREVIOUS_LINK) : { ok: true as const, id: requested };
  const problem = !current.ok ? current.message : !previous.ok ? previous.message : previous.id === null ? "Es gibt kein vorheriges Release. Ein Ziel mit rollback <release> nennen." : null;
  if (problem !== null || !current.ok || !previous.ok || previous.id === null) {
    log.error(`${PREFIX} ${problem}`);
    return SITE_EXIT.failed;
  }
  const target = previous.id;
  if (!(await isComplete(siteDir, target))) {
    log.error(`${PREFIX} Release ${target} gibt es nicht oder es ist unvollständig. Nichts wurde umgeschaltet.`);
    return SITE_EXIT.failed;
  }
  if (target === current.id) {
    log.log(`${PREFIX} Release ${target} ist bereits aktiv. Nichts wurde umgeschaltet.`);
    return SITE_EXIT.ok;
  }
  await activate(siteDir, target, current.id);
  log.log(`${PREFIX} Release ${target} ist wieder aktiv (${describeRelease(target)}).${current.id === null ? "" : ` Vorher aktiv: ${current.id}.`}`);
  return SITE_EXIT.ok;
}

/** Lists the releases, newest first, with code, data revision and which one is active or was active before. */
async function releases(siteDir: string, log: Log): Promise<number> {
  if ((await stat(join(siteDir, RELEASES_DIR)).catch(() => null)) === null) {
    log.log(`${PREFIX} Noch keine Releases.`);
    return SITE_EXIT.ok;
  }
  const current = await readPointer(siteDir, CURRENT_LINK);
  const previous = await readPointer(siteDir, PREVIOUS_LINK);
  const entries = await listReleases(siteDir);
  log.log(`${PREFIX} ${count(entries.length, "Release", "Releases")}.`);
  for (const entry of entries) {
    const marks = [current.ok && current.id === entry.id ? "aktiv" : "", previous.ok && previous.id === entry.id ? "vorheriges" : "", entry.complete ? "" : "unvollständig"].filter((mark) => mark !== "");
    log.log(`- ${entry.id}: ${describeRelease(entry.id)}${marks.length === 0 ? "" : ` (${marks.join(", ")})`}`);
  }
  for (const pointer of [current, previous]) if (!pointer.ok) log.error(`${PREFIX} ${pointer.message}`);
  return current.ok && previous.ok ? SITE_EXIT.ok : SITE_EXIT.failed;
}

async function backup(config: SiteConfig, target: string, log: Log): Promise<number> {
  const result = await createBackup(config.dataDir, target);
  if (!result.ok) {
    log.error(`${PREFIX} ${result.message}`);
    return SITE_EXIT.failed;
  }
  const { files, revision } = result.manifest;
  const published = files.filter((file) => file.path.startsWith(`${PUBLISHED_DIR}/`)).length;
  const bytes = files.reduce((sum, file) => sum + file.size, 0);
  log.log(`${PREFIX} Sicherung mit ${count(files.length, "Datei", "Dateien")} (${bytes} Bytes) geschrieben, davon ${published} im Ordner ${PUBLISHED_DIR} und ${files.length - published} private.`);
  log.log(`${PREFIX} ${revision === null ? "Der veröffentlichte Bereich hat keinen gültigen Datenstand." : `Datenstand ${shortRevision(revision)}.`} Prüfsummen jeder Datei stehen in backup.json; wiederherstellen mit: restore <sicherung> <neuer-ordner>`);
  return SITE_EXIT.ok;
}

async function restore(source: string, target: string, log: Log): Promise<number> {
  if (isInside(source, target)) {
    log.error(`${PREFIX} Der Zielordner liegt in der Sicherung. Er gehört an einen eigenen Ort.`);
    return SITE_EXIT.config;
  }
  const result = await restoreBackup(source, target);
  if (!result.ok) {
    log.error(`${PREFIX} ${result.message}`);
    return SITE_EXIT.failed;
  }
  const show = (revision: string | null) => (revision === null ? "ohne gültigen Datenstand" : shortRevision(revision));
  log.log(`${PREFIX} Sicherung vom ${result.manifest.createdAt} geprüft: ${count(result.manifest.files.length, "Datei", "Dateien")} mit ihren Prüfsummen in den neuen Ordner wiederhergestellt.`);
  log.log(`${PREFIX} Datenstand der Wiederherstellung ${show(result.revision)}, laut Sicherung ${show(result.manifest.revision)}. Der bisherige Datenbestand blieb unberührt.`);
  return SITE_EXIT.ok;
}
