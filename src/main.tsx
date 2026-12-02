import { createRoot } from "react-dom/client";

const root = document.getElementById("root");

if (root === null) {
  throw new Error("Der Startpunkt der Testvorschau fehlt.");
}

createRoot(root).render(
  <main>
    <h1>HomePage</h1>
    <p>Testvorschau für den statischen Build.</p>
  </main>,
);
