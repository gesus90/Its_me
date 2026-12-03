import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
  DEFAULT_LANGUAGE,
  STORAGE_KEY,
  browserStorage,
  documentLanguage,
  initialLanguage,
  isLanguage,
  languageBootScript,
  languageForLocale,
  preferredLocale,
  readStoredLanguage,
  regionOf,
  storeLanguage,
  type Language,
  type LanguageStorage,
  type LocaleSource,
} from "../src/language";
import { documentText, EXAMPLE_START_NAME } from "../src/startName";
import { renderStaticPage } from "../src/staticPage";
import { blockStorage, registerDom, unregisterDom } from "./dom";

/** Storage in memory with the same methods the site uses from localStorage. */
function memoryStorage(entries: Record<string, string> = {}): LanguageStorage & { entries: Record<string, string> } {
  return {
    entries,
    getItem: (key) => entries[key] ?? null,
    setItem: (key, value) => {
      entries[key] = value;
    },
  };
}

/** Storage that the browser blocks, for example with blocked cookies or in some private windows. */
const BLOCKED: LanguageStorage = {
  getItem: () => {
    throw new DOMException("Zugriff verweigert", "SecurityError");
  },
  setItem: () => {
    throw new DOMException("Speicher voll", "QuotaExceededError");
  },
};

/**
 * The cases the language rule must decide. The region of the preferred browser locale approximates the country: DE, AT
 * and CH select German, everything else English, including a missing region, a missing locale and unknown values.
 */
const LOCALE_CASES: [string, LocaleSource, Language][] = [
  ["Region DE", { languages: ["de-DE", "en-US"], language: "de-DE" }, "de"],
  ["Region AT", { languages: ["de-AT"], language: "de-AT" }, "de"],
  ["Region CH", { languages: ["de-CH"], language: "de-CH" }, "de"],
  ["Region CH mit französischer Sprache", { languages: ["fr-CH"] }, "de"],
  ["Region DE mit englischer Sprache", { languages: ["en-DE"] }, "de"],
  ["Region in Kleinbuchstaben", { languages: ["de-at"] }, "de"],
  ["Region nach Schrift und mit Erweiterung", { languages: ["de-Latn-CH-u-co-phonebk"] }, "de"],
  ["andere Region US", { languages: ["en-US", "de-DE"], language: "en-US" }, "en"],
  ["andere Region FR", { languages: ["fr-FR"] }, "en"],
  ["andere Region GB", { languages: ["en-GB"] }, "en"],
  ["Ländercode als Zahl", { languages: ["es-419"] }, "en"],
  ["Sprache ohne Region", { languages: ["de", "de-DE"], language: "de" }, "en"],
  ["Schrift ohne Region", { languages: ["zh-Hant"] }, "en"],
  ["nur navigator.language", { language: "de-AT" }, "de"],
  ["leere Liste, navigator.language", { languages: [], language: "de-CH" }, "de"],
  ["fehlende Locale", {}, "en"],
  ["leere Locale", { languages: [""], language: "" }, "en"],
  ["unbekannte Locale", { languages: ["unbekannt"] }, "en"],
  ["ungültige Schreibweise", { languages: ["de_DE"] }, "en"],
  ["Jahreszahl statt Region", { languages: ["de-1996"] }, "en"],
];

describe("Sprache beim ersten Besuch", () => {
  for (const [name, locales, expected] of LOCALE_CASES) {
    test(`${name}: ${expected}`, () => {
      expect(initialLanguage(memoryStorage(), locales)).toBe(expected);
      expect(initialLanguage(null, locales)).toBe(expected);
    });
  }

  test("die Region wird aus der Locale gelesen, sonst gibt es keine", () => {
    expect(regionOf("de-DE")).toBe("DE");
    expect(regionOf(" de-at ")).toBe("AT");
    expect(regionOf("es-419")).toBe("419");
    expect(regionOf("de")).toBeNull();
    expect(regionOf("")).toBeNull();
    expect(languageForLocale(null)).toBe("en");
    expect(languageForLocale("de-CH")).toBe("de");
  });

  test("die bevorzugte Locale ist der erste Eintrag, sonst navigator.language", () => {
    expect(preferredLocale({ languages: ["en-US", "de-DE"], language: "de-DE" })).toBe("en-US");
    expect(preferredLocale({ languages: [], language: "de-AT" })).toBe("de-AT");
    expect(preferredLocale({ language: "fr-CH" })).toBe("fr-CH");
    expect(preferredLocale({})).toBeNull();
    expect(preferredLocale({ languages: [""] })).toBeNull();
  });

  test("ohne Locale und ohne JavaScript gilt Englisch", () => {
    expect(DEFAULT_LANGUAGE).toBe("en");
  });
});

describe("Gespeicherte manuelle Wahl", () => {
  test("hat Vorrang vor der Locale", () => {
    expect(initialLanguage(memoryStorage({ [STORAGE_KEY]: "en" }), { languages: ["de-DE"] })).toBe("en");
    expect(initialLanguage(memoryStorage({ [STORAGE_KEY]: "de" }), { languages: ["en-US"] })).toBe("de");
    expect(initialLanguage(memoryStorage({ [STORAGE_KEY]: "de" }), {})).toBe("de");
  });

  test("ein ungültiger Wert, eine fehlende Wahl oder ein gesperrter Speicher fallen auf die Locale zurück", () => {
    expect(initialLanguage(memoryStorage({ [STORAGE_KEY]: "fr" }), { languages: ["de-AT"] })).toBe("de");
    expect(initialLanguage(memoryStorage({ "anderer-schluessel": "de" }), { languages: ["en-US"] })).toBe("en");
    expect(initialLanguage(BLOCKED, { languages: ["de-CH"] })).toBe("de");
    expect(readStoredLanguage(null)).toBeNull();
    expect(readStoredLanguage(BLOCKED)).toBeNull();
  });

  test("die Wahl liegt nur unter dem eigenen Schlüssel, ein gesperrter Speicher bricht nichts ab", () => {
    const storage = memoryStorage();
    storeLanguage(storage, "de");
    expect(storage.entries).toEqual({ [STORAGE_KEY]: "de" });
    storeLanguage(storage, "en");
    expect(storage.entries).toEqual({ [STORAGE_KEY]: "en" });
    expect(() => storeLanguage(BLOCKED, "de")).not.toThrow();
    expect(() => storeLanguage(null, "de")).not.toThrow();
  });

  test("nur „de“ und „en“ sind Sprachen", () => {
    expect(["de", "en", "fr", "", null, undefined, 1].map(isLanguage)).toEqual([true, true, false, false, false, false, false]);
  });
});

