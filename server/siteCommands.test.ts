import { afterAll, describe, expect, spyOn, test } from "bun:test";
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { WORKING_TREE } from "./ragConfig";
import { runSite, SITE_EXIT, USAGE, type SiteDeps } from "./siteCommands";
import { IMAGE, JOB, jsonl, LINES, logger, manifestOf, OTHER_IMAGE, PROFILE, SCHOOL, fakeBuilder, startingWith, treeState, variant, writeStore, writeTimeline } from "./siteFixtures.test";
import { COMMIT_FILE, LOCK_LINK, RELEASE_FILE } from "./siteRelease";

// The release tool end to end with fictional data stores, hosting directories in temporary folders outside the working
// tree and a fake build. The real build runs in tests/site.test.ts. "INTERN" marks values that must never appear in the
// output: unapproved CV fields, private originals and the names of reference photos.
const ROOT = mkdtempSync(join(tmpdir(), "its-me-site-commands-"));
afterAll(() => rmSync(ROOT, { recursive: true, force: true }));

const COMMIT = "c".repeat(40);
const OTHER = "d".repeat(40);
const LEGACY = "e".repeat(40);
const TIMELINE = { "timeline/manifest.json": JSON.stringify(manifestOf([variant("v-aaaaaaaaaaaa", "schule", "approved")])), "timeline/variants/v-aaaaaaaaaaaa.png": IMAGE };

interface Case {
  root: string;
  store: string;
  site: string;
  env: Record<string, string>;
}

let counter = 0;
function setup(lines: object[] | null = LINES, files: Record<string, Uint8Array | string> = {}): Case {
  const root = join(ROOT, `fall-${(counter += 1)}`);
  const store = join(root, "bestand");
  const site = join(root, "site");
  writeStore(store, lines, files);
  mkdirSync(site, { recursive: true });
  return { root, store, site, env: { SITE_DATA_DIR: store, SITE_DIR: site, HOME: root } };
}

async function run(args: string[], env: Record<string, string>, builder = fakeBuilder()) {
  const out = logger();
  const deps: SiteDeps = { builder, workingTree: WORKING_TREE };
  const code = await runSite(args, env, out.log, deps);
  return { code, lines: out.lines, text: out.text() };
}

const current = (item: Case) => readlinkSync(join(item.site, "current"));
const previous = (item: Case) => readlinkSync(join(item.site, "previous"));
const releases = (item: Case) => readdirSync(join(item.site, "releases")).sort();
const idOf = (text: string) => /Release ([0-9a-f]{40}-[0-9a-f]{16}) ist aktiv/.exec(text)?.[1] ?? "";

describe("Aufruf und Konfiguration", () => {
  test("unbekannte Befehle und ungültige Argumente zeigen die Hilfe und enden mit Exit-Code 2", async () => {
    const item = setup();
    for (const args of [
      [],
      ["unbekannt"],
      ["init", "x"],
      ["releases", "x"],
      ["check", "x"],
      ["check", "--expect", "kurz"],
      ["deploy"],
      ["deploy", "abc"],
      ["deploy", COMMIT, "--expect"],
      ["deploy", COMMIT, "--expect", "0123456789abcdef", "x"],
      ["rollback", "../x"],
      ["rollback", COMMIT, COMMIT],
      ["preview"],
      ["backup"],
      ["restore", "a"],
    ]) {
      expect(await run(args, item.env)).toEqual({ code: SITE_EXIT.config, lines: USAGE, text: USAGE.join("\n") });
    }
  });

  test("ein Datenbestand im Arbeitsbaum und ein fehlendes SITE_DIR werden gemeldet", async () => {
    const item = setup();
    expect(await run(["check"], { SITE_DATA_DIR: join(WORKING_TREE, "data") })).toMatchObject({ code: SITE_EXIT.config, lines: [startingWith("Veröffentlichung: Konfiguration unvollständig. SITE_DATA_DIR liegt im Git-Arbeitsbaum.")] });
    for (const args of [["deploy", COMMIT], ["rollback"], ["releases"]]) {
      expect(await run(args, { SITE_DATA_DIR: item.store, HOME: item.root })).toMatchObject({ code: SITE_EXIT.config, lines: [startingWith("Veröffentlichung: Konfiguration unvollständig. SITE_DIR fehlt")] });
    }
  });

  test("ein unerwarteter Fehler wird mit seinem Code gemeldet; Sperre und aktives Release bleiben sauber", async () => {
    const item = setup();
    const failing = (error: unknown) => Object.assign(async () => Promise.reject(error), { seen: [] });
    const coded = await run(["deploy", COMMIT], item.env, failing(Object.assign(new Error("/pfad/INTERN"), { code: "EIO" })));
    expect(coded.code).toBe(SITE_EXIT.failed);
    expect(coded.lines.at(-1)).toBe("Veröffentlichung: Unerwarteter Fehler (EIO). Den Stand mit releases und check prüfen.");
    expect(coded.text).not.toContain("INTERN");
    const plain = await run(["preview", join(item.root, "vorschau")], item.env, failing(new Error("ohne Code")));
    expect(plain.lines.at(-1)).toBe("Veröffentlichung: Unerwarteter Fehler (ohne Fehlercode). Den Stand mit releases und check prüfen.");
    expect(existsSync(join(item.site, LOCK_LINK))).toBe(false);
    expect(existsSync(join(item.site, "current"))).toBe(false);
  });
});

