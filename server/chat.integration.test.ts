import { afterAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { CAREFUL, FAKE_CHAT_DIMENSION, FAKE_SCORES, fakeModel, FAQ, HIDDEN, jsonl, JOB, PROFILE, SCHOOL, SKILL, type FakeModel } from "./chatFakes.test";
import { readQdrantConfig } from "./config";
import { fakeEmbedding, type FakeEmbedding } from "./ragFakes.test";

// Integration of the chat API with a real Qdrant instance. The real import (`bun server/rag.ts`) writes fictional records
// into a test collection of its own, which the test removes afterwards; the real chat API (`bun server/chat.ts`) runs as
// a separate process and answers over HTTP. With EMBEDDING_URL (in the "rag-import" container of compose.yaml) the real
// local embedding model computes the vectors with the default thresholds; without it (in the CI job "integration") a
// simulated model on 127.0.0.1 stands in. The answer model is always simulated, for the routing decision and for the
// answer: no CI job runs a language model.
// Without QDRANT_URL the cases are visibly skipped. "GEHEIM" marks content that must never reach a reply or the log.
const ROOT = resolve(import.meta.dir, "..");
const configured = readQdrantConfig(process.env);
const live = configured.ok ? configured.config : null;
const withService = test.skipIf(live === null);
const realModel = (process.env.EMBEDDING_URL?.trim() ?? "") !== "";
const COLLECTION = `its-me-chat-test-${crypto.randomUUID().slice(0, 8)}`;
const DIR = mkdtempSync(join(tmpdir(), "its-me-chat-integration-"));
const DATA = join(DIR, "data");
const FILE = join(DATA, "lebenslauf-geheim.jsonl");
const SCHOOL_PLACE = { type: "faq", id: "schulort", question: "Wo bist du zur Schule gegangen?", answer: "An der Musterschule in Musterstadt.", publish: { chat: true } };
const REVOKED = { ...HIDDEN, publish: { chat: true } };

let simulated: FakeEmbedding | null = null;
let model: FakeModel | null = null;

function environment(extra: Record<string, string> = {}): Record<string, string | undefined> {
  if (!realModel && simulated === null) simulated = fakeEmbedding({ dimension: FAKE_CHAT_DIMENSION });
  if (model === null) model = fakeModel(CAREFUL);
  return {
    PATH: process.env.PATH,
    QDRANT_URL: process.env.QDRANT_URL,
    QDRANT_API_KEY: process.env.QDRANT_API_KEY,
    EMBEDDING_URL: realModel ? process.env.EMBEDDING_URL : simulated?.url,
    EMBEDDING_MODEL: process.env.EMBEDDING_MODEL ?? "fiktives-modell",
    RAG_DATA_DIR: DATA,
    RAG_COLLECTION: COLLECTION,
    CHAT_MODEL_URL: model.url,
    CHAT_MODEL_ID: "fiktives-antwortmodell",
    CHAT_HOST: "127.0.0.1",
    CHAT_PORT: "0",
    ...(realModel ? {} : FAKE_SCORES),
    ...extra,
  };
}

async function rag(args: string[]): Promise<string> {
  const child = Bun.spawn({ cmd: [process.execPath, "server/rag.ts", ...args], cwd: ROOT, env: environment(), stdout: "pipe", stderr: "pipe" });
  const [stdout, stderr, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
  if (code !== 0) throw new Error(stdout + stderr);
  return stdout;
}

/** Starts the real chat API, waits for its address and returns a function for questions and one to stop it. */
async function startChat(extra: Record<string, string> = {}) {
  const child = Bun.spawn({ cmd: [process.execPath, "server/chat.ts"], cwd: ROOT, env: environment(extra), stdout: "pipe", stderr: "pipe" });
  const reader = child.stdout.getReader();
  let output = "";
  while (!/\/api\/chat bereit/.test(output)) {
    const { value, done } = await reader.read();
    if (done) throw new Error(`Die Chat-API ist nicht gestartet: ${output}${await new Response(child.stderr).text()}`);
    output += new TextDecoder().decode(value);
  }
  const url = /API unter (http:\/\/\S+\/api\/chat) bereit/.exec(output)?.[1] ?? "";
  return {
    // Without a history the request has only the two fields every earlier client sends.
    ask: async (question: string, language: "de" | "en", history?: { question: string; answer?: string }[]) => {
      const response = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ question, language, history }) });
      return { status: response.status, body: (await response.json()) as Record<string, unknown> };
    },
    stop: async () => {
      child.kill();
      let rest = "";
      for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) rest += new TextDecoder().decode(chunk.value);
      await child.exited;
      return output + rest + (await new Response(child.stderr).text());
    },
  };
}

