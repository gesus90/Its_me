import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BUILD_CASES, INTERNAL_NAME, isBuildCase, PROFILE_FIELDS, PROFILE_RECORDS } from "./buildCases";
import { portraitPng } from "./portraitImage";

// Builds the site like `bun run build`, but into a temporary directory outside the working tree, with the CV file and
// the portrait of the build case, and serves it like `bun run preview`. Usage: bun e2e/serve-build-case.ts <case>
const name = process.argv[2];
if (!isBuildCase(name)) throw new Error(`Aufruf: bun e2e/serve-build-case.ts <${Object.keys(BUILD_CASES).join("|")}>`);
const { port, cv, portrait } = BUILD_CASES[name];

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
  const lines = cv.profile ? [{ ...profile, ...PROFILE_FIELDS, publish: { ...profile.publish, ...PROFILE_FIELDS.publish } }, ...PROFILE_RECORDS] : [profile];
  writeFileSync(cvFile, lines.map((line) => JSON.stringify(line)).join("\n") + "\n");
}
// The build reads the portrait from this directory instead of the local assets/, which stays out of the tests.
const assets = join(dir, "assets");
mkdirSync(assets);
if (portrait) writeFileSync(join(assets, "portrait.png"), portraitPng());

// The same build command as in package.json, only with other directories, so that the builds cannot drift apart.
const out = join(dir, "dist");
const manifest = (await Bun.file("package.json").json()) as { scripts: { build: string } };
const build = manifest.scripts.build.replace("--outdir=dist", `--outdir=${out}`).replace("scripts/prerender.mjs", `scripts/prerender.mjs ${out} ${assets}`);
if (!build.includes(out) || build.split(out).length !== 3) throw new Error("Der Build-Befehl in package.json hat sich geändert.");
const built = Bun.spawnSync({ cmd: ["sh", "-c", build], env: { ...process.env, CV_FILE: cvFile }, stdout: "inherit", stderr: "inherit" });
if (built.exitCode !== 0) throw new Error(`Der Build für „${name}“ ist fehlgeschlagen.`);

const serving = Bun.spawn({ cmd: [process.execPath, "scripts/serve-dist.mjs", out, String(port)], stdout: "inherit", stderr: "inherit" });
server = serving;
process.exitCode = await serving.exited;
