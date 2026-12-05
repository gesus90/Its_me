import type { ApiAnswer, ApiReply } from "./chatApi";
import { DEMO_ANSWERS, type DemoAnswer } from "./demoData";
import { LANGUAGES, type Language } from "./language";

/** Demo state that can be forced via the `zustand` URL parameter. */
export type DemoMode = "normal" | "laden" | "keine-quelle" | "fehler";

/** A demo state other than the normal one; the footer names it while it is forced. */
export type ForcedDemoMode = Exclude<DemoMode, "normal">;

export type ReplyStatus = "loading" | "answer" | "no-source" | "error";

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
}

export type ChatMessage = UserMessage | AssistantMessage;

export type AnswerPart = { kind: "text"; text: string } | { kind: "cite"; index: number };

const FORCED_MODES: readonly ForcedDemoMode[] = ["laden", "keine-quelle", "fehler"];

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
  const answerId = mode === "keine-quelle" ? null : findDemoAnswer(message.question);
  return { ...message, status: answerId === null ? "no-source" : "answer", answerId };
}

/** Completes a pending question with the reply of the chat API. */
export function applyApiReply(message: AssistantMessage, reply: ApiReply): AssistantMessage {
  if (reply.status === "answer") return { ...message, status: "answer", answerId: null, api: reply.answer };
  return { ...message, status: reply.status, answerId: null, api: null };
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
