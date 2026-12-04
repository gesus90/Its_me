import { isAbsolute, join, relative, resolve } from "node:path";
import type { Environment } from "./config";
import { homeOf, isLocalHost, WORKING_TREE } from "./ragConfig";
import { PLACEHOLDER_MODEL } from "./timelinePlaceholder";

/**
 * Configuration of the image tool for the journey (`bun server/timeline.ts`). Reference photos, variants, approvals and
 * the manifest live in a folder outside the Git working tree; the image service and its key come only from the server
 * configuration.
 */

/** The local placeholder: it sends nothing and draws silhouettes (`server/timelinePlaceholder.ts`). */
export interface PlaceholderProvider {
  kind: "placeholder";
  model: string;
  size: string;
}

/**
 * An external image service with an OpenAI-compatible endpoint `POST /v1/images/edits`. It receives the reference photos
 * of a run, and only after the person has explicitly agreed to exactly that run.
 */
export interface ExternalProvider {
  kind: "external";
  /** Base address without a trailing slash. */
  url: string;
  model: string;
  /** Key for the `Authorization` header. It never appears in messages, the manifest or the preview. */
  apiKey: string;
  /** Requested size, for example `1800x1200`. */
  size: string;
  timeoutMs: number;
}

export type ImageProvider = PlaceholderProvider | ExternalProvider;

export type TimelineDirResult = { ok: true; dir: string } | { ok: false; message: string };
export type ProviderResult = { ok: true; provider: ImageProvider } | { ok: false; message: string };

export const DEFAULT_IMAGE_SIZE = "1800x1200";
export const DEFAULT_IMAGE_TIMEOUT_MS = 300000;
const MAX_IMAGE_TIMEOUT_MS = 900000;
const MAX_MODEL_LENGTH = 200;
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/;

/** Default folder if `TIMELINE_DIR` is not set, next to the data directory of the RAG import. */
export function defaultTimelineDir(home: string): string {
  return join(home, ".local", "share", "its-me", "timeline");
}

/**
 * Folder from `TIMELINE_DIR`, absolute, relative to the working directory or starting with `~/`, otherwise the default.
 * It must lie outside the Git working tree, so that neither Git nor the static build can ever pick up reference photos,
 * variants or the manifest.
 */
export function readTimelineDir(env: Environment, workingTree: string = WORKING_TREE, home: string = homeOf(env)): TimelineDirResult {
  const raw = env.TIMELINE_DIR?.trim() ?? "";
  const dir = raw === "" ? defaultTimelineDir(home) : resolve(raw === "~" || raw.startsWith("~/") ? join(home, raw.slice(1)) : raw);
  const inside = relative(workingTree, dir);
  if (inside === "" || (!inside.startsWith("..") && !isAbsolute(inside))) {
    return { ok: false, message: "TIMELINE_DIR liegt im Git-Arbeitsbaum. Referenzfotos, Varianten und Manifest gehören an einen Ort außerhalb des Repositorys, zum Beispiel ~/.local/share/its-me/timeline." };
  }
  return { ok: true, dir };
}

/**
 * The image service from `IMAGE_PROVIDER`: `placeholder` (default) or `external` with `IMAGE_API_URL`, `IMAGE_MODEL`,
 * `IMAGE_API_KEY`, `IMAGE_SIZE` and `IMAGE_TIMEOUT_MS`. An external address needs `https://`; plain `http://` is only
 * accepted for a local service. Messages name the variable, never the key.
 */
export function readProvider(env: Environment): ProviderResult {
  const kind = env.IMAGE_PROVIDER?.trim() || "placeholder";
  const size = env.IMAGE_SIZE?.trim() || DEFAULT_IMAGE_SIZE;
  const dimensions = /^(\d{4,5})x(\d{4,5})$/.exec(size);
  if (dimensions === null || Number(dimensions[1]) < 1800 || Number(dimensions[2]) < 1200 || Math.abs(Number(dimensions[1]) / Number(dimensions[2]) - 1.5) > 0.015) {
    return { ok: false, message: "IMAGE_SIZE muss eine Größe im Format 3:2 mit mindestens 1800x1200 sein, zum Beispiel 1800x1200." };
  }
  if (kind === "placeholder") return { ok: true, provider: { kind, model: PLACEHOLDER_MODEL, size: DEFAULT_IMAGE_SIZE } };
  if (kind !== "external") return { ok: false, message: "IMAGE_PROVIDER muss placeholder oder external sein." };

  const rawUrl = env.IMAGE_API_URL?.trim() ?? "";
  if (rawUrl === "" || !URL.canParse(rawUrl)) return { ok: false, message: "IMAGE_API_URL fehlt oder ist keine gültige Adresse des Bilddienstes." };
  const url = new URL(rawUrl);
  if (url.username !== "" || url.password !== "" || url.search !== "" || url.hash !== "") {
    return { ok: false, message: "IMAGE_API_URL darf weder Zugangsdaten noch Abfrage oder Fragment enthalten. Der Schlüssel gehört in IMAGE_API_KEY." };
  }
  if (url.protocol !== "https:" && !(url.protocol === "http:" && isLocalHost(url.hostname))) {
    return { ok: false, message: "IMAGE_API_URL muss mit https:// beginnen; http:// gilt nur für einen lokalen Dienst." };
  }
  const model = env.IMAGE_MODEL?.trim() ?? "";
  if (model === "" || model.length > MAX_MODEL_LENGTH || CONTROL.test(model)) {
    return { ok: false, message: `IMAGE_MODEL muss den Namen des Bildmodells enthalten (einzeilig, höchstens ${MAX_MODEL_LENGTH} Zeichen).` };
  }
  const apiKey = env.IMAGE_API_KEY?.trim() ?? "";
  if (apiKey === "" || CONTROL.test(apiKey)) return { ok: false, message: "IMAGE_API_KEY fehlt. Der Schlüssel des Bilddienstes gehört nur in die Serverkonfiguration, nie in Befehle oder Chat." };
  const rawTimeout = env.IMAGE_TIMEOUT_MS?.trim() ?? "";
  const timeoutMs = rawTimeout === "" ? DEFAULT_IMAGE_TIMEOUT_MS : /^\d+$/.test(rawTimeout) ? Number(rawTimeout) : 0;
  if (timeoutMs < 1 || timeoutMs > MAX_IMAGE_TIMEOUT_MS) return { ok: false, message: `IMAGE_TIMEOUT_MS muss eine ganze Zahl von 1 bis ${MAX_IMAGE_TIMEOUT_MS} sein.` };
  return { ok: true, provider: { kind, url: url.href.replace(/\/+$/, ""), model, apiKey, size, timeoutMs } };
}
