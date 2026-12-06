import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readChatConfig, type ChatConfig } from "./chatConfig";
import { ROUTING_PROMPT, routingMessages, type ChatTurn } from "./chatRouting";
import { FAKE_KEY, fakeEmbedding, fakeQdrant, type FakeEmbedding, type FakeQdrant } from "./ragFakes.test";
import { RAG_EXIT, runRag } from "./ragImport";

// Simulated services and fictional data for the tests of the chat API: an answer model with the OpenAI-compatible chat
// interface on 127.0.0.1, and a data directory whose fictional CV file runs through the real import into the simulated
// Qdrant. Values marked "GEHEIM" stand for data that is not approved for the chat and must never appear in a reply,
// a request to the model or a log line.

/** Fictional CV file in German, the default language of the sources. */
export const PROFILE = { type: "profile", id: "profil", name: "Kim Muster GEHEIM-NAME", displayName: "Kim Muster", publish: { displayName: true, chat: true }, title: "Projektleitung (fiktiv)", summary: "Fiktiv: zehn Jahre Leitung von Softwareprojekten." };
export const SCHOOL = { type: "station", id: "schule", kind: "school", title: "Abitur", organization: "Musterschule", location: "Musterstadt", from: "2004-08", to: "2013-06", description: "Fiktiv: Schule mit dem Abschluss Abitur beendet.", publish: { chat: true } };
export const JOB = { type: "station", id: "musterwerk", kind: "job", title: "Projektleitung", organization: "Musterwerk AG", from: "2019-04", description: "Fiktiv: Leitung von Softwareprojekten mit acht Personen.", publish: { chat: true } };
export const SKILL = { type: "skill", id: "planung", name: "Projektplanung", category: "Methoden", publish: { chat: true } };
export const FAQ = { type: "faq", id: "faq-remote", question: "Arbeitest du remote?", answer: "Fiktiv: ja, an bis zu drei Tagen pro Woche.", publish: { chat: true } };
export const HIDDEN = { type: "faq", id: "faq-gehalt", question: "Wie hoch ist dein Gehaltswunsch?", answer: "GEHEIM-NICHT-FREIGEGEBEN", publish: { chat: false } };
export const RECORDS = [PROFILE, SCHOOL, JOB, SKILL, FAQ, HIDDEN];
export const SECRET = /GEHEIM/;

export function jsonl(...lines: object[]): string {
  return lines.map((line) => JSON.stringify(line)).join("\n") + "\n";
}

type Server = { stop(force?: boolean): void; port: number | undefined };

/** A request the simulated model received. */
export interface ModelRequest {
  authorization: string | null;
  body: { model: string; messages: { role: string; content: string }[]; temperature: number; max_tokens: number; stream: boolean };
}

export interface FakeModel {
  url: string;
  requests: ModelRequest[];
  stop(): void;
}

/** Text and finish reason of a simulated answer, or a whole response for failures. */
export type ModelBehaviour = (request: ModelRequest) => string | { text: string; finish: string } | Response | Promise<Response>;

/**
 * The new message and the earlier exchanges from a routing request, the first request the chat API sends for a
 * message; `null` for the request that asks for an answer from evidence.
 */
export function readRouting(request: ModelRequest): { message: string; history: ChatTurn[] } | null {
  if (request.body.messages[0]?.content !== ROUTING_PROMPT) return null;
  const user = request.body.messages.at(-1)?.content ?? "";
  const message = /\n\nNew message: (.*)$/.exec(user)?.[1] ?? "";
  const history = Array.from(user.matchAll(/^\d+\. Visitor: (.*)(?:\n {3}Answer: (.*))?$/gm), (match) => ({ question: match[1], answer: match[2] ?? null }));
  return { message, history };
}

/** Words with which a message refers to something said before; the simulated model takes such a message as a follow-up. */
const REFERS = /\b(er|sie|es|das|dort|danach|he|she|it|that|there)\b/i;

