import { describe, expect, test } from "bun:test";
import { DEFAULT_CHAT_HOST, DEFAULT_CHAT_PORT, DEFAULT_FAQ_SCORE, DEFAULT_MIN_SCORE, DEFAULT_MODEL_TIMEOUT_MS, isChatLanguage, readAnswerModel, readChatConfig } from "./chatConfig";

// Configuration of the chat API with fictional values. The working tree is a fictional path, so that the data directory
// lies outside it.
const TREE = "/srv/arbeit/vorlage";
const BASE = { QDRANT_URL: "http://qdrant:6333", QDRANT_API_KEY: "fiktiv", EMBEDDING_URL: "http://embedding:80", EMBEDDING_MODEL: "BAAI/bge-m3", RAG_DATA_DIR: "/srv/daten/quellen" };
const MODEL = { CHAT_MODEL_URL: "http://llama-server:8080", CHAT_MODEL_ID: "qwen3-1.7b" };

function read(extra: Record<string, string | undefined> = {}) {
  return readChatConfig({ ...BASE, ...extra }, TREE, "/srv/fiktiv-home");
}

function message(extra: Record<string, string | undefined>): string {
  const result = read(extra);
  if (result.ok) throw new Error("Die Konfiguration hätte abgelehnt werden müssen.");
  return result.message;
}

