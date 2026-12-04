import { afterAll, describe, expect, spyOn, test } from "bun:test";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { encodePng } from "./png";
import { WORKING_TREE } from "./ragConfig";
import { MAX_REFERENCE_SIZE, MAX_REFERENCES, readReferences, REFERENCES_DIR, runTimeline, TIMELINE_EXIT, USAGE, VARIANTS_DIR } from "./timelineCommands";
import { MANIFEST_FILE, type Manifest } from "./timelineManifest";
import { renderPlaceholder } from "./timelinePlaceholder";

// The image tool end to end with fictional CV files, fictional reference photos and a simulated image service on
// 127.0.0.1, in temporary folders outside the working tree. "GEHEIM" (secret) marks what must never appear in the
// output: the file names of the reference photos, titles and texts of the stations and the key of the service.
const ROOT = mkdtempSync(join(tmpdir(), "its-me-timeline-"));
const servers: { stop(force?: boolean): void }[] = [];
afterAll(() => {
  servers.forEach((server) => server.stop(true));
  rmSync(ROOT, { recursive: true, force: true });
});

const PROFILE = { type: "profile", id: "profil", name: "Kim Muster GEHEIM-NAME", displayName: "Kim Muster", publish: { displayName: true }, title: "GEHEIM-TITEL", summary: "GEHEIM-TEXT" };
const SCHOOL = { type: "station", id: "schule", kind: "school", title: "Abitur GEHEIM", organization: "Musterschule GEHEIM", from: "2004-08", to: "2013-06", description: "GEHEIM", publish: { profile: true } };
const STUDY = { type: "station", id: "studium", kind: "study", title: "B. Sc. GEHEIM", organization: "Hochschule GEHEIM", from: "2013-10", to: "2018-03", description: "GEHEIM" };
const JOB = { type: "station", id: "heute", kind: "job", title: "Projektleitung GEHEIM", organization: "Musterwerk GEHEIM", from: "2018-04", description: "GEHEIM", publish: { profile: true } };
const NO_KIND = { type: "station", id: "ohne-art", title: "GEHEIM", organization: "GEHEIM", from: "2000-01", description: "GEHEIM" };
const LINES = [PROFILE, SCHOOL, STUDY, JOB, NO_KIND];
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...new TextEncoder().encode("GEHEIM-FOTO")]);
const WEBP = new TextEncoder().encode("RIFF\u0000\u0000\u0000\u0000WEBPVP8 GEHEIM");
const PHOTO = "privat-foto-GEHEIM.jpg";
const SECRET = /GEHEIM|privat-foto/;

let counter = 0;

interface Case {
  root: string;
  dir: string;
  env: Record<string, string>;
}

/** A case with its own CV file and timeline folder; `photos` go into `references/` unless `null`. */
function setup(lines: object[] = LINES, photos: [string, Uint8Array][] | null = [[PHOTO, JPEG]], extra: Record<string, string> = {}): Case {
  const root = join(ROOT, `fall-${(counter += 1)}`);
  const dir = join(root, "zeitleiste");
  mkdirSync(root, { recursive: true });
  writeFileSync(join(root, "cv.jsonl"), lines.map((line) => JSON.stringify(line)).join("\n") + "\n");
  if (photos !== null) {
    mkdirSync(join(dir, REFERENCES_DIR), { recursive: true });
    mkdirSync(join(dir, VARIANTS_DIR), { recursive: true });
    for (const [name, bytes] of photos) writeFileSync(join(dir, REFERENCES_DIR, name), bytes);
  }
  return { root, dir, env: { CV_FILE: join(root, "cv.jsonl"), TIMELINE_DIR: dir, HOME: root, ...extra } };
}

async function run(args: string[], env: Record<string, string>) {
  const lines: string[] = [];
  const code = await runTimeline(args, env, { log: (line) => lines.push(line), error: (line) => lines.push(line) });
  return { code, lines, text: lines.join("\n") };
}

function runId(text: string): string {
  const id = /Lauf ([0-9a-f]{16}):/.exec(text)?.[1];
  if (id === undefined) throw new Error(`Keine Lauf-ID in: ${text}`);
  return id;
}

function manifest(dir: string): Manifest {
  return JSON.parse(readFileSync(join(dir, MANIFEST_FILE), "utf8")) as Manifest;
}

