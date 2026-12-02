import { StrictMode } from "react";
import { renderToString } from "react-dom/server";
import { App } from "./App";

const ROOT = '<div id="root"></div>';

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
