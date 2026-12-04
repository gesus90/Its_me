import { afterAll, describe, expect, test } from "bun:test";
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { dataRevision, describeData, readDataState, scanPublished, shortRevision, type DataSummary } from "./siteData";
import { hash, IMAGE, JOB, LINES, manifestOf, OTHER_IMAGE, PROFILE, SCHOOL, startingWith, treeState, variant, writeStore, writeTimeline } from "./siteFixtures.test";

// The published data state with fictional data stores in temporary folders outside the working tree.
const ROOT = mkdtempSync(join(tmpdir(), "its-me-site-data-"));
afterAll(() => rmSync(ROOT, { recursive: true, force: true }));

let counter = 0;
function next(): { store: string; snapshot: string } {
  counter += 1;
  return { store: join(ROOT, `bestand-${counter}`), snapshot: join(ROOT, `kopie-${counter}`) };
}

const VALID_TIMELINE = { "timeline/manifest.json": JSON.stringify(manifestOf([variant("v-aaaaaaaaaaaa", "schule", "approved")])), "timeline/variants/v-aaaaaaaaaaaa.png": IMAGE };

describe("Veröffentlichter Bereich", () => {
  test("liest nur die erlaubten Dateien mit Prüfsumme, sortiert nach Pfad", async () => {
    const { store } = next();
    writeStore(store, LINES, { "portrait.png": "PNG", ...VALID_TIMELINE });
    const scan = await scanPublished(join(store, "published"));
    expect(scan.ok).toBe(true);
    if (!scan.ok) return;
    expect(scan.files.map((file) => file.path)).toEqual(["cv.jsonl", "portrait.png", "timeline/manifest.json", "timeline/variants/v-aaaaaaaaaaaa.png"]);
    expect(scan.files[3]).toMatchObject({ size: IMAGE.length, sha256: hash(IMAGE) });
  });

  test("ein fehlender Ordner wird als fehlender Datenstand gemeldet", async () => {
    expect(await scanPublished(join(ROOT, "gibt-es-nicht"))).toEqual({ ok: false, message: "Der Ordner published fehlt im Datenbestand. Zuerst init ausführen und die freigegebenen Inhalte dort ablegen." });
  });

  test("private Originale, versteckte Dateien, Ordner und Verknüpfungen im veröffentlichten Bereich stoppen, ohne Dateinamen zu nennen", async () => {
    const { store } = next();
    writeStore(store, LINES, { "lebenslauf-INTERN.pdf": "%PDF", ".notiz-INTERN": "x", "referenzen-INTERN/foto.jpg": "x", "timeline/entwurf-INTERN.png": "x", "LIESMICH-INTERN": "x" });
    symlinkSync(join(store, "private"), join(store, "published", "verweis-INTERN"));
    const scan = await scanPublished(join(store, "published"));
    expect(scan).toEqual({
      ok: false,
      message:
        "Der Ordner published enthält 6 nicht zulässige Einträge (Datei mit Endung .pdf, Datei mit Endung .png, Datei ohne Endung, Ordner, Verknüpfung oder Sonderdatei). Dorthin gehören nur cv.jsonl, portrait.webp oder portrait.png und timeline/ aus publish-timeline; private Originale gehören nach private/.",
    });
    expect(JSON.stringify(scan)).not.toContain("INTERN");
  });

  test("ein einzelner fremder Eintrag wird in der Einzahl gemeldet", async () => {
    const { store } = next();
    writeStore(store, LINES, { "notizen.txt": "x" });
    expect(await scanPublished(join(store, "published"))).toMatchObject({ ok: false, message: startingWith("Der Ordner published enthält 1 nicht zulässigen Eintrag (Datei mit Endung .txt).") });
  });

  test.skipIf(process.getuid?.() === 0)("ein nicht lesbarer Unterordner wird mit dem Fehlercode gemeldet", async () => {
    const { store } = next();
    writeStore(store, LINES, VALID_TIMELINE);
    chmodSync(join(store, "published", "timeline"), 0o000);
    try {
      expect(await scanPublished(join(store, "published"))).toEqual({ ok: false, message: "Der Ordner published ist nicht vollständig lesbar (EACCES)." });
    } finally {
      chmodSync(join(store, "published", "timeline"), 0o700);
    }
  });
});

describe("Datenrevision", () => {
  test("hängt nicht von der Reihenfolge ab, ändert sich aber mit jedem Byte und jedem Umbenennen", () => {
    const files = [
      { path: "cv.jsonl", sha256: hash("a") },
      { path: "portrait.png", sha256: hash("b") },
    ];
    const revision = dataRevision(files);
    expect(revision).toMatch(/^[0-9a-f]{64}$/);
    expect(dataRevision([...files].reverse())).toBe(revision);
    expect(dataRevision([files[0], { ...files[1], sha256: hash("c") }])).not.toBe(revision);
    expect(dataRevision([files[0], { ...files[1], path: "portrait.webp" }])).not.toBe(revision);
    expect(shortRevision(revision)).toBe(revision.slice(0, 16));
  });
});

