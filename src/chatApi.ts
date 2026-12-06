import type { Language } from "./language";

/**
 * Where the chat gets its answers. `demo`: from the fictional demo answers in the browser, without any request.
 * `api`: from the chat API of the same site (`POST /api/chat`), which uses approved sources for profile answers. The build
 * decides it (`CHAT_MODE`, docs/Configuration.md, section 14) and writes it into the root element.
 */
export type ChatMode = "demo" | "api";

/** Attribute of the root element that carries the chat mode from the prerendered HTML to React. */
export const CHAT_ATTRIBUTE = "data-chat";

/** Address of the chat API on the same site; the only address the site ever sends a request to. */
export const CHAT_API_PATH = "/api/chat";

/** Longest wait for an answer in the browser; the chat API itself limits the model to a shorter time. */
export const CHAT_TIMEOUT_MS = 90000;

/**
 * Kinds of a fixed reply to social messages, corrections and requests that need unavailable tools. The chat API names only
 * the kind; the chat shows its fixed sentence, so there is never a text without a source that says something about the
 * person.
 */
export const DIRECT_KINDS = ["greeting", "thanks", "farewell", "smalltalk", "offtopic", "correction"] as const;
export type DirectKind = (typeof DIRECT_KINDS)[number];

/**
 * An earlier exchange of this tab that accompanies a question, so that a follow-up such as "And after that?" can be
 * understood: the question and, if it got one, the answer in words.
 */
export interface ChatTurn {
  question: string;
  answer?: string;
}

/** At most this many earlier exchanges accompany a question, the latest ones; the chat API accepts no more. */
export const MAX_HISTORY_TURNS = 3;
/** Longest question or answer of an earlier exchange in characters; longer ones are cut. */
export const MAX_HISTORY_TEXT = 300;

export const SOURCE_TYPES = ["profile", "station", "skill", "project", "faq"] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];

/** Source card of an answer of the chat API. All values come from the approved source, never from model text. */
export interface ApiSource {
  id: string;
  type: SourceType;
  title: string;
  excerpt: string;
  /** Months of a station (`YYYY-MM`, `to` `null` while ongoing), otherwise `null`. */
  period: { from: string; to: string | null } | null;
  body: string[];
}

/**
 * Answer of the chat API as the chat shows it: in words from an FAQ entry or from the local model, or only as matching
 * sources. Citation markers `[n]` refer to the source at position `n`.
 */
export interface ApiAnswer {
  origin: "faq" | "model" | "sources" | "general";
  paragraphs: string[];
  sources: ApiSource[];
}

/**
 * Reply of the chat API as the chat needs it: an answer from sources, a direct reply of a fixed kind, no matching
 * source, or an error of any kind.
 */
export type ApiReply = { status: "answer"; answer: ApiAnswer } | { status: "direct"; kind: DirectKind } | { status: "no-source" } | { status: "error" };

const MAX_SOURCES = 4;
const MAX_PARAGRAPHS = 3;

/** The chat mode the build has written into the root element. Anything but `api` keeps the demo. */
export function readChatMode(root: Element): ChatMode {
  return root.getAttribute(CHAT_ATTRIBUTE) === "api" ? "api" : "demo";
}

/**
 * Sends a question with the earlier exchanges of this tab to the chat API of the same site and reads the reply. Every
 * failure, from a missing network to an unexpected body, ends as `error`, so the chat shows the error state and offers
 * another attempt.
 */
export async function askChat(question: string, language: Language, history: ChatTurn[], signal: AbortSignal, request: typeof fetch = fetch): Promise<ApiReply> {
  try {
    const response = await request(CHAT_API_PATH, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ question, language, history }),
      credentials: "same-origin",
      cache: "no-store",
      signal: AbortSignal.any([signal, AbortSignal.timeout(CHAT_TIMEOUT_MS)]),
    });
    if (!response.ok) return { status: "error" };
    return parseChatReply(await response.json());
  } catch {
    return { status: "error" };
  }
}

/** Reads the JSON body of a successful reply strictly; anything that does not match the contract counts as an error. */
export function parseChatReply(body: unknown): ApiReply {
  if (!isRecord(body)) return { status: "error" };
  if (body.status === "no-source") return { status: "no-source" };
  if (body.status === "direct") {
    const kind = DIRECT_KINDS.find((entry) => entry === body.kind);
    return kind === undefined ? { status: "error" } : { status: "direct", kind };
  }
  if (body.status === "general") {
    return isTextList(body.paragraphs, MAX_PARAGRAPHS)
      ? { status: "answer", answer: { origin: "general", paragraphs: body.paragraphs, sources: [] } }
      : { status: "error" };
  }
  const sources = readSources(body.sources);
  if (sources === null) return { status: "error" };
  if (body.status === "sources") return { status: "answer", answer: { origin: "sources", paragraphs: [], sources } };
  const paragraphs = body.paragraphs;
  if (body.status !== "answer" || (body.origin !== "faq" && body.origin !== "model") || !isTextList(paragraphs, MAX_PARAGRAPHS)) return { status: "error" };
  return { status: "answer", answer: { origin: body.origin, paragraphs, sources } };
}

function readSources(value: unknown): ApiSource[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_SOURCES) return null;
  const sources: ApiSource[] = [];
  for (const item of value) {
    if (!isRecord(item) || typeof item.id !== "string" || typeof item.title !== "string" || typeof item.excerpt !== "string" || !isTextList(item.body, 20)) return null;
    const type = SOURCE_TYPES.find((entry) => entry === item.type);
    const period = readPeriod(item.period);
    if (type === undefined || period === undefined) return null;
    sources.push({ id: item.id, type, title: item.title, excerpt: item.excerpt, period, body: item.body });
  }
  return sources;
}

function readPeriod(value: unknown): ApiSource["period"] | undefined {
  if (value === null) return null;
  if (!isRecord(value) || typeof value.from !== "string" || (value.to !== null && typeof value.to !== "string")) return undefined;
  return { from: value.from, to: value.to };
}

function isTextList(value: unknown, limit: number): value is string[] {
  return Array.isArray(value) && value.length > 0 && value.length <= limit && value.every((item) => typeof item === "string");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
