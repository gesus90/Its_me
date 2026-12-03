/** Environment variables of the backend process, such as `process.env`. */
export type Environment = Record<string, string | undefined>;

/** Connection settings of the backend for Qdrant. They come exclusively from the server configuration. */
export interface QdrantConfig {
  /** Base URL of the internal Qdrant service without a trailing slash, for example `http://qdrant:6333`. */
  url: string;
  /** Key the backend sends in the `api-key` header, or `null` if the service does not require one. */
  apiKey: string | null;
  /** Maximum duration per request in milliseconds. */
  timeoutMs: number;
}

/** Result of reading the configuration: valid settings or a message naming the affected variable. */
export type ConfigResult = { ok: true; config: QdrantConfig } | { ok: false; message: string };

export const DEFAULT_TIMEOUT_MS = 2000;
const MAX_TIMEOUT_MS = 60000;

/**
 * Reads `QDRANT_URL`, `QDRANT_API_KEY` and `QDRANT_TIMEOUT_MS`. The URL is required and must not contain credentials,
 * so that the key lives only in `QDRANT_API_KEY` and never ends up in messages together with the URL.
 */
export function readQdrantConfig(env: Environment): ConfigResult {
  const rawUrl = env.QDRANT_URL?.trim() ?? "";
  if (rawUrl === "") {
    return { ok: false, message: "QDRANT_URL fehlt. Die Adresse des internen Qdrant-Dienstes gehört in die Serverkonfiguration, zum Beispiel http://qdrant:6333." };
  }
  if (!URL.canParse(rawUrl)) return { ok: false, message: "QDRANT_URL ist keine gültige Adresse." };
  const url = new URL(rawUrl);
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return { ok: false, message: `QDRANT_URL muss mit http:// oder https:// beginnen, nicht mit ${url.protocol}//.` };
  }
  if (url.username !== "" || url.password !== "") {
    return { ok: false, message: "QDRANT_URL darf keine Zugangsdaten enthalten. Der Schlüssel gehört in QDRANT_API_KEY." };
  }
  if (url.search !== "" || url.hash !== "") {
    return { ok: false, message: "QDRANT_URL darf weder Abfrage noch Fragment enthalten." };
  }

  const timeout = readTimeout(env.QDRANT_TIMEOUT_MS);
  if (timeout === null) {
    return { ok: false, message: `QDRANT_TIMEOUT_MS muss eine ganze Zahl von 1 bis ${MAX_TIMEOUT_MS} sein.` };
  }

  const apiKey = env.QDRANT_API_KEY?.trim() ?? "";
  return { ok: true, config: { url: url.href.replace(/\/+$/, ""), apiKey: apiKey === "" ? null : apiKey, timeoutMs: timeout } };
}

/** Maximum duration from the configuration; without a value the default applies, invalid values yield `null`. */
function readTimeout(raw: string | undefined): number | null {
  const value = raw?.trim() ?? "";
  if (value === "") return DEFAULT_TIMEOUT_MS;
  if (!/^\d+$/.test(value)) return null;
  const timeout = Number(value);
  return timeout >= 1 && timeout <= MAX_TIMEOUT_MS ? timeout : null;
}
