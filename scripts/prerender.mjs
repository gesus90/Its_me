import { linkFontFiles, renderStaticPage } from "../src/staticPage.tsx";

// Läuft nach `bun build` und schreibt das vorgerenderte HTML in die gebaute index.html.
const page = Bun.file("dist/index.html");
await Bun.write(page, renderStaticPage(await page.text()));

// Bun legt die per preload angeforderten Schriften als eigene Dateien ab, bettet sie im Stylesheet aber zusätzlich als
// data:-URL ein. Das Stylesheet soll auf die Dateien verweisen, damit jede Schrift nur einmal geladen wird.
const fonts = new Map();
for (const name of new Bun.Glob("*.woff2").scanSync({ cwd: "dist", onlyFiles: true })) {
  fonts.set(Buffer.from(await Bun.file(`dist/${name}`).arrayBuffer()).toString("base64"), name);
}
for (const name of new Bun.Glob("*.css").scanSync({ cwd: "dist", onlyFiles: true })) {
  const sheet = Bun.file(`dist/${name}`);
  const css = linkFontFiles(await sheet.text(), fonts);
  for (const font of fonts.values()) {
    if (!css.includes(`url("./${font}")`)) {
      throw new Error(`Das Stylesheet dist/${name} verweist nicht auf die vorgeladene Schrift dist/${font}.`);
    }
  }
  await Bun.write(sheet, css);
}

// Die Startseite ist die einzige Seiten-URL. Jede weitere HTML-Datei im Build wäre eine zusätzliche Seite.
const documents = Array.from(new Bun.Glob("**/*.html").scanSync({ cwd: "dist", onlyFiles: true }));
if (documents.length !== 1 || documents[0] !== "index.html") {
  throw new Error(`Der Build darf nur dist/index.html als HTML-Dokument enthalten, gefunden: ${documents.join(", ")}`);
}
