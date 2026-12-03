import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import type { Environment } from "./config";
import { parseCv, type Cv, type Problem } from "./cv";

/** Mitgelieferte, fiktive Vorlage. Das Backend nutzt sie, solange keine eigene Datei eingerichtet ist. */
export const CV_TEMPLATE_PATH = join(import.meta.dir, "examples", "cv.example.jsonl");

/** Höchstgröße einer Lebenslaufdatei. Größere Dateien liest das Backend gar nicht erst ein. */
export const MAX_CV_BYTES = 1024 * 1024;

/**
 * Herkunft des geladenen Bestands: die eigene Datei aus `CV_FILE` oder die Vorlage, weil `CV_FILE` nicht gesetzt ist
 * oder die Datei fehlt.
 */
export type CvSource = { kind: "local" } | { kind: "template"; reason: "nicht-gesetzt" | "datei-fehlt" };

/**
 * Ergebnis beim Laden. Ist die Datei ungültig oder nicht lesbar, gibt es keinen Bestand, auch keinen Teil davon, und
 * keinen Rückfall auf die Vorlage: Eine fehlerhafte eigene Datei soll auffallen statt durch Beispieldaten verdeckt zu werden.
 */
export type CvLoad =
  | { ok: true; cv: Cv; source: CvSource }
  | { ok: false; file: "local" | "template"; problems: Problem[]; total: number };

type Read = { ok: true; bytes: Uint8Array } | { ok: false; missing: boolean; message: string };

/**
 * Lädt die Lebenslaufdaten. Den Pfad der eigenen Datei nennt `CV_FILE` in der Serverkonfiguration, absolut oder relativ
 * zum Arbeitsverzeichnis des Backends. Ohne `CV_FILE` oder wenn die Datei fehlt, gilt die fiktive Vorlage.
 */
export async function loadCv(env: Environment, templatePath: string = CV_TEMPLATE_PATH): Promise<CvLoad> {
  const path = env.CV_FILE?.trim() ?? "";
  if (path === "") return loadTemplate(templatePath, "nicht-gesetzt");

  const local = await readCvFile(path, "Die Datei aus CV_FILE");
  if (!local.ok) {
    if (local.missing) return loadTemplate(templatePath, "datei-fehlt");
    return { ok: false, file: "local", problems: [{ line: null, field: null, message: local.message }], total: 1 };
  }
  const result = parseCv(local.bytes);
  return result.ok ? { ok: true, cv: result.cv, source: { kind: "local" } } : { ok: false, file: "local", problems: result.problems, total: result.total };
}

async function loadTemplate(path: string, reason: "nicht-gesetzt" | "datei-fehlt"): Promise<CvLoad> {
  const template = await readCvFile(path, "Die mitgelieferte Vorlage");
  if (!template.ok) return { ok: false, file: "template", problems: [{ line: null, field: null, message: template.message }], total: 1 };
  const result = parseCv(template.bytes);
  return result.ok ? { ok: true, cv: result.cv, source: { kind: "template", reason } } : { ok: false, file: "template", problems: result.problems, total: result.total };
}

/** Liest eine Datei. Meldungen nennen die Ursache, aber weder den Pfad noch den Inhalt. */
async function readCvFile(path: string, label: string): Promise<Read> {
  try {
    const info = await stat(path);
    if (!info.isFile()) return { ok: false, missing: false, message: `${label} ist keine Datei.` };
    if (info.size > MAX_CV_BYTES) return { ok: false, missing: false, message: `${label} ist größer als 1 MiB.` };
    return { ok: true, bytes: new Uint8Array(await readFile(path)) };
  } catch (error) {
    // Fehler von stat und readFile tragen einen Code wie ENOENT oder EACCES; die Meldung von Node nennt dagegen den Pfad.
    const code = String((error as { code?: unknown }).code);
    return { ok: false, missing: code === "ENOENT", message: `${label} ist nicht lesbar (${code}).` };
  }
}