/** Plans and runs with the placeholder; returns the IDs of the variants per station. */
async function generated(item: Case, options: string[] = ["--variants", "1"]): Promise<Record<string, string[]>> {
  const id = runId((await run(["plan", ...options], item.env)).text);
  expect((await run(["generate", id, ...options], item.env)).code).toBe(TIMELINE_EXIT.ok);
  const variants: Record<string, string[]> = {};
  for (const variant of manifest(item.dir).variants) variants[variant.station] = [...(variants[variant.station] ?? []), variant.id];
  return variants;
}

/** A simulated image service: answers with the given PNGs in turn (`null` answers with HTTP 500) and records requests. */
function service(answers: (Uint8Array | null)[]): { env: Record<string, string>; requests: { fields: Record<string, string>; images: string[]; authorization: string | null }[] } {
  const requests: { fields: Record<string, string>; images: string[]; authorization: string | null }[] = [];
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(request) {
      const form = await request.formData();
      const images = await Promise.all(form.getAll("image[]").map((entry) => (entry as File).text()));
      requests.push({ fields: Object.fromEntries([...form.entries()].filter(([key]) => key !== "image[]").map(([key, value]) => [key, String(value)])), images, authorization: request.headers.get("authorization") });
      const answer = answers[(requests.length - 1) % answers.length];
      return answer === null ? new Response("GEHEIM", { status: 500 }) : Response.json({ data: [{ b64_json: Buffer.from(answer).toString("base64") }] });
    },
  });
  servers.push(server);
  return { env: { IMAGE_PROVIDER: "external", IMAGE_API_URL: `http://127.0.0.1:${server.port}`, IMAGE_MODEL: "bildmodell-1", IMAGE_API_KEY: "GEHEIM-SCHLUESSEL" }, requests };
}

describe("Aufruf", () => {
  test("unbekannte Befehle und ungültige Argumente zeigen die Hilfe mit Exit-Code 2", async () => {
    const { env } = setup();
    for (const args of [[], ["hilfe"], ["init", "x"], ["list", "x"], ["plan", "x"], ["plan", "--unbekannt"], ["plan", "--variants", "5"], ["plan", "--station"], ["generate"], ["generate", "kein-lauf"], ["approve", "v-GEHEIM"], ["discard"], ["discard", "--station", ""], ["discard", "x", "y"]]) {
      const result = await run(args, env);
      expect({ args, code: result.code, lines: result.lines }).toEqual({ args, code: TIMELINE_EXIT.config, lines: USAGE });
    }
  });
});

describe("Ordner anlegen", () => {
  test("init legt den Ordner mit references und variants nur für den Eigentümer an und lässt Vorhandenes unverändert", async () => {
    const item = setup(LINES, null);
    const first = await run(["init"], item.env);
    expect(first.code).toBe(TIMELINE_EXIT.ok);
    expect(first.lines[0]).toBe("Zeitleiste: Der Zeitleisten-Ordner aus TIMELINE_DIR ist bereit. Referenzfotos (JPEG, PNG oder WebP, höchstens 4) gehören in den Unterordner references.");
    for (const folder of [item.dir, join(item.dir, REFERENCES_DIR), join(item.dir, VARIANTS_DIR)]) expect(statSync(folder).mode & 0o777).toBe(0o700);
    writeFileSync(join(item.dir, REFERENCES_DIR, PHOTO), JPEG);
    expect((await run(["init"], item.env)).code).toBe(TIMELINE_EXIT.ok);
    expect(readdirSync(join(item.dir, REFERENCES_DIR))).toEqual([PHOTO]);
    // Without TIMELINE_DIR the default below the home directory applies.
    const standard = await run(["init"], { HOME: item.root });
    expect(standard.lines[0]).toStartWith("Zeitleiste: Der Zeitleisten-Ordner (Standard ~/.local/share/its-me/timeline) ist bereit.");
    expect(existsSync(join(item.root, ".local", "share", "its-me", "timeline", REFERENCES_DIR))).toBe(true);
  });

  test("ein Ordner im Arbeitsbaum oder an der Stelle einer Datei wird abgelehnt", async () => {
    const inside = await run(["init"], { TIMELINE_DIR: join(WORKING_TREE, "tmp", "zeitleiste") });
    expect(inside.code).toBe(TIMELINE_EXIT.config);
    expect(inside.lines[0]).toStartWith("Zeitleiste: Konfiguration unvollständig. TIMELINE_DIR liegt im Git-Arbeitsbaum.");
    const item = setup(LINES, null);
    writeFileSync(join(item.root, "datei"), "x");
    const blocked = await run(["init"], { ...item.env, TIMELINE_DIR: join(item.root, "datei", "zeitleiste") });
    expect(blocked).toMatchObject({ code: TIMELINE_EXIT.config, lines: ["Zeitleiste: Der Zeitleisten-Ordner aus TIMELINE_DIR konnte nicht angelegt werden (ENOTDIR)."] });
  });
});

