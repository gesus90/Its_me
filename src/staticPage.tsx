import { StrictMode } from "react";
import { renderToString } from "react-dom/server";
import { App } from "./App";

const ROOT = '<div id="root"></div>';
const INLINE_FONT = /url\((["']?)data:font\/woff2;base64,([A-Za-z0-9+/=]+)\1\)/g;

/**
 * Inserts the prerendered start page into the empty root element of an HTML document. The tree matches the one in
 * `src/main.tsx` so that React can hydrate the HTML in the browser without a mismatch.
 */
export function renderStaticPage(template: string): string {
  const parts = template.split(ROOT);
  if (parts.length !== 2) {
    throw new Error("Das HTML-Dokument braucht genau einen leeren Startpunkt.");
  }
  const markup = renderToString(
    <StrictMode>
      <App demoMode="normal" />
    </StrictMode>,
  );
  return parts.join(`<div id="root">${markup}</div>`);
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
