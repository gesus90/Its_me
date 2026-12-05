import { stat } from "node:fs/promises";
import { join, resolve, sep } from "node:path";
import { answerQuestion, type ChatReply } from "./chatAnswer";
import { isChatLanguage, readChatConfig, type ChatConfig, type ChatLanguage } from "./chatConfig";
import { MAX_HISTORY_TEXT, MAX_HISTORY_TURNS, type ChatTurn } from "./chatRouting";
import type { Environment } from "./config";
import type { Log } from "./start";

/** Address of the chat API on the same site. */
export const CHAT_PATH = "/api/chat";
/** Liveness check for Compose and the web server; it checks no other service and returns no content. */
export const HEALTH_PATH = "/api/health";
/** Longest question in characters after whitespace has been collapsed. */
export const MAX_QUESTION_LENGTH = 500;
/** Largest request body in bytes; a question of 500 characters with the largest history needs less. */
export const MAX_BODY_BYTES = 8192;
/** Questions answered at the same time; further ones get `ausgelastet` instead of queueing up at the model. */
export const MAX_PENDING = 4;

/** Exit codes of `bun server/chat.ts`: running, server could not start, configuration invalid. */
export const CHAT_EXIT = { ok: 0, server: 1, config: 2 } as const;

/** Reasons of an error reply. They name the kind of failure only, never a question, a text or an address. */
export type ChatErrorReason =
  | "ungueltige-anfrage"
  | "nicht-gefunden"
  | "methode-nicht-erlaubt"
  | "ausgelastet"
  | "quellen-ungueltig"
  | "suche-nicht-verfuegbar"
  | "modell-nicht-verfuegbar"
  | "intern";

/**
 * A valid question: text with collapsed whitespace, the language of the site the answer has to be in, and the earlier
 * exchanges of the same conversation the browser sent along (none without the field).
 */
export interface ChatRequest {
  question: string;
  language: ChatLanguage;
  history: ChatTurn[];
}

const JSON_HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" };
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/;

/**
 * Reads the body of `POST /api/chat`: the fields `question` (1 to {@link MAX_QUESTION_LENGTH} characters) and
 * `language` (`de` or `en`) and optionally `history`, the earlier exchanges of the same conversation. Anything else is
 * not a valid request.
 */
export function readChatRequest(body: unknown): ChatRequest | null {
  if (!isRecord(body)) return null;
  if (!hasOnly(body, ["question", "language", "history"]) || !isChatLanguage(body.language)) return null;
  const question = readLine(body.question, MAX_QUESTION_LENGTH);
  const history = readHistory(body.history);
  if (question === null || question === "" || history === null) return null;
  return { question, language: body.language, history };
}

/**
 * Reads `history`: at most {@link MAX_HISTORY_TURNS} exchanges, oldest first, each with a `question` and optionally an
 * `answer` of at most {@link MAX_HISTORY_TEXT} characters. Without the field there is no history, as for requests
 * that know only `question` and `language`.
 */
function readHistory(value: unknown): ChatTurn[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > MAX_HISTORY_TURNS) return null;
  const turns: ChatTurn[] = [];
  for (const item of value) {
    if (!isRecord(item) || !hasOnly(item, ["question", "answer"])) return null;
    const question = readLine(item.question, MAX_HISTORY_TEXT);
    const answer = item.answer === undefined || item.answer === null ? "" : readLine(item.answer, MAX_HISTORY_TEXT);
    if (question === null || question === "" || answer === null) return null;
    turns.push({ question, answer: answer === "" ? null : answer });
  }
  return turns;
}

/** A text with collapsed whitespace, or `null` if it is no text, too long or contains control characters. */
function readLine(value: unknown, limit: number): string | null {
  if (typeof value !== "string") return null;
  const line = value.replace(/\s+/g, " ").trim();
  return line.length > limit || CONTROL.test(line) ? null : line;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasOnly(fields: Record<string, unknown>, known: string[]): boolean {
  return Object.keys(fields).every((field) => known.includes(field));
}

/**
 * Request handler of the chat API and, with `staticDir`, of the static build on the same address. Questions, their
 * history and evidence never reach the log: it records only failures, with their kind, the address of the service and
 * the HTTP status. The history lives only in the request; the handler keeps nothing between two requests but the
 * number of questions in progress. `answer` replaces the answering in tests of the HTTP layer.
 */
export function createChatHandler(config: ChatConfig, log: Log, answer: typeof answerQuestion = answerQuestion): (request: Request) => Promise<Response> {
  let pending = 0;

  async function chat(request: Request): Promise<Response> {
    if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) return failure(415, "ungueltige-anfrage");
    const raw = await request.text();
    if (new TextEncoder().encode(raw).length > MAX_BODY_BYTES) return failure(413, "ungueltige-anfrage");
    let body: unknown;
    try {
      body = JSON.parse(raw);
    } catch {
      return failure(400, "ungueltige-anfrage");
    }
    const question = readChatRequest(body);
    if (question === null) return failure(400, "ungueltige-anfrage");
    if (pending >= MAX_PENDING) return failure(503, "ausgelastet");

    pending += 1;
    try {
      const outcome = await answer(config, question.question, question.language, question.history);
      if (outcome.ok) return reply(200, outcome.reply);
      log.error(`Chat: Keine Antwort möglich (${outcome.reason}${outcome.detail === null ? "" : `, ${outcome.detail}`}). ${outcome.message}`);
      return failure(503, outcome.reason);
    } finally {
      pending -= 1;
    }
  }

  return async function handle(request: Request): Promise<Response> {
    const { pathname } = new URL(request.url);
    try {
      if (pathname === CHAT_PATH) return request.method === "POST" ? await chat(request) : failure(405, "methode-nicht-erlaubt", { allow: "POST" });
      if (pathname === HEALTH_PATH) return request.method === "GET" ? reply(200, { status: "ok" }) : failure(405, "methode-nicht-erlaubt", { allow: "GET" });
      if (pathname === "/api" || pathname.startsWith("/api/")) return failure(404, "nicht-gefunden");
      return await serveStatic(config.staticDir, pathname, request.method);
    } catch (error) {
      // Only the kind of the error: a message could repeat parts of the request.
      log.error(`Chat: Unerwarteter Fehler (${errorKind(error)}).`);
      return failure(500, "intern");
    }
  };
}

