import { describe, expect, test } from "bun:test";
import { homedir } from "node:os";
import { join } from "node:path";
import { DEFAULT_COLLECTION, DEFAULT_EMBEDDING_TIMEOUT_MS, WORKING_TREE, defaultDataDir, homeOf, isLocalHost, readDataDir, readEmbeddingConfig, readRagConfig } from "./ragConfig";

// Configuration of the import. All addresses and paths are fictional.
const BASE = { QDRANT_URL: "http://qdrant:6333", QDRANT_API_KEY: "fiktiver-schluessel", EMBEDDING_URL: "http://embedding:80", EMBEDDING_MODEL: "BAAI/bge-m3", RAG_DATA_DIR: "/srv/lebenslauf/daten" };

describe("Konfiguration des Imports", () => {
  test("liest Qdrant, Modell, Datenordner und Collection mit Standardwerten", () => {
    expect(readRagConfig(BASE)).toEqual({
      ok: true,
      config: {
        qdrant: { url: "http://qdrant:6333", apiKey: "fiktiver-schluessel", timeoutMs: 2000 },
        embedding: { url: "http://embedding", model: "BAAI/bge-m3", timeoutMs: DEFAULT_EMBEDDING_TIMEOUT_MS },
        dataDir: "/srv/lebenslauf/daten",
        collection: DEFAULT_COLLECTION,
      },
    });
    expect(readRagConfig({ ...BASE, RAG_COLLECTION: " eigene_sammlung-2 ", EMBEDDING_TIMEOUT_MS: "120000" })).toMatchObject({ ok: true, config: { collection: "eigene_sammlung-2", embedding: { timeoutMs: 120000 } } });
  });

  test("nennt die fehlerhafte Variable", () => {
    const cases: [Record<string, string>, string][] = [
      [{ QDRANT_URL: "" }, "QDRANT_URL fehlt."],
      [{ EMBEDDING_URL: "" }, "EMBEDDING_URL fehlt."],
      [{ EMBEDDING_URL: "kein url" }, "EMBEDDING_URL ist keine gültige Adresse."],
      [{ EMBEDDING_URL: "ftp://embedding" }, "EMBEDDING_URL muss mit http:// oder https:// beginnen."],
      [{ EMBEDDING_URL: "http://nutzer:geheim@embedding" }, "EMBEDDING_URL darf weder Zugangsdaten noch Abfrage oder Fragment enthalten."],
      [{ EMBEDDING_URL: "http://embedding/?schluessel=1" }, "EMBEDDING_URL darf weder Zugangsdaten noch Abfrage oder Fragment enthalten."],
      [{ EMBEDDING_URL: "http://embedding/#x" }, "EMBEDDING_URL darf weder Zugangsdaten noch Abfrage oder Fragment enthalten."],
      [{ EMBEDDING_URL: "https://anbieter.example/api/v1" }, "EMBEDDING_URL muss auf einen lokalen Dienst zeigen"],
      [{ EMBEDDING_MODEL: "" }, "EMBEDDING_MODEL muss den Namen des lokalen Modells enthalten"],
      [{ EMBEDDING_MODEL: "x".repeat(201) }, "EMBEDDING_MODEL muss den Namen des lokalen Modells enthalten"],
      [{ EMBEDDING_MODEL: "modell\nzweite Zeile" }, "EMBEDDING_MODEL muss den Namen des lokalen Modells enthalten"],
      [{ EMBEDDING_TIMEOUT_MS: "0" }, "EMBEDDING_TIMEOUT_MS muss eine ganze Zahl von 1 bis 600000 sein."],
      [{ EMBEDDING_TIMEOUT_MS: "600001" }, "EMBEDDING_TIMEOUT_MS muss eine ganze Zahl"],
      [{ EMBEDDING_TIMEOUT_MS: "1,5" }, "EMBEDDING_TIMEOUT_MS muss eine ganze Zahl"],
      [{ RAG_DATA_DIR: WORKING_TREE }, "RAG_DATA_DIR liegt im Git-Arbeitsbaum."],
      [{ RAG_COLLECTION: "Mit Leerzeichen" }, "RAG_COLLECTION muss aus Kleinbuchstaben"],
      [{ RAG_COLLECTION: "x".repeat(64) }, "RAG_COLLECTION muss aus Kleinbuchstaben"],
    ];
    for (const [change, message] of cases) {
      const result = readRagConfig({ ...BASE, ...change });
      expect({ change, message: result.ok ? "" : result.message.slice(0, message.length) }).toEqual({ change, message });
    }
    expect(readEmbeddingConfig({ ...BASE, EMBEDDING_URL: undefined })).toMatchObject({ ok: false });
    expect(readEmbeddingConfig({ ...BASE, EMBEDDING_MODEL: undefined })).toMatchObject({ ok: false });
  });

  test("nur lokale Adressen sind als Embedding-Dienst erlaubt", () => {
    for (const host of ["embedding", "tei_cpu", "localhost", "modell.localhost", "127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.20", "169.254.1.1", "[::1]", "[fd12:3456::1]", "[fc00::1]", "[fe80::1]"]) {
      expect({ host, local: isLocalHost(host) }).toEqual({ host, local: true });
    }
    for (const host of ["openrouter.ai", "api.example.com", "8.8.8.8", "172.32.0.1", "172.15.0.1", "192.169.0.1", "[2001:db8::1]", "-embedding", "embedding-"]) {
      expect({ host, local: isLocalHost(host) }).toEqual({ host, local: false });
    }
  });
});

