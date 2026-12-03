import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";

// Qdrant is an internal service without a published port that only the backend can reach. Local data and the server
// configuration stay out of Git, build and deployment. These tests hold compose.yaml, CI and the ignore rules to that.
// Whether Qdrant is actually reachable is checked by the integration test under server/.
const ROOT = resolve(import.meta.dir, "..");

type Service = {
  image: string;
  command?: string[];
  ports?: unknown;
  expose?: string[];
  environment?: Record<string, string>;
  volumes?: (string | { type: string; source: string; target: string; read_only?: boolean })[];
  networks?: string[];
};
type Compose = {
  services: Record<string, Service>;
  networks: Record<string, { internal?: boolean; driver_opts?: Record<string, string> }>;
  volumes: Record<string, unknown>;
};
type Workflow = {
  jobs: Record<
    string,
    {
      container?: { image: string };
      services?: Record<string, { image: string; env?: Record<string, string>; ports?: unknown; options?: string }>;
      env?: Record<string, string>;
      steps: { uses?: string; run?: string }[];
    }
  >;
};

function readYaml<T>(path: string): T {
  return Bun.YAML.parse(readFileSync(join(ROOT, path), "utf8")) as T;
}

const compose = readYaml<Compose>("compose.yaml");
const workflow = readYaml<Workflow>(".github/workflows/ci.yml");

/** Patterns for local data and credentials that must reach neither Git nor a deployment. */
const LOCAL_DATA_PATTERNS = [".env", ".env.*", "!.env.example", "/data/", "*.jsonl", "*.snapshot", "embeddings/", "*.npy", "*.faiss", "qdrant_storage/", "/storage/", "/snapshots/"];

/** Number words the documentation uses to state the number of CI jobs. */
const COUNT_WORDS: Record<string, number> = { two: 2, three: 3, four: 4, five: 5 };

describe("Qdrant als interner Dienst (compose.yaml)", () => {
  test("es gibt genau Qdrant und das Backend, und kein Dienst veröffentlicht einen Port", () => {
    expect(Object.keys(compose.services).sort()).toEqual(["backend", "qdrant"]);
    for (const service of Object.values(compose.services)) expect(service.ports).toBeUndefined();
    expect(compose.services.qdrant.expose).toEqual(["6333"]);
  });

  test("Qdrant hängt nur im internen, vom Rechner isolierten Netz, das er allein mit dem Backend teilt", () => {
    expect(compose.services.qdrant.networks).toEqual(["qdrant-intern"]);
    expect(compose.networks["qdrant-intern"]).toEqual({
      internal: true,
      driver_opts: { "com.docker.network.bridge.gateway_mode_ipv4": "isolated", "com.docker.network.bridge.gateway_mode_ipv6": "isolated" },
    });
    const members = Object.entries(compose.services).filter(([, service]) => service.networks?.includes("qdrant-intern"));
    expect(members.map(([name]) => name).sort()).toEqual(["backend", "qdrant"]);
  });

  test("Qdrant verlangt einen Schlüssel aus der lokalen Konfiguration und sendet keine Telemetrie", () => {
    expect(compose.services.qdrant.image).toMatch(/^qdrant\/qdrant:v\d+\.\d+\.\d+$/);
    expect(compose.services.qdrant.environment?.QDRANT__SERVICE__API_KEY).toStartWith("${QDRANT_API_KEY:?");
    expect(compose.services.qdrant.environment?.QDRANT__TELEMETRY_DISABLED).toBe("true");
  });

  test("Datenspeicher und Snapshots liegen in benannten Volumes außerhalb des Git-Arbeitsbaums", () => {
    const volumes = compose.services.qdrant.volumes ?? [];
    expect(volumes).toEqual(["qdrant-storage:/qdrant/storage", "qdrant-snapshots:/qdrant/snapshots"]);
    for (const volume of volumes) expect(Object.keys(compose.volumes)).toContain(String(volume).split(":")[0]);
  });

  test("das Backend verbindet sich über seine Konfiguration und sieht nur den eigenen Code und das Verzeichnis der Lebenslaufdatei", () => {
    const backend = compose.services.backend;
    const bunVersion = (JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as { packageManager: string }).packageManager.replace("bun@", "");
    expect(backend.image).toBe(`oven/bun:${bunVersion}-slim`);
    expect(backend.command).toEqual(["bun", "server/main.ts"]);
    expect(backend.environment?.QDRANT_URL).toBe("http://qdrant:6333");
    expect(backend.environment?.QDRANT_API_KEY).toStartWith("${QDRANT_API_KEY:?");
    // Your own CV file comes read-only from CV_DIR; without CV_DIR, CV_FILE stays empty and the template applies.
    expect(backend.environment?.CV_FILE).toBe("${CV_DIR:+/data/cv.jsonl}");
    expect(backend.volumes).toEqual(["./server:/app/server:ro", { type: "bind", source: "${CV_DIR:-./server/examples}", target: "/data", read_only: true }]);
  });
});

