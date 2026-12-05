import { readdir, readFile, stat } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { MAX_PROBLEMS, formatProblem, parseCv, type Cv, type Problem } from "./cv";
import { MAX_CV_BYTES } from "./cvFile";
import { chatEntries, sha256, sourceIdFor, type ChatEntry } from "./ragEntries";

/**
 * A valid source file: technical ID, hash of its bytes, number of records, the entries approved for the chat and the
 * validated records, from which the chat API builds its source cards.
 */
export interface Source {
  sourceId: string;
  file: string;
  sha256: string;
  records: number;
  entries: ChatEntry[];
  cv: Cv;
}

/** Error in the data directory. `sourceId` names the file only by its technical ID; messages contain no values. */
export interface SourceProblem {
  sourceId: string | null;
  problem: Problem;
}

/**
 * Result of reading: all sources, or the errors. A single invalid file means no result at all, so that the import never
 * works with a partial set of sources and never removes entries because a file could not be read.
 */
export type SourcesResult =
  | { ok: true; sources: Source[]; skipped: number }
  | { ok: false; missingDirectory: boolean; problems: SourceProblem[]; total: number };

/** File extension of the formats the import reads. The first version reads JSONL in the format of the CV data. */
export const SOURCE_EXTENSION = ".jsonl";

/**
 * Reads every `*.jsonl` file below the data directory and validates it like the CV data (docs/CVData.md). Other files,
 * hidden files and symbolic links are skipped and only counted. The import never reads the fictional template, so a
 * fresh installation with an empty data directory has no entries.
 */
export async function readSources(dataDir: string, model: string): Promise<SourcesResult> {
  const directory = await stat(dataDir).catch((error: unknown) => errorCode(error));
  if (typeof directory === "string") {
    const missing = directory === "ENOENT";
    const message = missing ? "Der Datenordner aus RAG_DATA_DIR fehlt. Ihn mit „init“ anlegen." : `Der Datenordner aus RAG_DATA_DIR ist nicht lesbar (${directory}).`;
    return { ok: false, missingDirectory: missing, problems: [{ sourceId: null, problem: { line: null, field: null, message } }], total: 1 };
  }
  if (!directory.isDirectory()) {
    return { ok: false, missingDirectory: false, problems: [{ sourceId: null, problem: { line: null, field: null, message: "RAG_DATA_DIR ist kein Ordner." } }], total: 1 };
  }

  const entries = await readdir(dataDir, { recursive: true, withFileTypes: true }).catch((error: unknown) => errorCode(error));
  if (typeof entries === "string") {
    return { ok: false, missingDirectory: false, problems: [{ sourceId: null, problem: { line: null, field: null, message: `Der Datenordner aus RAG_DATA_DIR ist nicht lesbar (${entries}).` } }], total: 1 };
  }

  const files: string[] = [];
  let skipped = 0;
  for (const entry of entries) {
    if (entry.isDirectory()) continue;
    const file = relative(dataDir, join(entry.parentPath, entry.name)).split(sep).join("/");
    const hidden = file.split("/").some((part) => part.startsWith("."));
    if (entry.isFile() && !hidden && file.endsWith(SOURCE_EXTENSION)) files.push(file);
    else skipped += 1;
  }
  files.sort();

  const sources: Source[] = [];
  const problems: SourceProblem[] = [];
  let total = 0;
  for (const file of files) {
    const sourceId = sourceIdFor(file);
    const read = await readSourceFile(join(dataDir, file));
    if (typeof read === "string") {
      problems.push({ sourceId, problem: { line: null, field: null, message: read } });
      total += 1;
      continue;
    }
    const parsed = parseCv(read);
    if (!parsed.ok) {
      // parseCv reports at most its first errors; the total keeps the real number.
      problems.push(...parsed.problems.map((problem) => ({ sourceId, problem })));
      total += parsed.total;
      continue;
    }
    const { cv } = parsed;
    const records = 1 + cv.stations.length + cv.skills.length + cv.projects.length + cv.faq.length;
    sources.push({ sourceId, file, sha256: sha256(read), records, entries: chatEntries(cv, file, model), cv });
  }
  if (total > 0) return { ok: false, missingDirectory: false, problems: problems.slice(0, MAX_PROBLEMS), total };
  return { ok: true, sources, skipped };
}

/** A problem as text, such as `Quelle q-1a2b3c4d5e6f, Zeile 3, Feld „to“: …`. */
export function formatSourceProblem({ sourceId, problem }: SourceProblem): string {
  if (sourceId === null) return problem.message;
  return problem.line === null ? `Quelle ${sourceId}: ${problem.message}` : `Quelle ${sourceId}, ${formatProblem(problem)}`;
}

/** Bytes of a source file, or a message without path and content. */
async function readSourceFile(path: string): Promise<Uint8Array | string> {
  try {
    const info = await stat(path);
    if (info.size > MAX_CV_BYTES) return "ist größer als 1 MiB.";
    return new Uint8Array(await readFile(path));
  } catch (error) {
    return `ist nicht lesbar (${errorCode(error)}).`;
  }
}

/** Error code such as `ENOENT` or `EACCES`; Node's message would name the path. */
function errorCode(error: unknown): string {
  return String((error as { code?: unknown }).code);
}
