import { describeStartPageName, loadStartPageName } from "../server/startPage.ts";
import { linkFontFiles, renderStaticPage } from "../src/staticPage.tsx";

// Runs after `bun build` and writes the prerendered HTML into the built index.html. The optional argument names the
// build directory (default dist/); the browser E2E tests use it for builds with fictional CV files of their own.
const DIR = process.argv[2] ?? "dist";

// The name for the start page title comes from the backend: the approved display name from the CV file in CV_FILE,
// the example name without a file of your own, or the neutral title. Only this value reaches the HTML, never the file.
const startName = await loadStartPageName();
if (!startName.ok) throw new Error(`Der Name für den Titel der Startseite fehlt. ${startName.message}`);
console.log(`Vorrendern: Titel der Startseite: ${describeStartPageName(startName.name)}.`);

const page = Bun.file(`${DIR}/index.html`);
await Bun.write(page, renderStaticPage(await page.text(), startName.name));

// Bun emits the fonts requested via preload as separate files but additionally inlines them in the stylesheet as
// data: URLs. The stylesheet should reference the files so that each font is loaded only once.
const fonts = new Map();
for (const name of new Bun.Glob("*.woff2").scanSync({ cwd: DIR, onlyFiles: true })) {
  fonts.set(Buffer.from(await Bun.file(`${DIR}/${name}`).arrayBuffer()).toString("base64"), name);
}
for (const name of new Bun.Glob("*.css").scanSync({ cwd: DIR, onlyFiles: true })) {
  const sheet = Bun.file(`${DIR}/${name}`);
  const css = linkFontFiles(await sheet.text(), fonts);
  for (const font of fonts.values()) {
    if (!css.includes(`url("./${font}")`)) {
      throw new Error(`Das Stylesheet ${DIR}/${name} verweist nicht auf die vorgeladene Schrift ${DIR}/${font}.`);
    }
  }
  await Bun.write(sheet, css);
}

// The start page is the only page URL. Any further HTML file in the build would be an additional page.
const documents = Array.from(new Bun.Glob("**/*.html").scanSync({ cwd: DIR, onlyFiles: true }));
if (documents.length !== 1 || documents[0] !== "index.html") {
  throw new Error(`Der Build darf nur ${DIR}/index.html als HTML-Dokument enthalten, gefunden: ${documents.join(", ")}`);
}
