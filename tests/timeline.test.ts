import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

// The image tool for the journey from the repository's point of view: the OpenCode project skill calls exactly the
// documented commands and forbids looking at personal data, and a real run with fictional stations and a fictional
// reference photo, through the real entry points and the real build, delivers only the approved images at their
// stations. The commands themselves are tested in the backend (server/timelineCommands.test.ts). These tests load no
// code from server/; they start it as separate processes.
const ROOT = resolve(import.meta.dir, "..");
const SKILL = ".opencode/skills/profile-timeline/SKILL.md";
const TEMP = mkdtempSync(join(tmpdir(), "its-me-timeline-repo-"));
afterAll(() => rmSync(TEMP, { recursive: true, force: true }));

function frontmatter(text: string): Record<string, string> {
  const block = /^---\n([\s\S]*?)\n---\n/.exec(text)?.[1] ?? "";
  return Object.fromEntries(block.split("\n").map((line) => [line.slice(0, line.indexOf(":")), line.slice(line.indexOf(":") + 1).trim()]));
}

describe("Projekt-Skill profile-timeline für OpenCode", () => {
  const text = readFileSync(join(ROOT, SKILL), "utf8");

  test("liegt dort, wo OpenCode Projekt-Skills findet, mit Name und Beschreibung", () => {
    const meta = frontmatter(text);
    expect(meta.name).toBe("profile-timeline");
    expect(SKILL.split("/").at(-2)).toBe(meta.name);
    expect(meta.description).toContain("ONLY when the user explicitly asks");
    expect(meta.description).toContain("explicit consent per run");
  });

  test("ruft nur die dokumentierten Befehle auf", () => {
    const commands = [...new Set(Array.from(text.matchAll(/`(bun [^`]+)`/g), (match) => match[1]))];
    expect(commands).toEqual([
      "bun server/timeline.ts init",
      "bun server/timeline.ts list",
      "bun server/timeline.ts plan",
      "bun server/timeline.ts generate <run-id>",
      "bun scripts/timeline-preview.mjs",
      "bun server/timeline.ts approve <variant-id>",
      "bun server/timeline.ts discard <variant-id>",
      "bun server/timeline.ts discard --station <station-id>",
    ]);
    const docs = readFileSync(join(ROOT, "docs/Configuration.md"), "utf8");
    for (const command of commands) expect({ command, documented: docs.includes(command) }).toEqual({ command, documented: true });
    expect(text).toContain("Do not run any other command, do not start\n   a server and do not edit files.");
  });

  test("verbietet das Ansehen persönlicher Daten und von Schlüsseln und verlangt Zustimmung je Lauf und Freigabe je Variante", () => {
    expect(text).toContain("Never look at personal data.");
    for (const forbidden of ["`TIMELINE_DIR`", "`manifest.json`", "`*.jsonl`", "`.env`"]) expect(text).toContain(forbidden);
    expect(text).toContain("Never handle credentials.");
    expect(text).toContain("Never generate in the same turn as the plan");
    expect(text).toContain("never twice with the\n   same consent");
    expect(text).toContain("Run `approve` only for a variant the user explicitly approves by\n   its ID in a later message");
    expect(text).toContain("Placing photos in the folder starts nothing.");
  });

  test("Git nimmt den Skill auf", () => {
    expect(Bun.spawnSync({ cmd: ["git", "check-ignore", "--quiet", "--no-index", SKILL], cwd: ROOT }).exitCode).toBe(1);
  });
});

describe("Lauf mit fiktiven Stationen und einem freigegebenen Referenzfoto", () => {
  const timeline = join(TEMP, "zeitleiste");
  const cvFile = join(TEMP, "cv.jsonl");
  const out = join(TEMP, "dist");
  // Titles and texts are fictional; "GEHEIM" marks what must stay out of every output, the build and the preview data.
  const STATIONS = [
    { type: "station", id: "schule-geheim-id", kind: "school", title: "Abitur", organization: "Musterschule", from: "2004-08", to: "2013-06", description: "Fiktive Schulzeit.", publish: { profile: true } },
    { type: "station", id: "studium-geheim-id", kind: "study", title: "B. Sc. Informatik", organization: "Beispiel-Hochschule", from: "2013-10", to: "2018-03", description: "Fiktives Studium.", publish: { profile: true, chat: true } },
    { type: "station", id: "ausbildung-geheim-id", kind: "apprenticeship", title: "Ausbildung", organization: "Musterwerk", from: "2018-04", to: "2019-03", description: "Fiktive Ausbildung.", publish: { profile: true } },
    { type: "station", id: "beruf-geheim-id", kind: "job", title: "Projektleitung", organization: "Beispiel GmbH", from: "2019-04", description: "Fiktive Leitung.", publish: { profile: true } },
  ];
  const PHOTO = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...new TextEncoder().encode("GEHEIM-REFERENZFOTO")]);
  const env = { ...process.env, CV_FILE: cvFile, TIMELINE_DIR: timeline, HOME: TEMP, IMAGE_PROVIDER: "placeholder" };
  const outputs: string[] = [];
  let gitBefore = "";

  function run(cmd: string[]): string {
    const result = Bun.spawnSync({ cmd: [process.execPath, ...cmd], cwd: ROOT, env, stdout: "pipe", stderr: "pipe" });
    const output = `${result.stdout.toString()}${result.stderr.toString()}`;
    outputs.push(output);
    if (result.exitCode !== 0) throw new Error(`${cmd.join(" ")} endete mit ${result.exitCode}:\n${output}`);
    return output;
  }

  interface Variant {
    id: string;
    station: string;
    pose: string;
    status: string;
    sha256: string;
    prompt: string;
  }
  const manifest = () => JSON.parse(readFileSync(join(timeline, "manifest.json"), "utf8")) as { runs: { id: string; transferred: boolean }[]; variants: Variant[] };
  const variantOf = (station: string) => manifest().variants.filter((variant) => variant.station === station);

  beforeAll(() => {
    gitBefore = Bun.spawnSync({ cmd: ["git", "status", "--porcelain", "--ignored"], cwd: ROOT, stdout: "pipe" }).stdout.toString();
    writeFileSync(cvFile, [{ type: "profile", id: "profil", name: "Kim Muster GEHEIM-NAME", displayName: "Anna Muster", publish: { displayName: true }, title: "GEHEIM-TITEL", summary: "GEHEIM-TEXT" }, ...STATIONS].map((line) => JSON.stringify(line)).join("\n"));
    run(["server/timeline.ts", "init"]);
    writeFileSync(join(timeline, "references", "referenzfoto-GEHEIM.jpg"), PHOTO);
    // The consent is the run ID of the plan, given only for this run.
    const plan = run(["server/timeline.ts", "plan", "--variants", "1"]);
    const id = /Lauf ([0-9a-f]{16}):/.exec(plan)?.[1] ?? "";
    run(["server/timeline.ts", "generate", id, "--variants", "1"]);
    // The person approves the images of school and work, discards the one of the apprenticeship and leaves studies a draft.
    run(["server/timeline.ts", "approve", variantOf("schule-geheim-id")[0].id]);
    run(["server/timeline.ts", "approve", variantOf("beruf-geheim-id")[0].id]);
    run(["server/timeline.ts", "discard", "--station", "ausbildung-geheim-id"]);
    run(["scripts/timeline-preview.mjs"]);
    mkdirSync(join(TEMP, "assets"));
    run(["build", "./index.html", `--outdir=${out}`, "--minify", "--define", 'process.env.NODE_ENV="production"']);
    run(["scripts/prerender.mjs", out, join(TEMP, "assets")]);
  });

  test("für jede Beispielstation entsteht eine geprüfte 3:2-Variante mit passender Pose, ohne Übertragung", () => {
    const { runs, variants } = manifest();
    expect(runs).toHaveLength(1);
    expect(runs[0].transferred).toBe(false);
    expect(variants.map((variant) => [variant.station, variant.pose])).toEqual([
      ["schule-geheim-id", "backpack"],
      ["studium-geheim-id", "book"],
      ["ausbildung-geheim-id", "tool"],
      ["beruf-geheim-id", "open-hands"],
    ]);
    expect(outputs.join("\n")).toContain("4 Varianten erzeugt, 4 bestehen die Prüfung.");
  });

  test("der Build enthält nur die freigegebenen Bilder, jedes an seiner Station mit „KI-Bild“; die übrigen Stationen bleiben Text", () => {
    const html = readFileSync(join(out, "index.html"), "utf8");
    const images = readdirSync(out).filter((name) => name.startsWith("journey-"));
    const hash = (bytes: Uint8Array) => new Bun.CryptoHasher("sha256").update(bytes).digest("hex");
    const approved = manifest().variants.filter((variant) => variant.status === "approved");
    expect(approved.map((variant) => variant.station)).toEqual(["schule-geheim-id", "beruf-geheim-id"]);
    expect(images.sort()).toEqual(approved.map((variant) => `journey-${variant.sha256.slice(0, 8)}.png`).sort());
    for (const variant of approved) expect(hash(new Uint8Array(readFileSync(join(out, `journey-${variant.sha256.slice(0, 8)}.png`))))).toBe(variant.sha256);
    // The public data name each image at the station it was approved for, under a neutral ID.
    const attribute = /data-profile="([^"]*)"/.exec(html)?.[1] ?? "";
    const profile = JSON.parse(attribute.replace(/&quot;/g, '"').replace(/&amp;/g, "&")) as { stations: { id: string; title: string; image?: string; chat: boolean }[] };
    const shaOf = (station: string) => approved.find((variant) => variant.station === station)?.sha256.slice(0, 8);
    expect(profile.stations.map((station) => [station.id, station.title, station.image ?? null, station.chat])).toEqual([
      ["station-1", "Abitur", `./journey-${shaOf("schule-geheim-id")}.png`, false],
      ["station-2", "B. Sc. Informatik", null, true],
      ["station-3", "Ausbildung", null, false],
      ["station-4", "Projektleitung", `./journey-${shaOf("beruf-geheim-id")}.png`, false],
    ]);
    // The first station is active in the delivered HTML: its image with "KI-Bild" and the alternative text with the name.
    expect(html).toContain(`src="./journey-${shaOf("schule-geheim-id")}.png" alt="Portrait of Anna Muster at the station Abitur"`);
    expect(html).toContain(">AI image<");
    expect(html).toContain(">KI-Bild<");
    for (const text of ["Fiktive Schulzeit.", "Fiktives Studium.", "Fiktive Ausbildung.", "Fiktive Leitung."]) expect(html).toContain(text);
    expect(outputs.join("\n")).toContain("Vorrendern: Bilder der Reise: 2 freigegebene Bilder (");
  });

  test("Referenzfotos, Entwürfe, verworfene Bilder und Manifest bleiben aus Git, Build und Ausgaben", () => {
    const built = readdirSync(out, { recursive: true }).map(String);
    const content = built.map((name) => readFileSync(join(out, name))).map((bytes) => bytes.toString("latin1")).join("\n");
    const { variants } = manifest();
    const draft = variants.find((variant) => variant.status === "draft");
    expect(draft?.station).toBe("studium-geheim-id");
    for (const variant of variants.filter((entry) => entry.status !== "approved")) expect(built).not.toContain(`journey-${variant.sha256.slice(0, 8)}.png`);
    // Neither the photo, nor the prompt, nor any ID or checksum from the manifest, nor a record ID reaches the build.
    for (const secret of ["GEHEIM", "referenzfoto", draft?.prompt ?? "", ...variants.map((variant) => variant.id), ...manifest().runs.map((entry) => entry.id), "schule-geheim-id", "manifest"]) {
      expect({ secret: secret.slice(0, 40), found: content.includes(secret) }).toEqual({ secret: secret.slice(0, 40), found: false });
    }
    expect(outputs.join("\n")).not.toMatch(/GEHEIM|referenzfoto|Abitur|Musterschule/);
    // The working tree is unchanged: everything lives in TIMELINE_DIR, outside it.
    expect(Bun.spawnSync({ cmd: ["git", "status", "--porcelain", "--ignored"], cwd: ROOT, stdout: "pipe" }).stdout.toString()).toBe(gitBefore);
    expect(existsSync(join(timeline, "preview", "index.html"))).toBe(true);
    expect(readdirSync(join(timeline, "preview")).filter((name) => name.endsWith(".png")).sort()).toEqual(variants.filter((variant) => variant.status !== "discarded").map((variant) => `${variant.id}.png`).sort());
    expect(readdirSync(join(timeline, "variants")).sort()).toEqual(variants.filter((variant) => variant.status !== "discarded").map((variant) => `${variant.id}.png`).sort());
  });

  test("ohne Zustimmung zum Lauf erreicht keine Anfrage den externen Dienst", () => {
    const requests: string[] = [];
    const server = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: (request) => (requests.push(request.url), new Response("", { status: 500 })) });
    try {
      const external = { ...env, IMAGE_PROVIDER: "external", IMAGE_API_URL: `http://127.0.0.1:${server.port}`, IMAGE_MODEL: "bildmodell-1", IMAGE_API_KEY: "GEHEIM-SCHLUESSEL" };
      const result = Bun.spawnSync({ cmd: [process.execPath, "server/timeline.ts", "generate", "0123456789abcdef"], cwd: ROOT, env: external, stdout: "pipe", stderr: "pipe" });
      expect(result.exitCode).toBe(4);
      expect(`${result.stdout}${result.stderr}`).not.toContain("GEHEIM");
      expect(requests).toEqual([]);
    } finally {
      server.stop(true);
    }
  });
});
