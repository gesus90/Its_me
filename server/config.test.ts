import { describe, expect, test } from "bun:test";
import { DEFAULT_TIMEOUT_MS, readQdrantConfig } from "./config";

describe("Konfiguration des Backends für Qdrant", () => {
  test("liest Adresse, Schlüssel und Höchstdauer aus der Serverkonfiguration", () => {
    expect(readQdrantConfig({ QDRANT_URL: " http://qdrant:6333/ ", QDRANT_API_KEY: " fiktiver-schluessel ", QDRANT_TIMEOUT_MS: "1500" })).toEqual({
      ok: true,
      config: { url: "http://qdrant:6333", apiKey: "fiktiver-schluessel", timeoutMs: 1500 },
    });
  });

  test("ohne Schlüssel und Höchstdauer gelten kein Schlüssel und der Standardwert", () => {
    expect(readQdrantConfig({ QDRANT_URL: "https://qdrant.intern.example/basis/" })).toEqual({
      ok: true,
      config: { url: "https://qdrant.intern.example/basis", apiKey: null, timeoutMs: DEFAULT_TIMEOUT_MS },
    });
    expect(readQdrantConfig({ QDRANT_URL: "http://qdrant:6333", QDRANT_API_KEY: " ", QDRANT_TIMEOUT_MS: "" })).toEqual({
      ok: true,
      config: { url: "http://qdrant:6333", apiKey: null, timeoutMs: DEFAULT_TIMEOUT_MS },
    });
  });

  test.each([
    ["ohne Adresse", {}, "QDRANT_URL fehlt."],
    ["mit leerer Adresse", { QDRANT_URL: "   " }, "QDRANT_URL fehlt."],
    ["mit ungültiger Adresse", { QDRANT_URL: "keine Adresse" }, "QDRANT_URL ist keine gültige Adresse."],
    ["mit anderem Schema", { QDRANT_URL: "ftp://qdrant:6333" }, "QDRANT_URL muss mit http:// oder https:// beginnen, nicht mit ftp://."],
    ["mit Nutzername in der Adresse", { QDRANT_URL: "http://nutzer@qdrant:6333" }, "QDRANT_URL darf keine Zugangsdaten enthalten."],
    ["mit Passwort in der Adresse", { QDRANT_URL: "http://:geheim@qdrant:6333" }, "QDRANT_URL darf keine Zugangsdaten enthalten."],
    ["mit Abfrage in der Adresse", { QDRANT_URL: "http://qdrant:6333/?api-key=x" }, "QDRANT_URL darf weder Abfrage noch Fragment enthalten."],
    ["mit Fragment in der Adresse", { QDRANT_URL: "http://qdrant:6333/#anker" }, "QDRANT_URL darf weder Abfrage noch Fragment enthalten."],
    ["mit Höchstdauer als Wort", { QDRANT_URL: "http://qdrant:6333", QDRANT_TIMEOUT_MS: "zwei" }, "QDRANT_TIMEOUT_MS muss eine ganze Zahl von 1 bis 60000 sein."],
    ["mit Höchstdauer 0", { QDRANT_URL: "http://qdrant:6333", QDRANT_TIMEOUT_MS: "0" }, "QDRANT_TIMEOUT_MS muss eine ganze Zahl von 1 bis 60000 sein."],
    ["mit zu großer Höchstdauer", { QDRANT_URL: "http://qdrant:6333", QDRANT_TIMEOUT_MS: "60001" }, "QDRANT_TIMEOUT_MS muss eine ganze Zahl von 1 bis 60000 sein."],
  ])("weist eine Konfiguration %s mit Nennung der Variable ab", (_name, env: Record<string, string>, message) => {
    const result = readQdrantConfig(env);
    expect(result.ok).toBe(false);
    expect(result.ok ? "" : result.message).toStartWith(message);
  });

  test("Meldungen zu einer ungültigen Adresse geben keine Zugangsdaten aus der Adresse wieder", () => {
    const result = readQdrantConfig({ QDRANT_URL: "http://nutzer:geheim@qdrant:6333" });
    expect(result.ok ? "" : result.message).not.toContain("geheim");
  });
});
