import type { AnswerModelConfig } from "./chatConfig";

/** Kind of failure of the answer model, as for Qdrant and the embedding model. */
export type ModelFailure = "nicht-erreichbar" | "zeitueberschreitung" | "nicht-autorisiert" | "fehlerhafte-antwort";

/** A message of the conversation sent to the model. */
export interface ModelMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

/**
 * Text of the first choice and whether the model finished it (`complete` is `false` if it stopped at the token limit),
 * or the failure. Messages name the address and the HTTP status, never the question, the evidence or the response body.
 */
export type ModelResult = { ok: true; text: string; complete: boolean } | { ok: false; reason: ModelFailure; message: string };

/** Upper limit of the answer length in tokens; three short sentences need far less. */
export const MAX_ANSWER_TOKENS = 320;

/** Limits of one request that differ from the defaults: a shorter text, or the time another request left. */
export interface ModelLimits {
  /** Upper limit of the text in tokens instead of {@link MAX_ANSWER_TOKENS}. */
  maxTokens?: number;
  /** Maximum duration in milliseconds instead of the configured one, for the rest of a time limit already running. */
  timeoutMs?: number;
}

/**
 * Sends the conversation to the OpenAI-compatible endpoint `POST <url>/v1/chat/completions` of the local model
 * service (Ollama, llama-server, vLLM) without streaming and with temperature `0`, so that the same question gives the
 * same answer as far as the service allows. The key, if configured, goes only into the `Authorization` header. The
 * maximum duration covers the connection and the complete answer.
 */
export async function completeChat(config: AnswerModelConfig, messages: ModelMessage[], limits: ModelLimits = {}): Promise<ModelResult> {
  const headers: Record<string, string> = { "content-type": "application/json", accept: "application/json" };
  if (config.apiKey !== null) headers.authorization = `Bearer ${config.apiKey}`;
  const signal = AbortSignal.timeout(limits.timeoutMs ?? config.timeoutMs);

  let response: Response;
  try {
    response = await fetch(`${config.url}/v1/chat/completions`, {
      method: "POST",
      headers,
      body: JSON.stringify({ model: config.model, messages, temperature: 0, max_tokens: limits.maxTokens ?? MAX_ANSWER_TOKENS, stream: false }),
      redirect: "error",
      signal,
    });
  } catch (error) {
    if (isTimeout(error)) return timeout(config);
    return { ok: false, reason: "nicht-erreichbar", message: `Das Antwortmodell unter ${config.url} ist nicht erreichbar (${errorName(error)}).` };
  }
  if (response.status === 401 || response.status === 403) {
    return { ok: false, reason: "nicht-autorisiert", message: `Das Antwortmodell unter ${config.url} lehnt die Anfrage ab (HTTP ${response.status}). CHAT_MODEL_API_KEY prüfen.` };
  }
  if (!response.ok) return { ok: false, reason: "fehlerhafte-antwort", message: `Das Antwortmodell unter ${config.url} antwortet mit HTTP ${response.status}.` };

  let body: unknown;
  try {
    body = await response.json();
  } catch (error) {
    if (isTimeout(error)) return timeout(config);
    return { ok: false, reason: "fehlerhafte-antwort", message: `Das Antwortmodell unter ${config.url} liefert kein JSON.` };
  }
  const choice = isRecord(body) && Array.isArray(body.choices) && isRecord(body.choices[0]) ? body.choices[0] : null;
  const message = choice !== null && isRecord(choice.message) ? choice.message : null;
  if (choice === null || message === null || typeof message.content !== "string") {
    return { ok: false, reason: "fehlerhafte-antwort", message: `Das Antwortmodell unter ${config.url} liefert keine Antwort im Format der Chat-Schnittstelle.` };
  }
  return { ok: true, text: message.content, complete: choice.finish_reason !== "length" };
}

function isTimeout(error: unknown): boolean {
  return error instanceof Error && error.name === "TimeoutError";
}

/** Only the code or kind of the error, such as `ConnectionRefused`; its message could carry details of the host. */
function errorName(error: unknown): string {
  const { code, name } = error as { code?: unknown; name?: unknown };
  return String(code ?? name);
}

function timeout(config: AnswerModelConfig): ModelResult {
  return { ok: false, reason: "zeitueberschreitung", message: `Das Antwortmodell unter ${config.url} hat nicht innerhalb von ${config.timeoutMs} ms geantwortet.` };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
