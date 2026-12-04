import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Environment } from "./config";
import type { Cv } from "./cv";
import { cvFailureLines, loadCv, type CvSource } from "./cvFile";
import { encodePng } from "./png";
import { hasKind, type KindedStation } from "./profilePage";
import type { Log } from "./start";
import { readProvider, readTimelineDir, type ImageProvider } from "./timelineConfig";
import { checkStationImage } from "./timelineImage";
import { readManifest, writeManifest, type Manifest, type ReferenceRecord, type VariantRecord } from "./timelineManifest";
import { renderPlaceholder } from "./timelinePlaceholder";
import { POSE_LABELS, poseOf, promptFor, type Pose } from "./timelinePrompt";
import { requestImage, type Consent, type ReferencePhoto } from "./timelineService";

/**
 * Commands of the image tool for the journey (`bun server/timeline.ts <command>`), started by hand or through the
 * OpenCode project skill `profile-timeline`. Nothing happens on its own: `plan` only shows what a run would do and
 * names its ID, and only `generate` with exactly that ID creates images. For the external image service the ID is the
 * consent of the person to send the reference photos of this run; without it the transfer stays blocked. Every image
 * is checked, and only an image the person approves one by one can reach the site, through the ID of its station.
 */

/**
 * Exit codes: success, image service unavailable or rejecting, configuration or call invalid, data invalid (CV file,
 * reference photos, manifest, variant), run no longer matching its plan.
 */
export const TIMELINE_EXIT = { ok: 0, service: 1, config: 2, data: 3, plan: 4 } as const;

/** Folders inside the folder from `TIMELINE_DIR`. */
export const REFERENCES_DIR = "references";
export const VARIANTS_DIR = "variants";

/** Upper limit for the size of a file, together with its wording in messages. */
export interface SizeLimit {
  bytes: number;
  label: string;
}

export const MAX_REFERENCES = 4;
/** Largest reference photo a run takes. */
export const MAX_REFERENCE_SIZE: SizeLimit = { bytes: 20 * 1024 * 1024, label: "20 MiB" };
export const MAX_VARIANTS = 4;
export const DEFAULT_VARIANTS = 2;

const PREFIX = "Zeitleiste:";

export const KIND_LABELS = { school: "Schule", study: "Studium", apprenticeship: "Ausbildung", job: "Beruf" } as const;

export const USAGE = [
  "Aufruf: bun server/timeline.ts <befehl>",
  "  init                                       Ordner für Referenzfotos, Varianten und Manifest außerhalb des Repositorys anlegen.",
  "  list                                       Stationen mit Art, ihre Varianten und freigegebenen Bilder zeigen.",
  "  plan [--station <id>]... [--variants <n>]  Lauf planen und seine ID zeigen, ohne etwas zu erzeugen oder zu übertragen.",
  "  generate <lauf> [dieselben Optionen]       Den Lauf ausführen, dem die Person ausdrücklich zugestimmt hat.",
  "  approve <variante>                         Eine geprüfte Variante als Bild ihrer Station freigeben.",
  "  discard <variante> | --station <id>        Eine Variante oder alle Varianten einer Station verwerfen.",
];

/** A reference photo of a run: file name and checksum for the manifest, content and media type for the service. */
export type Reference = ReferenceRecord & ReferencePhoto;

interface PlannedVariant {
  id: string;
  station: KindedStation;
  pose: Pose;
  index: number;
  prompt: string;
}

interface Plan {
  id: string;
  provider: ImageProvider;
  references: Reference[];
  stations: KindedStation[];
  variants: PlannedVariant[];
  perStation: number;
}

interface Options {
  stations: string[];
  variants: number;
}

interface Workspace {
  dir: string;
  cv: Cv;
  source: CvSource;
  manifest: Manifest;
}

type Step<T> = { ok: true; value: T } | { ok: false; code: number };

function count(value: number, one: string, many: string): string {
  return `${value} ${value === 1 ? one : many}`;
}

function sha256(bytes: Uint8Array | string): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function errorCode(error: unknown): string {
  return String((error as { code?: unknown }).code);
}

