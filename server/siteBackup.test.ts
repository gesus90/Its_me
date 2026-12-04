import { afterAll, describe, expect, test } from "bun:test";
import { appendFileSync, chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, truncateSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BACKUP_DATA, BACKUP_FILE, createBackup, restoreBackup, verifyBackup } from "./siteBackup";
import { dataRevision, scanPublished } from "./siteData";
import { IMAGE, LINES, manifestOf, treeState, variant, writeStore } from "./siteFixtures.test";

// Backup and restore of fictional data stores in temporary folders outside the working tree.
const ROOT = mkdtempSync(join(tmpdir(), "its-me-site-backup-"));
afterAll(() => rmSync(ROOT, { recursive: true, force: true }));

let counter = 0;
const path = (name: string) => join(ROOT, `${name}-${(counter += 1)}`);
const TIMELINE = { "timeline/manifest.json": JSON.stringify(manifestOf([variant("v-aaaaaaaaaaaa", "schule", "approved")])), "timeline/variants/v-aaaaaaaaaaaa.png": IMAGE };

async function backedUp(): Promise<{ store: string; backup: string }> {
  const store = path("bestand");
  writeStore(store, LINES, { "portrait.png": "PNG", ...TIMELINE });
  const backup = path("sicherung");
  const result = await createBackup(store, backup, new Date("2026-12-04T12:00:00.000Z"));
  expect(result.ok).toBe(true);
  return { store, backup };
}

describe("Sicherung des Datenbestands", () => {
  test("sichert veröffentlichten Bereich samt Freigaben und private Originale mit Prüfsummen und Datenstand", async () => {
    const { store, backup } = await backedUp();
    const manifest = JSON.parse(readFileSync(join(backup, BACKUP_FILE), "utf8")) as { createdAt: string; revision: string; files: { path: string }[] };
    expect(manifest.createdAt).toBe("2026-12-04T12:00:00.000Z");
    expect(manifest.files.map((file) => file.path)).toEqual([
      "private/lebenslauf-INTERN.pdf",
      "private/zeitleiste/references/referenz-INTERN.jpg",
      "published/cv.jsonl",
      "published/portrait.png",
      "published/timeline/manifest.json",
      "published/timeline/variants/v-aaaaaaaaaaaa.png",
    ]);
    const scan = await scanPublished(join(store, "published"));
    expect(scan.ok && manifest.revision === dataRevision(scan.files)).toBe(true);
    expect(treeState(join(backup, BACKUP_DATA)).filter((entry) => !entry.endsWith("/ 700"))).toEqual(treeState(store).filter((entry) => !entry.includes("/ ")).map((entry) => entry.replace(/ \d{3} /, " 600 ")));
    expect(statSync(backup).mode & 0o777).toBe(0o700);
    expect(statSync(join(backup, BACKUP_FILE)).mode & 0o777).toBe(0o600);
  });

  test("ein ungültiger veröffentlichter Bereich wird gesichert, aber ohne Datenstand", async () => {
    const store = path("bestand");
    writeStore(store, LINES, { "notiz.txt": "x" });
    const result = await createBackup(store, path("sicherung"));
    expect(result).toMatchObject({ ok: true, manifest: { revision: null } });
  });

  test("ohne Datenbestand, mit Verknüpfung oder mit vorhandenem Ziel wird nichts gesichert", async () => {
    expect(await createBackup(path("fehlt"), path("sicherung"))).toEqual({ ok: false, message: "Der Datenbestand fehlt. Zuerst init ausführen." });

    const linked = path("bestand");
    writeStore(linked);
    symlinkSync("/srv/anderswo", join(linked, "private", "verweis"));
    const target = path("sicherung");
    expect(await createBackup(linked, target)).toEqual({ ok: false, message: "Der Datenbestand wurde nicht gesichert. 1 Eintrag ist weder Ordner noch Datei (zum Beispiel symbolische Verknüpfungen)." });
    symlinkSync("/srv/anderswo", join(linked, "private", "zweiter"));
    expect(await createBackup(linked, target)).toMatchObject({ ok: false, message: "Der Datenbestand wurde nicht gesichert. 2 Einträge sind weder Ordner noch Datei (zum Beispiel symbolische Verknüpfungen)." });
    expect(existsSync(target)).toBe(false);

    const store = path("bestand");
    writeStore(store);
    const existing = path("vorhanden");
    mkdirSync(existing);
    writeFileSync(join(existing, "wichtig"), "bleibt");
    expect(await createBackup(store, existing)).toEqual({ ok: false, message: "Der Zielordner der Sicherung ließ sich nicht neu anlegen (EEXIST). Eine Sicherung überschreibt nichts." });
    expect(readFileSync(join(existing, "wichtig"), "utf8")).toBe("bleibt");
  });

  test.skipIf(process.getuid?.() === 0)("eine nicht lesbare Datei wird mit dem Fehlercode gemeldet", async () => {
    const store = path("bestand");
    writeStore(store);
    chmodSync(join(store, "private", "lebenslauf-INTERN.pdf"), 0o000);
    try {
      expect(await createBackup(store, path("sicherung"))).toEqual({ ok: false, message: "Der Datenbestand wurde nicht gesichert. Ein Ordner oder eine Datei ist nicht lesbar (EACCES)." });
    } finally {
      chmodSync(join(store, "private", "lebenslauf-INTERN.pdf"), 0o600);
    }
  });
});

