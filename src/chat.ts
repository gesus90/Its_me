import { MAX_HISTORY_TEXT, MAX_HISTORY_TURNS, type ApiAnswer, type ApiReply, type ChatTurn, type DirectKind } from "./chatApi";
import { DEMO_ANSWERS, type DemoAnswer } from "./demoData";
import { LANGUAGES, type Language } from "./language";

/** Demo state that can be forced via the `zustand` URL parameter. */
export type DemoMode = "normal" | "laden" | "keine-quelle" | "fehler";

/** A demo state other than the normal one; the footer names it while it is forced. */
export type ForcedDemoMode = Exclude<DemoMode, "normal">;

export type ReplyStatus = "loading" | "answer" | "direct" | "no-source" | "error";

export interface UserMessage {
  id: string;
  role: "user";
  text: string;
}

export interface AssistantMessage {
  id: string;
  role: "assistant";
  question: string;
  status: ReplyStatus;
  attempt: number;
  /** ID of the demo answer. The texts are looked up in the visible language, so a switch of language translates the answer. */
  answerId: string | null;
  /** Language the question was asked in. The chat API answers in it, and its answer stays in it after a switch. */
  language: Language;
  /** Answer of the chat API with its source cards; `null` in the demo and until the chat API has answered. */
  api: ApiAnswer | null;
  /** Kind of fixed reply shown in the current language, otherwise `null`. */
  direct: DirectKind | null;
}

export type ChatMessage = UserMessage | AssistantMessage;

export type AnswerPart = { kind: "text"; text: string } | { kind: "cite"; index: number };

const FORCED_MODES: readonly ForcedDemoMode[] = ["laden", "keine-quelle", "fehler"];

// The offline demo recognises complete sample requests. Matching a topic word on its own would
// also redirect questions about a project, such as a weather app.
const DEMO_OFF_TOPIC = [
  /^(?:wie (?:ist|wird) (?:das wetter(?: heute| morgen)?|(?:heute|morgen) das wetter)|erzähl(?:e)? (?:mir )?einen witz)$/,
  /^(?:(?:what(?:'s| is) the weather(?: like)?|how(?:'s| is) the weather|what will the weather be like)(?: today| tomorrow)?|tell (?:me )?a joke)$/,
];

/** Reads the demo state from a query string such as `?zustand=fehler`. */
export function readDemoMode(search: string): DemoMode {
  const value = new URLSearchParams(search).get("zustand");
  return FORCED_MODES.find((mode) => mode === value) ?? "normal";
}

/**
 * Finds the demo answer for a question by its exact text or a keyword and returns its ID. Questions and keywords of all
 * languages count, so a question in German also finds its answer while the page is English, and vice versa.
 */
export function findDemoAnswer(question: string): string | null {
  const normalized = question.trim().toLowerCase();
  const matches = (answer: DemoAnswer) => answer.question.toLowerCase() === normalized || answer.keywords.some((keyword) => normalized.includes(keyword));
  const match = DEMO_ANSWERS.de.find((_, position) => LANGUAGES.some((language) => matches(DEMO_ANSWERS[language][position])));
  return match?.id ?? null;
}

/** The demo answer with an ID in a language. */
export function demoAnswer(language: Language, id: string): DemoAnswer {
  const answer = DEMO_ANSWERS[language].find((entry) => entry.id === id);
  if (answer === undefined) throw new Error(`Unbekannte Demo-Antwort: ${id}`);
  return answer;
}

export function isPendingReply(message: ChatMessage): message is AssistantMessage {
  return message.role === "assistant" && message.status === "loading";
}

/**
 * Completes a pending demo request. In the "fehler" state only the first attempt
 * fails, so that the path via "Erneut versuchen" can be tested as well.
 */
export function resolveReply(message: AssistantMessage, mode: DemoMode): AssistantMessage {
  if (mode === "fehler" && message.attempt === 1) {
    return { ...message, status: "error" };
  }
  if (mode === "keine-quelle") return applyApiReply(message, { status: "no-source" });
  const question = message.question.trim().toLowerCase().replaceAll("’", "'").replace(/\s+/g, " ").replace(/[?.!]+$/, "").trimEnd();
  if (DEMO_OFF_TOPIC.some((pattern) => pattern.test(question))) return applyApiReply(message, { status: "direct", kind: "offtopic" });
  // Broad demo keywords such as "mail" and "schreib" must not offer a contact card for a private location.
  const privateLocation = /\b(?:dein(?:e[nmrs]?)? (?:privatadresse|wohnadresse|geburtsort|private adresse)|(?:bist|wurdest) du geboren|your (?:birthplace|place of birth|(?:private|home|residential) address)|were you born)\b/.test(question);
  const answerId = privateLocation ? null : findDemoAnswer(message.question);
  return { ...message, status: answerId === null ? "no-source" : "answer", answerId };
}

/** Completes a pending question with the reply of the chat API. */
export function applyApiReply(message: AssistantMessage, reply: ApiReply): AssistantMessage {
  if (reply.status === "answer") return { ...message, status: "answer", answerId: null, api: reply.answer, direct: null };
  if (reply.status === "direct") return { ...message, status: "direct", answerId: null, api: null, direct: reply.kind };
  return { ...message, status: reply.status, answerId: null, api: null, direct: null };
}

/**
 * The earlier exchanges that accompany the question of the answer with the ID `before` to the chat API: the latest
 * {@link MAX_HISTORY_TURNS} questions asked before it in this tab, each with its answer if it got one in words.
 * Fixed replies are left out so an unrelated exchange cannot displace the last profile question. The history lives in the messages
 * of this tab; a reload or another tab starts without one.
 */
export function chatHistory(messages: ChatMessage[], before: string): ChatTurn[] {
  const earlier = messages.slice(0, messages.findIndex((message) => message.id === before));
  const turns = earlier.flatMap((message): ChatTurn[] => {
    if (message.role !== "assistant" || message.status === "direct") return [];
    const question = clip(message.question);
    // Citation markers belong to the source cards of that answer, not to its words.
    const answer = message.api === null ? "" : clip(message.api.paragraphs.join(" ").replace(/\s*\[\d+\]/g, ""));
    return [answer === "" ? { question } : { question, answer }];
  });
  return turns.slice(-MAX_HISTORY_TURNS);
}

/**
 * A text as the chat API accepts it in the history: one line without control characters, at most
 * {@link MAX_HISTORY_TEXT} characters, and not cut through a character that takes two code units, such as an emoji.
 */
function clip(text: string): string {
  const line = text.replace(/[\s\u0000-\u001f\u007f-\u009f]+/g, " ").trim();
  return line.slice(0, MAX_HISTORY_TEXT).replace(/[\ud800-\udbff]$/, "").trimEnd();
}

/** Splits an answer paragraph into text segments and zero-based source indices. */
export function splitCitations(paragraph: string): AnswerPart[] {
  return paragraph
    .split(/(\[\d+\])/)
    .filter((part) => part !== "")
    .map((part) => {
      const cite = /^\[(\d+)\]$/.exec(part);
      return cite === null ? { kind: "text", text: part } : { kind: "cite", index: Number(cite[1]) - 1 };
    });
}

/** Returns the demo questions in a language that have not yet been answered in the chat history. */
export function remainingSuggestions(messages: ChatMessage[], language: Language): DemoAnswer[] {
  const answered = new Set(messages.flatMap((message) => (message.role === "assistant" && message.answerId !== null ? [message.answerId] : [])));
  return DEMO_ANSWERS[language].filter((answer) => !answered.has(answer.id));
}