describe("init", () => {
  test("legt den Datenbestand mit published/ und private/ nur für das eigene Konto an und lässt Dateien unverändert", async () => {
    const item = setup();
    chmodSync(item.store, 0o755);
    const before = treeState(join(item.store, "published"));
    const result = await run(["init"], item.env);
    expect(result.code).toBe(SITE_EXIT.ok);
    expect(result.lines[0]).toBe("Veröffentlichung: Der Datenbestand aus SITE_DATA_DIR ist bereit und nur für das eigene Konto zugänglich. Bestehende Dateien bleiben unverändert.");
    expect(statSync(item.store).mode & 0o777).toBe(0o700);
    expect(treeState(join(item.store, "published"))).toEqual(before);
  });

  test("ohne SITE_DATA_DIR gilt der Standard im Home-Verzeichnis", async () => {
    const root = join(ROOT, `home-${(counter += 1)}`);
    mkdirSync(root);
    const result = await run(["init"], { HOME: root });
    expect(result.lines[0]).toStartWith("Veröffentlichung: Der Datenbestand (Standard ~/.local/share/its-me/site) ist bereit");
    for (const folder of ["", "published", "private"]) expect(statSync(join(root, ".local", "share", "its-me", "site", folder)).mode & 0o777).toBe(0o700);
  });
});

describe("check", () => {
  test("zeigt Datenstand und sichtbare Angaben ohne Werte aus der Datei und vergleicht mit dem freigegebenen Stand", async () => {
    const item = setup(LINES, { "portrait.png": "PNG", ...TIMELINE });
    const result = await run(["check"], item.env);
    expect(result.code).toBe(SITE_EXIT.ok);
    expect(result.lines[0]).toMatch(/^Veröffentlichung: Datenstand [0-9a-f]{16}: 4 Dateien im Ordner published\.$/);
    expect(result.lines).toContain("- Titel der Startseite: freigegebener Anzeigename „Kim Muster“.");
    expect(result.lines).toContain("- Bilder der Reise: 1 freigegebenes Bild.");
    expect(result.text).not.toContain("INTERN");
    const revision = /Datenstand ([0-9a-f]{16})/.exec(result.text)?.[1] ?? "";
    expect((await run(["check", "--expect", revision], item.env)).code).toBe(SITE_EXIT.ok);
    const mismatch = await run(["check", "--expect", "0123456789abcdef"], item.env);
    expect(mismatch.code).toBe(SITE_EXIT.mismatch);
    expect(mismatch.lines.at(-1)).toBe(`Veröffentlichung: Der Datenstand ${revision} ist nicht der freigegebene Stand 0123456789abcdef. Nichts wurde gebaut oder umgeschaltet. Das aktive Release und der Datenbestand bleiben unverändert.`);
  });

  test("ein fehlender Datenstand endet mit Exit-Code 3", async () => {
    const item = setup(null);
    expect(await run(["check"], item.env)).toEqual({
      code: SITE_EXIT.data,
      lines: [
        "Veröffentlichung: Datenstand fehlt, ist ungültig oder inkonsistent. Die Lebenslaufdatei cv.jsonl fehlt im Ordner published. Ohne sie bricht die Veröffentlichung ab, statt eine Seite mit Beispieldaten auszuliefern.",
        "Veröffentlichung: Nichts wurde gebaut oder umgeschaltet. Das aktive Release und der Datenbestand bleiben unverändert.",
      ],
      text: expect.any(String),
    });
  });
});