describe("Datenstand für den Produktionsbuild", () => {
  test("ein gültiger Datenstand wird kopiert und beschrieben; der Datenbestand bleibt unverändert", async () => {
    const { store, snapshot } = next();
    writeStore(store, LINES, { "portrait.webp": "WEBP", ...VALID_TIMELINE });
    const before = treeState(store);
    const state = await readDataState(store, snapshot);
    expect(state.ok).toBe(true);
    if (!state.ok) return;
    expect(state.summary).toMatchObject({ name: { kind: "approved", displayName: "Kim Muster" }, portrait: "portrait.webp", images: 1 });
    expect(state.summary.revision).toBe(dataRevision(state.summary.files));
    expect(readdirSync(snapshot).sort()).toEqual(["cv.jsonl", "portrait.webp", "timeline"]);
    expect(readFileSync(join(snapshot, "timeline", "variants", "v-aaaaaaaaaaaa.png"))).toEqual(Buffer.from(IMAGE));
    expect(treeState(store)).toEqual(before);
  });

  test("ohne Datenbestand, ohne Lebenslaufdatei oder mit offenem Datenbestand bricht er ab", async () => {
    const missing = next();
    expect(await readDataState(missing.store, missing.snapshot)).toEqual({ ok: false, message: "Der Datenbestand fehlt. Zuerst init ausführen und die freigegebenen Inhalte ablegen." });

    const empty = next();
    mkdirSync(empty.store, { mode: 0o700 });
    chmodSync(empty.store, 0o700);
    expect(await readDataState(empty.store, empty.snapshot)).toEqual({ ok: false, message: startingWith("Der Ordner published fehlt im Datenbestand.") });

    const withoutCv = next();
    writeStore(withoutCv.store, null);
    expect(await readDataState(withoutCv.store, withoutCv.snapshot)).toEqual({ ok: false, message: "Die Lebenslaufdatei cv.jsonl fehlt im Ordner published. Ohne sie bricht die Veröffentlichung ab, statt eine Seite mit Beispieldaten auszuliefern." });

    const open = next();
    writeStore(open.store);
    chmodSync(open.store, 0o750);
    expect(await readDataState(open.store, open.snapshot)).toEqual({ ok: false, message: "Der Datenbestand ist für andere Konten zugänglich (Modus 750). Er muss mit chmod 700 nur für sein Konto lesbar sein." });
  });

  test.skipIf(process.getuid?.() === 0)("ein nicht lesbarer Datenbestand wird mit dem Fehlercode gemeldet", async () => {
    const { store, snapshot } = next();
    writeStore(store);
    mkdirSync(join(store, "gesperrt"));
    chmodSync(store, 0o000);
    try {
      expect(await readDataState(join(store, "gesperrt"), snapshot)).toEqual({ ok: false, message: "Der Datenbestand ist nicht lesbar (EACCES)." });
    } finally {
      chmodSync(store, 0o700);
    }
  });

  test("ungültige Lebenslaufdaten und zwei Hauptporträts sind ungültig", async () => {
    const invalid = next();
    writeStore(invalid.store, [PROFILE, { type: "station", id: "kaputt" }]);
    expect(await readDataState(invalid.store, invalid.snapshot)).toMatchObject({ ok: false, message: startingWith("Lebenslaufdaten ungültig. Die Datei aus CV_FILE wurde nicht übernommen") });

    const twice = next();
    writeStore(twice.store, LINES, { "portrait.webp": "WEBP", "portrait.png": "PNG" });
    expect(await readDataState(twice.store, twice.snapshot)).toEqual({ ok: false, message: "Im Ordner published liegen portrait.webp und portrait.png. Freigegeben ist genau ein Hauptporträt; das andere gehört nach private/." });
  });

  test("Bilder der Reise ohne Manifest, mit Entwürfen, ohne Freigabe oder mit geänderter Datei sind inkonsistent", async () => {
    const cases: [Record<string, Uint8Array | string>, string][] = [
      [{ "timeline/variants/v-aaaaaaaaaaaa.png": IMAGE }, "Bilder der Reise: Der Ordner timeline enthält Bilder, aber kein Manifest mit ihren Freigaben. publish-timeline erneut ausführen."],
      [{ "timeline/manifest.json": "{" }, "Bilder der Reise: Das Manifest ist kein gültiges JSON."],
      [
        { "timeline/manifest.json": JSON.stringify(manifestOf([variant("v-aaaaaaaaaaaa", "schule", "approved"), variant("v-bbbbbbbbbbbb", "heute", "draft")])), "timeline/variants/v-aaaaaaaaaaaa.png": IMAGE },
        "Bilder der Reise: Das Manifest enthält 1 nicht freigegebene Variante. publish-timeline übernimmt nur freigegebene Bilder.",
      ],
      [
        { "timeline/manifest.json": JSON.stringify(manifestOf([variant("v-bbbbbbbbbbbb", "heute", "draft"), variant("v-cccccccccccc", "studium", "discarded")])) },
        "Bilder der Reise: Das Manifest enthält 2 nicht freigegebene Varianten. publish-timeline übernimmt nur freigegebene Bilder.",
      ],
      [{ ...VALID_TIMELINE, "timeline/variants/v-bbbbbbbbbbbb.png": OTHER_IMAGE }, "Bilder der Reise: 1 Bild hat keine Freigabe im Manifest. publish-timeline erneut ausführen."],
      [
        { ...VALID_TIMELINE, "timeline/variants/v-bbbbbbbbbbbb.png": OTHER_IMAGE, "timeline/variants/v-cccccccccccc.png": OTHER_IMAGE },
        "Bilder der Reise: 2 Bilder haben keine Freigabe im Manifest. publish-timeline erneut ausführen.",
      ],
      [{ ...VALID_TIMELINE, "timeline/variants/v-aaaaaaaaaaaa.png": OTHER_IMAGE }, "Bilder der Reise: Das freigegebene Bild v-aaaaaaaaaaaa weicht von der Prüfsumme im Manifest ab."],
    ];
    for (const [files, message] of cases) {
      const { store, snapshot } = next();
      writeStore(store, LINES, files);
      expect(await readDataState(store, snapshot)).toEqual({ ok: false, message });
    }
  });

  test("ein freigegebenes Bild einer Station, die nicht auf der Reise steht, ist inkonsistent", async () => {
    const one = next();
    writeStore(one.store, LINES, { "timeline/manifest.json": JSON.stringify(manifestOf([variant("v-aaaaaaaaaaaa", "studium", "approved")])), "timeline/variants/v-aaaaaaaaaaaa.png": IMAGE });
    expect(await readDataState(one.store, one.snapshot)).toEqual({
      ok: false,
      message: "Bilder der Reise: 1 freigegebenes Bild gehört zu keiner Station der Reise (Station ohne Art oder ohne Freigabe für das Profil). publish-timeline erneut ausführen.",
    });

    const two = next();
    const manifest = manifestOf([variant("v-aaaaaaaaaaaa", "studium", "approved"), variant("v-bbbbbbbbbbbb", "verschwunden", "approved")]);
    writeStore(two.store, LINES);
    writeTimeline(join(two.store, "published", "timeline"), manifest, { "v-aaaaaaaaaaaa": IMAGE, "v-bbbbbbbbbbbb": IMAGE });
    expect(await readDataState(two.store, two.snapshot)).toMatchObject({ ok: false, message: startingWith("Bilder der Reise: 2 freigegebene Bilder gehören zu keiner Station der Reise") });
  });

  test("ein leerer Bilderordner mit Manifest ohne Varianten ist gültig und liefert keine Bilder", async () => {
    const { store, snapshot } = next();
    writeStore(store, [PROFILE, SCHOOL, JOB], { "timeline/manifest.json": JSON.stringify(manifestOf([], [])) });
    expect(await readDataState(store, snapshot)).toMatchObject({ ok: true, summary: { images: 0, portrait: null } });
  });
});

