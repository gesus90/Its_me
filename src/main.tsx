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

  // Der Build liefert die Startseite vorgerendert aus; React übernimmt dieses HTML, statt es neu aufzubauen.
  // Der Entwicklungsserver liefert einen leeren Startpunkt, dort rendert React die Seite selbst.
  if (root.firstElementChild === null) {
    createRoot(root).render(app);
  } else {
    hydrateRoot(root, app);
  }
}

mountStartPage();