describe("publish-timeline", () => {
  function withTimeline(variants: ReturnType<typeof variant>[], files: Record<string, Uint8Array>): Case {
    const item = setup();
    const dir = join(item.store, "private", "zeitleiste");
    writeTimeline(dir, manifestOf(variants), files);
    item.env.TIMELINE_DIR = dir;
    return item;
  }

  test("übernimmt nur freigegebene Bilder von Stationen der Reise samt Freigaben; Entwürfe und Referenzfotos bleiben privat", async () => {
    const item = withTimeline(
      [variant("v-aaaaaaaaaaaa", "schule", "approved"), variant("v-bbbbbbbbbbbb", "studium", "approved", OTHER_IMAGE), variant("v-cccccccccccc", "heute", "draft", OTHER_IMAGE)],
      { "v-aaaaaaaaaaaa": IMAGE, "v-bbbbbbbbbbbb": OTHER_IMAGE, "v-cccccccccccc": OTHER_IMAGE },
    );
    const before = treeState(item.env.TIMELINE_DIR);
    const result = await run(["publish-timeline"], item.env);
    expect(result.code).toBe(SITE_EXIT.ok);
    expect(result.lines[0]).toBe("Veröffentlichung: 1 freigegebenes Bild der Reise samt Freigaben nach published/timeline übernommen. 1 freigegebenes Bild gehört zu keiner Station der Reise und bleibt draußen.");
    expect(result.text).not.toContain("INTERN");
    const published = join(item.store, "published", "timeline");
    expect(readdirSync(published).sort()).toEqual(["manifest.json", "variants"]);
    expect(readdirSync(join(published, "variants"))).toEqual(["v-aaaaaaaaaaaa.png"]);
    const manifest = JSON.parse(readFileSync(join(published, "manifest.json"), "utf8")) as { runs: unknown[]; variants: { id: string; status: string }[] };
    expect(manifest.variants.map(({ id, status }) => ({ id, status }))).toEqual([{ id: "v-aaaaaaaaaaaa", status: "approved" }]);
    expect(manifest.runs).toHaveLength(1);
    expect(statSync(join(published, "manifest.json")).mode & 0o777).toBe(0o600);
    expect(treeState(item.env.TIMELINE_DIR)).toEqual(before);
    expect((await run(["check"], item.env)).lines).toContain("- Bilder der Reise: 1 freigegebenes Bild.");
  });

  test("ersetzt den veröffentlichten Ordner als Ganzes und entfernt ihn, wenn nichts mehr freigegeben ist", async () => {
    const item = withTimeline(
      [variant("v-aaaaaaaaaaaa", "schule", "approved"), variant("v-bbbbbbbbbbbb", "heute", "approved", OTHER_IMAGE), variant("v-cccccccccccc", "studium", "approved"), variant("v-dddddddddddd", "verschwunden", "approved")],
      { "v-aaaaaaaaaaaa": IMAGE, "v-bbbbbbbbbbbb": OTHER_IMAGE, "v-cccccccccccc": IMAGE, "v-dddddddddddd": IMAGE },
    );
    expect((await run(["publish-timeline"], item.env)).lines[0]).toBe("Veröffentlichung: 2 freigegebene Bilder der Reise samt Freigaben nach published/timeline übernommen. 2 freigegebene Bilder gehören zu keiner Station der Reise und bleiben draußen.");
    writeTimeline(item.env.TIMELINE_DIR, manifestOf([variant("v-bbbbbbbbbbbb", "heute", "approved", OTHER_IMAGE)]), {});
    expect((await run(["publish-timeline"], item.env)).code).toBe(SITE_EXIT.ok);
    expect(readdirSync(join(item.store, "published", "timeline", "variants"))).toEqual(["v-bbbbbbbbbbbb.png"]);
    writeTimeline(item.env.TIMELINE_DIR, manifestOf([variant("v-bbbbbbbbbbbb", "heute", "discarded", OTHER_IMAGE)]), {});
    expect((await run(["publish-timeline"], item.env)).lines[0]).toBe("Veröffentlichung: Keine freigegebenen Bilder der Reise; der veröffentlichte Bereich enthält keine.");
    expect(readdirSync(join(item.store, "published"))).toEqual(["cv.jsonl"]);
  });

  test("ein Arbeitsordner im Repository oder im veröffentlichten Bereich wird abgelehnt", async () => {
    const item = setup();
    expect(await run(["publish-timeline"], { ...item.env, TIMELINE_DIR: join(WORKING_TREE, "tmp", "zeitleiste") })).toMatchObject({ code: SITE_EXIT.config, lines: [startingWith("Veröffentlichung: Konfiguration unvollständig. TIMELINE_DIR liegt im Git-Arbeitsbaum.")] });
    expect(await run(["publish-timeline"], { ...item.env, TIMELINE_DIR: join(item.store, "published", "timeline") })).toMatchObject({ code: SITE_EXIT.config, lines: [startingWith("Veröffentlichung: Konfiguration unvollständig. TIMELINE_DIR liegt im veröffentlichten Bereich.")] });
  });

  test("ohne gültige Lebenslaufdatei, mit ungültigem Manifest oder geändertem Bild wird nichts übernommen", async () => {
    const withoutCv = setup(null);
    expect(await run(["publish-timeline"], { ...withoutCv.env, TIMELINE_DIR: join(withoutCv.root, "zeitleiste") })).toMatchObject({ code: SITE_EXIT.data, lines: [startingWith("Veröffentlichung: Die Lebenslaufdatei cv.jsonl fehlt im Ordner published.")] });

    const invalidCv = setup([PROFILE, { type: "station", id: "kaputt" }]);
    const invalid = await run(["publish-timeline"], { ...invalidCv.env, TIMELINE_DIR: join(invalidCv.root, "zeitleiste") });
    expect(invalid.code).toBe(SITE_EXIT.data);
    expect(invalid.lines.slice(0, 2)).toEqual(["Veröffentlichung: Lebenslaufdaten ungültig. Die Datei aus CV_FILE wurde nicht übernommen, 4 Fehler:", "- Zeile 2, Feld „title“: fehlt."]);

    const broken = setup();
    mkdirSync(join(broken.root, "zeitleiste"));
    writeFileSync(join(broken.root, "zeitleiste", "manifest.json"), "{");
    expect(await run(["publish-timeline"], { ...broken.env, TIMELINE_DIR: join(broken.root, "zeitleiste") })).toMatchObject({ code: SITE_EXIT.data, lines: ["Veröffentlichung: Bilder der Reise: Das Manifest ist kein gültiges JSON. Nichts wurde übernommen."] });

    const changed = withTimeline([variant("v-aaaaaaaaaaaa", "schule", "approved")], { "v-aaaaaaaaaaaa": OTHER_IMAGE });
    expect(await run(["publish-timeline"], changed.env)).toMatchObject({ code: SITE_EXIT.data, lines: ["Veröffentlichung: Bilder der Reise: Das freigegebene Bild v-aaaaaaaaaaaa weicht von der Prüfsumme im Manifest ab. Nichts wurde übernommen."] });
    expect(existsSync(join(changed.store, "published", "timeline"))).toBe(false);
  });
});