describe("Datenordner", () => {
  const home = "/srv/fiktiv-home";

  test("ohne RAG_DATA_DIR gilt ~/.local/share/its-me/data, wie in compose.yaml", () => {
    expect(defaultDataDir(home)).toBe("/srv/fiktiv-home/.local/share/its-me/data");
    expect(readDataDir({}, WORKING_TREE, home)).toEqual({ ok: true, dataDir: "/srv/fiktiv-home/.local/share/its-me/data" });
    expect(readDataDir({ RAG_DATA_DIR: "  " }, WORKING_TREE, home)).toEqual({ ok: true, dataDir: "/srv/fiktiv-home/.local/share/its-me/data" });
    expect(defaultDataDir()).toBe(join(homedir(), ".local", "share", "its-me", "data"));
  });

  test("versteht absolute, relative und mit ~ beginnende Pfade", () => {
    expect(readDataDir({ RAG_DATA_DIR: "~/quellen" }, WORKING_TREE, home)).toEqual({ ok: true, dataDir: "/srv/fiktiv-home/quellen" });
    expect(readDataDir({ RAG_DATA_DIR: "~" }, WORKING_TREE, home)).toEqual({ ok: true, dataDir: "/srv/fiktiv-home" });
    expect(readDataDir({ RAG_DATA_DIR: "/srv/daten" }, WORKING_TREE, home)).toEqual({ ok: true, dataDir: "/srv/daten" });
    expect(readDataDir({ RAG_DATA_DIR: "../quelldaten" }, "/srv/repo", home)).toEqual({ ok: true, dataDir: join(process.cwd(), "..", "quelldaten") });
  });

  test("ein Ordner im Git-Arbeitsbaum oder im ausgelieferten dist/ wird abgewiesen", () => {
    for (const dir of ["/srv/repo", "/srv/repo/data", "/srv/repo/dist/daten"]) {
      expect(readDataDir({ RAG_DATA_DIR: dir }, "/srv/repo", home)).toMatchObject({ ok: false });
    }
    expect(readDataDir({ RAG_DATA_DIR: "/srv/repo-daten" }, "/srv/repo", home)).toEqual({ ok: true, dataDir: "/srv/repo-daten" });
    expect(readDataDir({ RAG_DATA_DIR: join(WORKING_TREE, "data") })).toMatchObject({ ok: false });
  });

  test("das Home-Verzeichnis kommt aus HOME der Umgebung, sonst vom Betriebssystem", () => {
    expect(homeOf({ HOME: "/srv/fiktiv-home" })).toBe("/srv/fiktiv-home");
    expect(homeOf({ HOME: " " })).toBe(homedir());
    expect(homeOf({})).toBe(homedir());
  });
});