describe("Planen", () => {
  test("zeigt Dienst, Referenzfotos, Stationen mit Pose und die Lauf-ID, ohne etwas zu erzeugen oder zu übertragen", async () => {
    const png = encodePng({ width: 2, height: 2, data: new Uint8Array(16) });
    const item = setup(LINES, [[PHOTO, JPEG], ["zweites.webp", WEBP], ["drittes.png", png], [".versteckt", JPEG]]);
    const result = await run(["plan"], item.env);
    expect(result.code).toBe(TIMELINE_EXIT.ok);
    const id = runId(result.text);
    expect(result.lines).toEqual([
      "Zeitleiste: Planung ohne Erzeugung und ohne Übertragung.",
      "Bilddienst: lokaler Platzhalter „platzhalter-silhouette-1“ (1800x1200), keine Übertragung, die Referenzfotos verlassen den Rechner nicht.",
      expect.stringMatching(/^Referenzfotos: 3 \(r-[0-9a-f]{8}, r-[0-9a-f]{8}, r-[0-9a-f]{8}\)\.$/),
      "Stationen: 3, je 2 Varianten, zusammen 6 Bilder.",
      "- Station schule: Schule 2004–2013, Pose Rucksack",
      "- Station studium: Studium 2013–2018, Pose Buch",
      "- Station heute: Beruf 2018–heute, Pose offene Hände",
      `Lauf ${id}: nichts wurde erzeugt oder übertragen. Ausführen erst nach ausdrücklicher Zustimmung mit: generate ${id}`,
    ]);
    expect(result.text).not.toMatch(SECRET);
    expect(existsSync(join(item.dir, MANIFEST_FILE))).toBe(false);
    expect(readdirSync(join(item.dir, VARIANTS_DIR))).toEqual([]);
    // The same input gives the same ID; options are part of the plan and of the command to run it.
    expect(runId((await run(["plan"], item.env)).text)).toBe(id);
    const chosen = await run(["plan", "--station", "heute", "--variants", "3"], item.env);
    expect(chosen.lines).toContain("Stationen: 1, je 3 Varianten, zusammen 3 Bilder.");
    expect(chosen.lines.at(-1)).toEndWith(`generate ${runId(chosen.text)} --station heute --variants 3`);
    expect(runId(chosen.text)).not.toBe(id);
  });

  test("ein externer Dienst wird mit Adresse und Modell genannt, mit dem Hinweis auf die Übertragung, ohne Schlüssel", async () => {
    const { env } = service([]);
    const item = setup();
    const result = await run(["plan", "--variants", "1"], { ...item.env, ...env });
    expect(result.lines[1]).toBe(`Bilddienst: extern unter ${env.IMAGE_API_URL}, Modell „bildmodell-1“ (1800x1200). Der Lauf überträgt die Referenzfotos und die Prompts an diesen Dienst.`);
    expect(result.lines.at(-1)).toStartWith(`Lauf ${runId(result.text)}: nichts wurde erzeugt oder übertragen. Ausführen erst nach ausdrücklicher Zustimmung zur Übertragung mit: generate`);
    expect(result.text).not.toMatch(SECRET);
  });

  test("fehlende, zu viele und unbekannte Referenzfotos werden ohne Dateinamen gemeldet", async () => {
    const cases: [[string, Uint8Array][] | null, string][] = [
      [null, "Zeitleiste: Der Ordner references ist nicht lesbar (ENOENT). Zuerst init ausführen. Nichts wurde erzeugt oder übertragen."],
      [[[".nur-versteckt", JPEG]], "Zeitleiste: Im Ordner references liegt kein Referenzfoto. Die Person legt dort ein oder mehrere Fotos ab (JPEG, PNG oder WebP). Nichts wurde erzeugt oder übertragen."],
      [Array.from({ length: MAX_REFERENCES + 1 }, (_, index): [string, Uint8Array] => [`foto-${index}.jpg`, JPEG]), "Zeitleiste: Im Ordner references liegen 5 Dateien; ein Lauf nimmt höchstens 4 Referenzfotos. Nichts wurde erzeugt oder übertragen."],
    ];
    for (const [photos, message] of cases) expect(await run(["plan"], setup(LINES, photos).env)).toMatchObject({ code: TIMELINE_EXIT.data, lines: [message] });

    const text = setup(LINES, [["privat-GEHEIM.txt", new TextEncoder().encode("GEHEIM")]]);
    const unknown = await run(["plan"], text.env);
    expect(unknown.code).toBe(TIMELINE_EXIT.data);
    expect(unknown.lines[0]).toMatch(/^Zeitleiste: Die Datei r-[0-9a-f]{8} im Ordner references ist kein JPEG-, PNG- oder WebP-Bild\. Nichts wurde erzeugt oder übertragen\.$/);
    expect(unknown.text).not.toMatch(SECRET);
  });

  test("ein Referenzfoto über der Größengrenze wird ohne Dateinamen gemeldet, eines genau an der Grenze gelesen", async () => {
    // A run takes reference photos of up to 20 MiB. A file above that cannot be written where the file size or the disk
    // quota of the test environment is limited (EFBIG), so the rule is checked with a limit of the size of the photo.
    expect(MAX_REFERENCE_SIZE).toEqual({ bytes: 20 * 1024 * 1024, label: "20 MiB" });
    const item = setup();
    const exact = await readReferences(item.dir, { bytes: JPEG.length, label: `${JPEG.length} Byte` });
    expect(exact).toMatchObject({ ok: true, references: [{ file: PHOTO, type: "image/jpeg" }] });
    const above = await readReferences(item.dir, { bytes: JPEG.length - 1, label: `${JPEG.length - 1} Byte` });
    expect(above).toEqual({ ok: false, message: `Ein Referenzfoto im Ordner references ist größer als ${JPEG.length - 1} Byte.` });
    expect(JSON.stringify(above)).not.toMatch(SECRET);
    expect((await readReferences(item.dir)).ok).toBe(true);
  });

  test("unbekannte Stationen, Daten ohne Art, ein ungültiger Dienst und ungültige Daten werden gemeldet", async () => {
    const item = setup();
    expect(await run(["plan", "--station", "ohne-art", "--station", "fehlt"], item.env)).toMatchObject({ code: TIMELINE_EXIT.config, lines: ["Zeitleiste: Diese Station gibt es nicht oder sie hat keine Art (kind): ohne-art, fehlt."] });
    expect(await run(["plan"], setup([PROFILE, NO_KIND]).env)).toMatchObject({ code: TIMELINE_EXIT.config, lines: ["Zeitleiste: Die Lebenslaufdaten enthalten keine Station mit Art (kind). Ohne Art gibt es kein Bild."] });
    expect(await run(["plan"], { ...item.env, IMAGE_PROVIDER: "fremd" })).toMatchObject({ code: TIMELINE_EXIT.config, lines: ["Zeitleiste: Konfiguration unvollständig. IMAGE_PROVIDER muss placeholder oder external sein."] });
    const invalid = await run(["plan"], setup([PROFILE, { ...SCHOOL, kind: "GEHEIM" }]).env);
    expect(invalid).toMatchObject({ code: TIMELINE_EXIT.data, lines: ["Zeitleiste: Lebenslaufdaten ungültig. Die Datei aus CV_FILE wurde nicht übernommen, 1 Fehler:", "- Zeile 2, Feld „kind“: muss eine dieser Arten sein: school, study, apprenticeship, job."] });
    expect(await run(["generate", "0123456789abcdef"], { ...item.env, IMAGE_PROVIDER: "fremd" })).toMatchObject({ code: TIMELINE_EXIT.config });
    writeFileSync(join(item.dir, MANIFEST_FILE), "{GEHEIM");
    // Every command that needs the manifest refuses a broken one and changes nothing.
    for (const args of [["plan"], ["list"], ["approve", "v-000000000000"], ["discard", "v-000000000000"]]) {
      expect({ args, result: await run(args, item.env) }).toMatchObject({ args, result: { code: TIMELINE_EXIT.data, lines: ["Zeitleiste: Das Manifest ist kein gültiges JSON. Nichts wurde verändert."] } });
    }
    expect(await run(["plan"], { ...item.env, TIMELINE_DIR: WORKING_TREE })).toMatchObject({ code: TIMELINE_EXIT.config });
  });
});

