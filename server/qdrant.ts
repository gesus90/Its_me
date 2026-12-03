import type { QdrantConfig } from "./config";

/** Kind of failure in the connection check, so that logs and tests can attribute the outage unambiguously. */
export type QdrantFailure = "nicht-erreichbar" | "zeitueberschreitung" | "nicht-autorisiert" | "fehlerhafte-antwort";

/** Result of the connection check. Messages name the URL and the cause, never the API key. */
export type QdrantStatus =
  | { ok: true; url: string; version: string; collections: number }
  | { ok: false; url: string; reason: QdrantFailure; message: string };

type Failure = { ok: false; reason: QdrantFailure; message: string };
type Outcome = { ok: true; body: unknown } | Failure;

/**
 * Checks whether the configured Qdrant service is reachable and accepts the key. The check only reads: `GET /`
 * returns the version, `GET /collections` the number of collections. It creates nothing and changes nothing.
 */
export async function checkQdrant(config: QdrantConfig): Promise<QdrantStatus> {
  const info = await getJson(config, "/");
  if (!info.ok) return { url: config.url, ...info };
  const version = readVersion(info.body);
  if (version === null) return failure(config, "fehlerhafte-antwort", `Unter ${config.url} antwortet kein Qdrant-Dienst.`);

  const list = await getJson(config, "/collections");
  if (!list.ok) return { url: config.url, ...list };
  const collections = readCollectionCount(list.body);
  if (collections === null) return failure(config, "fehlerhafte-antwort", `Qdrant unter ${config.url} liefert keine Liste der Collections.`);

  return { ok: true, url: config.url, version, collections };
}

async function getJson(config: QdrantConfig, path: string): Promise<Outcome> {
  const headers: Record<string, string> = { accept: "application/json" };
  if (config.apiKey !== null) headers["api-key"] = config.apiKey;

  let response: Response;
  try {
    response = await fetch(`${config.url}${path}`, { headers, redirect: "error", signal: AbortSignal.timeout(config.timeoutMs) });
  } catch (error) {
    if (isTimeout(error)) return timeout(config, path);
    return { ok: false, reason: "nicht-erreichbar", message: `Qdrant unter ${config.url} ist nicht erreichbar (${String(error)}).` };
  }

  if (response.status === 401 || response.status === 403) {
    return { ok: false, reason: "nicht-autorisiert", message: `Qdrant unter ${config.url} lehnt die Anfrage ab (HTTP ${response.status}). QDRANT_API_KEY prüfen.` };
  }
  if (!response.ok) {
    return { ok: false, reason: "fehlerhafte-antwort", message: `Qdrant unter ${config.url} antwortet auf ${path} mit HTTP ${response.status}.` };
  }
  try {
    return { ok: true, body: await response.json() };
  } catch (error) {
    // The maximum duration also covers the response body, not just establishing the connection.
    if (isTimeout(error)) return timeout(config, path);
    return { ok: false, reason: "fehlerhafte-antwort", message: `Qdrant unter ${config.url} liefert auf ${path} kein JSON.` };
  }
}

function isTimeout(error: unknown): boolean {
  return error instanceof Error && error.name === "TimeoutError";
}

function timeout(config: QdrantConfig, path: string): Failure {
  return { ok: false, reason: "zeitueberschreitung", message: `Qdrant unter ${config.url} hat auf ${path} nicht innerhalb von ${config.timeoutMs} ms geantwortet.` };
}

function failure(config: QdrantConfig, reason: QdrantFailure, message: string): QdrantStatus {
  return { ok: false, url: config.url, reason, message };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** Version from `GET /` if the response comes from Qdrant. */
function readVersion(body: unknown): string | null {
  return isRecord(body) && typeof body.title === "string" && /qdrant/i.test(body.title) && typeof body.version === "string" ? body.version : null;
}

/** Number of collections from `GET /collections`. */
function readCollectionCount(body: unknown): number | null {
  return isRecord(body) && isRecord(body.result) && Array.isArray(body.result.collections) ? body.result.collections.length : null;
}
