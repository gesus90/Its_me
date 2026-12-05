import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readChatConfig, type ChatConfig } from "./chatConfig";
import { FAKE_KEY, fakeEmbedding, fakeQdrant, type FakeEmbedding, type FakeQdrant } from "./ragFakes.test";
import { RAG_EXIT, runRag } from "./ragImport";

// Simulated services and fictional data for the tests of the chat API: an answer model with the OpenAI-compatible chat
// interface on 127.0.0.1, and a data directory whose fictional CV file runs through the real import into the simulated
// Qdrant. Values marked "GEHEIM" stand for data that is not approved for the chat and must never appear in a reply,
// a request to the model or a log line.

/** Fictional CV file in German, the default language of the sources. */
export const PROFILE = { type: "profile", id: "profil", name: "Kim Muster GEHEIM-NAME", displayName: "Kim Muster", publish: { displayName: true, chat: true }, title: "Projektleitung (fiktiv)", summary: "Fiktiv: zehn Jahre Leitung von Softwareprojekten." };
export const SCHOOL = { type: "station", id: "schule", kind: "school", title: "Abitur", organization: "Musterschule", location: "Musterstadt", from: "2004-08", to: "2013-06", description: "Fiktiv: Schulabschluss mit Abitur an der Musterschule.", publish: { chat: true } };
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

/** Question and answer language from the user message the chat API sends. */
export function readPrompt(request: ModelRequest): { question: string; language: string; evidence: string[] } {
  const user = request.body.messages.find((message) => message.role === "user")?.content ?? "";
  const question = /\nQuestion: (.*)\n/.exec(user)?.[1] ?? "";
  const language = /\nAnswer language: (.*)$/.exec(user)?.[1] ?? "";
  const evidence = Array.from(user.matchAll(/^\[(\d+)\] \(\w+\)\n([^\n]*)/gm), (match) => match[2]);
  return { question, language, evidence };
}

/**
 * Answer of a careful model: it names the year of the school station in the requested language and cites it, and it
 * refuses everything else with the fixed reply.
 */
export const CAREFUL: ModelBehaviour = (request) => {
  const { question, language, evidence } = readPrompt(request);
  const school = evidence.findIndex((line) => line.startsWith("Station: Abitur"));
  if (school === -1 || !/abitur|schul|school/i.test(question)) return "NO_EVIDENCE";
  return language === "German" ? `Mein Abitur habe ich 2013 an der Musterschule gemacht [${school + 1}].` : `I finished school with the Abitur in 2013 [${school + 1}].`;
};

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
  test("das simulierte Modell liest Frage, Antwortsprache und Belege aus der Nutzernachricht", async () => {
    const model = fakeModel();
    try {
      const response = await fetch(`${model.url}/v1/chat/completions`, {
        method: "POST",
        body: JSON.stringify({ model: "m", messages: [{ role: "user", content: "Evidence:\n\n[1] (station)\nStation: Abitur bei Musterschule\n\nQuestion: When did you finish school?\n\nAnswer language: English" }] }),
      });
      expect(((await response.json()) as { choices: { message: { content: string } }[] }).choices[0].message.content).toBe("I finished school with the Abitur in 2013 [1].");
      expect(readPrompt(model.requests[0])).toEqual({ question: "When did you finish school?", language: "English", evidence: ["Station: Abitur bei Musterschule"] });
      expect((await fetch(`${model.url}/anderswo`)).status).toBe(404);
    } finally {
      model.stop();
    }
  });
});
