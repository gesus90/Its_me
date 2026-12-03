import type { EmbeddingConfig } from "./ragConfig";

/** Kind of failure of the embedding model, so that messages and tests can attribute the outage unambiguously. */
export type EmbeddingFailure = "nicht-erreichbar" | "zeitueberschreitung" | "fehlerhafte-antwort";

/** Vectors in the order of the texts, or the reason why the local model did not deliver them. */
export type EmbeddingResult = { ok: true; vectors: number[][] } | { ok: false; reason: EmbeddingFailure; message: string };

/** Number of texts per request. Small batches keep each request well within the limits of a CPU model. */
export const EMBEDDING_BATCH_SIZE = 16;

/**
 * Computes embeddings with the local model through its OpenAI-compatible endpoint `POST /v1/embeddings`, which Text
 * Embeddings Inference and other local model servers provide. All vectors must have the same dimension. Messages name
 * the address and the cause, but never a text and never the response body, which could repeat input.
 */
export async function embedTexts(config: EmbeddingConfig, texts: string[]): Promise<EmbeddingResult> {
  const vectors: number[][] = [];
  for (let start = 0; start < texts.length; start += EMBEDDING_BATCH_SIZE) {
    const batch = await embedBatch(config, texts.slice(start, start + EMBEDDING_BATCH_SIZE));
    if (!batch.ok) return batch;
    vectors.push(...batch.vectors);
  }
  if (vectors.some((vector) => vector.length !== vectors[0].length)) {
    return { ok: false, reason: "fehlerhafte-antwort", message: `Das Embedding-Modell unter ${config.url} liefert Vektoren unterschiedlicher Länge.` };
  }
  return { ok: true, vectors };
}

async function embedBatch(config: EmbeddingConfig, input: string[]): Promise<EmbeddingResult> {
  let response: Response;
  try {
    response = await fetch(`${config.url}/v1/embeddings`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ model: config.model, input }),
      redirect: "error",
      signal: AbortSignal.timeout(config.timeoutMs),
    });
  } catch (error) {
    if (isTimeout(error)) return timeout(config);
    return { ok: false, reason: "nicht-erreichbar", message: `Das Embedding-Modell unter ${config.url} ist nicht erreichbar (${String(error)}).` };
  }
  if (!response.ok) {
    return { ok: false, reason: "fehlerhafte-antwort", message: `Das Embedding-Modell unter ${config.url} antwortet mit HTTP ${response.status}.` };
  }
  let body: unknown;
  try {
    body = await response.json();
  } catch (error) {
    if (isTimeout(error)) return timeout(config);
    return { ok: false, reason: "fehlerhafte-antwort", message: `Das Embedding-Modell unter ${config.url} liefert kein JSON.` };
  }
  const vectors = readVectors(body, input.length);
  if (vectors === null) return { ok: false, reason: "fehlerhafte-antwort", message: `Das Embedding-Modell unter ${config.url} liefert keine passenden Vektoren.` };
  return { ok: true, vectors };
}

/** Vectors from `{ data: [{ index, embedding }] }`, sorted by index; `null` if the number or a value does not fit. */
function readVectors(body: unknown, count: number): number[][] | null {
  if (!isRecord(body) || !Array.isArray(body.data) || body.data.length !== count) return null;
  const vectors: (number[] | undefined)[] = new Array(count);
  for (const item of body.data) {
    if (!isRecord(item) || !Number.isInteger(item.index) || !Array.isArray(item.embedding)) return null;
    const index = item.index as number;
    const embedding = item.embedding as unknown[];
    if (index < 0 || index >= count || vectors[index] !== undefined || embedding.length === 0) return null;
    if (!embedding.every((value) => typeof value === "number" && Number.isFinite(value))) return null;
    vectors[index] = embedding as number[];
  }
  return vectors as number[][];
}

function isTimeout(error: unknown): boolean {
  return error instanceof Error && error.name === "TimeoutError";
}

function timeout(config: EmbeddingConfig): EmbeddingResult {
  return { ok: false, reason: "zeitueberschreitung", message: `Das Embedding-Modell unter ${config.url} hat nicht innerhalb von ${config.timeoutMs} ms geantwortet.` };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
