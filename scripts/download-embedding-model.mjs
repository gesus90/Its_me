import { mkdir, rename, rm, stat } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";

// Loads the local embedding model once into the model volume (compose service "embedding-model"). This is the only step
// with access to the internet; the embedding service itself later runs in an internal network without a route to the
// outside and reads only these files. Every file is pinned by size and SHA-256 in scripts/embedding-model.json, so a
// changed or incomplete download never reaches the service. Files that are already present and match are kept without
// a new download; a present file that does not match stops the script and stays unchanged. Arguments: target directory,
// optionally another manifest and another base address (the tests serve fictional files from 127.0.0.1).
const [target, manifestPath, baseAddress] = process.argv.slice(2);
if (target === undefined) {
  console.error("Embedding-Modell: Zielordner fehlt. Aufruf: bun scripts/download-embedding-model.mjs <ordner> [manifest] [adresse]");
  process.exit(2);
}

const manifest = await Bun.file(manifestPath ?? join(import.meta.dir, "embedding-model.json")).json();
const base = (baseAddress ?? "https://huggingface.co").replace(/\/+$/, "");
const root = join(resolve(target), manifest.directory);

/** SHA-256 of a file, read in chunks so that even the large weights file does not have to fit into memory. */
async function sha256Of(path) {
  const hasher = new Bun.CryptoHasher("sha256");
  for await (const chunk of Bun.file(path).stream()) hasher.update(chunk);
  return hasher.digest("hex");
}

/** Size of an existing entry (`-1` if it is not a file), or `null` if nothing exists at the path. */
async function sizeOf(path) {
  try {
    const info = await stat(path);
    return info.isFile() ? info.size : -1;
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

/** Downloads one file into `<file>.part`, checks size and hash and only then moves it into place. */
async function download(file, path) {
  await mkdir(dirname(path), { recursive: true });
  const partial = `${path}.part`;
  try {
    const response = await fetch(`${base}/${manifest.model}/resolve/${manifest.revision}/${file.path}`);
    if (!response.ok || response.body === null) throw new Error(`HTTP ${response.status}`);
    const hasher = new Bun.CryptoHasher("sha256");
    const writer = Bun.file(partial).writer();
    let bytes = 0;
    for await (const chunk of response.body) {
      bytes += chunk.byteLength;
      if (bytes > file.size) break;
      hasher.update(chunk);
      writer.write(chunk);
    }
    await writer.end();
    if (bytes !== file.size) throw new Error(`Größe ${bytes} statt ${file.size} Bytes`);
    if (hasher.digest("hex") !== file.sha256) throw new Error("SHA-256 weicht ab");
    await rename(partial, path);
    console.log(`Embedding-Modell: ${file.path} geladen (${file.size} Bytes, SHA-256 geprüft).`);
    return true;
  } catch (error) {
    await rm(partial, { force: true });
    console.error(`Embedding-Modell: ${file.path} konnte nicht geladen werden (${error instanceof Error ? error.message : String(error)}). Nichts wurde übernommen.`);
    return false;
  }
}

let failed = 0;
for (const file of manifest.files) {
  const path = join(root, file.path);
  const size = await sizeOf(path);
  if (size === null) {
    if (!(await download(file, path))) failed += 1;
    continue;
  }
  if (size === file.size && (await sha256Of(path)) === file.sha256) {
    console.log(`Embedding-Modell: ${file.path} ist vorhanden und geprüft.`);
    continue;
  }
  console.error(`Embedding-Modell: ${file.path} ist vorhanden, weicht aber in Größe oder SHA-256 ab und bleibt unverändert. Die Datei prüfen oder entfernen und den Befehl wiederholen.`);
  failed += 1;
}

if (failed > 0) {
  console.error(`Embedding-Modell: ${failed} von ${manifest.files.length} Dateien fehlen oder weichen ab. Der Embedding-Dienst startet erst mit vollständigen Dateien.`);
  process.exitCode = 1;
} else {
  console.log(`Embedding-Modell: ${manifest.model} (Revision ${manifest.revision.slice(0, 12)}) liegt vollständig unter ${manifest.directory}/ im Modell-Volume.`);
}