/**
 * Serves the static build like `scripts/serve-dist.mjs`: `/` is the only page, the hashed files of the build are
 * delivered under their names, everything else is `404`. Without a build every path outside the API is `404`.
 */
async function serveStatic(root: string | null, pathname: string, method: string): Promise<Response> {
  if (root === null || (method !== "GET" && method !== "HEAD")) return notFound();
  if (pathname === "/") return new Response(Bun.file(join(root, "index.html")), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" } });
  const file = assetPath(root, pathname);
  if (file === null) return notFound();
  const info = await stat(file).catch(() => null);
  return info?.isFile() ? new Response(Bun.file(file)) : notFound();
}

function assetPath(root: string, pathname: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  const file = resolve(root, `.${decoded}`);
  return file.startsWith(root + sep) && !file.endsWith(".html") ? file : null;
}

function reply(status: number, body: ChatReply | { status: "ok" }): Response {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}

function failure(status: number, reason: ChatErrorReason, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify({ status: "error", reason }), { status, headers: { ...JSON_HEADERS, ...extra } });
}

function notFound(): Response {
  return new Response("Nicht gefunden", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
}

function errorKind(error: unknown): string {
  const code = (error as { code?: unknown } | null)?.code;
  if (typeof code === "string" && code !== "") return code;
  return error instanceof Error ? error.name : "unbekannt";
}

/** The running server with exit code `0`, or no server and the exit code that says why it did not start. */
export type ChatStart = { exitCode: 0; server: { stop(force?: boolean): void; port: number | undefined; url: URL } } | { exitCode: number; server: null };

/**
 * Starts the chat API (`bun server/chat.ts`): reads the configuration, checks the static build if one is configured,
 * listens on `CHAT_HOST:CHAT_PORT` and reports the address, the search and the answer model without a key. It contacts
 * no service at the start; every question reads the sources and searches anew.
 */
export async function startChat(env: Environment, log: Log): Promise<ChatStart> {
  const read = readChatConfig(env);
  if (!read.ok) {
    log.error(`Chat: Konfiguration unvollständig. ${read.message}`);
    return { exitCode: CHAT_EXIT.config, server: null };
  }
  const config = read.config;
  if (config.staticDir !== null && !(await Bun.file(join(config.staticDir, "index.html")).exists())) {
    log.error("Chat: Konfiguration unvollständig. CHAT_STATIC_DIR enthält keine index.html. Vorher den Build erstellen, zum Beispiel mit bun run build.");
    return { exitCode: CHAT_EXIT.config, server: null };
  }

  let server: Bun.Server<undefined>;
  try {
    server = Bun.serve({ hostname: config.host, port: config.port, maxRequestBodySize: MAX_BODY_BYTES, fetch: createChatHandler(config, log) });
  } catch (error) {
    log.error(`Chat: Der Server konnte nicht starten (${errorKind(error)}). CHAT_HOST und CHAT_PORT prüfen.`);
    return { exitCode: CHAT_EXIT.server, server: null };
  }
  log.log(`Chat: API unter ${new URL(CHAT_PATH, server.url).href} bereit${config.staticDir === null ? "" : ", dazu der statische Build aus CHAT_STATIC_DIR unter /"}.`);
  log.log(`Chat: Suche in der Collection „${config.collection}“ mit „${config.embedding.model}“ unter ${config.embedding.url}, nur Einträge, die im Datenordner weiterhin für den Chat freigegeben sind.`);
  log.log(
    config.model === null
      ? "Chat: Kein Antwortmodell konfiguriert. Eindeutige FAQ-Einträge werden direkt beantwortet, andere Treffer nur als Quellen gezeigt."
      : `Chat: Antwortmodell „${config.model.model}“ unter ${config.model.url} (${config.model.apiKey === null ? "ohne" : "mit"} Schlüssel, Zeitlimit ${config.model.timeoutMs} ms).`,
  );
  return { exitCode: CHAT_EXIT.ok, server };
}
