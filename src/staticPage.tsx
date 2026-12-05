import { StrictMode } from "react";
import { renderToString } from "react-dom/server";
import { App } from "./App";
import { CHAT_ATTRIBUTE, type ChatMode } from "./chatApi";
import { DEFAULT_LANGUAGE, LANGUAGES, languageBootScript, type Language } from "./language";
import { PORTRAIT_ATTRIBUTE } from "./portrait";
import { parsePublicProfile, PROFILE_ATTRIBUTE, type PublicProfile } from "./profile";
import { documentText, START_NAME_ATTRIBUTES, type StartName } from "./startName";

const ROOT = '<div id="root"></div>';
const INLINE_FONT = /url\((["']?)data:font\/woff2;base64,([A-Za-z0-9+/=]+)\1\)/g;

/** The start page in one language, with the same tree as in `src/main.tsx`. */
function renderApp(language: Language, startName: StartName, portrait: string | null, profile: PublicProfile | null, chatMode: ChatMode): string {
  return renderToString(
    <StrictMode>
      <App demoMode="normal" language={language} startName={startName} portrait={portrait} profile={profile} chatMode={chatMode} />
    </StrictMode>,
  );
}

/** Escapes text for an HTML attribute value or element content. */
function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Attributes of the root element with the name, which `readStartName` reads back in the browser. */
function startNameAttributes(startName: StartName): string {
  if (startName.kind === "neutral") return ` ${START_NAME_ATTRIBUTES.kind}="neutral"`;
  return ` ${START_NAME_ATTRIBUTES.kind}="${startName.kind}" ${START_NAME_ATTRIBUTES.displayName}="${escapeHtml(startName.displayName)}"`;
}

/** Attribute of the root element with the address of the portrait, which `readPortrait` reads back; none without an image. */
function portraitAttribute(portrait: string | null): string {
  return portrait === null ? "" : ` ${PORTRAIT_ATTRIBUTE}="${escapeHtml(portrait)}"`;
}

/** Attribute of the root element with the public profile as JSON, which `readProfile` reads back; none for the sample profile. */
function profileAttribute(profile: PublicProfile | null): string {
  return profile === null ? "" : ` ${PROFILE_ATTRIBUTE}="${escapeHtml(JSON.stringify(profile))}"`;
}

/** Attribute of the root element with the chat mode, which `readChatMode` reads back; none for the demo. */
function chatAttribute(chatMode: ChatMode): string {
  return chatMode === "api" ? ` ${CHAT_ATTRIBUTE}="api"` : "";
}

/**
 * Inserts the prerendered start page into the empty root element of an HTML document so that React can hydrate it in
 * the browser without a mismatch.
 *
 * The root element holds the page in the default language, which also applies without JavaScript. Every other language
 * follows as prerendered markup in an inert `<template data-language="…">`, followed by the inline script from
 * `languageBootScript`. Before the first paint, that script swaps in the markup of the chosen language and sets `lang`,
 * title and description. The document itself gets `lang`, title and description of the default language.
 *
 * `startName` is the name of the person for the start page title as the backend provides it (`server/startPage.ts`).
 * It is part of the markup in every language, of title and description, and of the root element, from which React reads
 * it back. The HTML thus already names the person when it arrives, and the title does not change while loading.
 *
 * `portrait` is the address of the portrait copied from `assets/` into the build (`portraitAddress`), or `null`. With an
 * address the image block is part of the markup in every language and the root element carries the address; without
 * one, neither appears and the HTML is the same as before there was a portrait.
 *
 * `profile` is the public profile of a CV file of your own (`server/profilePage.ts`), or `null` for the sample profile.
 * It passes through `parsePublicProfile` as in the browser, is part of the markup of the "Profil" view in every language
 * and, as JSON, of the root element, from which React reads it back. It contains only what is approved for the profile.
 *
 * `chatMode` says where the chat gets its answers (`server/startPage.ts`): `demo` from the demo answers in the browser,
 * `api` from the chat API of the same site. With `api` the root element carries it, and the markup of the chat speaks
 * of approved sources instead of the demo.
 */
export function renderStaticPage(template: string, startName: StartName, portrait: string | null = null, profile: unknown = null, chatMode: ChatMode = "demo"): string {
  const parts = template.split(ROOT);
  if (parts.length !== 2) {
    throw new Error("Das HTML-Dokument braucht genau einen leeren Startpunkt.");
  }
  const data = profile === null ? null : parsePublicProfile(profile);
  const others = LANGUAGES.filter((language) => language !== DEFAULT_LANGUAGE)
    .map((language) => `<template data-language="${language}">${renderApp(language, startName, portrait, data, chatMode)}</template>`)
    .join("");
  const documents = { de: documentText("de", startName), en: documentText("en", startName) };
  const root = `<div id="root"${startNameAttributes(startName)}${portraitAttribute(portrait)}${profileAttribute(data)}${chatAttribute(chatMode)}>${renderApp(DEFAULT_LANGUAGE, startName, portrait, data, chatMode)}</div>`;
  const page = parts.join(`${root}${others}<script>${languageBootScript(documents)}</script>`);
  const { title, description } = documents[DEFAULT_LANGUAGE];
  // Replacement functions instead of strings: a name may contain "$&" or "$1", which a replacement string would expand.
  return page
    .replace(/<html lang="[^"]*">/, () => `<html lang="${DEFAULT_LANGUAGE}">`)
    .replace(/<title>[^<]*<\/title>/, () => `<title>${escapeHtml(title)}</title>`)
    .replace(/<meta name="description" content="[^"]*">/, () => `<meta name="description" content="${escapeHtml(description)}">`);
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
