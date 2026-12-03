import { StrictMode } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import { App } from "./App";
import { readDemoMode } from "./chat";
import { browserStorage, documentLanguage, initialLanguage } from "./language";
import { readPortrait } from "./portrait";
import { EXAMPLE_START_NAME, readStartName } from "./startName";

export function mountStartPage() {
  const root = document.getElementById("root");

  if (root === null) {
    throw new Error("Der Startpunkt der Startseite fehlt.");
  }

  // The build serves the start page prerendered; React hydrates this HTML instead of rebuilding it. Its inline script has
  // already chosen the language, swapped in the markup of that language and set `lang` on the document, so React takes
  // the language from there, and the name in the title and the portrait from the root element. The dev server delivers
  // an empty root element without server data; there the language is chosen here, the title shows the marked example
  // name and there is no portrait.
  const prerendered = root.firstElementChild !== null;
  const language = prerendered ? documentLanguage(document) : initialLanguage(browserStorage(), navigator);
  const startName = prerendered ? readStartName(root) : EXAMPLE_START_NAME;
  const portrait = prerendered ? readPortrait(root) : null;
  const app = (
    <StrictMode>
      <App demoMode={readDemoMode(window.location.search)} language={language} startName={startName} portrait={portrait} />
    </StrictMode>
  );

  if (prerendered) {
    hydrateRoot(root, app);
  } else {
    createRoot(root).render(app);
  }
}

mountStartPage();
