import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

// Regenerates the technology badges of the README in docs/badges/ from Shields.io, started only by hand after a version
// update. The README shows the stored SVG files, so viewing it loads nothing from a badge service. The versions come
// from the files that pin them: Bun from `packageManager` and React and TypeScript from the dependencies in package.json,
// Qdrant from its image tag in compose.yaml. Every badge is a Shields.io `flat` badge with the technology name and its
// logo in the brand colour on the left (#17181d) and the version on the right (#2b2d34). The script fetches and checks
// all four badges first and writes only when every one is valid, so a failure never leaves a mixed set behind.
// Arguments: optionally another project root and another base address (the tests use a fictional project and serve
// badges from 127.0.0.1).
const [rootArgument, baseAddress] = process.argv.slice(2);
const root = resolve(rootArgument ?? join(import.meta.dir, ".."));
const base = (baseAddress ?? "https://img.shields.io").replace(/\/+$/, "");

const LABEL_COLOR = "17181d";
const VERSION_COLOR = "2b2d34";
const VERSION = /^\d+\.\d+\.\d+$/;
const MAX_BYTES = 64 * 1024;
const SVG_NAMESPACE = 'xmlns="http://www.w3.org/2000/svg"';
const LOGO_PREFIX = "data:image/svg+xml;base64,";

/** The four badges in README order with their Simple Icons logo, its brand colour and the origin of the version. */
const BADGES = [
  { file: "bun", label: "Bun", logo: "bun", logoColor: "fbf0df", origin: "package.json (packageManager)" },
  { file: "react", label: "React", logo: "react", logoColor: "61dafb", origin: "package.json (react)" },
  { file: "typescript", label: "TypeScript", logo: "typescript", logoColor: "3178c6", origin: "package.json (typescript)" },
  { file: "qdrant", label: "Qdrant", logo: "qdrant", logoColor: "dc244c", origin: "compose.yaml (qdrant/qdrant)" },
];

/** Stops the script with a message; nothing has been written at that point. */
function fail(message) {
  console.error(`Badges: ${message} Nichts wurde geschrieben.`);
  process.exit(1);
}

/** Reads a file of the project or stops with the name of the missing file. */
async function projectFile(name) {
  try {
    return await readFile(join(root, name), "utf8");
  } catch {
    return fail(`${name} fehlt unter ${root}.`);
  }
}

/** An exactly pinned version, or a stop that names where it was expected. */
function pinned(value, origin) {
  if (typeof value !== "string" || !VERSION.test(value)) fail(`${origin} nennt keine exakt festgelegte Version (gefunden: ${JSON.stringify(value ?? null)}).`);
  return value;
}

/** Versions of the four technologies from package.json and compose.yaml. */
async function readVersions() {
  const text = await projectFile("package.json");
  let manifest;
  try {
    manifest = JSON.parse(text);
  } catch {
    return fail("package.json ist kein gültiges JSON.");
  }
  if (typeof manifest !== "object" || manifest === null) return fail("package.json ist kein JSON-Objekt.");
  const dependency = (name) => manifest.dependencies?.[name] ?? manifest.devDependencies?.[name];
  const bun = /^bun@(.*)$/.exec(manifest.packageManager ?? "")?.[1];
  // Every service that uses Qdrant has to name the same tag, otherwise the badge would show only one of them.
  const compose = await projectFile("compose.yaml");
  const qdrantTags = [...new Set(Array.from(compose.matchAll(/^\s*image:\s*["']?qdrant\/qdrant:v?([^\s"']*)["']?\s*$/gm), (match) => match[1]))];
  if (qdrantTags.length > 1) fail(`compose.yaml nennt mehrere Qdrant-Versionen (${qdrantTags.join(", ")}).`);
  return {
    bun: pinned(bun, BADGES[0].origin),
    react: pinned(dependency("react"), BADGES[1].origin),
    typescript: pinned(dependency("typescript"), BADGES[2].origin),
    qdrant: pinned(qdrantTags[0], BADGES[3].origin),
  };
}

/** Address of a static Shields.io badge in the style `flat` with the colours and logo of the README. */
function badgeAddress(badge, version) {
  const query = new URLSearchParams({ style: "flat", logo: badge.logo, logoColor: badge.logoColor, labelColor: LABEL_COLOR });
  return `${base}/badge/${encodeURIComponent(badge.label)}-${encodeURIComponent(version)}-${VERSION_COLOR}?${query}`;
}

/** True if an SVG text refers to nothing outside itself apart from its XML namespace. */
function selfContained(svg) {
  return !/<script|@import|url\((?!#)/i.test(svg) && !svg.replaceAll(SVG_NAMESPACE, "").includes("://");
}

/** Fetches one badge and checks that it is a self-contained SVG with the name, the version and the brand-coloured logo. */
async function fetchBadge(badge, version) {
  let response;
  try {
    response = await fetch(badgeAddress(badge, version), { redirect: "error" });
  } catch (error) {
    return fail(`${badge.label} konnte nicht geladen werden (${error instanceof Error ? error.message : String(error)}).`);
  }
  if (!response.ok) fail(`${badge.label} konnte nicht geladen werden (HTTP ${response.status}).`);
  const type = response.headers.get("content-type") ?? "ohne Inhaltstyp";
  if (!type.startsWith("image/svg+xml")) fail(`${badge.label} ist kein SVG (${type}).`);
  const svg = await response.text();
  if (Buffer.byteLength(svg) > MAX_BYTES) fail(`${badge.label} ist größer als ${MAX_BYTES} Bytes.`);
  if (!svg.startsWith(`<svg ${SVG_NAMESPACE}`) || !svg.includes(`aria-label="${badge.label}: ${version}"`)) fail(`${badge.label} nennt nicht „${badge.label}: ${version}“.`);
  // The README must not load anything when it is viewed: the only reference is the embedded logo.
  const references = Array.from(svg.matchAll(/\bhref="([^"]*)"/g), (match) => match[1]);
  const logos = references.filter((reference) => reference.startsWith(LOGO_PREFIX)).map((reference) => Buffer.from(reference.slice(LOGO_PREFIX.length), "base64").toString("utf8"));
  if (references.length !== 1 || logos.length !== 1 || !selfContained(svg) || !selfContained(logos[0]) || /\bhref=/.test(logos[0])) fail(`${badge.label} enthält einen externen Verweis oder kein eingebettetes Logo.`);
  if (!logos[0].includes(`fill="#${badge.logoColor}"`)) fail(`${badge.label} zeigt das Logo nicht in der Markenfarbe #${badge.logoColor}.`);
  return svg;
}

const versions = await readVersions();
const badges = [];
for (const badge of BADGES) badges.push({ ...badge, version: versions[badge.file], svg: await fetchBadge(badge, versions[badge.file]) });

const directory = join(root, "docs", "badges");
await mkdir(directory, { recursive: true });
for (const badge of badges) {
  const path = join(directory, `${badge.file}.svg`);
  // Written next to the target and then renamed, so the README never shows a half-written file.
  await writeFile(`${path}.part`, badge.svg);
  await rename(`${path}.part`, path);
  console.log(`Badges: ${badge.label} ${badge.version} aus ${badge.origin} nach docs/badges/${badge.file}.svg geschrieben.`);
}
console.log(`Badges: ${badges.length} Badges im Stil flat unter docs/badges/ geschrieben.`);
