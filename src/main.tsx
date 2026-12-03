import { StrictMode } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import { App } from "./App";
import { readDemoMode } from "./chat";

export function mountStartPage() {
  const root = document.getElementById("root");

  if (root === null) {
    throw new Error("Der Startpunkt der Startseite fehlt.");
  }

  const app = (
    <StrictMode>
      <App demoMode={readDemoMode(window.location.search)} />
    </StrictMode>
  );

  // The build serves the start page prerendered; React hydrates this HTML instead of rebuilding it.
  // The dev server delivers an empty root element, so React renders the page itself there.
  if (root.firstElementChild === null) {
    createRoot(root).render(app);
  } else {
    hydrateRoot(root, app);
  }
}

mountStartPage();
