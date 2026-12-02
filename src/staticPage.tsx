import { StrictMode } from "react";
import { renderToString } from "react-dom/server";
import { App } from "./App";

const ROOT = '<div id="root"></div>';
const INLINE_FONT = /url\((["']?)data:font\/woff2;base64,([A-Za-z0-9+/=]+)\1\)/g;

/**
 * Setzt die vorgerenderte Startseite in den leeren Startpunkt eines HTML-Dokuments ein. Der Baum entspricht dem in
 * `src/main.tsx`, damit React das HTML im Browser ohne Abweichung übernehmen kann.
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
 * Ersetzt Schriften, die Bun beim Bündeln als `data:`-URL in das Stylesheet einbettet, durch Verweise auf dieselben Dateien
 * im Build. Bun bettet Dateien unter 128 KB immer ein. Die Schriften sollen aber als eigene Dateien kommen, damit die
 * `preload`-Angaben in `index.html` greifen und der Browser sie nicht ein zweites Mal mit dem Stylesheet lädt.
 * `files` ordnet den Base64-Inhalt jeder Schriftdatei im Build ihrem Dateinamen zu.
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
