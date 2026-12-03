import { StrictMode } from "react";
import { renderToString } from "react-dom/server";
import { App } from "./App";
import { DEFAULT_LANGUAGE, LANGUAGES, languageBootScript, type Language } from "./language";
import { UI_TEXTS } from "./texts";

const ROOT = '<div id="root"></div>';
const INLINE_FONT = /url\((["']?)data:font\/woff2;base64,([A-Za-z0-9+/=]+)\1\)/g;

/** The start page in one language, with the same tree as in `src/main.tsx`. */
function renderApp(language: Language): string {
  return renderToString(
    <StrictMode>
      <App demoMode="normal" language={language} />
    </StrictMode>,
  );
}

/** Escapes text for an HTML attribute value or element content. */
function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/**
 * Inserts the prerendered start page into the empty root element of an HTML document so that React can hydrate it in
 * the browser without a mismatch.
 *
 * The root element holds the page in the default language, which also applies without JavaScript. Every other language
 * follows as prerendered markup in an inert `<template data-language="…">`, followed by the inline script from
 * `languageBootScript`. Before the first paint, that script swaps in the markup of the chosen language and sets `lang`,
 * title and description. The document itself gets `lang`, title and description of the default language.
 */
export function renderStaticPage(template: string): string {
  const parts = template.split(ROOT);
  if (parts.length !== 2) {
    throw new Error("Das HTML-Dokument braucht genau einen leeren Startpunkt.");
  }
  const others = LANGUAGES.filter((language) => language !== DEFAULT_LANGUAGE)
    .map((language) => `<template data-language="${language}">${renderApp(language)}</template>`)
    .join("");
  const documents = { de: UI_TEXTS.de.document, en: UI_TEXTS.en.document };
  const page = parts.join(`<div id="root">${renderApp(DEFAULT_LANGUAGE)}</div>${others}<script>${languageBootScript(documents)}</script>`);
  const { title, description } = UI_TEXTS[DEFAULT_LANGUAGE].document;
  return page
    .replace(/<html lang="[^"]*">/, `<html lang="${DEFAULT_LANGUAGE}">`)
    .replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(title)}</title>`)
    .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${escapeHtml(description)}">`);
}

/**
 * Replaces fonts that Bun inlines into the stylesheet as `data:` URLs during bundling with references to the same files
 * in the build. Bun always inlines files below 128 KB. The fonts should arrive as separate files, though, so that the
 * `preload` hints in `index.html` take effect and the browser does not load them a second time with the stylesheet.
 * `files` maps the Base64 content of each font file in the build to its file name.
 */
export function linkFontFiles(css: string, files: ReadonlyMap<string, string>): string {
  return css.replace(INLINE_FONT, (_match, _quote: string, data: string) => {
    const file = files.get(data);
    if (file === undefined) {
      throw new Error("Eine eingebettete Schrift hat keine eigene Datei im Build. Fehlt sie als preload in index.html?");
    }
    return `url("./${file}")`;
  });
}
