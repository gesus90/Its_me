import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { INTERNAL_NAME, NAME_CASES, type NameCase } from "./nameCases";

// Builds the site like `bun run build`, but with a fictional CV file of its own in CV_FILE and into a temporary directory
// outside the working tree, and serves it like `bun run preview`. Usage: bun e2e/serve-name-case.ts <approved|neutral>
const nameCase = process.argv[2];
if (nameCase !== "approved" && nameCase !== "neutral") throw new Error("Aufruf: bun e2e/serve-name-case.ts <approved|neutral>");
const { port, displayName, publish } = NAME_CASES[nameCase satisfies NameCase];

const dir = mkdtempSync(join(tmpdir(), `its-me-e2e-${nameCase}-`));
let server: { kill(): void } | null = null;
// On exit the server ends as well and the temporary build directory is removed.
process.on("exit", () => {
  server?.kill();
  rmSync(dir, { recursive: true, force: true });
});
for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => process.exit(0));

const cvFile = join(dir, "cv.jsonl");
const out = join(dir, "dist");
const profile = { type: "profile", id: "profil", name: INTERNAL_NAME, displayName, publish: { displayName: publish }, title: "Fiktives Profil", summary: "Fiktiv: nur für die Browsertests." };
writeFileSync(cvFile, JSON.stringify(profile) + "\n");

// The same build command as in package.json, only with another output directory, so that both builds cannot drift apart.
const manifest = (await Bun.file("package.json").json()) as { scripts: { build: string } };
const build = manifest.scripts.build.replace("--outdir=dist", `--outdir=${out}`).replace("scripts/prerender.mjs", `scripts/prerender.mjs ${out}`);
if (!build.includes(out) || build.split(out).length !== 3) throw new Error("Der Build-Befehl in package.json hat sich geändert.");
const built = Bun.spawnSync({ cmd: ["sh", "-c", build], env: { ...process.env, CV_FILE: cvFile }, stdout: "inherit", stderr: "inherit" });
if (built.exitCode !== 0) throw new Error(`Der Build für „${nameCase}“ ist fehlgeschlagen.`);

const serving = Bun.spawn({ cmd: [process.execPath, "scripts/serve-dist.mjs", out, String(port)], stdout: "inherit", stderr: "inherit" });
server = serving;
process.exitCode = await serving.exited;
