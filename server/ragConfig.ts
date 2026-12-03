import { homedir } from "node:os";
import { isAbsolute, join, relative, resolve } from "node:path";
import { readQdrantConfig, type Environment, type QdrantConfig } from "./config";

/** Connection to the local embedding model. There is no key: the model runs on the server itself. */
export interface EmbeddingConfig {
  /** Base URL of the local embedding service without a trailing slash, for example `http://embedding:80`. */
  url: string;
  /** Name of the model. It is sent along and stored with every entry, so that a model change updates all entries. */
  model: string;
  /** Maximum duration per request in milliseconds. */
  timeoutMs: number;
}

/** Settings of the RAG import. They come exclusively from the server configuration. */
export interface RagConfig {
  qdrant: QdrantConfig;
  embedding: EmbeddingConfig;
  /** Data directory with the source files, outside the Git working tree. */
  dataDir: string;
  /** Qdrant collection that holds the approved entries. */
  collection: string;
}

export type RagConfigResult = { ok: true; config: RagConfig } | { ok: false; message: string };
export type DataDirResult = { ok: true; dataDir: string } | { ok: false; message: string };

export const DEFAULT_COLLECTION = "its-me-knowledge";
export const DEFAULT_EMBEDDING_TIMEOUT_MS = 60000;
const MAX_EMBEDDING_TIMEOUT_MS = 600000;
const MAX_MODEL_LENGTH = 200;
const COLLECTION = /^[a-z0-9][a-z0-9_-]{0,62}$/;
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/;

/** Root of the working tree: the directory that contains `server/`. Inside the container this is `/app`. */
export const WORKING_TREE = resolve(import.meta.dir, "..");

/** Default data directory if `RAG_DATA_DIR` is not set; `compose.yaml` uses the same path. */
export function defaultDataDir(home: string = homedir()): string {
  return join(home, ".local", "share", "its-me", "data");
}

/**
 * Data directory from `RAG_DATA_DIR`, absolute, relative to the working directory or starting with `~/`. It must lie
 * outside the Git working tree, so that neither Git nor the static build in `dist/` can ever pick up source files. The
 * home directory comes from `HOME` in the same environment, like the `~` in `compose.yaml`.
 */
export function readDataDir(env: Environment, workingTree: string = WORKING_TREE, home: string = homeOf(env)): DataDirResult {
  const raw = env.RAG_DATA_DIR?.trim() ?? "";
  const dataDir = raw === "" ? defaultDataDir(home) : resolve(raw === "~" || raw.startsWith("~/") ? join(home, raw.slice(1)) : raw);
  const inside = relative(workingTree, dataDir);
  if (inside === "" || (!inside.startsWith("..") && !isAbsolute(inside))) {
    return { ok: false, message: "RAG_DATA_DIR liegt im Git-Arbeitsbaum. Der Datenordner gehört an einen Ort außerhalb des Repositorys, zum Beispiel ~/.local/share/its-me/data." };
  }
  return { ok: true, dataDir };
}

/** Reads the complete configuration of the import: Qdrant, embedding model, data directory and collection. */
export function readRagConfig(env: Environment, workingTree: string = WORKING_TREE, home: string = homeOf(env)): RagConfigResult {
  const qdrant = readQdrantConfig(env);
  if (!qdrant.ok) return qdrant;
  const embedding = readEmbeddingConfig(env);
  if (!embedding.ok) return embedding;
  const dataDir = readDataDir(env, workingTree, home);
  if (!dataDir.ok) return dataDir;
  const collection = env.RAG_COLLECTION?.trim() || DEFAULT_COLLECTION;
  if (!COLLECTION.test(collection)) {
    return { ok: false, message: "RAG_COLLECTION muss aus Kleinbuchstaben, Ziffern, Bindestrich und Unterstrich bestehen (höchstens 63 Zeichen)." };
  }
  return { ok: true, config: { qdrant: qdrant.config, embedding: embedding.config, dataDir: dataDir.dataDir, collection } };
}

/** Home directory from `HOME` in the environment, otherwise that of the operating system. */
export function homeOf(env: Environment): string {
  return env.HOME?.trim() || homedir();
}

type EmbeddingResult = { ok: true; config: EmbeddingConfig } | { ok: false; message: string };

/**
 * Reads `EMBEDDING_URL`, `EMBEDDING_MODEL` and `EMBEDDING_TIMEOUT_MS`. The address must point to a local service: a
 * service name without a dot (as in `compose.yaml`), `localhost` or a loopback or private IP address. That way texts
 * from the source files cannot reach an external provider through a configuration mistake.
 */
export function readEmbeddingConfig(env: Environment): EmbeddingResult {
  const rawUrl = env.EMBEDDING_URL?.trim() ?? "";
  if (rawUrl === "") return { ok: false, message: "EMBEDDING_URL fehlt. Die Adresse des lokalen Embedding-Dienstes gehört in die Serverkonfiguration, zum Beispiel http://embedding:80." };
  if (!URL.canParse(rawUrl)) return { ok: false, message: "EMBEDDING_URL ist keine gültige Adresse." };
  const url = new URL(rawUrl);
  if (url.protocol !== "http:" && url.protocol !== "https:") return { ok: false, message: "EMBEDDING_URL muss mit http:// oder https:// beginnen." };
  if (url.username !== "" || url.password !== "" || url.search !== "" || url.hash !== "") {
    return { ok: false, message: "EMBEDDING_URL darf weder Zugangsdaten noch Abfrage oder Fragment enthalten." };
  }
  if (!isLocalHost(url.hostname)) {
    return {
      ok: false,
      message: "EMBEDDING_URL muss auf einen lokalen Dienst zeigen: einen Dienstnamen ohne Punkt, localhost oder eine private IP-Adresse. Embeddings werden nur lokal berechnet.",
    };
  }

  const model = env.EMBEDDING_MODEL?.trim() ?? "";
  if (model === "" || model.length > MAX_MODEL_LENGTH || CONTROL.test(model)) {
    return { ok: false, message: `EMBEDDING_MODEL muss den Namen des lokalen Modells enthalten (einzeilig, höchstens ${MAX_MODEL_LENGTH} Zeichen).` };
  }

  const rawTimeout = env.EMBEDDING_TIMEOUT_MS?.trim() ?? "";
  const timeoutMs = rawTimeout === "" ? DEFAULT_EMBEDDING_TIMEOUT_MS : /^\d+$/.test(rawTimeout) ? Number(rawTimeout) : 0;
  if (timeoutMs < 1 || timeoutMs > MAX_EMBEDDING_TIMEOUT_MS) {
    return { ok: false, message: `EMBEDDING_TIMEOUT_MS muss eine ganze Zahl von 1 bis ${MAX_EMBEDDING_TIMEOUT_MS} sein.` };
  }
  return { ok: true, config: { url: url.href.replace(/\/+$/, ""), model, timeoutMs } };
}

/** Service name without a dot, `localhost`, or a loopback, private or link-local IP address. */
export function isLocalHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost")) return true;
  if (host.startsWith("[")) return isLocalIpv6(host.slice(1, -1));
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (ipv4 !== null) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    return a === 127 || a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254);
  }
  return /^[a-z0-9]([a-z0-9_-]*[a-z0-9])?$/.test(host);
}

/** Loopback `::1`, unique local addresses `fc00::/7` and link-local addresses `fe80::/10`. */
function isLocalIpv6(address: string): boolean {
  return address === "::1" || /^f[cd][0-9a-f]{0,2}:/.test(address) || /^fe[89ab][0-9a-f]?:/.test(address);
}
