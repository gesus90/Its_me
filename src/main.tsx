import { StrictMode } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import { App } from "./App";
import { readDemoMode } from "./chat";
import { browserStorage, documentLanguage, initialLanguage } from "./language";

export function mountStartPage() {
  const root = document.getElementById("root");

  if (root === null) {
    throw new Error("Der Startpunkt der Startseite fehlt.");
  }

  // The build serves the start page prerendered; React hydrates this HTML instead of rebuilding it. Its inline script has
  // already chosen the language, swapped in the markup of that language and set `lang` on the document, so React takes
  // the language from there. The dev server delivers an empty root element; there the language is chosen here.
  const prerendered = root.firstElementChild !== null;
  const language = prerendered ? documentLanguage(document) : initialLanguage(browserStorage(), navigator);
  const app = (
    <StrictMode>
      <App demoMode={readDemoMode(window.location.search)} language={language} />
    </StrictMode>
  );

  if (prerendered) {
    hydrateRoot(root, app);
  } else {
    createRoot(root).render(app);
  }
}

mountStartPage();
