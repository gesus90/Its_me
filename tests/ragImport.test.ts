import { afterAll, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

// The RAG import from the repository's point of view: the OpenCode project skill calls exactly the documented,
// server-side commands and forbids reading source data, and the model download loads only pinned files. The import
// itself is tested in the backend (server/ragImport.test.ts, server/rag.integration.test.ts). These tests load no code
// from server/.
const ROOT = resolve(import.meta.dir, "..");
const SKILL = ".opencode/skills/rag-import/SKILL.md";
const TEMP = mkdtempSync(join(tmpdir(), "its-me-rag-repo-"));
const DOWNLOAD = join(ROOT, "scripts/download-embedding-model.mjs");

afterAll(() => rmSync(TEMP, { recursive: true, force: true }));

function frontmatter(text: string): Record<string, string> {
  const block = /^---\n([\s\S]*?)\n---\n/.exec(text)?.[1] ?? "";
  return Object.fromEntries(block.split("\n").map((line) => [line.slice(0, line.indexOf(":")), line.slice(line.indexOf(":") + 1).trim()]));
}

describe("Projekt-Skill für OpenCode", () => {
  const text = readFileSync(join(ROOT, SKILL), "utf8");

  test("liegt dort, wo OpenCode Projekt-Skills findet, mit Name und Beschreibung", () => {
    const meta = frontmatter(text);
    expect(meta.name).toBe("rag-import");
    expect(SKILL.split("/").at(-2)).toBe(meta.name);
    expect(meta.description.length).toBeGreaterThan(40);
    expect(meta.description).toContain("ONLY when the user explicitly asks");
    expect(readdirSync(join(ROOT, ".opencode", "skills")).sort()).toEqual(["profile-timeline", "rag-import"]);
  });

  test("ruft nur Vorschau und Anwenden des dokumentierten Importbefehls auf", () => {
    const commands = Array.from(text.matchAll(/`(docker compose [^`]+)`/g), (match) => match[1]);
    expect([...new Set(commands)]).toEqual(["docker compose run --rm --no-TTY rag-import preview", "docker compose run --rm --no-TTY rag-import apply <plan-id>"]);
    const docs = readFileSync(join(ROOT, "docs/Configuration.md"), "utf8");
    for (const command of commands) expect(docs).toContain(command);
    expect(text).toContain("Do not run `init`, `query` or any other command");
  });

  test("verbietet das Lesen der Quelldaten und verlangt eine ausdrückliche Freigabe vor dem Anwenden", () => {
    expect(text).toContain("Never look at source data.");
    for (const forbidden of ["`RAG_DATA_DIR`", "`*.jsonl`", "`.env`"]) expect(text).toContain(forbidden);
    expect(text).toContain("Never apply in the same turn as the preview");
    expect(text).toContain("Placing files in the data directory starts nothing.");
  });

  test("Git nimmt den Skill auf, es gibt keine weitere OpenCode-Konfiguration im Repository", () => {
    const result = Bun.spawnSync({ cmd: ["git", "check-ignore", "--quiet", "--no-index", SKILL], cwd: ROOT });
    expect(result.exitCode).toBe(1);
    expect(existsSync(join(ROOT, "opencode.json"))).toBe(false);
    expect(existsSync(join(ROOT, ".opencode", "opencode.json"))).toBe(false);
  });
});

describe("Einmaliger Download des lokalen Embedding-Modells", () => {
  // Fictional model files served from 127.0.0.1 instead of the real model, with their own manifest.
  const FILES: Record<string, string> = { "config.json": '{"fiktiv": true}', "onnx/model.onnx": "fiktive Gewichte ".repeat(200) };

  function manifest(name: string, files: Record<string, string> = FILES): string {
    const path = join(TEMP, `${name}.json`);
    const entries = Object.entries(files).map(([file, content]) => ({ path: file, size: Buffer.byteLength(content), sha256: new Bun.CryptoHasher("sha256").update(content).digest("hex") }));
    writeFileSync(path, JSON.stringify({ model: "fiktiv/modell", revision: "0".repeat(40), directory: "modell", files: entries }));
    return path;
  }

  function serve(contents: Record<string, string>) {
    const requests: string[] = [];
    const server = Bun.serve({
      hostname: "127.0.0.1",
      port: 0,
      fetch(request) {
        const path = new URL(request.url).pathname;
        requests.push(path);
        const file = path.replace(`/fiktiv/modell/resolve/${"0".repeat(40)}/`, "");
        return file in contents ? new Response(contents[file]) : new Response("fehlt", { status: 404 });
      },
    });
    return { url: `http://127.0.0.1:${server.port}`, requests, stop: () => server.stop(true) };
  }

  // Asynchronous, because the simulated provider runs in this process and has to answer while the script runs.
  async function run(target: string, manifestPath: string, url: string) {
    const child = Bun.spawn({ cmd: [process.execPath, DOWNLOAD, target, manifestPath, url], cwd: ROOT, stdout: "pipe", stderr: "pipe" });
    const [stdout, stderr, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
    return { code, output: stdout + stderr };
  }

  test("lädt fehlende Dateien, prüft Größe und SHA-256 und lässt vorhandene, passende Dateien ohne neuen Download", async () => {
    const server = serve(FILES);
    const target = join(TEMP, "volume-1");
    try {
      const first = await run(target, manifest("m1"), server.url);
      expect(first.code).toBe(0);
      expect(first.output).toContain("Embedding-Modell: config.json geladen (16 Bytes, SHA-256 geprüft).");
      expect(readFileSync(join(target, "modell", "onnx", "model.onnx"), "utf8")).toBe(FILES["onnx/model.onnx"]);
      expect(server.requests).toHaveLength(2);

      const second = await run(target, manifest("m1"), server.url);
      expect(second.code).toBe(0);
      expect(second.output).toContain("Embedding-Modell: onnx/model.onnx ist vorhanden und geprüft.");
      expect(server.requests).toHaveLength(2);
    } finally {
      server.stop();
    }
  });

  test("ein abweichender Download wird verworfen, eine abweichende vorhandene Datei bleibt unverändert", async () => {
    const server = serve({ ...FILES, "onnx/model.onnx": "veränderte Gewichte" });
    const target = join(TEMP, "volume-2");
    mkdirSync(join(target, "modell"), { recursive: true });
    writeFileSync(join(target, "modell", "config.json"), "eigene Änderung");
    try {
      const result = await run(target, manifest("m2"), server.url);
      expect(result.code).toBe(1);
      expect(result.output).toContain("Embedding-Modell: config.json ist vorhanden, weicht aber in Größe oder SHA-256 ab und bleibt unverändert.");
      expect(result.output).toContain("Embedding-Modell: onnx/model.onnx konnte nicht geladen werden (Größe 20 statt 3400 Bytes). Nichts wurde übernommen.");
      expect(result.output).toContain("2 von 2 Dateien fehlen oder weichen ab.");
      expect(readFileSync(join(target, "modell", "config.json"), "utf8")).toBe("eigene Änderung");
      expect(readdirSync(join(target, "modell", "onnx"))).toEqual([]);
    } finally {
      server.stop();
    }
  });

  test("falscher Hash, fehlende Datei beim Anbieter und fehlender Zielordner werden gemeldet", async () => {
    const server = serve({ "config.json": "x".repeat(16) });
    const target = join(TEMP, "volume-3");
    try {
      const result = await run(target, manifest("m3"), server.url);
      expect(result.code).toBe(1);
      expect(result.output).toContain("config.json konnte nicht geladen werden (SHA-256 weicht ab).");
      expect(result.output).toContain("onnx/model.onnx konnte nicht geladen werden (HTTP 404).");
      expect(existsSync(join(target, "modell", "config.json"))).toBe(false);
      expect(existsSync(join(target, "modell", "config.json.part"))).toBe(false);
    } finally {
      server.stop();
    }
    const usage = Bun.spawnSync({ cmd: [process.execPath, DOWNLOAD], cwd: ROOT, stderr: "pipe" });
    expect(usage.exitCode).toBe(2);
    expect(usage.stderr.toString()).toContain("Embedding-Modell: Zielordner fehlt.");
  });
});
