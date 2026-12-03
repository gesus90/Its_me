import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import type { Environment } from "./config";
import { formatProblem, parseCv, type Cv, type Problem } from "./cv";

/** Bundled fictional template. The backend uses it as long as no file of your own is set up. */
export const CV_TEMPLATE_PATH = join(import.meta.dir, "examples", "cv.example.jsonl");

/** Maximum size of a CV file. The backend does not read larger files at all. */
export const MAX_CV_BYTES = 1024 * 1024;

/**
 * Origin of the loaded records: your own file from `CV_FILE`, or the template because `CV_FILE` is not set or the
 * file is missing.
 */
export type CvSource = { kind: "local" } | { kind: "template"; reason: "nicht-gesetzt" | "datei-fehlt" };

/**
 * Result of loading. If the file is invalid or unreadable, there are no records, not even part of them, and no
 * fallback to the template: a faulty file of your own should stand out instead of being hidden behind example data.
 */
export type CvLoad =
  | { ok: true; cv: Cv; source: CvSource }
  | { ok: false; file: "local" | "template"; problems: Problem[]; total: number };

type Read = { ok: true; bytes: Uint8Array } | { ok: false; missing: boolean; message: string };

const FILE_LABELS = { local: "Die Datei aus CV_FILE", template: "Die mitgelieferte Vorlage" } as const;

/**
 * Loads the CV data. `CV_FILE` in the server configuration names the path of your own file, absolute or relative to
 * the working directory of the backend. Without `CV_FILE`, or if the file is missing, the fictional template applies.
 */
export async function loadCv(env: Environment, templatePath: string = CV_TEMPLATE_PATH): Promise<CvLoad> {
  const path = env.CV_FILE?.trim() ?? "";
  if (path === "") return loadTemplate(templatePath, "nicht-gesetzt");

  const local = await readCvFile(path, FILE_LABELS.local);
  if (!local.ok) {
    if (local.missing) return loadTemplate(templatePath, "datei-fehlt");
    return { ok: false, file: "local", problems: [{ line: null, field: null, message: local.message }], total: 1 };
  }
  const result = parseCv(local.bytes);
  return result.ok ? { ok: true, cv: result.cv, source: { kind: "local" } } : { ok: false, file: "local", problems: result.problems, total: result.total };
}

async function loadTemplate(path: string, reason: "nicht-gesetzt" | "datei-fehlt"): Promise<CvLoad> {
  const template = await readCvFile(path, FILE_LABELS.template);
  if (!template.ok) return { ok: false, file: "template", problems: [{ line: null, field: null, message: template.message }], total: 1 };
  const result = parseCv(template.bytes);
  return result.ok ? { ok: true, cv: result.cv, source: { kind: "template", reason } } : { ok: false, file: "template", problems: result.problems, total: result.total };
}

/**
 * Message lines for data that was not taken over: which file, the number of errors, at most the first errors and the
 * number of the remaining ones. Like the errors themselves they name neither the path nor a value from the file.
 */
export function cvFailureLines(load: Extract<CvLoad, { ok: false }>): string[] {
  const rest = load.total - load.problems.length;
  return [
    `Lebenslaufdaten ungültig. ${FILE_LABELS[load.file]} wurde nicht übernommen, ${load.total} Fehler:`,
    ...load.problems.map((problem) => `- ${formatProblem(problem)}`),
    ...(rest > 0 ? [`- … und ${rest} weitere.`] : []),
  ];
}

/** Reads a file. Messages name the cause, but neither the path nor the content. */
async function readCvFile(path: string, label: string): Promise<Read> {
  try {
    const info = await stat(path);
    if (!info.isFile()) return { ok: false, missing: false, message: `${label} ist keine Datei.` };
    if (info.size > MAX_CV_BYTES) return { ok: false, missing: false, message: `${label} ist größer als 1 MiB.` };
    return { ok: true, bytes: new Uint8Array(await readFile(path)) };
  } catch (error) {
    // Errors from stat and readFile carry a code such as ENOENT or EACCES; Node's message, by contrast, names the path.
    const code = String((error as { code?: unknown }).code);
    return { ok: false, missing: code === "ENOENT", message: `${label} ist nicht lesbar (${code}).` };
  }
}
