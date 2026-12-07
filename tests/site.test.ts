import { afterAll, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { PORTRAIT_FILES } from "../src/portrait";

// The release tool with the real build, the way a production host uses it: two code states from `git archive`, a
// fictional production data store with a CV file, a main portrait and images of the journey from the real image tool
// with its local placeholder, two deployments, a data change with the same commit, a failing build, a rollback, and a
// backup restored into a separate folder. The commands themselves are tested in the backend (server/siteCommands.test.ts).
// These tests load no code from server/; they start it as separate processes. "INTERN" marks values that are not
// approved and must never reach a release.
const ROOT = resolve(import.meta.dir, "..");
const TEMP = mkdtempSync(join(tmpdir(), "its-me-site-repo-"));
afterAll(() => rmSync(TEMP, { recursive: true, force: true }));

const hash = (bytes: Uint8Array | string) => createHash("sha256").update(bytes).digest("hex");

function uint32(value: number): number[] {
  return [(value >>> 24) & 255, (value >>> 16) & 255, (value >>> 8) & 255, value & 255];
}

/** A PNG that consists of its header only, as the portrait check reads it; colour type 6 has an alpha channel, 2 has none. */
function pngHeader(width: number, height: number, colorType: number): Uint8Array {
  const ihdr = [...new TextEncoder().encode("IHDR"), ...uint32(width), ...uint32(height), 8, colorType, 0, 0, 0];
  return new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...uint32(13), ...ihdr, 0, 0, 0, 0, ...uint32(0), ...new TextEncoder().encode("IEND"), 0, 0, 0, 0]);
}

function run(cmd: string[], cwd: string, env: Record<string, string | undefined> = process.env) {
  const result = Bun.spawnSync({ cmd, cwd, env, stdout: "pipe", stderr: "pipe" });
  return { code: result.exitCode, output: result.stdout.toString() + result.stderr.toString() };
}

function must(cmd: string[], cwd: string, env?: Record<string, string | undefined>): string {
  const result = run(cmd, cwd, env);
  if (result.code !== 0) throw new Error(`${cmd.join(" ")}: ${result.output}`);
  return result.output;
}

/** Path, mode and SHA-256 of every entry below `dir`, sorted; equal results mean nothing changed. */
function treeState(dir: string): string[] {
  const entries: string[] = [];
  const walk = (folder: string) => {
    for (const name of readdirSync(join(dir, folder))) {
      const path = folder === "" ? name : `${folder}/${name}`;
      const info = lstatSync(join(dir, path));
      const mode = (info.mode & 0o777).toString(8);
      if (info.isDirectory()) {
        entries.push(`${path}/ ${mode}`);
        walk(path);
      } else entries.push(`${path} ${mode} ${hash(readFileSync(join(dir, path)))}`);
    }
  };
  walk("");
  return entries.sort();
}

const contents = (dir: string) => treeState(dir).filter((entry) => !entry.includes("/ ")).map((entry) => entry.replace(/ \d{3} /, " "));