describe("preview", () => {
  test("schreibt genau den Build eines Releases mit der Datenkopie in einen neuen privaten Ordner", async () => {
    const item = setup(LINES, { "portrait.png": "PNG", ...TIMELINE });
    const builder = fakeBuilder();
    const target = join(item.root, "vorschau");
    const result = await run(["preview", target], item.env, builder);
    expect(result.code).toBe(SITE_EXIT.ok);
    expect(readdirSync(target).sort()).toEqual(["index-abc123.css", "index-abc123.js", "index.html"]);
    expect(builder.seen).toEqual([{ out: target, cv: jsonl(LINES), images: ["v-aaaaaaaaaaaa.png"], assets: ["cv.jsonl", "portrait.png", "timeline"] }]);
    const revision = /Datenstand ([0-9a-f]{16})/.exec(result.text)?.[1];
    expect(result.lines.at(-1)).toBe(`Veröffentlichung: Ansehen mit: bun scripts/serve-dist.mjs <ordner> 4182, dann http://127.0.0.1:4182/ öffnen. Genau diesen Stand veröffentlichen mit: deploy <commit> --expect ${revision}`);
    expect(existsSync(join(item.site, "current"))).toBe(false);
  });

  test("ein Ziel im Repository, im Datenbestand, über dem Datenbestand oder im Hosting-Verzeichnis wird abgelehnt", async () => {
    const item = setup();
    for (const [target, problem] of [
      [join(WORKING_TREE, "tmp", "vorschau"), "liegt im Git-Arbeitsbaum"],
      [join(item.store, "private", "vorschau"), "liegt im Datenbestand oder enthält ihn"],
      [item.root, "liegt im Datenbestand oder enthält ihn"],
      [join(item.site, "vorschau"), "liegt im Hosting-Verzeichnis"],
    ]) {
      expect(await run(["preview", target], item.env)).toEqual({
        code: SITE_EXIT.config,
        lines: [`Veröffentlichung: Der Zielordner ${problem}. Er gehört an einen eigenen Ort außerhalb von Repository, Datenbestand und Web-Root.`],
        text: expect.any(String),
      });
    }
    const withoutSite = await run(["preview", join(item.site, "vorschau")], { SITE_DATA_DIR: item.store, HOME: item.root });
    expect(withoutSite.code).toBe(SITE_EXIT.ok);
  });

  test("ein vorhandenes Ziel, ein fehlgeschlagener Build oder ein unzulässiger Build hinterlassen keine Vorschau", async () => {
    const item = setup();
    const existing = join(item.root, "vorhanden");
    mkdirSync(existing);
    expect((await run(["preview", existing], item.env)).lines.at(-1)).toBe("Veröffentlichung: Der Zielordner der Vorschau existiert bereits. Eine Vorschau überschreibt nichts.");
    const failed = await run(["preview", join(item.root, "a")], item.env, fakeBuilder(undefined, { ok: false, message: "Der Build ist fehlgeschlagen (Exit-Code 1)." }));
    expect(failed).toMatchObject({ code: SITE_EXIT.failed });
    expect(failed.lines.at(-1)).toBe("Veröffentlichung: Der Build ist fehlgeschlagen (Exit-Code 1).");
    expect(existsSync(join(item.root, "a"))).toBe(false);
    const foreign = await run(["preview", join(item.root, "b")], item.env, fakeBuilder({ "index.html": "x", "cv.jsonl": "INTERN" }));
    expect(foreign.lines.at(-1)).toBe("Veröffentlichung: Der Build enthält 1 nicht zulässige Datei (.jsonl) und wird nicht veröffentlicht.");
    expect(existsSync(join(item.root, "b"))).toBe(false);
    const invalid = setup(null);
    expect((await run(["preview", join(invalid.root, "c")], invalid.env)).code).toBe(SITE_EXIT.data);
    expect(existsSync(join(invalid.root, "c"))).toBe(false);
  });
});

