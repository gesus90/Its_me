import { resolve } from "node:path";
import type { Environment, QdrantConfig } from "./config";
import { homeOf, isLocalHost, readRagConfig, WORKING_TREE, type EmbeddingConfig } from "./ragConfig";

/** Languages of the site; a question names the one its answer has to be in. */
export const CHAT_LANGUAGES = ["de", "en"] as const;
export type ChatLanguage = (typeof CHAT_LANGUAGES)[number];

/**
 * Local answer model behind an OpenAI-compatible chat interface (`POST /v1/chat/completions`), as Ollama, llama-server
 * and vLLM provide it. Address and key exist only in the server configuration; the browser never sees them.
 */
export interface AnswerModelConfig {
  /** Base URL without a path and without a trailing slash, for example `http://llama-server:8080`. */
  url: string;
  /** Model ID the service expects in the field `model`. */
  model: string;
  /** Optional key the chat API sends as `Authorization: Bearer …`, or `null`. */
  apiKey: string | null;
  /** Maximum duration of a request to the model in milliseconds, connection and complete answer included. */
  timeoutMs: number;
}

/** Settings of the chat API. They come exclusively from the server configuration. */
export interface ChatConfig {
  qdrant: QdrantConfig;
  embedding: EmbeddingConfig;
  /** Data directory with the source files of the import; hits count only if they still match these files. */
  dataDir: string;
  collection: string;
  /** Answer model, or `null`: then only unambiguous FAQ entries are answered in words, other hits as sources only. */
  model: AnswerModelConfig | null;
  /** Minimum similarity of a hit; below it a question counts as without evidence. */
  minScore: number;
  /** Minimum similarity of an FAQ entry for a direct answer from its approved answer text. */
  faqScore: number;
  /** Language of the source texts; an FAQ answer is quoted directly only for questions in this language. */
  sourceLanguage: ChatLanguage;
  host: string;
  port: number;
  /** Optional static build that the chat API serves at `/` on the same address, otherwise `null`. */
  staticDir: string | null;
}

export type ChatConfigResult = { ok: true; config: ChatConfig } | { ok: false; message: string };

export const DEFAULT_CHAT_HOST = "127.0.0.1";
export const DEFAULT_CHAT_PORT = 8787;
export const DEFAULT_MODEL_TIMEOUT_MS = 30000;
const MAX_MODEL_TIMEOUT_MS = 300000;
/**
 * Defaults for the local embedding model `BAAI/bge-m3`, measured with fictional data (docs/Configuration.md, section
 * 14.6): questions about the CV reached about 0.40 to 0.52, clearly unrelated ones 0.30 to 0.38, a literal FAQ question
 * 0.70 and more.
 */
export const DEFAULT_MIN_SCORE = 0.4;
export const DEFAULT_FAQ_SCORE = 0.65;
const MAX_LINE = 200;
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/;
const SCORE = /^(0(\.\d{1,4})?|1(\.0{1,4})?)$/;
const HOST = /^[A-Za-z0-9.:_[\]-]{1,253}$/;

/**
 * Reads the configuration of the chat API: Qdrant, embedding model, data directory and collection as for the RAG import
 * (`readRagConfig`), plus the answer model, the thresholds, the language of the sources, address and port, and an
 * optional static build. Messages name the variable, never a key.
 */
export function readChatConfig(env: Environment, workingTree: string = WORKING_TREE, home: string = homeOf(env)): ChatConfigResult {
  const rag = readRagConfig(env, workingTree, home);
  if (!rag.ok) return rag;
  const model = readAnswerModel(env);
  if (!model.ok) return model;

  const minScore = readScore(env.CHAT_MIN_SCORE, DEFAULT_MIN_SCORE);
  if (minScore === null) return { ok: false, message: "CHAT_MIN_SCORE muss eine Zahl von 0 bis 1 sein, zum Beispiel 0.5." };
  const faqScore = readScore(env.CHAT_FAQ_SCORE, DEFAULT_FAQ_SCORE);
  if (faqScore === null || faqScore < minScore) return { ok: false, message: "CHAT_FAQ_SCORE muss eine Zahl von 0 bis 1 sein, mindestens so groß wie CHAT_MIN_SCORE." };

  const language = env.CHAT_SOURCE_LANGUAGE?.trim() || "de";
  if (!isChatLanguage(language)) return { ok: false, message: "CHAT_SOURCE_LANGUAGE muss de oder en sein." };

  const host = env.CHAT_HOST?.trim() || DEFAULT_CHAT_HOST;
  if (!HOST.test(host)) return { ok: false, message: "CHAT_HOST muss ein Hostname oder eine IP-Adresse sein, zum Beispiel 127.0.0.1." };
  const rawPort = env.CHAT_PORT?.trim() ?? "";
  const port = rawPort === "" ? DEFAULT_CHAT_PORT : /^\d{1,5}$/.test(rawPort) ? Number(rawPort) : Infinity;
  if (port > 65535) return { ok: false, message: "CHAT_PORT muss eine ganze Zahl von 0 bis 65535 sein; 0 wählt einen freien Port." };

  const rawStatic = env.CHAT_STATIC_DIR?.trim() ?? "";
  return {
    ok: true,
    config: {
      ...rag.config,
      model: model.model,
      minScore,
      faqScore,
      sourceLanguage: language,
      host,
      port,
      staticDir: rawStatic === "" ? null : resolve(rawStatic),
    },
  };
}

