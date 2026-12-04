import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { WORKING_TREE } from "./ragConfig";
import { DEFAULT_IMAGE_SIZE, DEFAULT_IMAGE_TIMEOUT_MS, defaultTimelineDir, readProvider, readTimelineDir } from "./timelineConfig";
import { PLACEHOLDER_MODEL } from "./timelinePlaceholder";

// Configuration of the image tool with fictional values. "GEHEIM" stands for a key that must never appear in a message.
const HOME = "/srv/fiktiv-home";
const EXTERNAL = { IMAGE_PROVIDER: "external", IMAGE_API_URL: "https://bilder.example.org/api/", IMAGE_MODEL: "bildmodell-1", IMAGE_API_KEY: "GEHEIM-SCHLUESSEL" };

describe("Zeitleisten-Ordner", () => {
  test("ohne TIMELINE_DIR gilt der Standard neben dem Datenordner des RAG-Imports", () => {
    expect(readTimelineDir({}, WORKING_TREE, HOME)).toEqual({ ok: true, dir: "/srv/fiktiv-home/.local/share/its-me/timeline" });
    expect(readTimelineDir({ TIMELINE_DIR: "  " }, WORKING_TREE, HOME)).toEqual({ ok: true, dir: defaultTimelineDir(HOME) });
  });

  test("absolute, relative und mit ~ beginnende Pfade außerhalb des Arbeitsbaums", () => {
    expect(readTimelineDir({ TIMELINE_DIR: "/srv/zeitleiste" }, WORKING_TREE, HOME)).toEqual({ ok: true, dir: "/srv/zeitleiste" });
    expect(readTimelineDir({ TIMELINE_DIR: "~/bilder" }, WORKING_TREE, HOME)).toEqual({ ok: true, dir: "/srv/fiktiv-home/bilder" });
    expect(readTimelineDir({ TIMELINE_DIR: "~" }, WORKING_TREE, HOME)).toEqual({ ok: true, dir: HOME });
    expect(readTimelineDir({ TIMELINE_DIR: "../zeitleiste" }, WORKING_TREE, HOME)).toEqual({ ok: true, dir: join(process.cwd(), "..", "zeitleiste") });
    expect(readTimelineDir({ TIMELINE_DIR: "/tmp/x", HOME: "/srv/anderes-home" }, WORKING_TREE)).toEqual({ ok: true, dir: "/tmp/x" });
  });

  test("ein Ordner im Git-Arbeitsbaum wird abgelehnt", () => {
    for (const dir of [WORKING_TREE, join(WORKING_TREE, "tmp", "zeitleiste")]) {
      expect(readTimelineDir({ TIMELINE_DIR: dir }, WORKING_TREE, HOME)).toEqual({
        ok: false,
        message: "TIMELINE_DIR liegt im Git-Arbeitsbaum. Referenzfotos, Varianten und Manifest gehören an einen Ort außerhalb des Repositorys, zum Beispiel ~/.local/share/its-me/timeline.",
      });
    }
  });
});