/** Entry point. Unknown commands and invalid arguments show the help and end with exit code 2. */
export async function runTimeline(args: string[], env: Environment, log: Log): Promise<number> {
  const [command, ...rest] = args;
  const options = parseOptions(rest);
  if (command === "init" && rest.length === 0) return init(env, log);
  if (command === "list" && rest.length === 0) return list(env, log);
  if (command === "plan" && options !== null && options.positional.length === 0) return plan(env, options, log);
  if (command === "generate" && options !== null && options.positional.length === 1 && /^[0-9a-f]{16}$/.test(options.positional[0])) {
    return generate(env, options.positional[0], options, log);
  }
  if (command === "approve" && rest.length === 1 && /^v-[0-9a-f]{12}$/.test(rest[0])) return approve(env, rest[0], log);
  if (command === "discard" && rest.length === 1 && /^v-[0-9a-f]{12}$/.test(rest[0])) return discard(env, { variant: rest[0] }, log);
  if (command === "discard" && rest.length === 2 && rest[0] === "--station" && rest[1] !== "") return discard(env, { station: rest[1] }, log);
  for (const line of USAGE) log.error(line);
  return TIMELINE_EXIT.config;
}

/** Options of `plan` and `generate`: `--station <id>` (repeatable) and `--variants <n>` from 1 to 4. */
function parseOptions(args: string[]): (Options & { positional: string[] }) | null {
  const result = { stations: [] as string[], variants: DEFAULT_VARIANTS, positional: [] as string[] };
  for (let index = 0; index < args.length; index++) {
    const value = args[index + 1] ?? "";
    if (args[index] === "--station" && value !== "") result.stations.push(args[++index]);
    else if (args[index] === "--variants" && /^[1-9]$/.test(value) && Number(value) <= MAX_VARIANTS) result.variants = Number(args[++index]);
    else if (args[index].startsWith("--")) return null;
    else result.positional.push(args[index]);
  }
  return result;
}

function location(env: Environment, log: Log): string | null {
  const dir = readTimelineDir(env);
  if (dir.ok) return dir.dir;
  log.error(`${PREFIX} Konfiguration unvollständig. ${dir.message}`);
  return null;
}

/** Creates the folder with `references/` and `variants/`, only for the owner. Existing files stay unchanged. */
async function init(env: Environment, log: Log): Promise<number> {
  const dir = location(env, log);
  if (dir === null) return TIMELINE_EXIT.config;
  const label = (env.TIMELINE_DIR?.trim() ?? "") === "" ? "Der Zeitleisten-Ordner (Standard ~/.local/share/its-me/timeline)" : "Der Zeitleisten-Ordner aus TIMELINE_DIR";
  for (const folder of [dir, join(dir, REFERENCES_DIR), join(dir, VARIANTS_DIR)]) {
    const failed = await mkdir(folder, { recursive: true, mode: 0o700 }).then(
      () => null,
      (error: unknown) => errorCode(error),
    );
    if (failed !== null) {
      log.error(`${PREFIX} ${label} konnte nicht angelegt werden (${failed}).`);
      return TIMELINE_EXIT.config;
    }
  }
  log.log(`${PREFIX} ${label} ist bereit. Referenzfotos (JPEG, PNG oder WebP, höchstens ${MAX_REFERENCES}) gehören in den Unterordner ${REFERENCES_DIR}.`);
  log.log(`${PREFIX} Das Ablegen von Fotos startet nichts und überträgt nichts. Nächster Schritt: plan.`);
  return TIMELINE_EXIT.ok;
}

/** Folder, CV data and manifest; every failure is reported and yields its exit code. */
async function workspace(env: Environment, log: Log): Promise<Step<Workspace>> {
  const dir = location(env, log);
  if (dir === null) return { ok: false, code: TIMELINE_EXIT.config };
  const cv = await loadCv(env);
  if (!cv.ok) {
    const [first, ...rest] = cvFailureLines(cv);
    log.error(`${PREFIX} ${first}`);
    for (const line of rest) log.error(line);
    return { ok: false, code: TIMELINE_EXIT.data };
  }
  const manifest = await readManifest(dir);
  if (!manifest.ok) {
    log.error(`${PREFIX} ${manifest.message} Nichts wurde verändert.`);
    return { ok: false, code: TIMELINE_EXIT.data };
  }
  return { ok: true, value: { dir, cv: cv.cv, source: cv.source, manifest: manifest.manifest } };
}

function years(station: KindedStation): string {
  return `${station.from.slice(0, 4)}–${station.to === null ? "heute" : station.to.slice(0, 4)}`;
}

function checkSummary(variant: VariantRecord): string {
  return variant.problems.length === 0 ? "Prüfung bestanden" : `Prüfung nicht bestanden (${count(variant.problems.length, "Befund", "Befunde")})`;
}

