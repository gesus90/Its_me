import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { readDemoMode } from "./chat";

export function mountHomePage() {
  const root = document.getElementById("root");

  if (root === null) {
    throw new Error("Der Startpunkt der Startseite fehlt.");
  }

  createRoot(root).render(
    <StrictMode>
      <App demoMode={readDemoMode(window.location.search)} />
    </StrictMode>,
  );
}

mountHomePage();