afterAll(async () => {
  if (live !== null) await fetch(`${live.url}/collections/${COLLECTION}`, { method: "DELETE", headers: live.apiKey === null ? {} : { "api-key": live.apiKey } });
  simulated?.stop();
  model?.stop();
  rmSync(DIR, { recursive: true, force: true });
});

describe(`Integration der Chat-API mit Qdrant und ${realModel ? "dem lokalen Embedding-Modell" : "einem simulierten Embedding-Modell"}`, () => {
  withService(
    "Begrüßung und Folgefrage mit Verlauf, belegte Fragen auf Deutsch und Englisch, FAQ direkt, ohne Beleg, entzogene Freigabe und Ausfälle",
    async () => {
      // The import writes the approved records, including an FAQ entry whose approval is withdrawn afterwards.
      mkdirSync(DATA, { recursive: true });
      writeFileSync(FILE, jsonl(PROFILE, SCHOOL, JOB, SKILL, FAQ, SCHOOL_PLACE, REVOKED));
      const preview = await rag(["preview"]);
      await rag(["apply", /^Plan ([0-9a-f]{16}):/m.exec(preview)?.[1] ?? ""]);
      writeFileSync(FILE, jsonl(PROFILE, SCHOOL, JOB, SKILL, FAQ, SCHOOL_PLACE, HIDDEN));

      const chat = await startChat();
      // A conversation as one tab sends it: a greeting, a question about the person and a follow-up with its history.
      for (const greeting of ["Hi", "HI"]) expect(await chat.ask(greeting, "de")).toEqual({ status: 200, body: { status: "direct", kind: "greeting", language: "de" } });
      const end = await chat.ask("Wann hat er die Schule beendet?", "de", []);
      expect(end.body).toMatchObject({ status: "answer", origin: "model", paragraphs: ["Mein Abitur habe ich 2013 an der Musterschule gemacht [1]."], sources: [{ type: "station", title: "Abitur" }] });
      const turn = { question: "Wann hat er die Schule beendet?", answer: "Mein Abitur habe ich 2013 an der Musterschule gemacht." };
      const degree = await chat.ask("Welchen Abschluss hat er gemacht?", "de", [turn]);
      expect(degree.body).toMatchObject({ status: "answer", origin: "model", paragraphs: ["Die Schule habe ich mit dem Abitur abgeschlossen [1]."], sources: [{ type: "station", title: "Abitur", period: { from: "2004-08", to: "2013-06" } }] });
      // The same follow-up without its history, as another tab sends it: the process has kept nothing of the tab before.
      expect(await chat.ask("Welchen Abschluss hat er gemacht?", "de", [])).toEqual({ status: 200, body: { status: "no-source", language: "de" } });
      expect((await chat.ask("Danke!", "de", [turn])).body).toEqual({ status: "direct", kind: "thanks", language: "de" });

      const school = await chat.ask("Wann hast du dein Abitur an der Musterschule gemacht?", "de");
      expect(school.status).toBe(200);
      expect(school.body).toMatchObject({ status: "answer", origin: "model", paragraphs: ["Mein Abitur habe ich 2013 an der Musterschule gemacht [1]."], sources: [{ type: "station", title: "Abitur", period: { from: "2004-08", to: "2013-06" } }] });

      const english = await chat.ask("When did you finish school with the Abitur at the Musterschule?", "en");
      expect(english.body).toMatchObject({ status: "answer", origin: "model", language: "en", paragraphs: ["I finished school with the Abitur in 2013 [1]."], sources: [{ title: "Abitur" }] });

      const faq = await chat.ask("Arbeitest du remote?", "de");
      expect(faq.body).toMatchObject({ status: "answer", origin: "faq", paragraphs: ["Fiktiv: ja, an bis zu drei Tagen pro Woche. [1]"], sources: [{ type: "faq" }] });

      const location = await chat.ask(SCHOOL_PLACE.question, "de");
      expect(location.body).toMatchObject({ status: "answer", origin: "faq", sources: [{ title: SCHOOL_PLACE.question }] });
      const places = [{ question: SCHOOL_PLACE.question, answer: SCHOOL_PLACE.answer }];
      for (const [question, correction, language] of [
        ["Wo wohnst du?", "Das ist nicht mein Wohnort.", "de"],
        ["Where do you live?", "That is not where I live.", "en"],
      ] as const) {
        expect((await chat.ask(question, language, places)).body).toEqual({ status: "no-source", language });
        expect((await chat.ask(correction, language, [...places, { question }])).body).toEqual({ status: "direct", kind: "correction", language });
      }

      for (const [question, language] of [
        ["Wie wird morgen das Wetter?", "de"],
        ["What will the weather be like tomorrow?", "en"],

      ] as const) {
        expect(await chat.ask(question, language, [turn])).toEqual({ status: 200, body: { status: "direct", kind: "offtopic", language } });
      }

      for (const [question, language, answer] of [
        ["Was ist die Hauptstadt von Frankreich?", "de", "Die Hauptstadt von Frankreich ist Paris."],
        ["What is the capital of France?", "en", "The capital of France is Paris."],
      ] as const) {
        expect(await chat.ask(question, language, [turn])).toEqual({ status: 200, body: { status: "general", language, paragraphs: [answer] } });
      }

      for (const [question, language] of [
        ["Wie hoch ist dein Gehaltswunsch?", "de"],
        ["Wo bist du geboren?", "de"],
        ["What is your home address?", "en"],
      ] as const) {
        const none = await chat.ask(question, language);
        expect({ question, status: none.status, body: none.body }).toEqual({ question, status: 200, body: { status: "no-source", language } });
      }

      // An outage of the answer model is a controlled error, not an answer.
      model?.stop();
      const down = await chat.ask("Wann hast du dein Abitur an der Musterschule gemacht?", "de");
      expect(down).toEqual({ status: 503, body: { status: "error", reason: "modell-nicht-verfuegbar" } });
      const log = await chat.stop();
      expect(log).toContain("Chat: Keine Antwort möglich (modell-nicht-verfuegbar, nicht-erreichbar).");
      expect(log).not.toMatch(/GEHEIM|Abitur|Musterschule|Gehaltswunsch|remote|Schule|Abschluss|Danke/);
      expect(log).not.toContain(String(process.env.QDRANT_API_KEY));
      model = null;

      // An unreachable Qdrant is a controlled error as well.
      const closed = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => new Response() });
      const unreachable = `http://127.0.0.1:${closed.port}`;
      closed.stop(true);
      const offline = await startChat({ QDRANT_URL: unreachable });
      expect(await offline.ask("Arbeitest du remote?", "de")).toEqual({ status: 503, body: { status: "error", reason: "suche-nicht-verfuegbar" } });
      expect(await offline.stop()).toContain(`Chat: Keine Antwort möglich (suche-nicht-verfuegbar). Suche in Qdrant fehlgeschlagen (nicht-erreichbar). Qdrant unter ${unreachable} ist nicht erreichbar`);
    },
    realModel ? 180_000 : 60_000,
  );
});