describe("Prüfung und Wiederherstellung", () => {
  test("stellt in einen neuen, getrennten Ordner her: dieselben Dateien, Prüfsummen und derselbe Datenstand", async () => {
    const { store, backup } = await backedUp();
    const target = path("wiederhergestellt");
    const result = await restoreBackup(backup, target);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.revision).toBe(result.manifest.revision);
    expect(treeState(target).filter((entry) => !entry.includes("/ "))).toEqual(treeState(store).filter((entry) => !entry.includes("/ ")).map((entry) => entry.replace(/ \d{3} /, " 600 ")));
    expect(statSync(target).mode & 0o777).toBe(0o700);
  });

  test("eine veränderte, verkürzte, zusätzliche oder fehlende Datei macht die Sicherung ungültig", async () => {
    const { backup } = await backedUp();
    const cv = join(backup, BACKUP_DATA, "published", "cv.jsonl");
    const original = readFileSync(cv);
    writeFileSync(cv, Buffer.from(original).fill(0x20, 0, 1));
    expect(await verifyBackup(backup)).toEqual({ ok: false, message: "Die Sicherung ist nicht vollständig: 1 Datei weicht von backup.json ab oder ist nicht verzeichnet, 0 fehlen." });
    truncateSync(cv, 10);
    appendFileSync(join(backup, BACKUP_DATA, "private", "neu"), "x");
    expect(await verifyBackup(backup)).toEqual({ ok: false, message: "Die Sicherung ist nicht vollständig: 2 Dateien weichen von backup.json ab oder sind nicht verzeichnet, 0 fehlen." });
    rmSync(cv);
    rmSync(join(backup, BACKUP_DATA, "private", "neu"));
    const target = path("wiederhergestellt");
    expect(await restoreBackup(backup, target)).toEqual({ ok: false, message: "Die Sicherung ist nicht vollständig: 0 Dateien weichen von backup.json ab oder sind nicht verzeichnet, 1 fehlt. Nichts wurde wiederhergestellt." });
    expect(existsSync(target)).toBe(false);
  });

  test("ein fehlendes oder ungültiges backup.json und ein unlesbarer Datenordner werden gemeldet", async () => {
    const { backup } = await backedUp();
    const manifest = readFileSync(join(backup, BACKUP_FILE), "utf8");
    const invalid = { ok: false as const, message: "Die Sicherung hat kein gültiges backup.json." };
    for (const text of ["{", JSON.stringify({ ...JSON.parse(manifest), version: 2 }), JSON.stringify({ ...JSON.parse(manifest), files: [{ path: "x", size: 1, sha256: "kurz" }] }), "null"]) {
      writeFileSync(join(backup, BACKUP_FILE), text);
      expect(await verifyBackup(backup)).toEqual(invalid);
    }
    rmSync(join(backup, BACKUP_FILE));
    expect(await verifyBackup(backup)).toEqual(invalid);
    writeFileSync(join(backup, BACKUP_FILE), manifest);
    rmSync(join(backup, BACKUP_DATA), { recursive: true });
    expect(await verifyBackup(backup)).toEqual({ ok: false, message: "Die Sicherung ist nicht lesbar. Ein Ordner oder eine Datei ist nicht lesbar (ENOENT)." });
  });

  test("ein vorhandener Zielordner wird nie überschrieben", async () => {
    const { backup } = await backedUp();
    const existing = path("vorhanden");
    mkdirSync(existing);
    expect(await restoreBackup(backup, existing)).toEqual({ ok: false, message: "Der Zielordner der Wiederherstellung ließ sich nicht neu anlegen (EEXIST). Eine Wiederherstellung überschreibt nichts." });
  });
});
