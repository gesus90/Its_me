/** Umgebungsvariablen des Backend-Prozesses, etwa `process.env`. */
export type Environment = Record<string, string | undefined>;

/** Verbindungsangaben des Backends zu Qdrant. Sie stammen ausschließlich aus der Serverkonfiguration. */
export interface QdrantConfig {
  /** Basisadresse des internen Qdrant-Dienstes ohne abschließenden Schrägstrich, zum Beispiel `http://qdrant:6333`. */
  url: string;
  /** Schlüssel, den das Backend im Kopf `api-key` mitschickt, oder `null`, wenn der Dienst keinen verlangt. */
  apiKey: string | null;
  /** Höchstdauer je Anfrage in Millisekunden. */
  timeoutMs: number;
}

/** Ergebnis beim Lesen der Konfiguration: gültige Angaben oder eine Meldung, die die betroffene Variable nennt. */
export type ConfigResult = { ok: true; config: QdrantConfig } | { ok: false; message: string };

export const DEFAULT_TIMEOUT_MS = 2000;
const MAX_TIMEOUT_MS = 60000;

/**
 * Liest `QDRANT_URL`, `QDRANT_API_KEY` und `QDRANT_TIMEOUT_MS`. Die Adresse ist Pflicht und darf keine Zugangsdaten
 * enthalten, damit der Schlüssel nur in `QDRANT_API_KEY` steht und nie mit der Adresse in Meldungen gelangt.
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

/** Höchstdauer aus der Konfiguration; ohne Angabe gilt der Standardwert, ungültige Angaben ergeben `null`. */
function readTimeout(raw: string | undefined): number | null {
  const value = raw?.trim() ?? "";
  if (value === "") return DEFAULT_TIMEOUT_MS;
  if (!/^\d+$/.test(value)) return null;
  const timeout = Number(value);
  return timeout >= 1 && timeout <= MAX_TIMEOUT_MS ? timeout : null;
}