describe("deploy", () => {
  test("zwei Deployments, eine Datenänderung bei gleichem Commit und eine Wiederholung; der Datenbestand bleibt unverändert", async () => {
    const item = setup(LINES, { "portrait.webp": "WEBP", ...TIMELINE });
    const builder = fakeBuilder();
    const before = treeState(item.store);

    const first = await run(["deploy", COMMIT], item.env, builder);
    expect(first.code).toBe(SITE_EXIT.ok);
    const firstId = idOf(first.text);
    expect(firstId).toStartWith(`${COMMIT}-`);
    expect(first.lines.at(-1)).toBe(`Veröffentlichung: Release ${firstId} ist aktiv (Code cccccccccccc, Daten ${firstId.slice(41)}). Vorher war kein Release aktiv.`);
    expect(current(item)).toBe(`releases/${firstId}`);
    expect(existsSync(join(item.site, "previous"))).toBe(false);
    const release = join(item.site, "releases", firstId);
    expect(readFileSync(join(release, COMMIT_FILE), "utf8")).toBe(`${COMMIT}\n`);
    expect(readFileSync(join(release, RELEASE_FILE), "utf8")).toBe(`${firstId}\n`);
    expect(statSync(join(item.site, "releases")).mode & 0o777).toBe(0o755);
    expect(statSync(release).mode & 0o777).toBe(0o755);
    expect(statSync(join(release, "index.html")).mode & 0o777).toBe(0o644);
    expect(builder.seen[0]).toMatchObject({ images: ["v-aaaaaaaaaaaa.png"], assets: ["cv.jsonl", "portrait.webp", "timeline"] });

    const again = await run(["deploy", COMMIT], item.env, builder);
    expect(again.lines).toContain(`Veröffentlichung: Release ${firstId} gibt es bereits mit demselben Code und Datenstand; es wird ohne neuen Build übernommen.`);
    expect(again.lines.at(-1)).toEndWith("Es war bereits aktiv.");
    expect(builder.seen).toHaveLength(1);

    const second = await run(["deploy", OTHER], item.env, builder);
    const secondId = idOf(second.text);
    expect(secondId).toBe(`${OTHER}-${firstId.slice(41)}`);
    expect(second.lines.at(-1)).toEndWith(`Vorher aktiv: ${firstId}; zurück mit: rollback.`);
    expect(previous(item)).toBe(`releases/${firstId}`);
    expect(treeState(item.store)).toEqual(before);

    writeFileSync(join(item.store, "published", "cv.jsonl"), jsonl([{ ...PROFILE, title: "Geänderter Titel INTERN" }, SCHOOL, JOB]));
    const changed = await run(["deploy", OTHER], item.env, builder);
    const changedId = idOf(changed.text);
    expect(changedId).toStartWith(`${OTHER}-`);
    expect(changedId).not.toBe(secondId);
    expect(current(item)).toBe(`releases/${changedId}`);
    expect(previous(item)).toBe(`releases/${secondId}`);
    expect(releases(item)).toEqual([firstId, secondId, changedId].sort());
    expect(builder.seen.at(-1)?.cv).toContain("Geänderter Titel");
    for (const result of [first, again, second, changed]) expect(result.text).not.toContain("INTERN");
  });

  test("ein fehlgeschlagener oder unzulässiger Build lässt die bisherige Website und den Datenbestand unverändert", async () => {
    const item = setup();
    const ok = await run(["deploy", COMMIT], item.env);
    const active = current(item);
    const before = treeState(item.store);
    const failed = await run(["deploy", OTHER], item.env, fakeBuilder(undefined, { ok: false, message: "Der Build ist fehlgeschlagen (Exit-Code 1)." }));
    expect(failed.code).toBe(SITE_EXIT.failed);
    expect(failed.lines.at(-1)).toBe(`Veröffentlichung: Release ${OTHER}-${idOf(ok.text).slice(41)} wurde nicht angelegt. Release ${idOf(ok.text)} bleibt aktiv; der Datenbestand bleibt unverändert.`);
    const foreign = await run(["deploy", OTHER], item.env, fakeBuilder({ "index.html": "x", "manifest.json": "{}" }));
    expect(foreign.lines).toContain("Veröffentlichung: Der Build enthält 1 nicht zulässige Datei (.json) und wird nicht veröffentlicht.");
    expect(current(item)).toBe(active);
    expect(releases(item)).toEqual([idOf(ok.text)]);
    expect(treeState(item.store)).toEqual(before);
  });

  test("ohne aktives Release sagt ein Fehlschlag, dass weiter keine Seite ausgeliefert wird", async () => {
    const item = setup();
    const failed = await run(["deploy", COMMIT], item.env, fakeBuilder(undefined, { ok: false, message: "Der Build ist fehlgeschlagen (Exit-Code 1)." }));
    expect(failed.lines.at(-1)).toEndWith("wurde nicht angelegt. Es bleibt bei keiner ausgelieferten Seite; der Datenbestand bleibt unverändert.");
    expect(existsSync(join(item.site, "current"))).toBe(false);
  });

  test("fehlende, ungültige oder nicht freigegebene Daten brechen vor dem Build ab", async () => {
    const item = setup();
    await run(["deploy", COMMIT], item.env);
    const active = current(item);
    writeFileSync(join(item.store, "published", "lebenslauf-INTERN.pdf"), "%PDF");
    const builder = fakeBuilder();
    expect((await run(["deploy", OTHER], item.env, builder)).code).toBe(SITE_EXIT.data);
    rmSync(join(item.store, "published", "lebenslauf-INTERN.pdf"));
    expect((await run(["deploy", OTHER, "--expect", "0123456789abcdef"], item.env, builder)).code).toBe(SITE_EXIT.mismatch);
    expect(builder.seen).toHaveLength(0);
    expect(current(item)).toBe(active);
    const revision = active.slice(-16);
    expect((await run(["deploy", OTHER, "--expect", revision], item.env, builder)).code).toBe(SITE_EXIT.ok);
  });

  test("ein unvollständiges Release, ein current ohne Link und eine fremde Sperre verhindern das Umschalten", async () => {
    const item = setup();
    const ok = await run(["deploy", COMMIT], item.env);
    const id = idOf(ok.text);
    rmSync(join(item.site, "releases", id, RELEASE_FILE));
    const incomplete = await run(["deploy", COMMIT], item.env);
    expect(incomplete.code).toBe(SITE_EXIT.failed);
    expect(incomplete.lines.at(-1)).toStartWith(`Veröffentlichung: Release ${id} existiert, ist aber unvollständig. Es wird nicht überschrieben`);

    symlinkSync(String(process.pid), join(item.site, LOCK_LINK));
    expect((await run(["deploy", OTHER], item.env)).lines).toEqual(["Veröffentlichung: Ein anderer Lauf des Release-Werkzeugs ändert gerade das Hosting-Verzeichnis. Nichts wurde umgeschaltet."]);
    rmSync(join(item.site, LOCK_LINK));

    rmSync(join(item.site, "current"));
    mkdirSync(join(item.site, "current"));
    expect((await run(["deploy", OTHER], item.env)).lines).toEqual(["Veröffentlichung: current im Hosting-Verzeichnis ist keine symbolische Verknüpfung. Nichts wurde umgeschaltet."]);
    expect(lstatSync(join(item.site, "current")).isDirectory()).toBe(true);
  });
});

