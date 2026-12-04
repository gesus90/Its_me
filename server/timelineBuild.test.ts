import { afterAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { encodePng } from "./png";
import type { JourneyStation } from "./profilePage";
import { WORKING_TREE } from "./ragConfig";
import { approvedJourneyImages } from "./timelineBuild";
import { VARIANTS_DIR } from "./timelineCommands";
import { MANIFEST_FILE, type Manifest, type VariantRecord } from "./timelineManifest";
import { renderPlaceholder } from "./timelinePlaceholder";
import { loadTimelinePreview, PREVIEW_DIR, writePreview } from "./timelinePreview";

// Approved images for the build and the data of the preview, with fictional manifests in temporary folders.
const ROOT = mkdtempSync(join(tmpdir(), "its-me-timeline-build-"));
afterAll(() => rmSync(ROOT, { recursive: true, force: true }));

const IMAGE = encodePng(renderPlaceholder("book", 1));
const OTHER = encodePng(renderPlaceholder("laptop", 2));
const hash = (bytes: Uint8Array | string) => new Bun.CryptoHasher("sha256").update(bytes).digest("hex");

function variant(id: string, station: string, status: VariantRecord["status"], bytes: Uint8Array = IMAGE): VariantRecord {
  return {
    id,
    station,
    kind: "study",
    pose: "book",
    run: "0123456789abcdef",
    provider: "placeholder",
    model: "platzhalter-silhouette-1",
    prompt: "Fiktiver Prompt",
    settings: { size: "1800x1200", background: "transparent", format: "png", variant: 1, variants: 1 },
    references: [{ file: "foto-GEHEIM.jpg", sha256: "b".repeat(64) }],
    sha256: hash(bytes),
    problems: [],
    status,
    createdAt: "2026-12-04T10:00:00.000Z",
  };
}

let counter = 0;
/** A timeline folder with a manifest and the files of its variants. */
function folder(variants: VariantRecord[], files: Record<string, Uint8Array> = {}): string {
  const dir = join(ROOT, `ordner-${(counter += 1)}`);
  mkdirSync(join(dir, VARIANTS_DIR), { recursive: true });
  const manifest: Manifest = { version: 1, runs: [], variants };
  writeFileSync(join(dir, MANIFEST_FILE), JSON.stringify(manifest));
  for (const [id, bytes] of Object.entries(files)) writeFileSync(join(dir, VARIANTS_DIR, `${id}.png`), bytes);
  return dir;
}

const station = (record: string, id: string): JourneyStation => ({ record, station: { id, kind: "study", title: "Studium", place: "Hochschule", from: "2013-10", text: "Fiktiv.", skills: [], chat: false } });
const JOURNEY = [station("studium", "station-1"), station("beruf", "station-2")];

describe("Freigegebene Bilder für den Build", () => {
  test("ohne TIMELINE_DIR liest der Build keinen Ordner", async () => {
    for (const env of [{}, { TIMELINE_DIR: " " }]) expect(await approvedJourneyImages(env, JOURNEY)).toEqual({ ok: true, images: [], outside: 0 });
  });

  test("nur freigegebene Varianten von Stationen der Reise kommen mit, unter der neutralen Stations-ID", async () => {
    const dir = folder(
      [variant("v-000000000001", "studium", "approved"), variant("v-000000000002", "beruf", "draft", OTHER), variant("v-000000000003", "beruf", "discarded"), variant("v-000000000004", "intern", "approved")],
      { "v-000000000001": IMAGE, "v-000000000002": OTHER, "v-000000000004": IMAGE },
    );
    expect(await approvedJourneyImages({ TIMELINE_DIR: dir }, JOURNEY)).toEqual({ ok: true, images: [{ station: "station-1", variant: "v-000000000001", bytes: IMAGE }], outside: 1 });
    // Without a manifest there is nothing approved.
    expect(await approvedJourneyImages({ TIMELINE_DIR: join(ROOT, "ohne-manifest") }, JOURNEY)).toEqual({ ok: true, images: [], outside: 0 });
  });

  test("eine fehlende, veränderte oder ungeeignete freigegebene Datei stoppt den Build", async () => {
    const id = "v-00000000000a";
    const grey = encodePng({ ...renderPlaceholder("book", 1), data: renderPlaceholder("book", 1).data.map((value, index) => (index % 4 === 3 ? value : 128)) });
    const cases: [string, string][] = [
      [folder([variant(id, "studium", "approved")]), `Die Datei des freigegebenen Bildes ${id} fehlt.`],
      [folder([variant(id, "studium", "approved")], { [id]: OTHER }), `Das freigegebene Bild ${id} weicht von der Prüfsumme im Manifest ab.`],
      [folder([variant(id, "studium", "approved", grey)], { [id]: grey }), `Das freigegebene Bild ${id} erfüllt die Anforderungen nicht. Das Bild wirkt grau oder gefiltert; es muss farbig und ohne Filter sein.`],
    ];
    for (const [dir, message] of cases) expect(await approvedJourneyImages({ TIMELINE_DIR: dir }, JOURNEY)).toEqual({ ok: false, message });
    const broken = folder([]);
    writeFileSync(join(broken, MANIFEST_FILE), "{");
    expect(await approvedJourneyImages({ TIMELINE_DIR: broken }, JOURNEY)).toEqual({ ok: false, message: "Das Manifest ist kein gültiges JSON." });
    expect(await approvedJourneyImages({ TIMELINE_DIR: WORKING_TREE }, JOURNEY)).toMatchObject({ ok: false, message: expect.stringMatching(/^TIMELINE_DIR liegt im Git\-Arbeitsbaum\./) });
  });
});

describe("Daten der Vorschau", () => {
  const CV = [
    { type: "profile", id: "profil", name: "Kim Muster", title: "T", summary: "S" },
    { type: "station", id: "studium", kind: "study", title: "Studium", organization: "Hochschule", location: "Musterstadt", from: "2013-10", to: "2018-03", description: "Fiktiv." },
    { type: "station", id: "beruf", kind: "job", title: "Beruf", organization: "Musterwerk", from: "2018-04", description: "Fiktiv.", publish: { profile: true } },
    { type: "station", id: "ohne-art", title: "Ohne", organization: "X", from: "2000-01", description: "Fiktiv." },
  ];

  function cvFile(lines: object[]): string {
    const path = join(ROOT, `cv-${(counter += 1)}.jsonl`);
    writeFileSync(path, lines.map((line) => JSON.stringify(line)).join("\n"));
    return path;
  }

  test("jede Station mit Art mit ihren Entwürfen und der freigegebenen Variante, ohne verworfene", async () => {
    const dir = folder(
      [variant("v-000000000001", "studium", "approved"), variant("v-000000000002", "studium", "draft", OTHER), variant("v-000000000003", "studium", "discarded"), variant("v-000000000004", "studium", "draft"), variant("v-000000000005", "studium", "draft")],
      { "v-000000000001": IMAGE, "v-000000000002": OTHER, "v-000000000004": OTHER },
    );
    const data = await loadTimelinePreview({ CV_FILE: cvFile(CV), TIMELINE_DIR: dir });
    const lost = ["Die Datei fehlt oder weicht von der Prüfsumme im Manifest ab."];
    expect(data).toEqual({
      ok: true,
      dir,
      stations: [
        {
          record: "studium",
          station: { id: "studium", kind: "study", title: "Studium", place: "Hochschule, Musterstadt", from: "2013-10", to: "2018-03", text: "Fiktiv.", skills: [], chat: false },
          variants: [
            { id: "v-000000000001", status: "approved", problems: [], model: "platzhalter-silhouette-1", prompt: "Fiktiver Prompt", bytes: IMAGE },
            { id: "v-000000000002", status: "draft", problems: [], model: "platzhalter-silhouette-1", prompt: "Fiktiver Prompt", bytes: OTHER },
            // The file of one variant was replaced, the other one is missing: the preview shows the finding instead of an image.
            { id: "v-000000000004", status: "draft", problems: lost, model: "platzhalter-silhouette-1", prompt: "Fiktiver Prompt", bytes: null },
            { id: "v-000000000005", status: "draft", problems: lost, model: "platzhalter-silhouette-1", prompt: "Fiktiver Prompt", bytes: null },
          ],
        },
        { record: "beruf", station: { id: "beruf", kind: "job", title: "Beruf", place: "Musterwerk", from: "2018-04", text: "Fiktiv.", skills: [], chat: false }, variants: [] },
      ],
    });
  });

  test("ein ungültiger Ordner, ungültige Daten und ein kaputtes Manifest werden gemeldet", async () => {
    expect(await loadTimelinePreview({ TIMELINE_DIR: WORKING_TREE })).toMatchObject({ ok: false, message: expect.stringMatching(/^Konfiguration unvollständig\. TIMELINE_DIR liegt im Git\-Arbeitsbaum\./) });
    expect(await loadTimelinePreview({ CV_FILE: cvFile([{ type: "profile" }]), TIMELINE_DIR: folder([]) })).toMatchObject({ ok: false, message: expect.stringMatching(/^Lebenslaufdaten ungültig\./) });
    const broken = folder([]);
    writeFileSync(join(broken, MANIFEST_FILE), "[]");
    expect(await loadTimelinePreview({ CV_FILE: cvFile(CV), TIMELINE_DIR: broken })).toEqual({ ok: false, message: "Das Manifest hat nicht das erwartete Format (Version 1 mit runs und variants)." });
  });

  test("ohne Argument liest die Vorschau die Serverkonfiguration des Prozesses", async () => {
    const before = { CV_FILE: process.env.CV_FILE, TIMELINE_DIR: process.env.TIMELINE_DIR };
    const dir = folder([]);
    Object.assign(process.env, { CV_FILE: cvFile(CV), TIMELINE_DIR: dir });
    try {
      expect(await loadTimelinePreview()).toMatchObject({ ok: true, dir });
    } finally {
      for (const [key, value] of Object.entries(before)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });

  test("die Vorschau ersetzt den Ordner preview samt älteren Dateien", async () => {
    const dir = folder([]);
    mkdirSync(join(dir, PREVIEW_DIR));
    writeFileSync(join(dir, PREVIEW_DIR, "v-alt.png"), "alt");
    const target = await writePreview(dir, new Map<string, string | Uint8Array>([["index.html", "<!doctype html>"], ["v-neu.png", IMAGE]]));
    expect(target).toBe(join(dir, PREVIEW_DIR));
    expect(readFileSync(join(target, "index.html"), "utf8")).toBe("<!doctype html>");
    expect(Buffer.compare(readFileSync(join(target, "v-neu.png")), IMAGE)).toBe(0);
    expect(() => readFileSync(join(target, "v-alt.png"))).toThrow();
  });
});