/**
 * Stations with a kind and their variants. It names station IDs, kinds, years and approvals, but no title, organisation
 * or description from the CV file.
 */
async function list(env: Environment, log: Log): Promise<number> {
  const prepared = await workspace(env, log);
  if (!prepared.ok) return prepared.code;
  const { cv, source, manifest } = prepared.value;
  const stations = cv.stations.filter(hasKind);
  const origin = source.kind === "local" ? "aus der Datei in CV_FILE" : "aus der fiktiven Vorlage";
  log.log(`${PREFIX} Lebenslaufdaten ${origin}: ${count(stations.length, "Station", "Stationen")} mit Art, ${count(cv.stations.length - stations.length, "Station", "Stationen")} ohne Art (ohne Bild und ohne Platz auf der Reise).`);
  for (const station of stations) {
    const variants = manifest.variants.filter((variant) => variant.station === station.id && variant.status !== "discarded");
    const approved = variants.find((variant) => variant.status === "approved");
    const profile = station.publish.profile ? "für das Profil freigegeben" : "nicht für das Profil freigegeben";
    log.log(`- Station ${station.id}: ${KIND_LABELS[station.kind]} ${years(station)}, ${profile}, Bild: ${approved === undefined ? "keines freigegeben, die Station erscheint als Text" : `${approved.id} freigegeben`}`);
    for (const variant of variants) log.log(`  - Variante ${variant.id}: ${variant.status === "approved" ? "freigegeben" : "Entwurf"}, Pose ${POSE_LABELS[variant.pose]}, ${checkSummary(variant)}`);
  }
  const known = new Set(stations.map((station) => station.id));
  const orphans = manifest.variants.filter((variant) => variant.status !== "discarded" && !known.has(variant.station));
  if (orphans.length > 0) log.log(`${PREFIX} Ohne Station mit Art in den Lebenslaufdaten: ${orphans.map((variant) => variant.id).join(", ")}. Sie erscheinen nirgends.`);
  return TIMELINE_EXIT.ok;
}

function photoType(bytes: Uint8Array): ReferencePhoto["type"] | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if ([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((value, index) => bytes[index] === value)) return "image/png";
  const text = new TextDecoder().decode(bytes.subarray(0, 12));
  return text.startsWith("RIFF") && text.endsWith("WEBP") ? "image/webp" : null;
}

/**
 * The reference photos in `references/`, sorted by file name: JPEG, PNG or WebP, at most four of at most 20 MiB each.
 * Hidden files, folders and symbolic links are skipped. Messages name a photo only by its technical ID `r-` with the
 * start of its SHA-256, never by its file name. `limit` exists for the tests: a file above 20 MiB cannot be written
 * where the file size or the disk quota is limited, so they check the rule with a small limit instead.
 */
export async function readReferences(dir: string, limit: SizeLimit = MAX_REFERENCE_SIZE): Promise<{ ok: true; references: Reference[] } | { ok: false; message: string }> {
  const folder = join(dir, REFERENCES_DIR);
  const entries = await readdir(folder, { withFileTypes: true }).catch((error: unknown) => errorCode(error));
  if (typeof entries === "string") return { ok: false, message: `Der Ordner ${REFERENCES_DIR} ist nicht lesbar (${entries}). Zuerst init ausführen.` };
  const files = entries.filter((entry) => entry.isFile() && !entry.name.startsWith(".")).map((entry) => entry.name);
  files.sort();
  if (files.length === 0) return { ok: false, message: `Im Ordner ${REFERENCES_DIR} liegt kein Referenzfoto. Die Person legt dort ein oder mehrere Fotos ab (JPEG, PNG oder WebP).` };
  if (files.length > MAX_REFERENCES) return { ok: false, message: `Im Ordner ${REFERENCES_DIR} liegen ${files.length} Dateien; ein Lauf nimmt höchstens ${MAX_REFERENCES} Referenzfotos.` };
  const references: Reference[] = [];
  for (const file of files) {
    const path = join(folder, file);
    if ((await stat(path)).size > limit.bytes) return { ok: false, message: `Ein Referenzfoto im Ordner ${REFERENCES_DIR} ist größer als ${limit.label}.` };
    const bytes = new Uint8Array(await readFile(path));
    const hash = sha256(bytes);
    const type = photoType(bytes);
    if (type === null) return { ok: false, message: `Die Datei r-${hash.slice(0, 8)} im Ordner ${REFERENCES_DIR} ist kein JPEG-, PNG- oder WebP-Bild.` };
    references.push({ file, sha256: hash, bytes, type });
  }
  return { ok: true, references };
}

