import { afterAll, describe, expect, test } from "bun:test";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { EXAMPLE_NAME } from "../src/demoData";
import { profileFor, sampleProfile } from "../src/profile";
import { UI_TEXTS } from "../src/texts";

// Template and protection of the CV data from the site's point of view. Validation of the records themselves belongs to
// the backend (server/cv.test.ts). Here the point is that the site shows the template's example name as such, that the
// build takes over only the approved display name from a file of your own, and that neither the file itself nor the
// template ends up in Git or the static build.
const ROOT = resolve(import.meta.dir, "..");
const TEMPLATE = "server/examples/cv.example.jsonl";
const DOCS = "docs/CVData.md";
const TEMP = mkdtempSync(join(tmpdir(), "its-me-cvdata-"));

type Line = Record<string, unknown>;

function templateLines(): Line[] {
  return readFileSync(join(ROOT, TEMPLATE), "utf8")
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => JSON.parse(line) as Line);
}

function run(cmd: string[], cwd: string, env: Record<string, string | undefined> = process.env) {
  const result = Bun.spawnSync({ cmd, cwd, env, stdout: "pipe", stderr: "pipe" });
  if (result.exitCode !== 0) throw new Error(`${cmd.join(" ")}: ${result.stderr.toString()}`);
  return result.stdout.toString();
}

function filesBelow(directory: string): string[] {
  return readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));
}

afterAll(() => rmSync(TEMP, { recursive: true, force: true }));

describe("Vorlage der Lebenslaufdaten", () => {
  test("jede Zeile ist ein vollständiger JSON-Datensatz in UTF-8, alle Typen kommen vor", () => {
    const bytes = readFileSync(join(ROOT, TEMPLATE));
    expect(new TextDecoder("utf-8", { fatal: true }).decode(bytes)).toEndWith("}\n");
    const types = templateLines().map((line) => line.type);
    expect(new Set(types)).toEqual(new Set(["profile", "station", "skill", "project", "faq"]));
    expect(types.filter((type) => type === "profile")).toHaveLength(1);
  });

  test("die Vorlage ist fiktiv und gibt den Beispielnamen nicht zur Veröffentlichung frei", () => {
    const profile = templateLines().find((line) => line.type === "profile");
    expect(profile).toMatchObject({ name: EXAMPLE_NAME, displayName: EXAMPLE_NAME, publish: { displayName: false } });
    // The backend constant for the build is compared with the same template in server/startPage.test.ts.
    expect(EXAMPLE_NAME).toBe("Max Beispiel");
    for (const line of templateLines()) {
      // Source addresses of work samples point only to the reserved example domain; no other address, mail or phone number.
      const text = JSON.stringify(line).replace(/"sourceUrl":"https:\/\/example\.org\/[a-z0-9-]+"/g, "");
      expect(text).not.toMatch(/@|https?:\/\/|example\.|\+?\d[\d ()/-]{7,}\d/);
    }
  });

  test("die Seite zeigt Beispieldaten gekennzeichnet und den Beispielnamen der Vorlage nur als Beispiel", () => {
    for (const language of ["de", "en"] as const) {
      // The sample profile carries the example name only together with the "Beispieldaten" pill and calls itself fictional.
      expect(sampleProfile(language)).toMatchObject({ sample: true, name: EXAMPLE_NAME });
      expect(sampleProfile(language).summary).toMatch(/^(Fiktives Profil|Fictional profile):/);
      expect(JSON.stringify({ ...sampleProfile(language), name: null })).not.toContain(EXAMPLE_NAME);
      // Areas and the profile for a file of your own never name the example name.
      expect(JSON.stringify(UI_TEXTS[language].contact)).not.toContain(EXAMPLE_NAME);
      for (const name of [{ kind: "approved", displayName: "Anna Muster" }, { kind: "neutral" }] as const) {
        expect(JSON.stringify(profileFor(language, name))).not.toContain(EXAMPLE_NAME);
        expect(profileFor(language, name).sample).toBe(false);
      }
    }
  });

  test("die Dokumentation nennt jeden Typ und jedes Feld der Vorlage", () => {
    const docs = readFileSync(join(ROOT, DOCS), "utf8");
    for (const line of templateLines()) {
      for (const field of Object.keys(line)) expect({ type: line.type, field, documented: docs.includes(`\`${field}\``) }).toEqual({ type: line.type, field, documented: true });
      expect(docs).toContain(`\`${String(line.type)}\``);
    }
    expect(docs).toContain("CV_FILE");
    expect(docs).toContain(TEMPLATE);
  });
});