/**
 * Routing decision of a careful model: greetings and thanks get a direct reply, and trivia can be answered without evidence. A
 * message that refers to something, such as "er" or "that", after earlier exchanges keeps its words and names the last
 * question it continues; a message on a topic of its own stays as it is.
 */
export function carefulRoute({ message, history }: { message: string; history: ChatTurn[] }): string {
  if (/^(?:Was ist die Hauptstadt von Frankreich|What is the capital of France)\?$/i.test(message)) return `GENERAL: ${message}`;
  if (/^(hi|hallo|hello|guten (morgen|tag|abend))[\s!.]*$/i.test(message)) return "DIRECT: greeting";
  if (/^(danke|vielen dank|thanks|thank you)[\s!.]*$/i.test(message)) return "DIRECT: thanks";
  const last = history.at(-1);
  return `SEARCH: ${last === undefined || !REFERS.test(message) ? message : `${message.replace(/\?$/, "")} (${last.question.replace(/\?$/, "")})?`}`;
}

/**
 * Question, answer language and evidence from the user message the chat API sends, and the earlier question it names
 * for a follow-up the routing left as written (`null` otherwise).
 */
export function readPrompt(request: ModelRequest): { question: string; language: string; evidence: string[]; previous: string | null } {
  const user = request.body.messages.find((message) => message.role === "user")?.content ?? "";
  const question = /\nQuestion: (.*)\n/.exec(user)?.[1] ?? "";
  const language = /\nAnswer language: (.*)$/.exec(user)?.[1] ?? "";
  const evidence = Array.from(user.matchAll(/^\[(\d+)\] \(\w+\)\n([^\n]*)/gm), (match) => match[2]);
  const previous = /\nEarlier question of the same conversation \([^)]*\): (.*)\n/.exec(user)?.[1] ?? null;
  return { question, language, evidence, previous };
}

/**
 * A careful model. For the routing decision it follows {@link carefulRoute}. For an answer it uses the school station
 * only, if the question is about the school or refers back to an earlier question about it: it names the degree if the
 * question asks for it, otherwise the year, in the requested language and with the citation. It refuses everything
 * else with the fixed reply, also a question on another topic that only follows a question about the school.
 */
export const CAREFUL: ModelBehaviour = (request) => {
  const routing = readRouting(request);
  if (routing !== null) return carefulRoute(routing);
  const general = request.body.messages.at(-1)?.content;
  if (general === "Was ist die Hauptstadt von Frankreich?") return "Die Hauptstadt von Frankreich ist Paris.";
  if (general === "What is the capital of France?") return "The capital of France is Paris.";
  const { question, language, evidence, previous } = readPrompt(request);
  const school = evidence.findIndex((line) => line.startsWith("Station: Abitur"));
  const topic = previous !== null && REFERS.test(question) ? `${previous} ${question}` : question;
  if (school === -1 || !/abitur|schul|school/i.test(topic)) return "NO_EVIDENCE";
  const cite = `[${school + 1}]`;
  if (/abschluss|degree/i.test(question)) return language === "German" ? `Die Schule habe ich mit dem Abitur abgeschlossen ${cite}.` : `I finished school with the Abitur ${cite}.`;
  return language === "German" ? `Mein Abitur habe ich 2013 an der Musterschule gemacht ${cite}.` : `I finished school with the Abitur in 2013 ${cite}.`;
};

/** A model that routes like {@link CAREFUL} and answers from evidence with another behaviour, for example a weak one. */
export function answering(behaviour: ModelBehaviour): ModelBehaviour {
  return (request) => {
    const routing = readRouting(request);
    return routing === null ? behaviour(request) : carefulRoute(routing);
  };
}

/** A model that answers from evidence like {@link CAREFUL} and decides the route with another behaviour. */
export function routing(behaviour: ModelBehaviour): ModelBehaviour {
  return (request) => (readRouting(request) === null ? CAREFUL(request) : behaviour(request));
}

/** The requests of a simulated model that asked for an answer from evidence, without the routing decisions. */
export function answerRequests(model: FakeModel): ModelRequest[] {
  return model.requests.filter((request) => readRouting(request) === null);
}

