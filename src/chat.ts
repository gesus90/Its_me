import { DEMO_ANSWERS, type DemoAnswer } from "./demoData";

/** Über den URL-Parameter `zustand` erzwingbarer Demo-Zustand. */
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

/** Liest den Demo-Zustand aus einem Query-String wie `?zustand=fehler`. */
export function readDemoMode(search: string): DemoMode {
  const value = new URLSearchParams(search).get("zustand");
  return FORCED_MODES.find((mode) => mode === value) ?? "normal";
}

/** Sucht die Demo-Antwort zu einer Frage über den exakten Fragetext oder ein Stichwort. */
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
 * Schließt eine laufende Demo-Anfrage ab. Im Zustand „fehler“ scheitert nur der
 * erste Versuch, damit sich auch der Weg über „Erneut versuchen“ prüfen lässt.
 */
export function resolveReply(message: AssistantMessage, mode: DemoMode): AssistantMessage {
  if (mode === "fehler" && message.attempt === 1) {
    return { ...message, status: "error" };
  }
  const answer = mode === "keine-quelle" ? null : findDemoAnswer(message.question);
  return { ...message, status: answer === null ? "no-source" : "answer", answer };
}

/** Zerlegt einen Antwortabsatz in Textstücke und nullbasierte Quellenpositionen. */
export function splitCitations(paragraph: string): AnswerPart[] {
  return paragraph
    .split(/(\[\d+\])/)
    .filter((part) => part !== "")
    .map((part) => {
      const cite = /^\[(\d+)\]$/.exec(part);
      return cite === null ? { kind: "text", text: part } : { kind: "cite", index: Number(cite[1]) - 1 };
    });
}

/** Liefert die Demo-Fragen, die im Verlauf noch nicht beantwortet wurden. */
export function remainingSuggestions(messages: ChatMessage[]): DemoAnswer[] {
  const answered = new Set(messages.flatMap((message) => (message.role === "assistant" && message.answer !== null ? [message.answer.id] : [])));
  return DEMO_ANSWERS.filter((answer) => !answered.has(answer.id));
}