export function isChatLanguage(value: unknown): value is ChatLanguage {
  return CHAT_LANGUAGES.some((language) => language === value);
}

type ModelResult = { ok: true; model: AnswerModelConfig | null } | { ok: false; message: string };

/**
 * Reads `CHAT_MODEL_URL`, `CHAT_MODEL_ID`, `CHAT_MODEL_API_KEY` and `CHAT_MODEL_TIMEOUT_MS`. Without an address there is
 * no answer model. The address must point to a local service like the embedding model, so that questions and evidence
 * never reach an external provider through a configuration mistake.
 */
export function readAnswerModel(env: Environment): ModelResult {
  const rawUrl = env.CHAT_MODEL_URL?.trim() ?? "";
  const id = env.CHAT_MODEL_ID?.trim() ?? "";
  const key = env.CHAT_MODEL_API_KEY?.trim() ?? "";
  if (rawUrl === "") {
    if (id !== "" || key !== "") return { ok: false, message: "CHAT_MODEL_URL fehlt. Ohne die Adresse des Modelldienstes bleiben CHAT_MODEL_ID und CHAT_MODEL_API_KEY unbenutzt." };
    return { ok: true, model: null };
  }
  if (!URL.canParse(rawUrl)) return { ok: false, message: "CHAT_MODEL_URL ist keine gültige Adresse." };
  const url = new URL(rawUrl);
  if (url.protocol !== "http:" && url.protocol !== "https:") return { ok: false, message: "CHAT_MODEL_URL muss mit http:// oder https:// beginnen." };
  if (url.username !== "" || url.password !== "" || url.search !== "" || url.hash !== "") {
    return { ok: false, message: "CHAT_MODEL_URL darf weder Zugangsdaten noch Abfrage oder Fragment enthalten. Ein Schlüssel gehört in CHAT_MODEL_API_KEY." };
  }
  if (url.pathname !== "/") return { ok: false, message: "CHAT_MODEL_URL nennt nur Protokoll, Host und Port, ohne Pfad wie /v1; die Chat-API ergänzt /v1/chat/completions." };
  if (!isLocalHost(url.hostname)) {
    return { ok: false, message: "CHAT_MODEL_URL muss auf einen lokalen Dienst zeigen: einen Dienstnamen ohne Punkt, localhost oder eine private IP-Adresse. Fragen und Belege bleiben lokal." };
  }
  if (id === "" || id.length > MAX_LINE || CONTROL.test(id)) return { ok: false, message: `CHAT_MODEL_ID muss die Modell-ID des Dienstes enthalten (einzeilig, höchstens ${MAX_LINE} Zeichen).` };
  // Only visible ASCII characters fit into the Authorization header; anything else would make every request fail.
  if (key.length > 1000 || !/^[\x21-\x7e]*$/.test(key)) return { ok: false, message: "CHAT_MODEL_API_KEY darf nur sichtbare ASCII-Zeichen enthalten und höchstens 1000 Zeichen haben." };

  const rawTimeout = env.CHAT_MODEL_TIMEOUT_MS?.trim() ?? "";
  const timeoutMs = rawTimeout === "" ? DEFAULT_MODEL_TIMEOUT_MS : /^\d+$/.test(rawTimeout) ? Number(rawTimeout) : 0;
  if (timeoutMs < 1 || timeoutMs > MAX_MODEL_TIMEOUT_MS) return { ok: false, message: `CHAT_MODEL_TIMEOUT_MS muss eine ganze Zahl von 1 bis ${MAX_MODEL_TIMEOUT_MS} sein.` };
  return { ok: true, model: { url: url.origin, model: id, apiKey: key === "" ? null : key, timeoutMs } };
}

/** A threshold from `0` to `1` with at most four decimals; without a value the default, otherwise `null` if invalid. */
function readScore(raw: string | undefined, fallback: number): number | null {
  const value = raw?.trim() ?? "";
  if (value === "") return fallback;
  return SCORE.test(value) ? Number(value) : null;
}
