import { DEMO_ANSWERS, type DemoAnswer } from "./demoData";

/** Demo state that can be forced via the `zustand` URL parameter. */
export type DemoMode = "normal" | "laden" | "keine-quelle" | "fehler";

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
  answer: DemoAnswer | null;
}

export type ChatMessage = UserMessage | AssistantMessage;

export type AnswerPart = { kind: "text"; text: string } | { kind: "cite"; index: number };

export const DEMO_MODE_LABELS: Record<Exclude<DemoMode, "normal">, string> = {
  laden: "Lädt",
  "keine-quelle": "Keine passende Quelle",
  fehler: "Fehler",
};

const FORCED_MODES = Object.keys(DEMO_MODE_LABELS) as Exclude<DemoMode, "normal">[];

/** Reads the demo state from a query string such as `?zustand=fehler`. */
export function readDemoMode(search: string): DemoMode {
  const value = new URLSearchParams(search).get("zustand");
  return FORCED_MODES.find((mode) => mode === value) ?? "normal";
}

/** Finds the demo answer for a question by its exact text or a keyword. */
export function findDemoAnswer(question: string): DemoAnswer | null {
  const normalized = question.trim().toLowerCase();
  const match = DEMO_ANSWERS.find(
    (answer) => answer.question.toLowerCase() === normalized || answer.keywords.some((keyword) => normalized.includes(keyword)),
  );
  return match ?? null;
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
  const answer = mode === "keine-quelle" ? null : findDemoAnswer(message.question);
  return { ...message, status: answer === null ? "no-source" : "answer", answer };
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

/** Returns the demo questions that have not yet been answered in the chat history. */
export function remainingSuggestions(messages: ChatMessage[]): DemoAnswer[] {
  const answered = new Set(messages.flatMap((message) => (message.role === "assistant" && message.answer !== null ? [message.answer.id] : [])));
  return DEMO_ANSWERS.filter((answer) => !answered.has(answer.id));
}