describe("Konfiguration der Chat-API", () => {
  test("ohne Antwortmodell gelten die Vorgaben, Qdrant, Embedding-Modell, Datenordner und Collection wie beim Import", () => {
    expect(read()).toEqual({
      ok: true,
      config: {
        qdrant: { url: "http://qdrant:6333", apiKey: "fiktiv", timeoutMs: 2000 },
        embedding: { url: "http://embedding", model: "BAAI/bge-m3", timeoutMs: 60000 },
        dataDir: "/srv/daten/quellen",
        collection: "its-me-knowledge",
        model: null,
        minScore: DEFAULT_MIN_SCORE,
        faqScore: DEFAULT_FAQ_SCORE,
        sourceLanguage: "de",
        host: DEFAULT_CHAT_HOST,
        port: DEFAULT_CHAT_PORT,
        staticDir: null,
      },
    });
  });

  test("Modelldienst, Schwellen, Sprache, Adresse, Port und statischer Build kommen aus der Umgebung", () => {
    const result = read({ ...MODEL, CHAT_MODEL_API_KEY: " fiktiver-schluessel ", CHAT_MODEL_TIMEOUT_MS: "45000", CHAT_MIN_SCORE: "0.42", CHAT_FAQ_SCORE: "0.9", CHAT_SOURCE_LANGUAGE: "en", CHAT_HOST: "0.0.0.0", CHAT_PORT: "9000", CHAT_STATIC_DIR: "/srv/site/current" });
    expect(result.ok && result.config).toMatchObject({
      model: { url: "http://llama-server:8080", model: "qwen3-1.7b", apiKey: "fiktiver-schluessel", timeoutMs: 45000 },
      minScore: 0.42,
      faqScore: 0.9,
      sourceLanguage: "en",
      host: "0.0.0.0",
      port: 9000,
      staticDir: "/srv/site/current",
    });
  });

  test("die drei Modelldienste werden gleich konfiguriert: Basis-URL ohne Pfad und Modell-ID", () => {
    for (const [url, id] of [
      ["http://ollama:11434", "qwen3:1.7b"],
      ["http://llama-server:8080/", "qwen3-1.7b-q4_k_m"],
      ["http://vllm:8000", "Qwen/Qwen3-1.7B"],
      ["http://127.0.0.1:9931", "lokal"],
      ["http://[::1]:8000", "lokal"],
    ]) {
      const result = readAnswerModel({ CHAT_MODEL_URL: url, CHAT_MODEL_ID: id });
      expect(result).toEqual({ ok: true, model: { url: url.replace(/\/$/, ""), model: id, apiKey: null, timeoutMs: DEFAULT_MODEL_TIMEOUT_MS } });
    }
  });

  test("ungültige Werte werden mit dem Namen der Variable abgelehnt, ohne einen Schlüssel zu nennen", () => {
    const cases: [Record<string, string>, string][] = [
      [{ CHAT_MODEL_ID: "modell" }, "CHAT_MODEL_URL fehlt."],
      [{ CHAT_MODEL_API_KEY: "fiktiv-geheim" }, "CHAT_MODEL_URL fehlt."],
      [{ CHAT_MODEL_URL: "kein url" }, "CHAT_MODEL_URL ist keine gültige Adresse."],
      [{ CHAT_MODEL_URL: "ftp://modell" }, "CHAT_MODEL_URL muss mit http:// oder https:// beginnen."],
      [{ CHAT_MODEL_URL: "http://nutzer:fiktiv-geheim@modell" }, "CHAT_MODEL_URL darf weder Zugangsdaten"],
      [{ CHAT_MODEL_URL: "http://modell?schluessel=1" }, "CHAT_MODEL_URL darf weder Zugangsdaten"],
      [{ CHAT_MODEL_URL: "http://modell:8080/v1" }, "CHAT_MODEL_URL nennt nur Protokoll, Host und Port"],
      [{ CHAT_MODEL_URL: "https://api.anbieter.example", CHAT_MODEL_ID: "m" }, "CHAT_MODEL_URL muss auf einen lokalen Dienst zeigen"],
      [{ CHAT_MODEL_URL: "http://modell" }, "CHAT_MODEL_ID muss die Modell-ID"],
      [{ CHAT_MODEL_URL: "http://modell", CHAT_MODEL_ID: "a\nb" }, "CHAT_MODEL_ID muss die Modell-ID"],
      [{ CHAT_MODEL_URL: "http://modell", CHAT_MODEL_ID: "m", CHAT_MODEL_API_KEY: "fiktiv\u0007geheim" }, "CHAT_MODEL_API_KEY darf nur sichtbare ASCII-Zeichen enthalten"],
      [{ CHAT_MODEL_URL: "http://modell", CHAT_MODEL_ID: "m", CHAT_MODEL_API_KEY: "fiktiv-geheim-€" }, "CHAT_MODEL_API_KEY darf nur sichtbare ASCII-Zeichen enthalten"],
      [{ CHAT_MODEL_URL: "http://modell", CHAT_MODEL_ID: "m", CHAT_MODEL_API_KEY: "x".repeat(1001) }, "CHAT_MODEL_API_KEY darf nur sichtbare ASCII-Zeichen enthalten"],
      [{ CHAT_MODEL_URL: "http://modell", CHAT_MODEL_ID: "m", CHAT_MODEL_TIMEOUT_MS: "0" }, "CHAT_MODEL_TIMEOUT_MS muss eine ganze Zahl von 1 bis 300000 sein."],
      [{ CHAT_MODEL_URL: "http://modell", CHAT_MODEL_ID: "m", CHAT_MODEL_TIMEOUT_MS: "zehn" }, "CHAT_MODEL_TIMEOUT_MS muss"],
      [{ CHAT_MODEL_URL: "http://modell", CHAT_MODEL_ID: "m", CHAT_MODEL_TIMEOUT_MS: "300001" }, "CHAT_MODEL_TIMEOUT_MS muss"],
      [{ CHAT_MIN_SCORE: "1.5" }, "CHAT_MIN_SCORE muss eine Zahl von 0 bis 1 sein"],
      [{ CHAT_MIN_SCORE: "hoch" }, "CHAT_MIN_SCORE muss"],
      [{ CHAT_FAQ_SCORE: "2" }, "CHAT_FAQ_SCORE muss eine Zahl von 0 bis 1 sein"],
      [{ CHAT_MIN_SCORE: "0.8", CHAT_FAQ_SCORE: "0.7" }, "mindestens so groß wie CHAT_MIN_SCORE"],
      [{ CHAT_SOURCE_LANGUAGE: "fr" }, "CHAT_SOURCE_LANGUAGE muss de oder en sein."],
      [{ CHAT_HOST: "zwei worte" }, "CHAT_HOST muss ein Hostname"],
      [{ CHAT_PORT: "-1" }, "CHAT_PORT muss eine ganze Zahl von 0 bis 65535 sein; 0 wählt einen freien Port."],
      [{ CHAT_PORT: "65536" }, "CHAT_PORT muss"],
      [{ CHAT_PORT: "achtzig" }, "CHAT_PORT muss"],
    ];
    for (const [extra, expected] of cases) {
      const text = message(extra);
      expect(text).toContain(expected);
      expect(text).not.toContain("fiktiv-geheim");
    }
  });

  test("Fehler bei Qdrant, Embedding-Modell oder Datenordner kommen aus der Konfiguration des Imports", () => {
    expect(message({ QDRANT_URL: "" })).toStartWith("QDRANT_URL fehlt.");
    expect(message({ EMBEDDING_URL: "https://embeddings.anbieter.example" })).toStartWith("EMBEDDING_URL muss auf einen lokalen Dienst zeigen");
    expect(message({ RAG_DATA_DIR: `${TREE}/data` })).toStartWith("RAG_DATA_DIR liegt im Git-Arbeitsbaum.");
  });

  test("die Sprachen der Seite sind Deutsch und Englisch", () => {
    expect(["de", "en", "fr", 1, null].map(isChatLanguage)).toEqual([true, true, false, false, false]);
  });
});