/**
 * The plan of a run: which stations get how many variants with which pose and prompt, from which reference photos and
 * through which service. Its ID covers all of that and the runs and variants already in the manifest, so it changes
 * after every run and a consent can never be used for a second one.
 */
function buildPlan(cv: Cv, manifest: Manifest, provider: ImageProvider, references: Reference[], options: Options): { ok: true; plan: Plan } | { ok: false; message: string } {
  const all = cv.stations.filter(hasKind);
  const unknown = options.stations.filter((id) => !all.some((station) => station.id === id));
  if (unknown.length > 0) return { ok: false, message: `Diese Station gibt es nicht oder sie hat keine Art (kind): ${unknown.join(", ")}.` };
  const stations = options.stations.length === 0 ? all : all.filter((station) => options.stations.includes(station.id));
  if (stations.length === 0) return { ok: false, message: "Die Lebenslaufdaten enthalten keine Station mit Art (kind). Ohne Art gibt es kein Bild." };
  const drafts = stations.flatMap((station) =>
    Array.from({ length: options.variants }, (_, offset) => {
      const pose = poseOf(station);
      return { station, pose, index: offset + 1, prompt: promptFor(pose, offset + 1, options.variants) };
    }),
  );
  const id = sha256(
    JSON.stringify({
      provider: [provider.kind, provider.model, provider.size],
      references: references.map((reference) => reference.sha256),
      variants: drafts.map((draft) => [draft.station.id, draft.pose, draft.index, draft.prompt]),
      runs: manifest.runs.map((run) => run.id),
      known: manifest.variants.map((variant) => variant.id),
    }),
  ).slice(0, 16);
  const variants = drafts.map((draft) => ({ ...draft, id: `v-${sha256(`${id}:${draft.station.id}:${draft.index}`).slice(0, 12)}` }));
  return { ok: true, plan: { id, provider, references, stations, variants, perStation: options.variants } };
}

async function preparePlan(env: Environment, options: Options, log: Log): Promise<Step<{ workspace: Workspace; plan: Plan }>> {
  const provider = readProvider(env);
  if (!provider.ok) {
    log.error(`${PREFIX} Konfiguration unvollständig. ${provider.message}`);
    return { ok: false, code: TIMELINE_EXIT.config };
  }
  const prepared = await workspace(env, log);
  if (!prepared.ok) return prepared;
  const references = await readReferences(prepared.value.dir);
  if (!references.ok) {
    log.error(`${PREFIX} ${references.message} Nichts wurde erzeugt oder übertragen.`);
    return { ok: false, code: TIMELINE_EXIT.data };
  }
  const built = buildPlan(prepared.value.cv, prepared.value.manifest, provider.provider, references.references, options);
  if (!built.ok) {
    log.error(`${PREFIX} ${built.message}`);
    return { ok: false, code: TIMELINE_EXIT.config };
  }
  return { ok: true, value: { workspace: prepared.value, plan: built.plan } };
}

function serviceLine(provider: ImageProvider): string {
  if (provider.kind === "placeholder") return `Bilddienst: lokaler Platzhalter „${provider.model}“ (${provider.size}), keine Übertragung, die Referenzfotos verlassen den Rechner nicht.`;
  return `Bilddienst: extern unter ${provider.url}, Modell „${provider.model}“ (${provider.size}). Der Lauf überträgt die Referenzfotos und die Prompts an diesen Dienst.`;
}

function optionText(plan: Plan, options: Options): string {
  return [...options.stations.flatMap((station) => ["--station", station]), ...(plan.perStation === DEFAULT_VARIANTS ? [] : ["--variants", String(plan.perStation)])].map((part) => ` ${part}`).join("");
}

