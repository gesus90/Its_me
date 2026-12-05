import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BUILD_CASES, CHAT_RECORDS, INTERNAL_NAME, isBuildCase, PROFILE_FIELDS, PROFILE_RECORDS, TIMELINE_DECISIONS, TIMELINE_STATIONS } from "./buildCases";
import { embeddingService, FAKE_QDRANT_KEY, MODEL_TIME_LIMIT_MS, modelService, qdrantService } from "./chatServices";
import { portraitPng } from "./portraitImage";

// Builds the site like `bun run build`, but into a temporary directory outside the working tree, with the CV file, the
// portrait and the images of the journey of the build case, and serves it like `bun run preview`. Usage:
// bun e2e/serve-build-case.ts <case>
const name = process.argv[2];
if (!isBuildCase(name)) throw new Error(`Aufruf: bun e2e/serve-build-case.ts <${Object.keys(BUILD_CASES).join("|")}>`);
const { port, cv, portrait, timeline, chat } = BUILD_CASES[name];

const dir = mkdtempSync(join(tmpdir(), `its-me-e2e-${name}-`));
let server: { kill(): void } | null = null;
const services: { stop(): void }[] = [];
// On exit the server and the simulated services end as well and the temporary build directory is removed.
process.on("exit", () => {
  server?.kill();
  for (const service of services) service.stop();
  rmSync(dir, { recursive: true, force: true });
});
for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => process.exit(0));

// An empty CV_FILE stands for "no file of your own", also when the shell or a local .env sets one.
let cvFile = "";
let records: Record<string, unknown>[] = [];
if (cv !== null) {
  cvFile = join(dir, "cv.jsonl");
  const profile = { type: "profile", id: "profil", name: INTERNAL_NAME, displayName: cv.displayName, publish: { displayName: cv.publish }, title: "Fiktives Profil", summary: "Fiktiv: nur für die Browsertests." };
  // With profile content the file also approves fields and records for the profile, and leaves others unapproved.
  records = cv.profile
    ? [{ ...profile, ...PROFILE_FIELDS, publish: { ...profile.publish, ...PROFILE_FIELDS.publish } }, ...PROFILE_RECORDS]
    : chat
      ? [{ ...profile, publish: { ...profile.publish, chat: true } }, ...CHAT_RECORDS]
      : [profile, ...(timeline === null ? [] : TIMELINE_STATIONS)];
  writeFileSync(cvFile, jsonl(records));
}

function jsonl(lines: object[]): string {
  return lines.map((line) => JSON.stringify(line)).join("\n") + "\n";
}

// With the chat API, the real import writes the records approved for the chat into the simulated Qdrant: a preview and
// the apply of exactly that plan, as the project skill does it. Afterwards the approval of one FAQ entry is withdrawn in
// the file, without a new import. The chat API then serves the build on the same address.
let chatEnv: Record<string, string> = {};
if (chat) {
  const qdrant = qdrantService();
  const embedding = embeddingService();
  const model = modelService();
  services.push(qdrant, embedding, model);
  const dataDir = join(dir, "daten");
  mkdirSync(dataDir);
  writeFileSync(join(dataDir, "cv.jsonl"), readFileSync(cvFile));
  chatEnv = { QDRANT_URL: qdrant.url, QDRANT_API_KEY: FAKE_QDRANT_KEY, EMBEDDING_URL: embedding.url, EMBEDDING_MODEL: "fiktives-modell", RAG_DATA_DIR: dataDir, CHAT_MODEL_URL: model.url, CHAT_MODEL_ID: "fiktives-antwortmodell", CHAT_MODEL_API_KEY: "", CHAT_MODEL_TIMEOUT_MS: String(MODEL_TIME_LIMIT_MS), RAG_COLLECTION: "", CHAT_SOURCE_LANGUAGE: "de", CHAT_MIN_SCORE: "0.15", CHAT_FAQ_SCORE: "0.4" };
  const rag = async (...args: string[]) => {
    const child = Bun.spawn({ cmd: [process.execPath, "server/rag.ts", ...args], env: { ...process.env, ...chatEnv }, stdout: "pipe", stderr: "inherit" });
    const [output, code] = await Promise.all([new Response(child.stdout).text(), child.exited]);
    if (code !== 0) throw new Error(`rag.ts ${args[0]} ist fehlgeschlagen.`);
    return output;
  };
  const plan = /^Plan ([0-9a-f]{16}):/m.exec(await rag("preview"))?.[1] ?? "";
  await rag("apply", plan);
  const withdrawn = jsonl(records.map((record) => (record.id === "faq-gehalt" ? { ...record, publish: { chat: false } } : record)));
  writeFileSync(join(dataDir, "cv.jsonl"), withdrawn);
  writeFileSync(cvFile, withdrawn);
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
const built = Bun.spawnSync({ cmd: ["sh", "-c", build], env: { ...process.env, CV_FILE: cvFile, TIMELINE_DIR: timelineDir, CHAT_MODE: chat ? "api" : "" }, stdout: "inherit", stderr: "inherit" });
if (built.exitCode !== 0) throw new Error(`Der Build für „${name}“ ist fehlgeschlagen.`);

// The preview case serves the preview page of the image tool instead of the site, the chat case the site through the
// chat API on the same address.
const served = timeline === "preview" ? join(timelineDir, "preview") : out;
const serving = chat
  ? Bun.spawn({ cmd: [process.execPath, "server/chat.ts"], env: { ...process.env, ...chatEnv, CHAT_HOST: "127.0.0.1", CHAT_PORT: String(port), CHAT_STATIC_DIR: out }, stdout: "inherit", stderr: "inherit" })
  : Bun.spawn({ cmd: [process.execPath, "scripts/serve-dist.mjs", served, String(port)], stdout: "inherit", stderr: "inherit" });
server = serving;
process.exitCode = await serving.exited;