describe("Erzeugen mit Zustimmung", () => {
  test("ohne die Lauf-ID der Planung entsteht nichts, und der externe Dienst erhält keine Anfrage", async () => {
    const fake = service([encodePng(renderPlaceholder("laptop", 1))]);
    const item = setup(LINES, [[PHOTO, JPEG]], fake.env);
    const planned = runId((await run(["plan"], item.env)).text);
    const wrong = await run(["generate", "0000000000000000"], item.env);
    expect(wrong).toMatchObject({ code: TIMELINE_EXIT.plan, lines: [`Zeitleiste: Lauf 0000000000000000 passt nicht mehr zur Eingabe (aktuell ${planned}). Nichts wurde erzeugt oder übertragen; eine neue Planung und Zustimmung sind nötig.`] });
    // Other options than in the plan change the run, so its ID no longer fits either.
    expect((await run(["generate", planned, "--variants", "1"], item.env)).code).toBe(TIMELINE_EXIT.plan);
    expect(fake.requests).toEqual([]);
    expect(existsSync(join(item.dir, MANIFEST_FILE))).toBe(false);
    expect(readdirSync(join(item.dir, VARIANTS_DIR))).toEqual([]);
  });

  test("der Platzhalter erzeugt je Station eine geprüfte 3:2-Variante; das Manifest hält Zustimmung, Modell, Prompt, Einstellungen, Herkunft und Prüfsumme fest", async () => {
    const item = setup();
    const id = runId((await run(["plan", "--variants", "1"], item.env)).text);
    const result = await run(["generate", id, "--variants", "1"], item.env);
    expect(result.code).toBe(TIMELINE_EXIT.ok);
    expect(result.text).not.toMatch(SECRET);
    const { runs, variants } = manifest(item.dir);
    expect(runs).toEqual([
      {
        id,
        provider: "placeholder",
        model: "platzhalter-silhouette-1",
        consentedAt: expect.any(String),
        references: [{ file: PHOTO, sha256: new Bun.CryptoHasher("sha256").update(JPEG).digest("hex") }],
        stations: ["schule", "studium", "heute"],
        variants: 1,
        transferred: false,
      },
    ]);
    expect(variants.map((variant) => [variant.station, variant.kind, variant.pose, variant.status, variant.problems, variant.settings])).toEqual([
      ["schule", "school", "backpack", "draft", [], { size: "1800x1200", background: "transparent", format: "png", variant: 1, variants: 1 }],
      ["studium", "study", "book", "draft", [], { size: "1800x1200", background: "transparent", format: "png", variant: 1, variants: 1 }],
      ["heute", "job", "open-hands", "draft", [], { size: "1800x1200", background: "transparent", format: "png", variant: 1, variants: 1 }],
    ]);
    for (const variant of variants) {
      const bytes = readFileSync(join(item.dir, VARIANTS_DIR, `${variant.id}.png`));
      expect(new Bun.CryptoHasher("sha256").update(bytes).digest("hex")).toBe(variant.sha256);
      expect(statSync(join(item.dir, VARIANTS_DIR, `${variant.id}.png`)).mode & 0o777).toBe(0o600);
      expect(variant).toMatchObject({ run: id, provider: "placeholder", model: "platzhalter-silhouette-1", references: runs[0].references });
      expect(variant.prompt).toContain("Variant 1 of 1");
    }
    expect(result.lines).toEqual([
      `Zeitleiste: Lauf ${id} mit Zustimmung gestartet. Bilddienst: lokaler Platzhalter „platzhalter-silhouette-1“ (1800x1200), keine Übertragung, die Referenzfotos verlassen den Rechner nicht.`,
      `- Variante ${variants[0].id}: Station schule, Pose Rucksack, Prüfung bestanden`,
      `- Variante ${variants[1].id}: Station studium, Pose Buch, Prüfung bestanden`,
      `- Variante ${variants[2].id}: Station heute, Pose offene Hände, Prüfung bestanden`,
      `Zeitleiste: Lauf ${id} ausgeführt: 3 Varianten erzeugt, 3 bestehen die Prüfung. Alle sind Entwürfe.`,
      "Zeitleiste: Nächster Schritt: Vorschau mit bun scripts/timeline-preview.mjs, dann jede Variante einzeln freigeben (approve) oder verwerfen (discard).",
    ]);
    // A consent counts for one run only: the same ID no longer fits once the run is recorded.
    expect((await run(["generate", id, "--variants", "1"], item.env)).code).toBe(TIMELINE_EXIT.plan);
  });

  test("mit Zustimmung gehen Referenzfotos und Prompt an den externen Dienst; ungeeignete Bilder werden mit Befunden festgehalten", async () => {
    const small = encodePng({ width: 30, height: 20, data: new Uint8Array(30 * 20 * 4) });
    const fake = service([encodePng(renderPlaceholder("backpack", 1)), small]);
    const item = setup(LINES, [[PHOTO, JPEG]], fake.env);
    const id = runId((await run(["plan", "--station", "schule"], item.env)).text);
    const result = await run(["generate", id, "--station", "schule"], item.env);
    expect(result.code).toBe(TIMELINE_EXIT.ok);
    expect(fake.requests.map((request) => [request.images, request.authorization, request.fields.model, request.fields.prompt.includes("backpack")])).toEqual([
      [["ÿØÿàGEHEIM-FOTO".replace(/[ÿØà]/g, "�")], "Bearer GEHEIM-SCHLUESSEL", "bildmodell-1", true],
      [["ÿØÿàGEHEIM-FOTO".replace(/[ÿØà]/g, "�")], "Bearer GEHEIM-SCHLUESSEL", "bildmodell-1", true],
    ]);
    const { runs, variants } = manifest(item.dir);
    expect(runs[0]).toMatchObject({ provider: "external", model: "bildmodell-1", transferred: true, stations: ["schule"], variants: 2 });
    expect(variants.map((variant) => variant.problems.length > 0)).toEqual([false, true]);
    expect(result.lines).toContain("  - Das Bild muss mindestens 1800 × 1200 px groß sein, es hat 30 × 20 px.");
    expect(result.lines.at(-2)).toBe(`Zeitleiste: Lauf ${id} ausgeführt: 2 Varianten erzeugt, 1 besteht die Prüfung. Alle sind Entwürfe.`);
    expect(result.text).not.toMatch(SECRET);
    expect(JSON.stringify(manifest(item.dir))).not.toContain("GEHEIM-SCHLUESSEL");
  });

  test("fällt der Dienst aus, bleiben die bis dahin erzeugten Varianten mit dem Lauf im Manifest", async () => {
    const fake = service([encodePng(renderPlaceholder("backpack", 1)), null]);
    const item = setup(LINES, [[PHOTO, JPEG]], fake.env);
    const id = runId((await run(["plan", "--station", "schule"], item.env)).text);
    const result = await run(["generate", id, "--station", "schule"], item.env);
    expect(result.code).toBe(TIMELINE_EXIT.service);
    expect(result.lines.at(-1)).toBe(`Zeitleiste: Bilddienst nicht verfügbar (fehlerhafte-antwort). Der Bilddienst unter ${fake.env.IMAGE_API_URL}/v1/images/edits antwortet mit HTTP 500. 1 von 2 Varianten wurden erzeugt und im Manifest festgehalten.`);
    expect(manifest(item.dir).variants).toHaveLength(1);
    expect(manifest(item.dir).runs.map((entry) => entry.id)).toEqual([id]);
    expect(result.text).not.toMatch(SECRET);
  });
});

