import { renderStaticPage } from "../src/staticPage.tsx";

// Läuft nach `bun build` und schreibt das vorgerenderte HTML in die gebaute index.html.
const page = Bun.file("dist/index.html");
await Bun.write(page, renderStaticPage(await page.text()));

// Die Startseite ist die einzige Seiten-URL. Jede weitere HTML-Datei im Build wäre eine zusätzliche Seite.
const documents = Array.from(new Bun.Glob("**/*.html").scanSync({ cwd: "dist", onlyFiles: true }));
if (documents.length !== 1 || documents[0] !== "index.html") {
  throw new Error(`Der Build darf nur dist/index.html als HTML-Dokument enthalten, gefunden: ${documents.join(", ")}`);
}
