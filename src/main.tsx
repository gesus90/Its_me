import { createRoot } from "react-dom/client";

export function mountHomePage() {
  const root = document.getElementById("root");

  if (root === null) {
    throw new Error("Der Startpunkt der Testvorschau fehlt.");
  }

  createRoot(root).render(
    <main>
      <h1>HomePage</h1>
      <p>Statische Demo für die Testvorschau.</p>
    </main>,
  );
}

mountHomePage();
