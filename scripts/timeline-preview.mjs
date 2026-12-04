import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { loadTimelinePreview, writePreview } from "../server/timelinePreview.ts";
import { renderTimelinePreview } from "../src/timelinePreview.tsx";

// Writes the preview of the image tool for the journey into the folder preview/ inside TIMELINE_DIR: every station with
// a kind and each of its variants with the real component and stylesheet of the journey at 390 and 1440 px. Usage:
// bun scripts/timeline-preview.mjs. View it with: bun scripts/serve-dist.mjs <TIMELINE_DIR>/preview 4180
const data = await loadTimelinePreview();
if (!data.ok) {
  console.error(`Zeitleiste: Vorschau nicht möglich. ${data.message}`);
  process.exit(3);
}

const files = new Map();
// The stylesheet of the site with its fonts next to it, so the frames look exactly like the journey on the page.
const css = await readFile(new URL("../src/styles.css", import.meta.url), "utf8");
files.set("styles.css", css.replaceAll('url("../fonts/', 'url("./'));
for (const font of ["Outfit.woff2", "GeistMono.woff2"]) files.set(font, new Uint8Array(await readFile(new URL(`../fonts/${font}`, import.meta.url))));

const items = data.stations.map(({ record, station, variants }) => ({
  record,
  station,
  variants: variants.map(({ bytes, ...variant }) => {
    if (bytes !== null) files.set(`${variant.id}.png`, bytes);
    return { ...variant, image: bytes === null ? null : `./${variant.id}.png` };
  }),
}));
files.set("index.html", renderTimelinePreview(items));

const target = await writePreview(data.dir, files);
const variants = items.reduce((sum, item) => sum + item.variants.length, 0);
// The folder is named relative to the home directory, so the output does not spell out the account name.
const shown = target.startsWith(`${homedir()}/`) ? `~/${target.slice(homedir().length + 1)}` : target;
console.log(`Zeitleiste: Vorschau mit ${variants} ${variants === 1 ? "Variante" : "Varianten"} von ${items.length} ${items.length === 1 ? "Station" : "Stationen"} geschrieben.`);
console.log(`Zeitleiste: Ansehen mit: bun scripts/serve-dist.mjs ${shown} 4180 und dann http://127.0.0.1:4180/ im Browser öffnen.`);