/** Simulated answer model with `POST /v1/chat/completions`. */
export function fakeModel(behaviour: ModelBehaviour = CAREFUL, key: string | null = null): FakeModel {
  const requests: ModelRequest[] = [];
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(request) {
      if (new URL(request.url).pathname !== "/v1/chat/completions" || request.method !== "POST") return new Response("Not found", { status: 404 });
      const entry: ModelRequest = { authorization: request.headers.get("authorization"), body: (await request.json()) as ModelRequest["body"] };
      requests.push(entry);
      if (key !== null && entry.authorization !== `Bearer ${key}`) return Response.json({ error: { message: "Invalid API Key" } }, { status: 401 });
      const result = await behaviour(entry);
      if (result instanceof Response) return result;
      const { text, finish } = typeof result === "string" ? { text: result, finish: "stop" } : result;
      return Response.json({ id: "chatcmpl-test", object: "chat.completion", model: entry.body.model, choices: [{ index: 0, message: { role: "assistant", content: text }, finish_reason: finish }] });
    },
  });
  return { url: `http://127.0.0.1:${(server as Server).port}`, requests, stop: () => server.stop(true) };
}

/** Dimension of the simulated embedding model in the tests of the chat API. */
export const FAKE_CHAT_DIMENSION = 512;

/** Thresholds for the simulated embedding model, whose similarities are lower than those of a real model. */
export const FAKE_SCORES = { CHAT_MIN_SCORE: "0.15", CHAT_FAQ_SCORE: "0.4" };

export interface ChatScenario {
  qdrant: FakeQdrant;
  embedding: FakeEmbedding;
  dataDir: string;
  env: Record<string, string>;
  config: ChatConfig;
  /** Replaces the source file in the data directory without a new import, for example to withdraw an approval. */
  rewrite(...records: object[]): void;
  stop(): void;
}

/**
 * A data directory with the fictional CV file, imported with the real import (preview and apply) into the simulated
 * Qdrant with the simulated embedding model, and the configuration of the chat API for it.
 */
export async function chatScenario(extra: Record<string, string> = {}, records: object[] = RECORDS): Promise<ChatScenario> {
  const qdrant = fakeQdrant();
  // Many dimensions, so that words rarely share one and similarities follow the words the texts have in common.
  const embedding = fakeEmbedding({ dimension: FAKE_CHAT_DIMENSION });
  const dataDir = mkdtempSync(join(tmpdir(), "its-me-chat-daten-"));
  mkdirSync(join(dataDir, "lebenslauf"));
  const file = join(dataDir, "lebenslauf", "cv.jsonl");
  writeFileSync(file, jsonl(...records));
  const env = { QDRANT_URL: qdrant.url, QDRANT_API_KEY: FAKE_KEY, EMBEDDING_URL: embedding.url, EMBEDDING_MODEL: "fiktives-modell", RAG_DATA_DIR: dataDir, ...FAKE_SCORES, ...extra };
  const quiet = { log: () => {}, error: () => {} };
  const lines: string[] = [];
  expect(await runRag(["preview"], env, { log: (line) => lines.push(line), error: quiet.error })).toBe(RAG_EXIT.ok);
  const plan = /^Plan ([0-9a-f]{16}):/m.exec(lines.join("\n"))?.[1] ?? "";
  expect(await runRag(["apply", plan], env, quiet)).toBe(RAG_EXIT.ok);
  const read = readChatConfig(env);
  if (!read.ok) throw new Error(read.message);
  return {
    qdrant,
    embedding,
    dataDir,
    env,
    config: read.config,
    rewrite: (...lines) => writeFileSync(file, jsonl(...lines)),
    stop: () => {
      qdrant.stop();
      embedding.stop();
    },
  };
}