/** Shows the run without creating or sending anything, and names its ID for the consent. */
async function plan(env: Environment, options: Options, log: Log): Promise<number> {
  const prepared = await preparePlan(env, options, log);
  if (!prepared.ok) return prepared.code;
  const { plan } = prepared.value;
  log.log(`${PREFIX} Planung ohne Erzeugung und ohne Übertragung.`);
  log.log(serviceLine(plan.provider));
  log.log(`Referenzfotos: ${plan.references.length} (${plan.references.map((reference) => `r-${reference.sha256.slice(0, 8)}`).join(", ")}).`);
  log.log(`Stationen: ${plan.stations.length}, je ${count(plan.perStation, "Variante", "Varianten")}, zusammen ${count(plan.variants.length, "Bild", "Bilder")}.`);
  for (const station of plan.stations) log.log(`- Station ${station.id}: ${KIND_LABELS[station.kind]} ${years(station)}, Pose ${POSE_LABELS[poseOf(station)]}`);
  const consent = plan.provider.kind === "external" ? "nach ausdrücklicher Zustimmung zur Übertragung" : "nach ausdrücklicher Zustimmung";
  log.log(`Lauf ${plan.id}: nichts wurde erzeugt oder übertragen. Ausführen erst ${consent} mit: generate ${plan.id}${optionText(plan, options)}`);
  return TIMELINE_EXIT.ok;
}

/** Creates one image: locally as a placeholder, or through the external service with the consent for the run. */
async function createImage(plan: Plan, consent: Consent, variant: PlannedVariant): Promise<{ ok: true; bytes: Uint8Array } | { ok: false; message: string }> {
  if (plan.provider.kind === "placeholder") return { ok: true, bytes: encodePng(renderPlaceholder(variant.pose, variant.index)) };
  const result = await requestImage(plan.provider, consent, variant.prompt, plan.references);
  return result.ok ? result : { ok: false, message: `Bilddienst nicht verfügbar (${result.reason}). ${result.message}` };
}

/**
 * Runs exactly the planned run whose ID the person has approved. The ID is checked against the current input first; if
 * anything changed, nothing is created or sent. The consent is recorded in the manifest, every image is checked and
 * stored as a draft. If the service fails, the images created so far stay recorded.
 */
async function generate(env: Environment, runId: string, options: Options, log: Log): Promise<number> {
  const prepared = await preparePlan(env, options, log);
  if (!prepared.ok) return prepared.code;
  const { workspace, plan } = prepared.value;
  if (plan.id !== runId) {
    log.error(`${PREFIX} Lauf ${runId} passt nicht mehr zur Eingabe (aktuell ${plan.id}). Nichts wurde erzeugt oder übertragen; eine neue Planung und Zustimmung sind nötig.`);
    return TIMELINE_EXIT.plan;
  }
  const consent: Consent = { runId };
  const consentedAt = new Date().toISOString();
  const references = plan.references.map(({ file, sha256 }) => ({ file, sha256 }));
  const manifest = workspace.manifest;
  manifest.runs.push({
    id: plan.id,
    provider: plan.provider.kind,
    model: plan.provider.model,
    consentedAt,
    references,
    stations: plan.stations.map((station) => station.id),
    variants: plan.perStation,
    transferred: plan.provider.kind === "external",
  });
  log.log(`${PREFIX} Lauf ${plan.id} mit Zustimmung gestartet. ${serviceLine(plan.provider)}`);
  let created = 0;
  let passed = 0;
  let failure: string | null = null;
  for (const variant of plan.variants) {
    const image = await createImage(plan, consent, variant);
    if (!image.ok) {
      failure = image.message;
      break;
    }
    const check = checkStationImage(image.bytes);
    await writeFile(join(workspace.dir, VARIANTS_DIR, `${variant.id}.png`), image.bytes, { mode: 0o600 });
    const record: VariantRecord = {
      id: variant.id,
      station: variant.station.id,
      kind: variant.station.kind,
      pose: variant.pose,
      run: plan.id,
      provider: plan.provider.kind,
      model: plan.provider.model,
      prompt: variant.prompt,
      settings: { size: plan.provider.size, background: "transparent", format: "png", variant: variant.index, variants: plan.perStation },
      references,
      sha256: sha256(image.bytes),
      problems: check.ok ? [] : check.problems,
      status: "draft",
      createdAt: new Date().toISOString(),
    };
    manifest.variants.push(record);
    created++;
    if (check.ok) passed++;
    log.log(`- Variante ${variant.id}: Station ${variant.station.id}, Pose ${POSE_LABELS[variant.pose]}, ${checkSummary(record)}`);
    for (const problem of record.problems) log.log(`  - ${problem}`);
  }
  await writeManifest(workspace.dir, manifest);
  if (failure !== null) {
    log.error(`${PREFIX} ${failure} ${created} von ${count(plan.variants.length, "Variante", "Varianten")} wurden erzeugt und im Manifest festgehalten.`);
    return TIMELINE_EXIT.service;
  }
  log.log(`${PREFIX} Lauf ${plan.id} ausgeführt: ${count(created, "Variante", "Varianten")} erzeugt, ${passed} ${passed === 1 ? "besteht" : "bestehen"} die Prüfung. Alle sind Entwürfe.`);
  log.log(`${PREFIX} Nächster Schritt: Vorschau mit bun scripts/timeline-preview.mjs, dann jede Variante einzeln freigeben (approve) oder verwerfen (discard).`);
  return TIMELINE_EXIT.ok;
}