describe("Liste, Freigabe und Verwerfen", () => {
  test("list nennt Stationen mit Art, Freigaben und Varianten, aber keine Titel oder Texte", async () => {
    const template = await run(["list"], { TIMELINE_DIR: join(ROOT, "leer"), HOME: ROOT });
    expect(template).toMatchObject({ code: TIMELINE_EXIT.ok });
    expect(template.lines[0]).toBe("Zeitleiste: Lebenslaufdaten aus der fiktiven Vorlage: 2 Stationen mit Art, 0 Stationen ohne Art (ohne Bild und ohne Platz auf der Reise).");
    expect(template.lines[1]).toBe("- Station station-beispiel-gmbh: Beruf 2022–heute, nicht für das Profil freigegeben, Bild: keines freigegeben, die Station erscheint als Text");

    const item = setup();
    const variants = await generated(item);
    await run(["approve", variants.schule[0]], item.env);
    const listed = await run(["list"], item.env);
    expect(listed.lines).toEqual([
      "Zeitleiste: Lebenslaufdaten aus der Datei in CV_FILE: 3 Stationen mit Art, 1 Station ohne Art (ohne Bild und ohne Platz auf der Reise).",
      `- Station schule: Schule 2004–2013, für das Profil freigegeben, Bild: ${variants.schule[0]} freigegeben`,
      `  - Variante ${variants.schule[0]}: freigegeben, Pose Rucksack, Prüfung bestanden`,
      "- Station studium: Studium 2013–2018, nicht für das Profil freigegeben, Bild: keines freigegeben, die Station erscheint als Text",
      `  - Variante ${variants.studium[0]}: Entwurf, Pose Buch, Prüfung bestanden`,
      "- Station heute: Beruf 2018–heute, für das Profil freigegeben, Bild: keines freigegeben, die Station erscheint als Text",
      `  - Variante ${variants.heute[0]}: Entwurf, Pose offene Hände, Prüfung bestanden`,
    ]);
    // Variants of a station that no longer has a kind, or no longer exists, appear nowhere and are named as such.
    writeFileSync(item.env.CV_FILE, [PROFILE, SCHOOL, JOB].map((line) => JSON.stringify(line)).join("\n"));
    const orphan = (await run(["list"], item.env)).lines.at(-1);
    expect(orphan).toBe(`Zeitleiste: Ohne Station mit Art in den Lebenslaufdaten: ${variants.studium[0]}. Sie erscheinen nirgends.`);
    // A failed check is listed with the number of findings.
    const data = manifest(item.dir);
    data.variants[0].problems = ["Befund"];
    writeFileSync(join(item.dir, MANIFEST_FILE), JSON.stringify(data));
    expect((await run(["list"], item.env)).lines[2]).toEndWith("Prüfung nicht bestanden (1 Befund)");
  });

  test("approve gibt eine geprüfte Variante als einziges Bild ihrer Station frei; eine frühere Freigabe wird wieder Entwurf", async () => {
    const item = setup();
    const variants = await generated(item, ["--station", "schule"]);
    const [first, second] = variants.schule;
    const approved = await run(["approve", first], item.env);
    expect(approved.lines).toEqual([
      `Zeitleiste: Variante ${first} ist das freigegebene Bild der Station schule.`,
      "Zeitleiste: Die Seite zeigt es mit „KI-Bild“, sobald die Station für das Profil freigegeben ist und der nächste Build mit TIMELINE_DIR läuft.",
    ]);
    const replaced = await run(["approve", second], item.env);
    expect(replaced.lines[0]).toBe(`Zeitleiste: Variante ${second} ist das freigegebene Bild der Station schule. Die zuvor freigegebene Variante ${first} ist wieder ein Entwurf.`);
    expect(manifest(item.dir).variants.map((variant) => [variant.id, variant.status, typeof variant.decidedAt])).toEqual([
      [first, "draft", "string"],
      [second, "approved", "string"],
    ]);
  });

  test("approve lehnt unbekannte, verworfene, fehlende, veränderte und ungeeignete Varianten ab", async () => {
    const item = setup();
    const variants = await generated(item, ["--station", "schule", "--variants", "4"]);
    const [gone, changed, missing, unfit] = variants.schule;
    expect(await run(["approve", "v-000000000000"], item.env)).toMatchObject({ code: TIMELINE_EXIT.data, lines: ["Zeitleiste: Variante v-000000000000 gibt es nicht oder sie ist verworfen. Nichts wurde freigegeben."] });
    await run(["discard", gone], item.env);
    expect((await run(["approve", gone], item.env)).code).toBe(TIMELINE_EXIT.data);
    writeFileSync(join(item.dir, VARIANTS_DIR, `${changed}.png`), "verändert");
    rmSync(join(item.dir, VARIANTS_DIR, `${missing}.png`));
    for (const id of [changed, missing]) {
      expect(await run(["approve", id], item.env)).toMatchObject({ code: TIMELINE_EXIT.data, lines: [`Zeitleiste: Die Datei der Variante ${id} fehlt oder weicht von der Prüfsumme im Manifest ab. Nichts wurde freigegeben.`] });
    }
    // A file that matches its checksum but no longer meets the requirements is refused with every finding.
    const grey = encodePng({ ...renderPlaceholder("backpack", 1), data: renderPlaceholder("backpack", 1).data.map((value, index) => (index % 4 === 3 ? value : 128)) });
    writeFileSync(join(item.dir, VARIANTS_DIR, `${unfit}.png`), grey);
    const data = manifest(item.dir);
    data.variants = data.variants.map((variant) => (variant.id === unfit ? { ...variant, sha256: new Bun.CryptoHasher("sha256").update(grey).digest("hex") } : variant));
    writeFileSync(join(item.dir, MANIFEST_FILE), JSON.stringify(data));
    expect(await run(["approve", unfit], item.env)).toMatchObject({
      code: TIMELINE_EXIT.data,
      lines: [`Zeitleiste: Variante ${unfit} erfüllt die Anforderungen nicht und wird nicht freigegeben:`, "- Das Bild wirkt grau oder gefiltert; es muss farbig und ohne Filter sein."],
    });
    expect(manifest(item.dir).variants.filter((variant) => variant.status === "approved")).toEqual([]);
  });

  test("discard verwirft eine Variante oder alle einer Station samt Freigabe und löscht ihre Dateien", async () => {
    const item = setup();
    const variants = await generated(item, ["--variants", "2"]);
    const one = await run(["discard", variants.studium[0]], item.env);
    expect(one).toMatchObject({ code: TIMELINE_EXIT.ok, lines: [`Zeitleiste: 1 Variante verworfen und gelöscht: ${variants.studium[0]}.`] });
    expect(existsSync(join(item.dir, VARIANTS_DIR, `${variants.studium[0]}.png`))).toBe(false);
    await run(["approve", variants.schule[1]], item.env);
    const station = await run(["discard", "--station", "schule"], item.env);
    expect(station.lines).toEqual([`Zeitleiste: 2 Varianten verworfen und gelöscht: ${variants.schule.join(", ")}. Die Station schule hat damit kein freigegebenes Bild mehr und erscheint als Text.`]);
    expect(new Set(manifest(item.dir).variants.filter((variant) => variant.status === "discarded").map((variant) => variant.id))).toEqual(new Set([...variants.schule, variants.studium[0]]));
    expect(await run(["discard", "--station", "schule"], item.env)).toMatchObject({ code: TIMELINE_EXIT.data, lines: ["Zeitleiste: Für Station schule gibt es keine Variante, die verworfen werden kann. Nichts wurde verändert."] });
    expect(await run(["discard", variants.studium[0]], item.env)).toMatchObject({ code: TIMELINE_EXIT.data, lines: [`Zeitleiste: Für Variante ${variants.studium[0]} gibt es keine Variante, die verworfen werden kann. Nichts wurde verändert.`] });
  });

  test("ein unlesbarer Ordner references wird mit seinem Fehlercode gemeldet", async () => {
    // Not as root: root may write anyway.
    if (process.getuid?.() === 0) return;
    const item = setup();
    chmodSync(join(item.dir, REFERENCES_DIR), 0o000);
    try {
      expect((await run(["plan"], item.env)).lines[0]).toBe("Zeitleiste: Der Ordner references ist nicht lesbar (EACCES). Zuerst init ausführen. Nichts wurde erzeugt oder übertragen.");
    } finally {
      chmodSync(join(item.dir, REFERENCES_DIR), 0o700);
    }
  });
});

describe("Startpunkt server/timeline.ts", () => {
  test("liest Befehl und Serverkonfiguration aus dem Prozess und setzt den Exit-Code", async () => {
    const item = setup();
    const originalArgv = process.argv;
    const originalEnv = { ...process.env };
    const log = spyOn(console, "log").mockImplementation(() => {});
    try {
      process.argv = [process.execPath, "server/timeline.ts", "list"];
      Object.assign(process.env, item.env);
      await import("./timeline");
      expect(process.exitCode).toBe(TIMELINE_EXIT.ok);
      expect(String(log.mock.calls[0]?.[0])).toStartWith("Zeitleiste: Lebenslaufdaten aus der Datei in CV_FILE:");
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