describe("Integration in der CI (.github/workflows/ci.yml)", () => {
  const job = workflow.jobs.integration;

  test("der Job testet das Backend mit einer leeren Qdrant-Instanz ohne veröffentlichten Port", () => {
    expect(job.container?.image).toBe(compose.services.backend.image);
    expect(Object.keys(job.services ?? {})).toEqual(["qdrant"]);
    const qdrant = job.services?.qdrant;
    expect(qdrant?.image).toBe(compose.services.qdrant.image);
    expect(qdrant?.ports).toBeUndefined();
    expect(qdrant?.options).toContain("--health-cmd");
    expect(qdrant?.env?.QDRANT__TELEMETRY_DISABLED).toBe("true");
    expect(job.env?.QDRANT_URL).toBe("http://qdrant:6333");
    expect(job.env?.QDRANT_API_KEY).toBe(qdrant?.env?.QDRANT__SERVICE__API_KEY);
    expect(job.steps.map((step) => step.run).filter(Boolean)).toEqual(["bun server/main.ts", "bun test ./server"]);
    // Without CV_FILE the start loads the fictional template; the import tests create their own fictional files.
    expect(job.env?.CV_FILE).toBeUndefined();
  });

  test("kein Job veröffentlicht Ports von Service-Containern", () => {
    for (const entry of Object.values(workflow.jobs)) {
      for (const service of Object.values(entry.services ?? {})) expect(service.ports).toBeUndefined();
    }
  });

  // Without uploaded artifacts, only the log remains from a run. That way neither Qdrant data nor snapshots, exports or
  // reports with test data leave CI. Every additional action is a deliberate decision.
  test("kein Job lädt Artefakte hoch: die CI nutzt nur den Checkout und die Einrichtung von Bun", () => {
    const actions = Object.values(workflow.jobs).flatMap((entry) => entry.steps.flatMap((step) => (step.uses === undefined ? [] : [step.uses.split("@")[0]])));
    expect(actions.length).toBeGreaterThan(0);
    expect([...new Set(actions)].sort()).toEqual(["actions/checkout", "oven-sh/setup-bun"]);
  });

  test("docs/Configuration.md, Abschnitt 7 beschreibt genau die Jobs der CI", () => {
    const docs = readFileSync(join(ROOT, "docs/Configuration.md"), "utf8");
    const section = /^## 7\. [^\n]*\n([\s\S]*?)^## /m.exec(docs)?.[1] ?? "";
    const jobs = Object.keys(workflow.jobs).sort();
    expect(Array.from(section.matchAll(/^Job `([\w-]+)`/gm), (match) => match[1]).sort()).toEqual(jobs);
    const count = /in (\p{L}+) jobs/u.exec(section)?.[1] ?? "";
    expect({ count, jobs: COUNT_WORDS[count] }).toEqual({ count, jobs: jobs.length });
  });
});

