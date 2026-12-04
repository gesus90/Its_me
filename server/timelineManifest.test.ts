import { afterAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { emptyManifest, MANIFEST_FILE, parseManifest, readManifest, writeManifest, type Manifest, type RunRecord, type VariantRecord } from "./timelineManifest";

// The internal manifest of the image tool with fictional entries in temporary folders outside the working tree.
const ROOT = mkdtempSync(join(tmpdir(), "its-me-manifest-"));
afterAll(() => rmSync(ROOT, { recursive: true, force: true }));

const HASH = "a".repeat(64);
const RUN: RunRecord = { id: "0123456789abcdef", provider: "placeholder", model: "platzhalter-silhouette-1", consentedAt: "2026-12-04T10:00:00.000Z", references: [{ file: "foto.jpg", sha256: HASH }], stations: ["schule"], variants: 1, transferred: false };
const VARIANT: VariantRecord = {
  id: "v-0123456789ab",
  station: "schule",
  kind: "school",
  pose: "backpack",
  run: RUN.id,
  provider: "placeholder",
  model: RUN.model,
  prompt: "Fiktiver Prompt",
  settings: { size: "1800x1200", background: "transparent", format: "png", variant: 1, variants: 1 },
  references: RUN.references,
  sha256: HASH,
  problems: [],
  status: "draft",
  createdAt: "2026-12-04T10:00:01.000Z",
};
const MANIFEST: Manifest = { version: 1, runs: [RUN], variants: [VARIANT, { ...VARIANT, id: "v-ba9876543210", status: "approved", decidedAt: "2026-12-04T10:05:00.000Z" }] };

let counter = 0;
function folder(): string {
  const dir = join(ROOT, `ordner-${(counter += 1)}`);
  mkdirSync(dir);
  return dir;
}

describe("Manifest", () => {
  test("ein gültiges Manifest wird übernommen", () => {
    expect(parseManifest(JSON.parse(JSON.stringify(MANIFEST)))).toEqual({ ok: true, manifest: MANIFEST });
    expect(parseManifest(emptyManifest())).toEqual({ ok: true, manifest: { version: 1, runs: [], variants: [] } });
  });

  test("ungültige Manifeste werden mit einer Meldung ohne Inhalt abgelehnt", () => {
    const format = "Das Manifest hat nicht das erwartete Format (Version 1 mit runs und variants).";
    const cases: [unknown, string][] = [
      [null, format],
      [[], format],
      [{ ...MANIFEST, version: 2 }, format],
      [{ ...MANIFEST, runs: {} }, format],
      [{ ...MANIFEST, variants: "GEHEIM" }, format],
      [{ ...MANIFEST, runs: [{ ...RUN, id: "GEHEIM" }] }, "Das Manifest enthält einen ungültigen Lauf."],
      [{ ...MANIFEST, runs: [{ ...RUN, provider: "fremd" }] }, "Das Manifest enthält einen ungültigen Lauf."],
      [{ ...MANIFEST, runs: [{ ...RUN, references: [{ file: "x", sha256: "kurz" }] }] }, "Das Manifest enthält einen ungültigen Lauf."],
      [{ ...MANIFEST, runs: [{ ...RUN, transferred: "nein" }] }, "Das Manifest enthält einen ungültigen Lauf."],
      [{ ...MANIFEST, variants: [{ ...VARIANT, settings: null }] }, "Das Manifest enthält eine ungültige Variante."],
      [{ ...MANIFEST, variants: [{ ...VARIANT, id: "v-GEHEIM" }] }, "Das Manifest enthält eine ungültige Variante."],
      [{ ...MANIFEST, variants: [{ ...VARIANT, kind: "GEHEIM" }] }, "Das Manifest enthält eine ungültige Variante."],
      [{ ...MANIFEST, variants: [{ ...VARIANT, pose: "sitzend" }] }, "Das Manifest enthält eine ungültige Variante."],
      [{ ...MANIFEST, variants: [{ ...VARIANT, settings: { ...VARIANT.settings, background: "weiß" } }] }, "Das Manifest enthält eine ungültige Variante."],
      [{ ...MANIFEST, variants: [{ ...VARIANT, status: "veröffentlicht" }] }, "Das Manifest enthält eine ungültige Variante."],
      [{ ...MANIFEST, variants: [{ ...VARIANT, decidedAt: 5 }] }, "Das Manifest enthält eine ungültige Variante."],
      [{ ...MANIFEST, variants: [VARIANT, VARIANT] }, "Das Manifest enthält eine Variante doppelt."],
      [{ ...MANIFEST, variants: [{ ...VARIANT, status: "approved" }, { ...VARIANT, id: "v-ba9876543210", status: "approved" }] }, "Das Manifest enthält für eine Station mehr als eine freigegebene Variante."],
    ];
    for (const [value, message] of cases) expect(parseManifest(value)).toEqual({ ok: false, message });
  });

  test("ohne Datei ist das Manifest leer; unlesbar und kaputt werden gemeldet", async () => {
    expect(await readManifest(folder())).toEqual({ ok: true, manifest: emptyManifest() });
    const directory = folder();
    mkdirSync(join(directory, MANIFEST_FILE));
    expect(await readManifest(directory)).toEqual({ ok: false, message: "Das Manifest ist nicht lesbar (EISDIR)." });
    const broken = folder();
    writeFileSync(join(broken, MANIFEST_FILE), "{GEHEIM");
    expect(await readManifest(broken)).toEqual({ ok: false, message: "Das Manifest ist kein gültiges JSON." });
  });

  test("Schreiben und Lesen ergeben dasselbe Manifest, lesbar nur für den Eigentümer", async () => {
    const dir = folder();
    await writeManifest(dir, MANIFEST);
    expect(await readManifest(dir)).toEqual({ ok: true, manifest: MANIFEST });
    expect(statSync(join(dir, MANIFEST_FILE)).mode & 0o777).toBe(0o600);
    expect(readFileSync(join(dir, MANIFEST_FILE), "utf8")).toEndWith("}\n");
  });
});