describe("Bilddienst", () => {
  test("ohne Angabe gilt der lokale Platzhalter, der nichts überträgt", () => {
    expect(readProvider({})).toEqual({ ok: true, provider: { kind: "placeholder", model: PLACEHOLDER_MODEL, size: DEFAULT_IMAGE_SIZE } });
    expect(readProvider({ IMAGE_PROVIDER: "placeholder", IMAGE_SIZE: "2400x1600" })).toEqual({ ok: true, provider: { kind: "placeholder", model: PLACEHOLDER_MODEL, size: "1800x1200" } });
  });

  test("ein externer Dienst braucht https, Modell und Schlüssel; http nur lokal", () => {
    expect(readProvider(EXTERNAL)).toEqual({
      ok: true,
      provider: { kind: "external", url: "https://bilder.example.org/api", model: "bildmodell-1", apiKey: "GEHEIM-SCHLUESSEL", size: "1800x1200", timeoutMs: DEFAULT_IMAGE_TIMEOUT_MS },
    });
    expect(readProvider({ ...EXTERNAL, IMAGE_API_URL: "http://127.0.0.1:9999", IMAGE_SIZE: "2400x1600", IMAGE_TIMEOUT_MS: "5000" })).toMatchObject({ ok: true, provider: { url: "http://127.0.0.1:9999", size: "2400x1600", timeoutMs: 5000 } });
  });

  test("ungültige Angaben nennen die Variable, nie den Schlüssel", () => {
    const cases: [Record<string, string>, string][] = [
      [{ IMAGE_PROVIDER: "fremd" }, "IMAGE_PROVIDER muss placeholder oder external sein."],
      [{ IMAGE_SIZE: "1800x1800" }, "IMAGE_SIZE muss eine Größe im Format 3:2 mit mindestens 1800x1200 sein, zum Beispiel 1800x1200."],
      [{ IMAGE_SIZE: "1500x1000" }, "IMAGE_SIZE muss eine Größe im Format 3:2 mit mindestens 1800x1200 sein, zum Beispiel 1800x1200."],
      [{ IMAGE_SIZE: "1800x1100" }, "IMAGE_SIZE muss eine Größe im Format 3:2 mit mindestens 1800x1200 sein, zum Beispiel 1800x1200."],
      [{ IMAGE_SIZE: "groß" }, "IMAGE_SIZE muss eine Größe im Format 3:2 mit mindestens 1800x1200 sein, zum Beispiel 1800x1200."],
      [{ ...EXTERNAL, IMAGE_API_URL: "" }, "IMAGE_API_URL fehlt oder ist keine gültige Adresse des Bilddienstes."],
      [{ IMAGE_PROVIDER: "external" }, "IMAGE_API_URL fehlt oder ist keine gültige Adresse des Bilddienstes."],
      [{ IMAGE_PROVIDER: "external", IMAGE_API_URL: EXTERNAL.IMAGE_API_URL }, "IMAGE_MODEL muss den Namen des Bildmodells enthalten (einzeilig, höchstens 200 Zeichen)."],
      [{ IMAGE_PROVIDER: "external", IMAGE_API_URL: EXTERNAL.IMAGE_API_URL, IMAGE_MODEL: "m" }, "IMAGE_API_KEY fehlt. Der Schlüssel des Bilddienstes gehört nur in die Serverkonfiguration, nie in Befehle oder Chat."],
      [{ ...EXTERNAL, IMAGE_API_URL: "keine adresse" }, "IMAGE_API_URL fehlt oder ist keine gültige Adresse des Bilddienstes."],
      [{ ...EXTERNAL, IMAGE_API_URL: "https://nutzer:GEHEIM@bilder.example.org" }, "IMAGE_API_URL darf weder Zugangsdaten noch Abfrage oder Fragment enthalten. Der Schlüssel gehört in IMAGE_API_KEY."],
      [{ ...EXTERNAL, IMAGE_API_URL: "https://bilder.example.org?key=GEHEIM" }, "IMAGE_API_URL darf weder Zugangsdaten noch Abfrage oder Fragment enthalten. Der Schlüssel gehört in IMAGE_API_KEY."],
      [{ ...EXTERNAL, IMAGE_API_URL: "https://bilder.example.org#GEHEIM" }, "IMAGE_API_URL darf weder Zugangsdaten noch Abfrage oder Fragment enthalten. Der Schlüssel gehört in IMAGE_API_KEY."],
      [{ ...EXTERNAL, IMAGE_API_URL: "http://bilder.example.org" }, "IMAGE_API_URL muss mit https:// beginnen; http:// gilt nur für einen lokalen Dienst."],
      [{ ...EXTERNAL, IMAGE_API_URL: "ftp://bilder.example.org" }, "IMAGE_API_URL muss mit https:// beginnen; http:// gilt nur für einen lokalen Dienst."],
      [{ ...EXTERNAL, IMAGE_MODEL: "" }, "IMAGE_MODEL muss den Namen des Bildmodells enthalten (einzeilig, höchstens 200 Zeichen)."],
      [{ ...EXTERNAL, IMAGE_MODEL: "m".repeat(201) }, "IMAGE_MODEL muss den Namen des Bildmodells enthalten (einzeilig, höchstens 200 Zeichen)."],
      [{ ...EXTERNAL, IMAGE_MODEL: "modell\nzwei" }, "IMAGE_MODEL muss den Namen des Bildmodells enthalten (einzeilig, höchstens 200 Zeichen)."],
      [{ ...EXTERNAL, IMAGE_API_KEY: " " }, "IMAGE_API_KEY fehlt. Der Schlüssel des Bilddienstes gehört nur in die Serverkonfiguration, nie in Befehle oder Chat."],
      [{ ...EXTERNAL, IMAGE_API_KEY: "GEHEIM\u0007" }, "IMAGE_API_KEY fehlt. Der Schlüssel des Bilddienstes gehört nur in die Serverkonfiguration, nie in Befehle oder Chat."],
      [{ ...EXTERNAL, IMAGE_TIMEOUT_MS: "0" }, "IMAGE_TIMEOUT_MS muss eine ganze Zahl von 1 bis 900000 sein."],
      [{ ...EXTERNAL, IMAGE_TIMEOUT_MS: "900001" }, "IMAGE_TIMEOUT_MS muss eine ganze Zahl von 1 bis 900000 sein."],
      [{ ...EXTERNAL, IMAGE_TIMEOUT_MS: "zwei" }, "IMAGE_TIMEOUT_MS muss eine ganze Zahl von 1 bis 900000 sein."],
    ];
    for (const [env, message] of cases) {
      const result = readProvider(env);
      expect(result).toEqual({ ok: false, message });
      expect(JSON.stringify(result)).not.toContain("GEHEIM");
    }
  });
});
