import { expect } from "bun:test";
import { createHash } from "node:crypto";
import { chmodSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { encodePng } from "./png";
import type { BuildInputs, Builder, Outcome } from "./siteRelease";
import type { Manifest, VariantRecord } from "./timelineManifest";
import { renderPlaceholder } from "./timelinePlaceholder";

// Shared fictional data and helpers for the tests of the release tool. "INTERN" marks values of the CV file that are
// not approved and must never appear in output or builds.

export const PROFILE = { type: "profile", id: "profil", name: "Kim Muster INTERN", displayName: "Kim Muster", publish: { displayName: true }, title: "Fiktives Profil INTERN", summary: "Fiktiv INTERN" };
export const SCHOOL = { type: "station", id: "schule", kind: "school", title: "Abitur INTERN", organization: "Musterschule INTERN", from: "2004-08", to: "2013-06", description: "INTERN", publish: { profile: true } };
export const JOB = { type: "station", id: "heute", kind: "job", title: "Projektleitung INTERN", organization: "Musterwerk INTERN", from: "2018-04", description: "INTERN", publish: { profile: true } };
/** A station with a kind that is not approved for the profile: it is not on the journey, so its image must stay out. */
export const STUDY = { type: "station", id: "studium", kind: "study", title: "Studium INTERN", organization: "Hochschule INTERN", from: "2013-10", to: "2018-03", description: "INTERN" };
export const LINES = [PROFILE, SCHOOL, STUDY, JOB];

export const IMAGE = encodePng(renderPlaceholder("backpack", 1));
export const OTHER_IMAGE = encodePng(renderPlaceholder("laptop", 1));
/** A run ID of the fictional manifests. */
export const RUN = "0123456789abcdef";

export function hash(bytes: Uint8Array | string): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export function jsonl(lines: object[]): string {
  return lines.map((line) => JSON.stringify(line)).join("\n") + "\n";
}

/** A variant record of the fictional manifests; the reference photo name marks what must not leave the data store. */
export function variant(id: string, station: string, status: VariantRecord["status"], bytes: Uint8Array = IMAGE): VariantRecord {
  return {
    id,
    station,
    kind: "school",
    pose: "backpack",
    run: RUN,
    provider: "placeholder",
    model: "platzhalter-silhouette-1",
    prompt: "Fiktiver Prompt",
    settings: { size: "1800x1200", background: "transparent", format: "png", variant: 1, variants: 1 },
    references: [{ file: "referenz-INTERN.jpg", sha256: "b".repeat(64) }],
    sha256: hash(bytes),
    problems: [],
    status,
    createdAt: "2026-12-04T10:00:00.000Z",
  };
}

export function manifestOf(variants: VariantRecord[], runs: string[] = [RUN]): Manifest {
  return {
    version: 1,
    runs: runs.map((id) => ({ id, provider: "placeholder", model: "platzhalter-silhouette-1", consentedAt: "2026-12-04T09:00:00.000Z", references: [], stations: ["schule"], variants: 1, transferred: false })),
    variants,
  };
}

/** Writes a timeline folder with a manifest and the files of its variants. */
export function writeTimeline(dir: string, manifest: Manifest, files: Record<string, Uint8Array>): void {
  mkdirSync(join(dir, "variants"), { recursive: true });
  writeFileSync(join(dir, "manifest.json"), JSON.stringify(manifest));
  for (const [id, bytes] of Object.entries(files)) writeFileSync(join(dir, "variants", `${id}.png`), bytes);
}

/** A data store with `published/` and `private/`, only for the owner, with the given CV lines and published files. */
export function writeStore(dir: string, lines: object[] | null = LINES, files: Record<string, Uint8Array | string> = {}): void {
  mkdirSync(join(dir, "published"), { recursive: true });
  mkdirSync(join(dir, "private", "zeitleiste", "references"), { recursive: true });
  writeFileSync(join(dir, "private", "zeitleiste", "references", "referenz-INTERN.jpg"), "INTERN-FOTO");
  writeFileSync(join(dir, "private", "lebenslauf-INTERN.pdf"), "%PDF INTERN");
  if (lines !== null) writeFileSync(join(dir, "published", "cv.jsonl"), jsonl(lines));
  for (const [path, bytes] of Object.entries(files)) {
    mkdirSync(join(dir, "published", path, ".."), { recursive: true });
    writeFileSync(join(dir, "published", path), bytes);
  }
  chmodSync(dir, 0o700);
}

/**
 * Path, type, mode and SHA-256 of every entry below `dir`, sorted. Two equal results mean nothing was added, removed,
 * changed or re-permissioned.
 */
export function treeState(dir: string): string[] {
  const entries: string[] = [];
  const walk = (folder: string) => {
    for (const name of readdirSync(join(dir, folder))) {
      const path = folder === "" ? name : `${folder}/${name}`;
      const info = lstatSync(join(dir, path));
      if (info.isDirectory()) {
        entries.push(`${path}/ ${(info.mode & 0o777).toString(8)}`);
        walk(path);
      } else {
        entries.push(`${path} ${(info.mode & 0o777).toString(8)} ${hash(readFileSync(join(dir, path)))}`);
      }
    }
  };
  walk("");
  return entries.sort();
}

/** What a fake build saw of its inputs: the CV file, the images of the journey and the portrait folder. */
export interface SeenBuild {
  out: string;
  cv: string;
  images: string[];
  assets: string[];
}

/** A build that writes the given files instead of running Bun, and records what it saw of its inputs. */
export function fakeBuilder(files: Record<string, string> = { "index.html": "<!doctype html><title>Fiktiv</title>", "index-abc123.js": "", "index-abc123.css": "" }, outcome: Outcome = { ok: true }): Builder & { seen: SeenBuild[] } {
  const seen: SeenBuild[] = [];
  const builder = async (_workingTree: string, out: string, inputs: BuildInputs) => {
    seen.push({
      out,
      cv: await readFile(inputs.cvFile, "utf8"),
      images: inputs.timelineDir === "" ? [] : readdirSync(join(inputs.timelineDir, "variants")).sort(),
      assets: readdirSync(inputs.assetsDir).sort(),
    });
    await mkdir(out, { recursive: true });
    for (const [name, content] of Object.entries(files)) await writeFile(join(out, name), content);
    return outcome;
  };
  return Object.assign(builder, { seen });
}

/** Collects the lines of a command. */
export function logger() {
  const lines: string[] = [];
  return { lines, log: { log: (line: string) => lines.push(line), error: (line: string) => lines.push(line) }, text: () => lines.join("\n") };
}

/** Matches a message that starts with `prefix`. */
export function startingWith(prefix: string) {
  return expect.stringMatching(new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
}