describe("Release-Werkzeug mit echtem Build", () => {
  test("PORTRAIT_NAMES im Backend entspricht den Dateinamen, die der Build sucht", () => {
    const names = /export const PORTRAIT_NAMES = \[([^\]]*)\] as const;/.exec(readFileSync(join(ROOT, "server", "siteData.ts"), "utf8"))?.[1];
    expect(names).toBe(PORTRAIT_FILES.map((file) => `"${file.name}"`).join(", "));
  });

  test(
    "zwei Deployments, Datenänderung bei gleichem Commit, fehlgeschlagener Build, Rollback und Wiederherstellung lassen den Datenbestand unverändert",
    () => {
      // Two code states, committed in a copy of the files Git would pick up and extracted with git archive like on a host.
      const repo = join(TEMP, "repo");
      const files = must(["git", "ls-files", "-z", "--cached", "--others", "--exclude-standard"], ROOT)
        .split("\0")
        .filter((path) => path !== "" && existsSync(join(ROOT, path)));
      for (const path of files) {
        mkdirSync(dirname(join(repo, path)), { recursive: true });
        cpSync(join(ROOT, path), join(repo, path));
      }
      const git = (...args: string[]) => must(["git", "-c", "user.name=Fiktiv", "-c", "user.email=fiktiv@example.invalid", "-c", "commit.gpgsign=false", ...args], repo).trim();
      git("init", "--quiet");
      git("add", "--all");
      git("commit", "--quiet", "-m", "Erster Stand");
      const first = git("rev-parse", "HEAD");
      writeFileSync(join(repo, "src", "styles.css"), `${readFileSync(join(repo, "src", "styles.css"), "utf8")}\n/* Second fictional code state. */\n`);
      git("commit", "--quiet", "-am", "Zweiter Stand");
      const second = git("rev-parse", "HEAD");
      const code = (commit: string) => {
        const dir = join(TEMP, `code-${commit.slice(0, 7)}`);
        mkdirSync(dir);
        must(["sh", "-c", `git archive ${commit} | tar -xf - -C '${dir}'`], repo);
        symlinkSync(join(ROOT, "node_modules"), join(dir, "node_modules"));
        return dir;
      };
      const codeA = code(first);
      const codeB = code(second);

      const store = join(TEMP, "bestand");
      const site = join(TEMP, "site");
      mkdirSync(site);
      const timelineDir = join(store, "private", "zeitleiste");
      const env = { PATH: process.env.PATH, HOME: TEMP, SITE_DATA_DIR: store, SITE_DIR: site, TIMELINE_DIR: timelineDir, CV_FILE: join(store, "published", "cv.jsonl"), IMAGE_PROVIDER: "placeholder" };
      const tool = (dir: string, ...args: string[]) => run([process.execPath, ...args], dir, env);

      // The data store: CV file with approvals, main portrait, approved images of the journey and private originals.
      expect(tool(codeA, "server/site.ts", "init").code).toBe(0);
      const profile = { type: "profile", id: "profil", name: "Kim Muster INTERN", displayName: "Kim Muster", publish: { displayName: true, summary: true }, title: "Fiktives Profil", summary: "Fiktiv: Projektleitung." };
      const stations = [
        { type: "station", id: "schule", kind: "school", title: "Abitur", organization: "Musterschule", from: "2004-08", to: "2013-06", description: "Fiktiv.", publish: { profile: true } },
        { type: "station", id: "heute", kind: "job", title: "Projektleitung", organization: "Musterwerk", from: "2018-04", description: "Fiktiv.", publish: { profile: true } },
        { type: "station", id: "studium", kind: "study", title: "Studium INTERN", organization: "Hochschule INTERN", from: "2013-10", to: "2018-03", description: "INTERN" },
      ];
      const writeCv = (displayName: string) => writeFileSync(join(store, "published", "cv.jsonl"), [{ ...profile, displayName }, ...stations].map((line) => JSON.stringify(line)).join("\n") + "\n");
      writeCv("Kim Muster");
      const portrait = pngHeader(1800, 1200, 6);
      writeFileSync(join(store, "published", "portrait.png"), portrait);
      writeFileSync(join(store, "private", "lebenslauf-INTERN.pdf"), "%PDF fiktiv INTERN");
      expect(tool(codeA, "server/timeline.ts", "init").code).toBe(0);
      const reference = new Uint8Array([...pngHeader(1600, 1200, 6), ...new TextEncoder().encode("INTERN-REFERENZFOTO")]);
      writeFileSync(join(timelineDir, "references", "referenz-INTERN.png"), reference);
      const run1 = /Lauf ([0-9a-f]{16}):/.exec(tool(codeA, "server/timeline.ts", "plan", "--variants", "1").output)?.[1] ?? "";
      expect(tool(codeA, "server/timeline.ts", "generate", run1, "--variants", "1").code).toBe(0);
      const variants = JSON.parse(readFileSync(join(timelineDir, "manifest.json"), "utf8")) as { variants: { id: string; station: string }[] };
      for (const entry of variants.variants.filter((item) => item.station !== "heute")) expect(tool(codeA, "server/timeline.ts", "approve", entry.id).code).toBe(0);
      const published = tool(codeA, "server/site.ts", "publish-timeline");
      expect(published.output).toContain("1 freigegebenes Bild der Reise samt Freigaben nach published/timeline übernommen. 1 freigegebenes Bild gehört zu keiner Station der Reise und bleibt draußen.");

      // The private preview of exactly the visible content and its data revision.
      const before = treeState(store);
      const check = tool(codeA, "server/site.ts", "check");
      expect(check.code).toBe(0);
      const revision = /Datenstand ([0-9a-f]{16})/.exec(check.output)?.[1] ?? "";
      const preview = join(TEMP, "vorschau");
      expect(tool(codeA, "server/site.ts", "preview", preview).code).toBe(0);
      const previewFiles = readdirSync(preview);
      expect(previewFiles.filter((name) => /^(portrait|journey)-[0-9a-f]{8}\.png$/.test(name)).length).toBe(2);
      expect(readFileSync(join(preview, "index.html"), "utf8")).toContain("Kim Muster");

      // Release checks: only approved values and image copies in the web root; no CV file, manifest, PDF or reference photo.
      const checkRelease = (id: string) => {
        const dir = join(site, "releases", id);
        const names = readdirSync(dir);
        const favicon = "favicon-z6wj4qdb.svg";
        expect(readFileSync(join(dir, favicon))).toEqual(readFileSync(join(ROOT, "favicon.svg")));
        expect(names.filter((name) => name !== favicon && !/^(index\.html|[\w-]+\.(js|css|woff2)|(portrait|journey)-[0-9a-f]{8}\.png|deployment-(commit|release)\.txt)$/.test(name))).toEqual([]);
        for (const name of names) {
          const bytes = readFileSync(join(dir, name));
          expect({ name, intern: bytes.includes("INTERN") }).toEqual({ name, intern: false });
          expect(hash(bytes)).not.toBe(hash(reference));
        }
        expect(readFileSync(join(dir, "deployment-release.txt"), "utf8")).toBe(`${id}\n`);
        return readFileSync(join(dir, "index.html"), "utf8");
      };
      const active = () => readlinkSync(join(site, "current")).replace("releases/", "");

      // First deployment: exactly the approved data revision.
      const deployA = tool(codeA, "server/site.ts", "deploy", first, "--expect", revision);
      expect(deployA.code).toBe(0);
      expect(deployA.output).toMatch(/Vorrendern: Bild der Startseite: portrait\.png \(1800 × 1200 px\) als portrait-[0-9a-f]{8}\.png\./);
      expect(active()).toBe(`${first}-${revision}`);
      expect(checkRelease(active())).toBe(readFileSync(join(preview, "index.html"), "utf8"));
      expect(deployA.output).not.toContain("INTERN");

      // Second deployment with new code and the same data.
      expect(tool(codeB, "server/site.ts", "deploy", second).code).toBe(0);
      expect(active()).toBe(`${second}-${revision}`);
      checkRelease(active());
      expect(treeState(store)).toEqual(before);

      // A data change with the same commit gets a release of its own.
      writeCv("Kim M. Muster");
      const changedState = treeState(store);
      const changed = tool(codeB, "server/site.ts", "deploy", second);
      expect(changed.code).toBe(0);
      const changedId = active();
      expect(changedId).toStartWith(`${second}-`);
      expect(changedId).not.toBe(`${second}-${revision}`);
      expect(checkRelease(changedId)).toContain("Kim M. Muster");

      // A failing build (a portrait without transparency, which only the build checks) keeps the website and the data.
      writeFileSync(join(store, "published", "portrait.png"), pngHeader(1800, 1200, 2));
      const brokenState = treeState(store);
      const failed = tool(codeB, "server/site.ts", "deploy", second);
      expect(failed.code).toBe(1);
      expect(failed.output).toContain("Der Build ist fehlgeschlagen");
      // The build names the portrait without the path of the temporary data copy, which could spell out the account.
      expect(failed.output).toContain("Das Bild der Startseite portrait.png wurde nicht übernommen. Das Bild braucht einen transparenten Hintergrund (Alphakanal).");
      expect(failed.output).not.toMatch(new RegExp("its-me-site-\\w+/portrait\\.png"));
      expect(active()).toBe(changedId);
      expect(readdirSync(join(site, "releases")).sort()).toEqual([`${first}-${revision}`, `${second}-${revision}`, changedId].sort());
      expect(treeState(store)).toEqual(brokenState);
      writeFileSync(join(store, "published", "portrait.png"), portrait);
      expect(treeState(store)).toEqual(changedState);

      // Rollback to the release before, without a build and without reading the data store.
      const rollback = tool(codeB, "server/site.ts", "rollback");
      expect(rollback.code).toBe(0);
      expect(active()).toBe(`${second}-${revision}`);
      expect(readFileSync(join(site, "current", "index.html"), "utf8")).not.toContain("Kim M. Muster");
      expect(tool(codeB, "server/site.ts", "releases").output).toContain(`- ${changedId}: Code ${second.slice(0, 12)}, Daten ${changedId.slice(41)} (vorheriges)`);
      expect(treeState(store)).toEqual(changedState);

      // Backup with approvals and private originals, restored into a separate folder with the same checksums.
      const backup = join(TEMP, "sicherung");
      expect(tool(codeB, "server/site.ts", "backup", backup).code).toBe(0);
      const restored = join(TEMP, "wiederhergestellt");
      const restore = tool(codeB, "server/site.ts", "restore", backup, restored);
      expect(restore.code).toBe(0);
      expect(contents(restored)).toEqual(contents(store));
      expect(run([process.execPath, "server/site.ts", "check"], codeB, { ...env, SITE_DATA_DIR: restored }).output).toContain(`Datenstand ${changedId.slice(41)}`);
      expect(treeState(store)).toEqual(changedState);
    },
    180_000,
  );
});