describe("Im Browser", () => {
  beforeEach(() => registerDom());
  afterEach(() => unregisterDom());

  test("localStorage des Browsers, oder nichts, wenn der Browser den Zugriff verweigert", () => {
    expect(browserStorage()).toBe(window.localStorage);
    const restore = blockStorage(window);
    expect(browserStorage()).toBeNull();
    restore();
    expect(browserStorage()).toBe(window.localStorage);
  });

  test("die Dokumentsprache wird aus lang gelesen, ein anderer Wert gilt als Standard", () => {
    document.documentElement.lang = "de";
    expect(documentLanguage(document)).toBe("de");
    document.documentElement.lang = "en";
    expect(documentLanguage(document)).toBe("en");
    document.documentElement.lang = "fr";
    expect(documentLanguage(document)).toBe("en");
  });
});

describe("Skript im statischen HTML", () => {
  const TEMPLATE = Bun.file(new URL("../index.html", import.meta.url));
  let html = "";

  beforeEach(async () => {
    html = renderStaticPage(await TEMPLATE.text(), EXAMPLE_START_NAME);
    registerDom();
  });

  afterEach(async () => {
    for (const name of ["languages", "language"]) Reflect.deleteProperty(navigator, name);
    await unregisterDom();
  });

  /** Loads the built page into the document and runs its inline script, as the browser does while parsing. */
  function boot(locales: LocaleSource, stored?: string) {
    const page = new DOMParser().parseFromString(html, "text/html");
    document.documentElement.lang = page.documentElement.lang;
    document.head.innerHTML = page.head.innerHTML;
    document.body.innerHTML = page.body.innerHTML;
    Object.defineProperty(navigator, "languages", { configurable: true, get: () => locales.languages });
    Object.defineProperty(navigator, "language", { configurable: true, get: () => locales.language });
    localStorage.clear();
    if (stored !== undefined) localStorage.setItem(STORAGE_KEY, stored);
    const script = page.querySelector("body script:not([src])")?.textContent ?? "";
    new Function(script)();
  }

  function shown() {
    return {
      lang: document.documentElement.lang,
      title: document.title,
      description: document.querySelector('meta[name="description"]')?.getAttribute("content"),
      heading: document.querySelector("#root h1")?.textContent,
      templates: document.querySelectorAll("template").length,
    };
  }

  function expected(language: Language) {
    return {
      lang: language,
      title: documentText(language, EXAMPLE_START_NAME).title,
      description: documentText(language, EXAMPLE_START_NAME).description,
      heading: language === "de" ? "Hallo, ich bin Max Beispiel." : "Hi, I am Max Beispiel.",
      templates: 0,
    };
  }

  for (const [name, locales, language] of LOCALE_CASES) {
    test(`${name}: zeigt vor React ${language} und entscheidet wie die Anwendung`, () => {
      boot(locales);
      expect(shown()).toEqual(expected(language));
      expect(shown().lang).toBe(initialLanguage(null, locales));
    });
  }

  test("eine gespeicherte Wahl hat Vorrang, ein ungültiger Wert nicht", () => {
    boot({ languages: ["en-US"] }, "de");
    expect(shown()).toEqual(expected("de"));
    boot({ languages: ["de-DE"] }, "en");
    expect(shown()).toEqual(expected("en"));
    boot({ languages: ["de-AT"] }, "fr");
    expect(shown()).toEqual(expected("de"));
  });

  test("ein gesperrter Speicher fällt auf die Locale zurück", () => {
    boot({ languages: ["de-CH"] }, "en");
    const restore = blockStorage(globalThis);
    document.body.innerHTML = new DOMParser().parseFromString(html, "text/html").body.innerHTML;
    try {
      new Function(document.querySelector("body script:not([src])")?.textContent ?? "")();
    } finally {
      restore();
    }
    expect(shown()).toEqual(expected("de"));
  });

  test("ohne passende Vorlage bleibt die Seite in der Standardsprache", () => {
    boot({ languages: ["en-US"] });
    document.body.innerHTML = new DOMParser().parseFromString(html, "text/html").body.innerHTML;
    document.querySelector("template")?.remove();
    localStorage.setItem(STORAGE_KEY, "de");
    new Function(document.querySelector("body script:not([src])")?.textContent ?? "")();
    expect(shown()).toEqual(expected("en"));
  });

  test("das Skript liest nur Locale und Speicher, sendet nichts und lässt sich nicht vorzeitig beenden", () => {
    const script = languageBootScript({
      de: { title: "</script><script>alert(1)</script>", description: "a" },
      en: { title: "b", description: "c" },
    });
    expect(script).not.toContain("</script>");
    expect(script).not.toMatch(/\b(fetch|XMLHttpRequest|sendBeacon|setItem|document\.cookie|import)\b/);
    expect(script).toContain(`localStorage.getItem("${STORAGE_KEY}")`);
  });
});