/**
 * Approves one variant as the image of its station. Its file must still match the checksum in the manifest and meet
 * every requirement. A variant approved before for the same station becomes a draft again, so each station has at most
 * one approved image.
 */
async function approve(env: Environment, id: string, log: Log): Promise<number> {
  const prepared = await workspace(env, log);
  if (!prepared.ok) return prepared.code;
  const { dir, manifest } = prepared.value;
  const variant = manifest.variants.find((entry) => entry.id === id);
  if (variant === undefined || variant.status === "discarded") {
    log.error(`${PREFIX} Variante ${id} gibt es nicht oder sie ist verworfen. Nichts wurde freigegeben.`);
    return TIMELINE_EXIT.data;
  }
  const bytes = await readFile(join(dir, VARIANTS_DIR, `${id}.png`)).catch(() => null);
  if (bytes === null || sha256(bytes) !== variant.sha256) {
    log.error(`${PREFIX} Die Datei der Variante ${id} fehlt oder weicht von der Prüfsumme im Manifest ab. Nichts wurde freigegeben.`);
    return TIMELINE_EXIT.data;
  }
  const check = checkStationImage(new Uint8Array(bytes));
  if (!check.ok) {
    log.error(`${PREFIX} Variante ${id} erfüllt die Anforderungen nicht und wird nicht freigegeben:`);
    for (const problem of check.problems) log.error(`- ${problem}`);
    return TIMELINE_EXIT.data;
  }
  const decidedAt = new Date().toISOString();
  const previous = manifest.variants.filter((entry) => entry.station === variant.station && entry.status === "approved" && entry.id !== id);
  for (const entry of previous) Object.assign(entry, { status: "draft", decidedAt });
  Object.assign(variant, { status: "approved", decidedAt });
  await writeManifest(dir, manifest);
  const replaced = previous.length === 0 ? "" : ` Die zuvor freigegebene Variante ${previous[0].id} ist wieder ein Entwurf.`;
  log.log(`${PREFIX} Variante ${id} ist das freigegebene Bild der Station ${variant.station}.${replaced}`);
  log.log(`${PREFIX} Die Seite zeigt es mit „KI-Bild“, sobald die Station für das Profil freigegeben ist und der nächste Build mit TIMELINE_DIR läuft.`);
  return TIMELINE_EXIT.ok;
}

/** Discards one variant or every variant of a station, including an approved one, and deletes their files. */
async function discard(env: Environment, target: { variant: string } | { station: string }, log: Log): Promise<number> {
  const prepared = await workspace(env, log);
  if (!prepared.ok) return prepared.code;
  const { dir, manifest } = prepared.value;
  const chosen = manifest.variants.filter((entry) => entry.status !== "discarded" && ("variant" in target ? entry.id === target.variant : entry.station === target.station));
  if (chosen.length === 0) {
    const what = "variant" in target ? `Variante ${target.variant}` : `Station ${target.station}`;
    log.error(`${PREFIX} Für ${what} gibt es keine Variante, die verworfen werden kann. Nichts wurde verändert.`);
    return TIMELINE_EXIT.data;
  }
  const approved = chosen.find((entry) => entry.status === "approved");
  const decidedAt = new Date().toISOString();
  for (const entry of chosen) {
    await rm(join(dir, VARIANTS_DIR, `${entry.id}.png`), { force: true });
    Object.assign(entry, { status: "discarded", decidedAt });
  }
  await writeManifest(dir, manifest);
  const withdrawn = approved === undefined ? "" : ` Die Station ${approved.station} hat damit kein freigegebenes Bild mehr und erscheint als Text.`;
  log.log(`${PREFIX} ${count(chosen.length, "Variante", "Varianten")} verworfen und gelöscht: ${chosen.map((entry) => entry.id).join(", ")}.${withdrawn}`);
  return TIMELINE_EXIT.ok;
}