describe("Lokale Daten bleiben außerhalb von Git, Build und Deployment", () => {
  function ignored(path: string): boolean {
    const result = Bun.spawnSync({ cmd: ["git", "check-ignore", "--quiet", "--no-index", path], cwd: ROOT, stdout: "ignore", stderr: "pipe" });
    if (result.exitCode > 1) throw new Error(`git check-ignore: ${result.stderr.toString()}`);
    return result.exitCode === 0;
  }

  test("Git ignoriert Serverkonfiguration, Quelldateien, Exporte, Snapshots und den Qdrant-Datenspeicher", () => {
    for (const path of [
      ".env",
      ".env.local",
      "data/quellen/lebenslauf.jsonl",
      "data/cv.jsonl",
      "server/examples/cv.jsonl",
      "embeddings/lebenslauf.bin",
      "index/vektoren.npy",
      "index/lebenslauf.faiss",
      "data/exporte/wissensbasis.json",
      "data/snapshots/wissensbasis.snapshot",
      "notizen/quellen.jsonl",
      "server/quellen.jsonl",
      "export/wissensbasis.snapshot",
      "qdrant_storage/collections/beispiel/segment",
      "storage/raft_state.json",
      "snapshots/wissensbasis.snapshot",
    ]) {
      expect({ path, ignored: ignored(path) }).toEqual({ path, ignored: true });
    }
  });

  test("Vorlagen, Infrastruktur und Backend-Code bleiben versioniert", () => {
    for (const path of [".env.example", "compose.yaml", ".vercelignore", "server/main.ts", "server/qdrant.integration.test.ts", "server/examples/cv.example.jsonl"]) {
      expect({ path, ignored: ignored(path) }).toEqual({ path, ignored: false });
    }
  });

  test(".gitignore und .vercelignore nennen dieselben Muster für lokale Daten", () => {
    for (const file of [".gitignore", ".vercelignore"]) {
      const lines = readFileSync(join(ROOT, file), "utf8").split("\n");
      for (const pattern of LOCAL_DATA_PATTERNS) expect({ file, pattern, listed: lines.includes(pattern) }).toEqual({ file, pattern, listed: true });
    }
  });

  // The portrait for the start page shows a real person. It stays out of Git but is part of the delivered page, so a
  // deployment from the working copy takes it into the build like the rest of the site.
  test("ein eigenes Bild unter assets/ gelangt nicht in Git, wohl aber in den Build", () => {
    for (const path of ["assets/portrait.webp", "assets/portrait.png", "assets/entwurf/portrait.png"]) expect({ path, ignored: ignored(path) }).toEqual({ path, ignored: true });
    expect(ignored("src/assets/symbol.svg")).toBe(false);
    expect(readFileSync(join(ROOT, ".gitignore"), "utf8").split("\n")).toContain("/assets/");
    expect(readFileSync(join(ROOT, ".vercelignore"), "utf8")).not.toContain("assets");
  });

  // Temporary files belong outside the repository. The only allowed folder inside the working tree is tmp/ at the root,
  // and neither Git nor a Vercel upload may pick it up. A folder named tmp deeper in the tree stays a normal path.
  test("temporäre Dateien unter tmp/ am Repository-Stamm gelangen weder in Git noch in ein Deployment", () => {
    for (const path of ["tmp/notiz.txt", "tmp/aufnahmen/startansicht.png"]) expect({ path, ignored: ignored(path) }).toEqual({ path, ignored: true });
    expect(ignored("src/tmp/modul.ts")).toBe(false);
    for (const file of [".gitignore", ".vercelignore"]) {
      expect({ file, listed: readFileSync(join(ROOT, file), "utf8").split("\n").includes("/tmp/") }).toEqual({ file, listed: true });
    }
  });

  test("die Vorlage .env.example enthält nur fiktive Werte und keine Dienstadresse", () => {
    const entries = readFileSync(join(ROOT, ".env.example"), "utf8")
      .split("\n")
      .filter((line) => line.trim() !== "" && !line.startsWith("#"))
      .map((line) => line.split("="));
    expect(entries).toEqual([
      ["QDRANT_API_KEY", "beispiel-schluessel-bitte-ersetzen"],
      ["QDRANT_TIMEOUT_MS", "2000"],
    ]);
  });

  test("der Anwendungscode der Seite bindet weder Backend noch lokale Daten ein", () => {
    const sources = Array.from(new Bun.Glob("src/**/*.{ts,tsx,css}").scanSync({ cwd: ROOT }));
    expect(sources.length).toBeGreaterThan(0);
    for (const file of sources) {
      const content = readFileSync(join(ROOT, file), "utf8");
      expect({ file, imports: /(?:from|import)\s*\(?\s*["'][^"']*(?:\/server\/|\/data\/|\.env|\.jsonl)/.test(content) }).toEqual({ file, imports: false });
    }
    expect(readFileSync(join(ROOT, "index.html"), "utf8")).not.toMatch(/server\/|data\/|\.jsonl|\.env/);
  });
});