describe("Beschreibung des Datenstands", () => {
  const summary = (overrides: Partial<DataSummary>): DataSummary => ({ revision: "f".repeat(64), files: [], name: { kind: "neutral" }, profile: null, portrait: null, images: 0, ...overrides });

  test("nennt Revision, Titel, Profil, Porträt und Bilder ohne Werte aus der Lebenslaufdatei", () => {
    expect(describeData(summary({ files: [{ path: "cv.jsonl", size: 1, sha256: "", bytes: new Uint8Array() }] }))).toEqual([
      "Datenstand ffffffffffffffff: 1 Datei im Ordner published.",
      "- Titel der Startseite: neutraler Titel ohne Namen, weil kein Anzeigename zur Veröffentlichung freigegeben ist.",
      "- Profil: fiktives Beispielprofil.",
      "- Hauptporträt: keines.",
      "- Bilder der Reise: keine.",
    ]);
    const lines = describeData(summary({ name: { kind: "approved", displayName: "Kim Muster" }, portrait: "portrait.png", images: 1 }));
    expect(lines).toContain("- Hauptporträt: portrait.png (Format und Transparenz prüft der Build).");
    expect(lines).toContain("- Bilder der Reise: 1 freigegebenes Bild.");
    expect(lines[0]).toBe("Datenstand ffffffffffffffff: 0 Dateien im Ordner published.");
    expect(describeData(summary({ images: 3 }))).toContain("- Bilder der Reise: 3 freigegebene Bilder.");
  });
});
