/** Language of the visible website texts. */
export type Language = "de" | "en";

/** All languages in the order of the language switch. */
export const LANGUAGES: readonly Language[] = ["de", "en"];

/** Name of each language in that language itself, as the language switch announces it. */
export const LANGUAGE_NAMES: Record<Language, string> = { de: "Deutsch", en: "English" };

/**
 * Language for a browser locale without a German-speaking region, without a region or with an unknown value. Without
 * JavaScript the locale cannot be read at all, so the static HTML of the build is prerendered in this language too.
 */
export const DEFAULT_LANGUAGE: Language = "en";

/** Key of the manual language choice in localStorage. It is the only value the site stores in the browser. */
export const STORAGE_KEY = "its-me.language";

/** Regions whose locale selects German on the first visit. Every other region selects the default language. */
export const GERMAN_REGIONS: readonly string[] = ["DE", "AT", "CH"];

/**
 * Region subtag of a BCP 47 locale such as `de-DE`, `de-at`, `de-Latn-CH` or `es-419`: two letters or three digits
 * after the language and an optional script. A pattern instead of `Intl.Locale`, so that the inline script in the static
 * HTML (`languageBootScript`) applies exactly the same rule as the application code.
 */
const REGION_PATTERN = /^[a-z]{2,8}(?:-[a-z]{4})?-([a-z]{2}|\d{3})(?:-|$)/i;

/** The browser properties that name the preferred locales, as in `navigator`. */
export interface LocaleSource {
  languages?: readonly string[];
  language?: string;
}

/** The part of `Storage` the site uses for the language choice. */
export type LanguageStorage = Pick<Storage, "getItem" | "setItem">;

/** Title and description of the HTML document in one language. */
export interface DocumentText {
  title: string;
  description: string;
}

export function isLanguage(value: unknown): value is Language {
  return LANGUAGES.some((language) => language === value);
}

/** Region of a locale in upper case, or `null` if the locale names no region or is not a valid locale. */
export function regionOf(locale: string): string | null {
  const match = REGION_PATTERN.exec(locale.trim());
  return match === null ? null : match[1].toUpperCase();
}

/**
 * Language for a locale. The region approximates the visitor's country: DE, AT and CH select German, regardless of the
 * language subtag. Every other region, a missing region, a missing locale and an unknown value select English.
 */
export function languageForLocale(locale: string | null): Language {
  const region = locale === null ? null : regionOf(locale);
  return region !== null && GERMAN_REGIONS.includes(region) ? "de" : DEFAULT_LANGUAGE;
}

/** The most preferred locale of the browser: the first entry of `languages`, otherwise `language`. */
export function preferredLocale(source: LocaleSource): string | null {
  const locale = source.languages?.[0] ?? source.language ?? "";
  return locale === "" ? null : locale;
}

/** The manual choice from an earlier visit, or `null` if there is none, it is invalid or the storage is blocked. */
export function readStoredLanguage(storage: LanguageStorage | null): Language | null {
  if (storage === null) return null;
  try {
    const value = storage.getItem(STORAGE_KEY);
    return isLanguage(value) ? value : null;
  } catch {
    return null;
  }
}

/** Remembers a manual choice. If the browser blocks or fills the storage, the choice applies only until the next visit. */
export function storeLanguage(storage: LanguageStorage | null, language: Language): void {
  if (storage === null) return;
  try {
    storage.setItem(STORAGE_KEY, language);
  } catch {
    // Nothing else to do: the visible language has already changed, it is just not remembered.
  }
}

/** Language on page load: a remembered manual choice first, otherwise the rule for the preferred browser locale. */
export function initialLanguage(storage: LanguageStorage | null, locales: LocaleSource): Language {
  return readStoredLanguage(storage) ?? languageForLocale(preferredLocale(locales));
}

/** The browser's localStorage, or `null` if the browser denies access to it, for example with blocked cookies. */
export function browserStorage(): LanguageStorage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Language of a document as its `lang` attribute names it; the default language for any other value. */
export function documentLanguage(document: Document): Language {
  const language = document.documentElement.lang;
  return isLanguage(language) ? language : DEFAULT_LANGUAGE;
}

/** JSON for an inline script; `<` is escaped so that no text can end the script element early. */
function scriptJson(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

/**
 * Inline script for the static HTML of the build. It runs while the page is parsed, before the first paint and before
 * React. It chooses the language with the same rule as `initialLanguage` and, for a language other than the
 * prerendered default, replaces the content of `#root` with the prerendered markup of that language from its
 * `<template data-language="…">`. It then sets `lang`, title and description of the document and removes the
 * templates. The first paint thus already shows the right language, and React hydrates exactly the markup that belongs
 * to the language in `lang`. It reads only the browser locale and localStorage and sends nothing.
 */
export function languageBootScript(texts: Record<Language, DocumentText>): string {
  return [
    "(function(){try{",
    `var d=document,l=null,t=${scriptJson(texts)};`,
    `try{l=localStorage.getItem(${scriptJson(STORAGE_KEY)})}catch(e){}`,
    `if(${scriptJson(LANGUAGES)}.indexOf(l)<0){`,
    'var n=navigator,p=(n.languages&&n.languages[0])||n.language||"",',
    `m=${REGION_PATTERN.toString()}.exec(p.trim());`,
    `l=m!==null&&${scriptJson(GERMAN_REGIONS)}.indexOf(m[1].toUpperCase())>=0?"de":${scriptJson(DEFAULT_LANGUAGE)}}`,
    `if(l!==${scriptJson(DEFAULT_LANGUAGE)}){`,
    "var s=d.querySelector('template[data-language=\"'+l+'\"]'),r=d.getElementById(\"root\");",
    `if(s!==null&&r!==null){r.innerHTML=s.innerHTML}else{l=${scriptJson(DEFAULT_LANGUAGE)}}}`,
    "d.documentElement.lang=l;d.title=t[l].title;",
    "var x=d.querySelector('meta[name=\"description\"]');if(x!==null){x.setAttribute(\"content\",t[l].description)}",
    'd.querySelectorAll("template[data-language]").forEach(function(e){e.remove()})',
    "}catch(e){}})();",
  ].join("");
}
