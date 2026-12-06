import type { QdrantConfig } from "./config";
import { isRecord, qdrantRequest, type QdrantError } from "./qdrant";

/** Stored entry as far as the import needs it to compare: no text and no vector. */
export interface IndexedPoint {
  id: string;
  /** Technical ID of the source file, `null` for points that the import did not write. */
  sourceId: string | null;
  type: string | null;
  contentHash: string | null;
}

/** State of the collection: missing, or present with vector size and all points. */
export type IndexState = { exists: false } | { exists: true; size: number; points: IndexedPoint[] };

/** A point to write: technical ID, vector and payload with text and source reference. */
export interface PointToWrite {
  id: string;
  vector: number[];
  payload: Record<string, unknown>;
}

/** Hit of a search: technical IDs, content hash and similarity, no text. */
export interface SearchHit {
  id: string;
  score: number;
  sourceId: string | null;
  type: string | null;
  /** Content hash stored by the import, so that the chat API can tell whether the entry still matches its source. */
  contentHash: string | null;
}

export type IndexResult<T> = { ok: true; value: T } | QdrantError;

/** Payload fields the import reads back. The text stays in Qdrant. */
const COMPARED_FIELDS = ["sourceId", "type", "contentHash"];
const SCROLL_LIMIT = 256;
const WRITE_BATCH_SIZE = 64;

/**
 * Reads the state of the collection without changing anything: `GET /collections/<name>` for the vector size and
 * `POST /collections/<name>/points/scroll` (a read request) for all points with the compared fields, without vectors.
 */
export async function readIndex(config: QdrantConfig, collection: string): Promise<IndexResult<IndexState>> {
  const info = await qdrantRequest(config, `/collections/${collection}`);
  if (!info.ok) return info.status === 404 ? { ok: true, value: { exists: false } } : info;
  const size = readVectorSize(info.body);
  if (size === null) return invalid(config, `liefert für die Collection „${collection}“ keine Vektorgröße`);

  const points: IndexedPoint[] = [];
  let offset: unknown = null;
  do {
    const page = await qdrantRequest(config, `/collections/${collection}/points/scroll`, {
      method: "POST",
      body: { limit: SCROLL_LIMIT, with_payload: COMPARED_FIELDS, with_vector: false, ...(offset === null ? {} : { offset }) },
    });
    if (!page.ok) return page;
    const read = readPage(page.body);
    if (read === null) return invalid(config, "liefert keine lesbare Liste der Einträge");
    points.push(...read.points);
    offset = read.next;
  } while (offset !== null);
  return { ok: true, value: { exists: true, size, points } };
}

/** Creates the collection with the vector size of the model and cosine similarity. */
export async function createCollection(config: QdrantConfig, collection: string, size: number): Promise<IndexResult<null>> {
  const result = await qdrantRequest(config, `/collections/${collection}`, { method: "PUT", body: { vectors: { size, distance: "Cosine" } } });
  return result.ok ? { ok: true, value: null } : result;
}

/**
 * Removes a whole collection with its points. Only the chat benchmark uses it, for the collection of its own run; the
 * import never removes a collection.
 */
export async function deleteCollection(config: QdrantConfig, collection: string): Promise<IndexResult<null>> {
  const result = await qdrantRequest(config, `/collections/${collection}`, { method: "DELETE" });
  return result.ok ? { ok: true, value: null } : result;
}

/** Writes points in batches and waits until Qdrant has applied each batch. The same ID replaces an existing point. */
export async function upsertPoints(config: QdrantConfig, collection: string, points: PointToWrite[]): Promise<IndexResult<null>> {
  for (let start = 0; start < points.length; start += WRITE_BATCH_SIZE) {
    const result = await qdrantRequest(config, `/collections/${collection}/points?wait=true`, { method: "PUT", body: { points: points.slice(start, start + WRITE_BATCH_SIZE) } });
    if (!result.ok) return result;
  }
  return { ok: true, value: null };
}

/** Removes points by their technical ID and waits until Qdrant has applied the removal. */
export async function deletePoints(config: QdrantConfig, collection: string, ids: string[]): Promise<IndexResult<null>> {
  for (let start = 0; start < ids.length; start += WRITE_BATCH_SIZE) {
    const result = await qdrantRequest(config, `/collections/${collection}/points/delete?wait=true`, { method: "POST", body: { points: ids.slice(start, start + WRITE_BATCH_SIZE) } });
    if (!result.ok) return result;
  }
  return { ok: true, value: null };
}

/** Most similar points to a query vector, with technical IDs and content hashes only. */
export async function searchIndex(config: QdrantConfig, collection: string, vector: number[], limit: number): Promise<IndexResult<SearchHit[]>> {
  const result = await qdrantRequest(config, `/collections/${collection}/points/query`, { method: "POST", body: { query: vector, limit, with_payload: COMPARED_FIELDS, with_vector: false } });
  if (!result.ok) return result;
  const points = isRecord(result.body) && isRecord(result.body.result) ? result.body.result.points : undefined;
  if (!Array.isArray(points)) return invalid(config, "liefert keine Trefferliste");
  const hits: SearchHit[] = [];
  for (const point of points) {
    const read = readPoint(point);
    if (read === null || !isRecord(point) || typeof point.score !== "number") return invalid(config, "liefert keine Trefferliste");
    hits.push({ id: read.id, score: point.score, sourceId: read.sourceId, type: read.type, contentHash: read.contentHash });
  }
  return { ok: true, value: hits };
}

function readVectorSize(body: unknown): number | null {
  const config = isRecord(body) && isRecord(body.result) && isRecord(body.result.config) ? body.result.config : null;
  const vectors = config !== null && isRecord(config.params) ? config.params.vectors : null;
  const size = isRecord(vectors) ? vectors.size : null;
  return Number.isInteger(size) && (size as number) > 0 ? (size as number) : null;
}

function readPage(body: unknown): { points: IndexedPoint[]; next: unknown } | null {
  const result = isRecord(body) && isRecord(body.result) ? body.result : null;
  if (result === null || !Array.isArray(result.points)) return null;
  const points: IndexedPoint[] = [];
  for (const point of result.points) {
    const read = readPoint(point);
    if (read === null) return null;
    points.push(read);
  }
  return { points, next: result.next_page_offset ?? null };
}

function readPoint(point: unknown): IndexedPoint | null {
  if (!isRecord(point) || (typeof point.id !== "string" && typeof point.id !== "number")) return null;
  const payload = isRecord(point.payload) ? point.payload : {};
  return { id: String(point.id), sourceId: textOrNull(payload.sourceId), type: textOrNull(payload.type), contentHash: textOrNull(payload.contentHash) };
}

function textOrNull(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function invalid<T>(config: QdrantConfig, what: string): IndexResult<T> {
  return { ok: false, reason: "fehlerhafte-antwort", message: `Qdrant unter ${config.url} ${what}.`, status: null };
}
