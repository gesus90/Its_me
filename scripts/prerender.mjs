import { describePublicProfile } from "../server/profilePage.ts";
import { describeChatMode, describeStartPageName, loadStartPage } from "../server/startPage.ts";
import { checkPortrait, PORTRAIT_FILES, portraitAddress } from "../src/portrait.ts";
import { journeyImageAddress } from "../src/profile.ts";
import { linkFontFiles, renderStaticPage } from "../src/staticPage.tsx";

// Runs after `bun build` and writes the prerendered HTML into the built index.html. The optional first argument names
// the build directory (default dist/), the optional second one the directory with the portrait (default assets/). The
// browser E2E tests use them for builds with fictional CV files and a fictional portrait of their own.
const DIR = process.argv[2] ?? "dist";
const ASSETS = process.argv[3] ?? "assets";

// Name for the start page title and profile come from the backend: the approved display name from the CV file in
// CV_FILE, the example name without a file of your own, or the neutral title, and only the fields and records of your
// own file approved for the profile. Only these values reach the HTML, never the file.
const startPage = await loadStartPage();
if (!startPage.ok) throw new Error(`Name und Profil der Startseite fehlen. ${startPage.message}`);
console.log(`Vorrendern: Titel der Startseite: ${describeStartPageName(startPage.name)}.`);
console.log(`Vorrendern: Profil: ${describePublicProfile(startPage.profile)}.`);
console.log(`Vorrendern: Chat: ${describeChatMode(startPage.chat)}.`);

// The portrait between subtitle and input field: the first file from PORTRAIT_FILES in the assets directory. It is
// copied unchanged under a name with a content hash; without a file the start page has no image block. A file that does
// not meet the requirements stops the build instead of delivering a page with a wrong image. Copies from earlier builds
// are removed first, so that an image taken out of assets/ does not stay in the build.
for (const stale of new Bun.Glob("portrait-*.{webp,png}").scanSync({ cwd: DIR, onlyFiles: true })) await Bun.file(`${DIR}/${stale}`).delete();
// Messages name the folder only when it is the default assets/. Another folder, such as the temporary data copy of the
// release tool (server/site.ts), could spell out the account or the data store in its path.
const SHOWN = ASSETS === "assets" ? "assets/" : "";
let portrait = null;
for (const { name, type } of PORTRAIT_FILES) {
  const source = Bun.file(`${ASSETS}/${name}`);
  if (!(await source.exists())) continue;
  const bytes = new Uint8Array(await source.arrayBuffer());
  const check = checkPortrait(bytes, type);
  if (!check.ok) throw new Error(`Das Bild der Startseite ${SHOWN}${name} wurde nicht übernommen. ${check.message}`);
  portrait = portraitAddress(type, new Bun.CryptoHasher("sha256").update(bytes).digest("hex").slice(0, 8));
  await Bun.write(`${DIR}/${portrait.slice(2)}`, bytes);
  console.log(`Vorrendern: Bild der Startseite: ${SHOWN}${name} (${check.width} × ${check.height} px) als ${portrait.slice(2)}.`);
  break;
}
if (portrait === null) console.log(`Vorrendern: Bild der Startseite: keines, ${SHOWN === "" ? "der Porträtordner" : SHOWN} enthält weder ${PORTRAIT_FILES.map((file) => file.name).join(" noch ")}.`);

// Approved AI images of the journey: only the variants the person approved one by one in the image tool, each at the
// station it was made for (server/timelineBuild.ts). They are copied unchanged under a name with a content hash, which
// names neither station nor person; copies from earlier builds are removed first, so a withdrawn approval also removes
// the image from the build. Drafts, reference photos and the manifest stay in TIMELINE_DIR.
for (const stale of new Bun.Glob("journey-*.png").scanSync({ cwd: DIR, onlyFiles: true })) await Bun.file(`${DIR}/${stale}`).delete();
const images = new Map();
for (const { station, bytes } of startPage.images) {
  const address = journeyImageAddress(new Bun.CryptoHasher("sha256").update(bytes).digest("hex").slice(0, 8));
  await Bun.write(`${DIR}/${address.slice(2)}`, bytes);
  images.set(station, address);
}
const profile = startPage.profile === null ? null : { ...startPage.profile, stations: startPage.profile.stations.map((station) => (images.has(station.id) ? { ...station, image: images.get(station.id) } : station)) };
const outside = startPage.outsideImages === 0 ? "" : `, ${startPage.outsideImages} ${startPage.outsideImages === 1 ? "freigegebenes Bild gehört" : "freigegebene Bilder gehören"} zu keiner Station der Reise und ${startPage.outsideImages === 1 ? "bleibt" : "bleiben"} draußen`;
console.log(`Vorrendern: Bilder der Reise: ${images.size === 0 ? "keine" : `${images.size} ${images.size === 1 ? "freigegebenes Bild" : "freigegebene Bilder"} (${[...images.values()].map((address) => address.slice(2)).join(", ")})`}${outside}.`);

const page = Bun.file(`${DIR}/index.html`);
await Bun.write(page, renderStaticPage(await page.text(), startPage.name, portrait, profile, startPage.chat));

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