describe("Lebenslaufdaten bleiben außerhalb von Git und Build", () => {
  // A copy of the files Git would pick up, with a fictional file of your own in the working tree (data/cv.jsonl) and
  // another one outside it that CV_FILE points to during the build. The build runs via `bun run build`, exactly as in CI.
  // Only the approved display name of the file in CV_FILE may reach the build; every other value stays outside.
  const copy = join(TEMP, "abbild");
  const outside = join(TEMP, "ausserhalb", "cv.jsonl");
  const unapproved = join(TEMP, "ausserhalb", "ohne-freigabe.jsonl");
  const withProfile = join(TEMP, "ausserhalb", "mit-profil.jsonl");
  const MARKERS = ["FIKTIV-LOKAL-7f3a", "FIKTIV-AUSSERHALB-91c2", "FIKTIV-OHNE-FREIGABE-5d0e", "FIKTIV-NICHT-FUER-DAS-PROFIL-3b8a"];
  // Approved for the profile, so these values have to reach the HTML of the third build.
  const PROFILE_VALUES = ["Zielrolle-Probe", "Kurzprofil-Probe", "Stärke-Probe", "Stärketext-Probe", "Projekt-Probe", "Beitrag-Probe", "Ergebnis-Probe", "Projekttext-Probe"];
  const APPROVED_NAME = "Anna Muster-Probe";

  test(
    "eine eigene Datei fehlt in Git und im statischen Build, nur ihr freigegebener Anzeigename erreicht das HTML",
    () => {
      const files = run(["git", "ls-files", "-z", "--cached", "--others", "--exclude-standard"], ROOT)
        .split("\0")
        .filter((path) => path !== "" && existsSync(join(ROOT, path)));
      expect(files).toContain(TEMPLATE);
      for (const path of files) {
        mkdirSync(dirname(join(copy, path)), { recursive: true });
        cpSync(join(ROOT, path), join(copy, path));
      }
      symlinkSync(join(ROOT, "node_modules"), join(copy, "node_modules"));
      const profile = (marker: string, displayName: string, approved: boolean) =>
        JSON.stringify({ type: "profile", id: "profil", name: marker, displayName, publish: { displayName: approved }, title: marker, location: marker, summary: marker }) + "\n";
      mkdirSync(join(copy, "data"));
      writeFileSync(join(copy, "data", "cv.jsonl"), profile(MARKERS[0], MARKERS[0], true));
      mkdirSync(dirname(outside));
      writeFileSync(outside, profile(MARKERS[1], APPROVED_NAME, true));
      writeFileSync(unapproved, profile(MARKERS[2], MARKERS[2], false));
      // A file with approved and unapproved profile content; records approved only for the chat stay out of the profile.
      const hidden = MARKERS[3];
      const lines = [
        { type: "profile", id: "profil", name: hidden, displayName: APPROVED_NAME, title: hidden, targetRole: PROFILE_VALUES[0], location: hidden, summary: PROFILE_VALUES[1], availability: hidden, strengths: ["staerke-intern", "staerke-frei"], workSamples: ["projekt-intern", "projekt-frei"], publish: { displayName: true, targetRole: true, summary: true, chat: true } },
        { type: "skill", id: "staerke-frei", name: PROFILE_VALUES[2], summary: PROFILE_VALUES[3], evidence: ["projekt-intern", "projekt-frei"], publish: { profile: true } },
        { type: "skill", id: "staerke-intern", name: hidden, summary: hidden, publish: { chat: true } },
        { type: "project", id: "projekt-frei", title: PROFILE_VALUES[4], summary: PROFILE_VALUES[7], contribution: PROFILE_VALUES[5], result: PROFILE_VALUES[6], publish: { profile: true } },
        { type: "project", id: "projekt-intern", title: hidden, summary: hidden, contribution: hidden, result: hidden, sourceUrl: `https://example.org/${hidden.toLowerCase()}`, publish: { chat: true } },
      ];
      writeFileSync(withProfile, lines.map((line) => JSON.stringify(line)).join("\n") + "\n");

      // Git picks up the template, but not your own file under data/.
      run(["git", "init", "--quiet"], copy);
      run(["git", "add", "--all"], copy);
      const staged = run(["git", "ls-files"], copy).split("\n");
      expect(staged).toContain(TEMPLATE);
      expect(staged.filter((path) => path.endsWith(".jsonl"))).toEqual([TEMPLATE]);

      // Longer texts that only appear in the template. Short names such as "TypeScript" also appear on the site.
      const templateOnly = templateLines().flatMap((line) => [line.summary, line.description, line.answer].filter((text) => typeof text === "string"));
      expect(templateOnly.length).toBeGreaterThan(4);
      function build(cvFile: string) {
        run([process.execPath, "run", "build"], copy, { ...process.env, CV_FILE: cvFile });
        const built = filesBelow(join(copy, "dist"));
        expect(built.some((path) => path.endsWith("index.html"))).toBe(true);
        expect(built.filter((path) => /\.(jsonl|env|snapshot)$/.test(path))).toEqual([]);
        for (const path of built) {
          const content = readFileSync(path, "utf8");
          for (const marker of MARKERS) expect({ path, marker, found: content.includes(marker) }).toEqual({ path, marker, found: false });
          for (const id of ["staerke-intern", "projekt-intern", "staerke-frei", "projekt-frei"]) expect({ path, id, found: content.includes(id) }).toEqual({ path, id, found: false });
          for (const text of templateOnly) expect({ path, text, found: content.includes(text) }).toEqual({ path, text, found: false });
        }
        return readFileSync(join(copy, "dist", "index.html"), "utf8");
      }

      // With an approved name, the delivered HTML names it in the title, without the sample data pill.
      const approvedPage = build(outside);
      expect(approvedPage).toContain(`data-start-name="approved" data-display-name="${APPROVED_NAME}"`);
      expect(approvedPage).toContain(`<span class="spec">${APPROVED_NAME}</span>`);
      expect(approvedPage).toContain(`<title>Its me! – ${APPROVED_NAME}: chat, profile, projects and experience (test preview)</title>`);
      expect(approvedPage).not.toContain("dot dot-sample");
      expect(approvedPage).not.toContain(EXAMPLE_NAME);

      // Without an approval the title stays neutral and never shows the example name.
      const neutralPage = build(unapproved);
      expect(neutralPage).toContain('data-start-name="neutral"');
      expect(neutralPage).toContain('<h1 id="hero-title">Ask me anything.</h1>');
      expect(neutralPage).not.toContain(EXAMPLE_NAME);
      expect(neutralPage).not.toContain(APPROVED_NAME);
      expect(neutralPage).toContain('data-profile="{&quot;facts&quot;:{},&quot;strengths&quot;:[],&quot;samples&quot;:[],&quot;stations&quot;:[]}"');

      // Only the content approved for the profile reaches the HTML, in the markup and in the public data of the view.
      const profilePage = build(withProfile);
      for (const value of PROFILE_VALUES) expect({ value, found: profilePage.includes(value) }).toEqual({ value, found: true });
      expect(profilePage).toContain("data-profile=");
      expect(profilePage).not.toContain(EXAMPLE_NAME);
      expect(profilePage).not.toContain(MARKERS[3].toLowerCase());
    },
    120_000,
  );
});