describe("rollback und releases", () => {
  async function deployed(): Promise<{ item: Case; first: string; second: string }> {
    const item = setup();
    const first = idOf((await run(["deploy", COMMIT], item.env)).text);
    const second = idOf((await run(["deploy", OTHER], item.env)).text);
    return { item, first, second };
  }

  test("schaltet ohne Build auf das vorherige Release und wieder zurück", async () => {
    const { item, first, second } = await deployed();
    const builder = fakeBuilder();
    const back = await run(["rollback"], item.env, builder);
    expect(back).toMatchObject({ code: SITE_EXIT.ok, lines: [`Veröffentlichung: Release ${first} ist wieder aktiv (Code cccccccccccc, Daten ${first.slice(41)}). Vorher aktiv: ${second}.`] });
    expect(current(item)).toBe(`releases/${first}`);
    expect(previous(item)).toBe(`releases/${second}`);
    expect((await run(["rollback"], item.env, builder)).code).toBe(SITE_EXIT.ok);
    expect(current(item)).toBe(`releases/${second}`);
    expect(builder.seen).toHaveLength(0);
    expect((await run(["rollback", second], item.env)).lines).toEqual([`Veröffentlichung: Release ${second} ist bereits aktiv. Nichts wurde umgeschaltet.`]);
  });

  test("schaltet auf ein genanntes älteres Release, das nur den Commit trägt", async () => {
    const { item, second } = await deployed();
    mkdirSync(join(item.site, "releases", LEGACY));
    writeFileSync(join(item.site, "releases", LEGACY, "index.html"), "<!doctype html>");
    writeFileSync(join(item.site, "releases", LEGACY, COMMIT_FILE), `${LEGACY}\n`);
    const result = await run(["rollback", LEGACY], item.env);
    expect(result.lines).toEqual([`Veröffentlichung: Release ${LEGACY} ist wieder aktiv (Code eeeeeeeeeeee, ohne gebundenen Datenstand (älteres Release)). Vorher aktiv: ${second}.`]);
    const list = await run(["releases"], item.env);
    expect(list.lines).toContain(`- ${LEGACY}: Code eeeeeeeeeeee, ohne gebundenen Datenstand (älteres Release) (aktiv)`);
    expect(list.lines).toContain(`- ${second}: Code dddddddddddd, Daten ${second.slice(41)} (vorheriges)`);
  });

  test("ohne vorheriges Release, mit unbekanntem Ziel oder beschädigten Links wird nicht umgeschaltet", async () => {
    const item = setup();
    expect((await run(["rollback"], item.env)).lines).toEqual(["Veröffentlichung: Es gibt kein vorheriges Release. Ein Ziel mit rollback <release> nennen."]);
    expect((await run(["rollback", LEGACY], item.env)).lines).toEqual([`Veröffentlichung: Release ${LEGACY} gibt es nicht oder es ist unvollständig. Nichts wurde umgeschaltet.`]);
    const first = idOf((await run(["deploy", COMMIT], item.env)).text);
    rmSync(join(item.site, "current"));
    const fresh = await run(["rollback", first], item.env);
    expect(fresh.lines).toEqual([`Veröffentlichung: Release ${first} ist wieder aktiv (Code cccccccccccc, Daten ${first.slice(41)}).`]);
    symlinkSync("/srv/anderswo", join(item.site, "previous"));
    expect((await run(["rollback"], item.env)).lines).toEqual(["Veröffentlichung: previous im Hosting-Verzeichnis zeigt auf kein Release. Nichts wurde umgeschaltet."]);
    rmSync(join(item.site, "current"));
    mkdirSync(join(item.site, "current"));
    expect(await run(["rollback", first], item.env)).toMatchObject({ code: SITE_EXIT.failed, lines: ["Veröffentlichung: current im Hosting-Verzeichnis ist keine symbolische Verknüpfung. Nichts wurde umgeschaltet."] });
  });

  test("releases zeigt aktive, vorherige und unvollständige Releases und meldet beschädigte Links", async () => {
    const empty = setup();
    expect((await run(["releases"], empty.env)).lines).toEqual(["Veröffentlichung: Noch keine Releases."]);
    const { item, first, second } = await deployed();
    mkdirSync(join(item.site, "releases", LEGACY));
    const list = await run(["releases"], item.env);
    expect(list.code).toBe(SITE_EXIT.ok);
    expect(list.lines[0]).toBe("Veröffentlichung: 3 Releases.");
    expect(list.lines).toContain(`- ${second}: Code dddddddddddd, Daten ${second.slice(41)} (aktiv)`);
    expect(list.lines).toContain(`- ${first}: Code cccccccccccc, Daten ${first.slice(41)} (vorheriges)`);
    expect(list.lines).toContain(`- ${LEGACY}: Code eeeeeeeeeeee, ohne gebundenen Datenstand (älteres Release) (unvollständig)`);
    rmSync(join(item.site, "previous"));
    symlinkSync("releases/fremd", join(item.site, "previous"));
    const broken = await run(["releases"], item.env);
    expect(broken.code).toBe(SITE_EXIT.failed);
    expect(broken.lines.at(-1)).toBe("Veröffentlichung: previous im Hosting-Verzeichnis zeigt auf kein Release. Nichts wurde umgeschaltet.");
    rmSync(join(item.site, "current"));
    mkdirSync(join(item.site, "current"));
    expect((await run(["releases"], item.env)).lines).toContain("Veröffentlichung: current im Hosting-Verzeichnis ist keine symbolische Verknüpfung. Nichts wurde umgeschaltet.");
    const single = setup();
    await run(["deploy", COMMIT], single.env);
    expect((await run(["releases"], single.env)).lines[0]).toBe("Veröffentlichung: 1 Release.");
  });
});

