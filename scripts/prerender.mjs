import { linkFontFiles, renderStaticPage } from "../src/staticPage.tsx";

// Runs after `bun build` and writes the prerendered HTML into the built index.html.
const page = Bun.file("dist/index.html");
await Bun.write(page, renderStaticPage(await page.text()));

// Bun emits the fonts requested via preload as separate files but additionally inlines them in the stylesheet as
// data: URLs. The stylesheet should reference the files so that each font is loaded only once.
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

// The start page is the only page URL. Any further HTML file in the build would be an additional page.
const documents = Array.from(new Bun.Glob("**/*.html").scanSync({ cwd: "dist", onlyFiles: true }));
if (documents.length !== 1 || documents[0] !== "index.html") {
  throw new Error(`Der Build darf nur dist/index.html als HTML-Dokument enthalten, gefunden: ${documents.join(", ")}`);
}
