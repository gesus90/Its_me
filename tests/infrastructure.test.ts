import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";

// Qdrant ist ein interner Dienst ohne veröffentlichten Port, den nur das Backend erreicht. Lokale Daten und die
// Serverkonfiguration bleiben außerhalb von Git, Build und Deployment. Diese Tests halten compose.yaml, die CI und die
// Ignorier-Regeln daran fest. Ob Qdrant tatsächlich erreichbar ist, prüft der Integrationstest unter server/.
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

/** Muster für lokale Daten und Zugangsdaten, die weder in Git noch in ein Deployment gelangen. */
const LOCAL_DATA_PATTERNS = [".env", ".env.*", "!.env.example", "/data/", "*.jsonl", "*.snapshot", "embeddings/", "*.npy", "*.faiss", "qdrant_storage/", "/storage/", "/snapshots/"];

/** Zahlwörter, mit denen die Dokumentation die Zahl der CI-Jobs nennt. */
const COUNT_WORDS: Record<string, number> = { zwei: 2, drei: 3, vier: 4, fünf: 5 };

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
    // Die eigene Lebenslaufdatei kommt schreibgeschützt aus CV_DIR; ohne CV_DIR bleibt CV_FILE leer und es gilt die Vorlage.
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
    // Ohne CV_FILE lädt der Start die fiktive Vorlage; die Tests des Imports legen eigene fiktive Dateien an.
    expect(job.env?.CV_FILE).toBeUndefined();
  });

  test("kein Job veröffentlicht Ports von Service-Containern", () => {
    for (const entry of Object.values(workflow.jobs)) {
      for (const service of Object.values(entry.services ?? {})) expect(service.ports).toBeUndefined();
    }
  });

  // Ohne hochgeladene Artefakte bleibt von einem Lauf nur das Protokoll. So gelangen weder Qdrant-Daten noch Snapshots,
  // Exporte oder Berichte mit Testdaten aus der CI hinaus. Jede weitere Action ist eine bewusste Entscheidung.
  test("kein Job lädt Artefakte hoch: die CI nutzt nur den Checkout und die Einrichtung von Bun", () => {
    const actions = Object.values(workflow.jobs).flatMap((entry) => entry.steps.flatMap((step) => (step.uses === undefined ? [] : [step.uses.split("@")[0]])));
    expect(actions.length).toBeGreaterThan(0);
    expect([...new Set(actions)].sort()).toEqual(["actions/checkout", "oven-sh/setup-bun"]);
  });

  test("docs/Konfiguration.md, Abschnitt 7 beschreibt genau die Jobs der CI", () => {
    const docs = readFileSync(join(ROOT, "docs/Konfiguration.md"), "utf8");
    const section = /^## 7\. [^\n]*\n([\s\S]*?)^## /m.exec(docs)?.[1] ?? "";
    const jobs = Object.keys(workflow.jobs).sort();
    expect(Array.from(section.matchAll(/^Job `([\w-]+)`/gm), (match) => match[1]).sort()).toEqual(jobs);
    const count = /in (\p{L}+) Jobs/u.exec(section)?.[1] ?? "";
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
