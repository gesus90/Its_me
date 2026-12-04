import { chmod, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { STATION_KINDS, type StationKind } from "./cv";
import { POSES, type Pose } from "./timelinePrompt";

/**
 * The internal manifest of the image tool, `manifest.json` in the folder from `TIMELINE_DIR`. Per image it records the
 * station ID, the model, the prompt, the settings, the origin of the reference photos with their checksums, its own
 * checksum, the result of the checks and the decision of the person. It never records a key. Runs record the consent
 * of the person for exactly that run.
 */

export const MANIFEST_FILE = "manifest.json";
export const MANIFEST_VERSION = 1;

/** A reference photo of a run: file name in `references/` and SHA-256 of its content. */
export interface ReferenceRecord {
  file: string;
  sha256: string;
}

/** Status of a variant: a draft to judge, the one approved image of its station, or discarded (its file is deleted). */
export type VariantStatus = "draft" | "approved" | "discarded";

/** Settings a variant was created with. */
export interface VariantSettings {
  size: string;
  background: "transparent";
  format: "png";
  /** Number of the variant within its station in the run, from 1. */
  variant: number;
  variants: number;
}

export interface VariantRecord {
  id: string;
  /** Record ID of the station in the CV file. */
  station: string;
  kind: StationKind;
  pose: Pose;
  run: string;
  provider: "placeholder" | "external";
  model: string;
  prompt: string;
  settings: VariantSettings;
  references: ReferenceRecord[];
  /** SHA-256 of the PNG file in `variants/`. */
  sha256: string;
  /** Messages of the checks; empty if the image meets every requirement. */
  problems: string[];
  status: VariantStatus;
  createdAt: string;
  decidedAt?: string;
}

/** A run with the consent of the person: which service received which reference photos for which stations. */
export interface RunRecord {
  id: string;
  provider: "placeholder" | "external";
  model: string;
  /** Time of the consent, which is also the start of the run. */
  consentedAt: string;
  references: ReferenceRecord[];
  stations: string[];
  variants: number;
  /** `true` if the run sent the reference photos to an external service. */
  transferred: boolean;
}

export interface Manifest {
  version: number;
  runs: RunRecord[];
  variants: VariantRecord[];
}

export type ManifestRead = { ok: true; manifest: Manifest } | { ok: false; message: string };

export function emptyManifest(): Manifest {
  return { version: MANIFEST_VERSION, runs: [], variants: [] };
}

const HEX64 = /^[0-9a-f]{64}$/;
const VARIANT_ID = /^v-[0-9a-f]{12}$/;
const RUN_ID = /^[0-9a-f]{16}$/;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isText(value: unknown): value is string {
  return typeof value === "string" && value !== "";
}

function isReference(value: unknown): boolean {
  return isObject(value) && isText(value.file) && typeof value.sha256 === "string" && HEX64.test(value.sha256);
}

function isProvider(value: unknown): boolean {
  return value === "placeholder" || value === "external";
}

function isRun(value: unknown): boolean {
  return (
    isObject(value) &&
    typeof value.id === "string" &&
    RUN_ID.test(value.id) &&
    isProvider(value.provider) &&
    isText(value.model) &&
    isText(value.consentedAt) &&
    Array.isArray(value.references) &&
    value.references.every(isReference) &&
    Array.isArray(value.stations) &&
    value.stations.every(isText) &&
    Number.isInteger(value.variants) &&
    typeof value.transferred === "boolean"
  );
}

function isVariant(value: unknown): boolean {
  if (!isObject(value) || !isObject(value.settings)) return false;
  const { settings } = value;
  return (
    typeof value.id === "string" &&
    VARIANT_ID.test(value.id) &&
    isText(value.station) &&
    STATION_KINDS.some((kind) => kind === value.kind) &&
    POSES.some((pose) => pose === value.pose) &&
    typeof value.run === "string" &&
    RUN_ID.test(value.run) &&
    isProvider(value.provider) &&
    isText(value.model) &&
    isText(value.prompt) &&
    isText(settings.size) &&
    settings.background === "transparent" &&
    settings.format === "png" &&
    Number.isInteger(settings.variant) &&
    Number.isInteger(settings.variants) &&
    Array.isArray(value.references) &&
    value.references.every(isReference) &&
    typeof value.sha256 === "string" &&
    HEX64.test(value.sha256) &&
    Array.isArray(value.problems) &&
    value.problems.every(isText) &&
    (value.status === "draft" || value.status === "approved" || value.status === "discarded") &&
    isText(value.createdAt) &&
    (value.decidedAt === undefined || isText(value.decidedAt))
  );
}

/**
 * Checks the structure of a manifest: known version, valid runs and variants, unique IDs and at most one approved
 * variant per station. Messages name no value from the manifest.
 */
export function parseManifest(value: unknown): ManifestRead {
  if (!isObject(value) || value.version !== MANIFEST_VERSION || !Array.isArray(value.runs) || !Array.isArray(value.variants)) {
    return { ok: false, message: `Das Manifest hat nicht das erwartete Format (Version ${MANIFEST_VERSION} mit runs und variants).` };
  }
  if (!value.runs.every(isRun)) return { ok: false, message: "Das Manifest enthält einen ungültigen Lauf." };
  if (!value.variants.every(isVariant)) return { ok: false, message: "Das Manifest enthält eine ungültige Variante." };
  const manifest = value as unknown as Manifest;
  if (new Set(manifest.variants.map((variant) => variant.id)).size !== manifest.variants.length) return { ok: false, message: "Das Manifest enthält eine Variante doppelt." };
  const approved = manifest.variants.filter((variant) => variant.status === "approved").map((variant) => variant.station);
  if (new Set(approved).size !== approved.length) return { ok: false, message: "Das Manifest enthält für eine Station mehr als eine freigegebene Variante." };
  return { ok: true, manifest };
}

/** Reads the manifest of a folder. Without a manifest the folder has no variants yet. */
export async function readManifest(dir: string): Promise<ManifestRead> {
  let text: string;
  try {
    text = await readFile(join(dir, MANIFEST_FILE), "utf8");
  } catch (error) {
    const code = String((error as { code?: unknown }).code);
    if (code === "ENOENT") return { ok: true, manifest: emptyManifest() };
    return { ok: false, message: `Das Manifest ist nicht lesbar (${code}).` };
  }
  try {
    return parseManifest(JSON.parse(text));
  } catch {
    return { ok: false, message: "Das Manifest ist kein gültiges JSON." };
  }
}

/** Writes the manifest readable only for the owner; a temporary file and a rename keep it whole if writing breaks off. */
export async function writeManifest(dir: string, manifest: Manifest): Promise<void> {
  const target = join(dir, MANIFEST_FILE);
  const temporary = `${target}.neu`;
  await writeFile(temporary, `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o600 });
  await chmod(temporary, 0o600);
  await rename(temporary, target);
}