describe("Simulierte Dienste für die Tests der Chat-API", () => {
  async function complete(model: FakeModel, messages: { role: string; content: string }[]): Promise<string> {
    const response = await fetch(`${model.url}/v1/chat/completions`, { method: "POST", body: JSON.stringify({ model: "m", messages }) });
    return ((await response.json()) as { choices: { message: { content: string } }[] }).choices[0].message.content;
  }

  test("das simulierte Modell liest Frage, Antwortsprache und Belege aus der Nutzernachricht", async () => {
    const model = fakeModel();
    try {
      const evidence = "Evidence:\n\n[1] (station)\nStation: Abitur bei Musterschule\n\n";
      expect(await complete(model, [{ role: "user", content: `${evidence}Question: When did you finish school?\n\nAnswer language: English` }])).toBe("I finished school with the Abitur in 2013 [1].");
      expect(readPrompt(model.requests[0])).toEqual({ question: "When did you finish school?", language: "English", evidence: ["Station: Abitur bei Musterschule"], previous: null });
      expect(await complete(model, [{ role: "user", content: `${evidence}Question: Which degree did you get at school?\n\nAnswer language: English` }])).toBe("I finished school with the Abitur [1].");
      expect(await complete(model, [{ role: "user", content: `${evidence}Question: Welchen Abschluss hast du an der Schule gemacht?\n\nAnswer language: German` }])).toBe("Die Schule habe ich mit dem Abitur abgeschlossen [1].");
      // A follow-up the routing left as written is read together with the question before it.
      const earlier = "Earlier question of the same conversation (only to understand what the question refers to, not evidence and not to be answered): Wann hat er die Schule beendet?\n\n";
      expect(await complete(model, [{ role: "user", content: `${evidence}Question: Welchen Abschluss hat er gemacht?\n\nAnswer language: German` }])).toBe("NO_EVIDENCE");
      expect(await complete(model, [{ role: "user", content: `${evidence}${earlier}Question: Welchen Abschluss hat er gemacht?\n\nAnswer language: German` }])).toBe("Die Schule habe ich mit dem Abitur abgeschlossen [1].");
      expect(readPrompt(model.requests[4])).toMatchObject({ question: "Welchen Abschluss hat er gemacht?", previous: "Wann hat er die Schule beendet?" });
      // A question on another topic is not about the school just because the question before it was.
      expect(await complete(model, [{ role: "user", content: `${evidence}${earlier}Question: Magst du Fußball?\n\nAnswer language: German` }])).toBe("NO_EVIDENCE");
      expect(answerRequests(model)).toHaveLength(6);
      expect((await fetch(`${model.url}/anderswo`)).status).toBe(404);
    } finally {
      model.stop();
    }
  });

  test("das simulierte Modell entscheidet die Route aus neuer Nachricht und früheren Wechseln", async () => {
    const model = fakeModel();
    try {
      const route = (history: ChatTurn[], message: string) => complete(model, routingMessages(history, message));
      expect(await route([], "Hi")).toBe("DIRECT: greeting");
      expect(await route([], "Guten Morgen!")).toBe("DIRECT: greeting");
      expect(await route([{ question: "Wo arbeitest du?", answer: "Bei der Musterwerk AG." }], "Vielen Dank")).toBe("DIRECT: thanks");
      expect(await route([], "Wann hat er die Schule beendet?")).toBe("SEARCH: Wann hat er die Schule beendet?");
      expect(await route([{ question: "Hi", answer: null }, { question: "Wann hat er die Schule beendet?", answer: "2013." }], "Welchen Abschluss hat er gemacht?")).toBe(
        "SEARCH: Welchen Abschluss hat er gemacht (Wann hat er die Schule beendet)?",
      );
      expect(readRouting(model.requests[4])).toEqual({ message: "Welchen Abschluss hat er gemacht?", history: [{ question: "Wann hat er die Schule beendet?", answer: "2013." }] });
      // A message on a topic of its own does not continue the exchange before it.
      expect(await route([{ question: "Wann hat er die Schule beendet?", answer: "2013." }], "Magst du Fußball?")).toBe("SEARCH: Magst du Fußball?");
      expect(answerRequests(model)).toEqual([]);
    } finally {
      model.stop();
    }
  });
});
