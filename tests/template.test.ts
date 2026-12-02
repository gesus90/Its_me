import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { DEMO_ANSWERS, SECTIONS } from "../src/demoData";
import { WORK_SAMPLES } from "../src/experience";

// Das Repository ist eine klonbare Vorlage. Diese Tests halten den Namen der Vorlage an allen sichtbaren Stellen gleich
// und verhindern, dass persönliche Repository-Adressen oder Pfade eines bestimmten Rechners in die Vorlage gelangen.
const ROOT = resolve(import.meta.dir, "..");
const SITE_NAME = "Its me!";
const BINARY = /\.(woff2?|png|jpe?g|gif|ico|webp)$/;

/** Alle eingecheckten Textdateien außer dieser Testdatei, die die gesuchten Muster selbst enthält. */
function trackedTextFiles() {
  const result = Bun.spawnSync({ cmd: ["git", "ls-files", "-z", "--cached"], cwd: ROOT, stdout: "pipe", stderr: "pipe" });
  if (result.exitCode !== 0) throw new Error(`git ls-files: ${result.stderr.toString()}`);
  return result.stdout
    .toString()
    .split("\0")
    .filter((path) => path !== "" && path !== "tests/template.test.ts" && !BINARY.test(path) && existsSync(join(ROOT, path)));
}

describe("Name der Vorlage", () => {
  test("Paketname, Dokumenttitel, Demo-Quelle, Projekte und erste Arbeitsprobe verwenden „Its me!“", () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as { name: string };
    expect(pkg.name).toBe("its-me");
    expect(readFileSync(join(ROOT, "bun.lock"), "utf8")).toContain('"name": "its-me"');

    const title = /<title>([^<]*)<\/title>/.exec(readFileSync(join(ROOT, "index.html"), "utf8"))?.[1] ?? "";
    expect(title).toStartWith(`${SITE_NAME} – `);

    const siteSources = DEMO_ANSWERS.flatMap((answer) => answer.sources).filter((source) => source.id === "its-me");
    expect(siteSources.length).toBeGreaterThan(0);
    for (const source of siteSources) expect(source.title).toBe(SITE_NAME);
    expect(SECTIONS.projekte.items[0].title).toBe(SITE_NAME);
    expect(WORK_SAMPLES[0].id).toBe("its-me");
    expect(WORK_SAMPLES[0].title).toBe(SITE_NAME);
  });

  test("die README beschreibt die Einrichtung eines eigenen Klons", () => {
    const readme = readFileSync(join(ROOT, "README.md"), "utf8");
    expect(readme).toStartWith("# Its me\n");
    expect(readme).toContain("## Eigenen Klon einrichten");
    expect(readme).toContain("git clone <Repository-URL> its-me");
  });
});

describe("Neutrale Vorlage", () => {
  test("eingecheckte Dateien enthalten weder den früheren Projektnamen noch persönliche Repository-Adressen oder Rechnerpfade", () => {
    const files = trackedTextFiles();
    expect(files).toContain("README.md");
    expect(files).toContain("src/demoData.ts");

    const rules: [string, RegExp][] = [
      ["früherer Projektname", /home-?page/i],
      ["Repository-Adresse mit festem Besitzer statt <owner>", /(?<!<owner>)\/Its_me\b/],
      ["Pfad eines bestimmten Rechners", /(?:^|[\s"'`(=])\/(?:home|Users)\/[\w.-]+/m],
      ["Windows-Benutzerpfad", /\b[A-Za-z]:\\Users\\/],
    ];
    const findings = files.flatMap((path) => {
      const text = readFileSync(join(ROOT, path), "utf8");
      return rules.filter(([, pattern]) => pattern.test(text)).map(([rule]) => `${path}: ${rule}`);
    });

    expect(findings).toEqual([]);
  });
});