describe("backup und restore", () => {
  test("sichert den ganzen Datenbestand und stellt ihn in einem getrennten Ordner mit gleichen Prüfsummen wieder her", async () => {
    const item = setup(LINES, TIMELINE);
    const backup = join(item.root, "sicherung");
    const saved = await run(["backup", backup], item.env);
    expect(saved.code).toBe(SITE_EXIT.ok);
    expect(saved.lines[0]).toMatch(/^Veröffentlichung: Sicherung mit 5 Dateien \(\d+ Bytes\) geschrieben, davon 3 im Ordner published und 2 private\.$/);
    const revision = /Datenstand ([0-9a-f]{16})/.exec(saved.text)?.[1] ?? "";
    expect(saved.text).not.toContain("INTERN");
    const target = join(item.root, "wiederhergestellt");
    const restored = await run(["restore", backup, target], item.env);
    expect(restored.code).toBe(SITE_EXIT.ok);
    expect(restored.lines[1]).toBe(`Veröffentlichung: Datenstand der Wiederherstellung ${revision}, laut Sicherung ${revision}. Der bisherige Datenbestand blieb unberührt.`);
    expect(treeState(target).filter((entry) => !entry.includes("/ ")).map((entry) => entry.replace(/ \d{3} /, " "))).toEqual(treeState(item.store).filter((entry) => !entry.includes("/ ")).map((entry) => entry.replace(/ \d{3} /, " ")));
    expect((await run(["check"], { ...item.env, SITE_DATA_DIR: target })).text).toContain(`Datenstand ${revision}`);
  });

  test("ein ungültiger veröffentlichter Bereich wird ohne Datenstand gesichert und wiederhergestellt", async () => {
    const item = setup(LINES, { "notiz.txt": "x" });
    const backup = join(item.root, "sicherung");
    expect((await run(["backup", backup], item.env)).lines[1]).toStartWith("Veröffentlichung: Der veröffentlichte Bereich hat keinen gültigen Datenstand.");
    expect((await run(["restore", backup, join(item.root, "neu")], item.env)).lines[1]).toStartWith("Veröffentlichung: Datenstand der Wiederherstellung ohne gültigen Datenstand, laut Sicherung ohne gültigen Datenstand.");
  });

  test("vorhandene Ziele, Ziele im Datenbestand oder in der Sicherung und beschädigte Sicherungen werden abgelehnt", async () => {
    const item = setup();
    const backup = join(item.root, "sicherung");
    await run(["backup", backup], item.env);
    expect((await run(["backup", backup], item.env)).code).toBe(SITE_EXIT.failed);
    expect((await run(["backup", join(item.store, "private", "sicherung")], item.env)).code).toBe(SITE_EXIT.config);
    expect((await run(["restore", backup, item.store], item.env)).code).toBe(SITE_EXIT.config);
    expect((await run(["restore", backup, join(backup, "innen")], item.env)).lines).toEqual(["Veröffentlichung: Der Zielordner liegt in der Sicherung. Er gehört an einen eigenen Ort."]);
    rmSync(join(backup, "backup.json"));
    expect(await run(["restore", backup, join(item.root, "neu")], item.env)).toMatchObject({ code: SITE_EXIT.failed, lines: ["Veröffentlichung: Die Sicherung hat kein gültiges backup.json. Nichts wurde wiederhergestellt."] });
  });
});

describe("Startpunkt server/site.ts", () => {
  test("liest Befehl und Serverkonfiguration aus dem Prozess und setzt den Exit-Code", async () => {
    const item = setup();
    const originalArgv = process.argv;
    const originalEnv = { ...process.env };
    const log = spyOn(console, "log").mockImplementation(() => {});
    try {
      process.argv = [process.execPath, "server/site.ts", "check"];
      Object.assign(process.env, item.env);
      await import("./site");
      expect(process.exitCode).toBe(SITE_EXIT.ok);
      expect(String(log.mock.calls[0]?.[0])).toStartWith("Veröffentlichung: Datenstand ");
    } finally {
      log.mockRestore();
      process.argv = originalArgv;
      for (const key of Object.keys(item.env)) {
        if (originalEnv[key] === undefined) delete process.env[key];
        else process.env[key] = originalEnv[key];
      }
      process.exitCode = 0;
    }
  });
});
