import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BUILD_CASES, INTERNAL_NAME, isBuildCase, PROFILE_FIELDS, PROFILE_RECORDS, TIMELINE_DECISIONS, TIMELINE_STATIONS } from "./buildCases";
import { portraitPng } from "./portraitImage";

// Builds the site like `bun run build`, but into a temporary directory outside the working tree, with the CV file, the
// portrait and the images of the journey of the build case, and serves it like `bun run preview`. Usage:
// bun e2e/serve-build-case.ts <case>
const name = process.argv[2];
if (!isBuildCase(name)) throw new Error(`Aufruf: bun e2e/serve-build-case.ts <${Object.keys(BUILD_CASES).join("|")}>`);
const { port, cv, portrait, timeline } = BUILD_CASES[name];

const dir = mkdtempSync(join(tmpdir(), `its-me-e2e-${name}-`));
let server: { kill(): void } | null = null;
// On exit the server ends as well and the temporary build directory is removed.
process.on("exit", () => {
  server?.kill();
  rmSync(dir, { recursive: true, force: true });
});
for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => process.exit(0));

// An empty CV_FILE stands for "no file of your own", also when the shell or a local .env sets one.
let cvFile = "";
if (cv !== null) {
  cvFile = join(dir, "cv.jsonl");
  const profile = { type: "profile", id: "profil", name: INTERNAL_NAME, displayName: cv.displayName, publish: { displayName: cv.publish }, title: "Fiktives Profil", summary: "Fiktiv: nur für die Browsertests." };
  // With profile content the file also approves fields and records for the profile, and leaves others unapproved.
  const lines = cv.profile ? [{ ...profile, ...PROFILE_FIELDS, publish: { ...profile.publish, ...PROFILE_FIELDS.publish } }, ...PROFILE_RECORDS] : [profile, ...(timeline === null ? [] : TIMELINE_STATIONS)];
  writeFileSync(cvFile, lines.map((line) => JSON.stringify(line)).join("\n") + "\n");
}
// The build reads the portrait from this directory instead of the local assets/, which stays out of the tests.
const assets = join(dir, "assets");
mkdirSync(assets);
if (portrait) writeFileSync(join(assets, "portrait.png"), portraitPng());

// With images of the journey, the real image tool creates them in a temporary folder outside the working tree: a fictional
// reference photo, a plan, the consent to exactly that run with the local placeholder, and the decisions per station.
// An empty TIMELINE_DIR stands for "no images", also when a local .env sets one.
let timelineDir = "";
if (timeline !== null) {
  timelineDir = join(dir, "zeitleiste");
  const env = { ...process.env, CV_FILE: cvFile, TIMELINE_DIR: timelineDir, IMAGE_PROVIDER: "placeholder" };
  const tool = (...args: string[]) => {
    const result = Bun.spawnSync({ cmd: [process.execPath, ...args], env, stdout: "pipe", stderr: "inherit" });
    if (result.exitCode !== 0) throw new Error(`${args.join(" ")} ist fehlgeschlagen.`);
    return result.stdout.toString();
  };
  tool("server/timeline.ts", "init");
  writeFileSync(join(timelineDir, "references", "referenzfoto.png"), portraitPng());
  const run = /Lauf ([0-9a-f]{16}):/.exec(tool("server/timeline.ts", "plan", "--variants", "1"))?.[1] ?? "";
  tool("server/timeline.ts", "generate", run, "--variants", "1");
  const manifest = JSON.parse(readFileSync(join(timelineDir, "manifest.json"), "utf8")) as { variants: { id: string; station: string }[] };
  for (const variant of manifest.variants) {
    const decision = TIMELINE_DECISIONS[variant.station];
    if (decision !== "draft") tool("server/timeline.ts", decision, variant.id);
  }
  if (timeline === "preview") tool("scripts/timeline-preview.mjs");
}

// The same build command as in package.json, only with other directories, so that the builds cannot drift apart.
const out = join(dir, "dist");
const manifest = (await Bun.file("package.json").json()) as { scripts: { build: string } };
const build = manifest.scripts.build.replace("--outdir=dist", `--outdir=${out}`).replace("scripts/prerender.mjs", `scripts/prerender.mjs ${out} ${assets}`);
if (!build.includes(out) || build.split(out).length !== 3) throw new Error("Der Build-Befehl in package.json hat sich geändert.");
const built = Bun.spawnSync({ cmd: ["sh", "-c", build], env: { ...process.env, CV_FILE: cvFile, TIMELINE_DIR: timelineDir }, stdout: "inherit", stderr: "inherit" });
if (built.exitCode !== 0) throw new Error(`Der Build für „${name}“ ist fehlgeschlagen.`);

// The preview case serves the preview page of the image tool instead of the site.
const served = timeline === "preview" ? join(timelineDir, "preview") : out;
const serving = Bun.spawn({ cmd: [process.execPath, "scripts/serve-dist.mjs", served, String(port)], stdout: "inherit", stderr: "inherit" });
server = serving;
process.exitCode = await serving.exited;
