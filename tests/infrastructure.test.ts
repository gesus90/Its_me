import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";

// Qdrant is an internal service without a published port that only the backend services can reach. The local embedding
// model runs in its own internal network, the import starts only by hand. Local data and the server configuration stay
// out of Git, build and deployment. These tests hold compose.yaml, CI and the ignore rules to that. Whether Qdrant and
// the model are actually reachable is checked by the integration tests under server/.
const ROOT = resolve(import.meta.dir, "..");

type Service = {
  image: string;
  user?: string;
  profiles?: string[];
  entrypoint?: string[];
  command?: string[];
  restart?: string;
  ports?: unknown;
  expose?: string[];
  environment?: Record<string, string>;
  volumes?: (string | { type: string; source: string; target: string; read_only?: boolean; bind?: { create_host_path?: boolean } })[];
  networks?: string[];
  security_opt?: string[];
  depends_on?: Record<string, { condition: string }>;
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

const ISOLATED = {
  internal: true,
  driver_opts: { "com.docker.network.bridge.gateway_mode_ipv4": "isolated", "com.docker.network.bridge.gateway_mode_ipv6": "isolated" },
};

function membersOf(network: string): string[] {
  return Object.entries(compose.services)
    .filter(([, service]) => service.networks?.includes(network))
    .map(([name]) => name)
    .sort();
}

describe("Qdrant als interner Dienst (compose.yaml)", () => {
  test("es gibt Qdrant, das Backend, die Dienste des Imports und des Chats; nur die Chat-API veröffentlicht einen Port, nur auf 127.0.0.1", () => {
    expect(Object.keys(compose.services).sort()).toEqual(["backend", "chat", "chat-benchmark", "embedding", "embedding-model", "llama-server", "qdrant", "rag-import"]);
    for (const [name, service] of Object.entries(compose.services)) {
      expect({ name, ports: service.ports }).toEqual({ name, ports: name === "chat" ? ["127.0.0.1:${CHAT_PORT:-8787}:8787"] : undefined });
    }
    expect(compose.services.qdrant.expose).toEqual(["6333"]);
    for (const service of Object.values(compose.services)) expect(service.security_opt).toEqual(["no-new-privileges:true"]);
  });

  test("Qdrant hängt nur im internen, vom Rechner isolierten Netz, das er allein mit den Backend-Diensten teilt", () => {
    expect(compose.services.qdrant.networks).toEqual(["qdrant-intern"]);
    expect(compose.networks["qdrant-intern"]).toEqual(ISOLATED);
    expect(membersOf("qdrant-intern")).toEqual(["backend", "chat", "chat-benchmark", "qdrant", "rag-import"]);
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

describe("Chat-API mit lokalem Antwortmodell (compose.yaml)", () => {
  const { chat, "llama-server": llama } = compose.services;

  test("die Chat-API läuft nur im Profil chat, mit dem Image des Backends, und liest den Datenordner nur lesend", () => {
    expect(chat.profiles).toEqual(["chat"]);
    expect(chat.image).toBe(compose.services.backend.image);
    expect(chat.command).toEqual(["bun", "server/chat.ts"]);
    expect(chat.environment).toMatchObject({ QDRANT_URL: "http://qdrant:6333", EMBEDDING_URL: "http://embedding:80", EMBEDDING_MODEL: "BAAI/bge-m3", RAG_DATA_DIR: "/data", CHAT_HOST: "0.0.0.0", CHAT_PORT: "8787" });
    // Model address, model ID and key come only from .env; there is no key of an external provider.
    expect(chat.environment).toMatchObject({ CHAT_MODEL_URL: "${CHAT_MODEL_URL:-}", CHAT_MODEL_ID: "${CHAT_MODEL_ID:-}", CHAT_MODEL_API_KEY: "${CHAT_MODEL_API_KEY:-}" });
    expect(Object.keys(chat.environment ?? {}).filter((key) => /OPENROUTER|OPENAI|API_KEY/.test(key))).toEqual(["QDRANT_API_KEY", "CHAT_MODEL_API_KEY"]);
    expect(chat.volumes).toEqual([
      "./server:/app/server:ro",
      { type: "bind", source: "${RAG_DATA_DIR:-~/.local/share/its-me/data}", target: "/data", read_only: true, bind: { create_host_path: false } },
    ]);
    expect(chat.depends_on).toEqual({ qdrant: { condition: "service_healthy" }, embedding: { condition: "service_healthy" } });
  });

  test("das Antwortmodell hängt nur im internen, isolierten Netz model-intern, das es allein mit der Chat-API und dem Benchmark teilt", () => {
    expect(chat.networks).toEqual(["qdrant-intern", "embedding-intern", "model-intern", "chat-web"]);
    expect(compose.networks["model-intern"]).toEqual(ISOLATED);
    expect(membersOf("model-intern")).toEqual(["chat", "chat-benchmark", "llama-server"]);
    // The normal network exists only for the port on 127.0.0.1; no other service is attached to it.
    expect(compose.networks["chat-web"]?.internal).toBeUndefined();
    expect(membersOf("chat-web")).toEqual(["chat"]);
  });

  test("das Beispiel llama-server ist festgelegt, liest das Modell nur lesend und übernimmt den Schlüssel der Chat-API", () => {
    expect(llama.profiles).toEqual(["chat-llama-server"]);
    expect(llama.image).toMatch(/^ghcr\.io\/ggml-org\/llama\.cpp:server-v\d+\.\d+\.\d+$/);
    expect(llama.networks).toEqual(["model-intern"]);
    expect(llama.expose).toEqual(["8080"]);
    expect(llama.command).toEqual(expect.arrayContaining(["--alias", "${CHAT_MODEL_ID:-lokales-modell}", "--no-webui", "--reasoning", "off"]));
    expect(llama.environment).toEqual({ LLAMA_API_KEY: "${CHAT_MODEL_API_KEY:-}" });
    expect(llama.volumes).toEqual([{ type: "bind", source: "${LLAMA_MODEL_DIR:-~/.local/share/its-me/models}", target: "/models", read_only: true, bind: { create_host_path: false } }]);
  });
});

describe("Lokaler Chat-Benchmark (compose.yaml)", () => {
  const { "chat-benchmark": benchmark, chat } = compose.services;

  test("der Benchmark startet nur von Hand im Profil benchmark, mit dem Image des Backends und ohne Port", () => {
    expect(benchmark.profiles).toEqual(["benchmark"]);
    expect(benchmark.image).toBe(compose.services.backend.image);
    expect(benchmark.entrypoint).toEqual(["bun", "server/chatBenchmark.ts"]);
    // Without a command it only shows the help; a run needs --endpoint and --model in the call.
    expect(benchmark.command).toBeUndefined();
    expect(benchmark.ports).toBeUndefined();
    expect(benchmark.restart).toBeUndefined();
    // It writes the reports as the owner of the benchmark folder, not as root.
    expect(benchmark.user).toBe("${CHAT_BENCHMARK_USER:-1000:1000}");
    expect(benchmark.depends_on).toEqual({ qdrant: { condition: "service_healthy" }, embedding: { condition: "service_healthy" } });
  });

  test("Adresse und Modell des Antwortmodells kommen nur aus dem Aufruf, Schwellen und Zeitlimit wie bei der Chat-API", () => {
    expect(benchmark.environment).toMatchObject({ QDRANT_URL: "http://qdrant:6333", EMBEDDING_URL: "http://embedding:80", EMBEDDING_MODEL: "BAAI/bge-m3", RAG_DATA_DIR: "/data", CHAT_BENCHMARK_DIR: "/benchmark" });
    expect(benchmark.environment?.CHAT_MODEL_URL).toBeUndefined();
    expect(benchmark.environment?.CHAT_MODEL_ID).toBeUndefined();
    expect(benchmark.environment?.RAG_COLLECTION).toBeUndefined();
    for (const key of ["CHAT_MODEL_API_KEY", "CHAT_MODEL_TIMEOUT_MS", "CHAT_MIN_SCORE", "CHAT_FAQ_SCORE", "CHAT_SOURCE_LANGUAGE", "QDRANT_API_KEY", "QDRANT_TIMEOUT_MS", "EMBEDDING_TIMEOUT_MS"]) {
      expect({ key, value: benchmark.environment?.[key] }).toEqual({ key, value: chat.environment?.[key] });
    }
    expect(Object.keys(benchmark.environment ?? {}).filter((key) => /OPENROUTER|OPENAI|API_KEY/.test(key))).toEqual(["QDRANT_API_KEY", "CHAT_MODEL_API_KEY"]);
  });

  test("der Benchmark liest den Datenordner nur lesend und schreibt nur in den Benchmark-Ordner außerhalb des Arbeitsbaums", () => {
    expect(benchmark.volumes).toEqual([
      "./server:/app/server:ro",
      { type: "bind", source: "${RAG_DATA_DIR:-~/.local/share/its-me/data}", target: "/data", read_only: true, bind: { create_host_path: false } },
      { type: "bind", source: "${CHAT_BENCHMARK_DIR:-~/.local/share/its-me/benchmark}", target: "/benchmark", bind: { create_host_path: false } },
    ]);
    expect(benchmark.networks).toEqual(["qdrant-intern", "embedding-intern", "model-intern"]);
    expect(membersOf("chat-web")).toEqual(["chat"]);
  });
});

describe("RAG-Import mit lokalem Embedding-Modell (compose.yaml)", () => {
  const { embedding, "embedding-model": download, "rag-import": importer, backend } = compose.services;

  test("das Embedding-Modell läuft im eigenen internen Netz, das es nur mit dem Import und der Chat-API teilt, und lädt nichts nach", () => {
    expect(embedding.image).toMatch(/^ghcr\.io\/huggingface\/text-embeddings-inference:cpu-\d+\.\d+$/);
    expect(embedding.networks).toEqual(["embedding-intern"]);
    expect(compose.networks["embedding-intern"]).toEqual(ISOLATED);
    expect(membersOf("embedding-intern")).toEqual(["chat", "chat-benchmark", "embedding", "rag-import"]);
    expect(embedding.expose).toEqual(["80"]);
    // A local path instead of a model name: the service reads only the files in the read-only volume.
    expect(embedding.command?.slice(0, 2)).toEqual(["--model-id", "/models/bge-m3"]);
    expect(embedding.volumes).toEqual(["embedding-models:/models:ro"]);
    expect(embedding.environment?.HF_HUB_OFFLINE).toBe("1");
    expect(Object.keys(compose.volumes)).toContain("embedding-models");
  });

  test("nur der einmalige Modell-Download hat Internet und sieht weder Qdrant noch eigene Daten", () => {
    expect(download.networks).toEqual(["model-download"]);
    expect(compose.networks["model-download"]?.internal).toBeUndefined();
    expect(membersOf("model-download")).toEqual(["embedding-model"]);
    expect(download.command).toEqual(["bun", "scripts/download-embedding-model.mjs", "/models"]);
    expect(download.volumes).toEqual([
      "./scripts/download-embedding-model.mjs:/app/scripts/download-embedding-model.mjs:ro",
      "./scripts/embedding-model.json:/app/scripts/embedding-model.json:ro",
      "embedding-models:/models",
    ]);
    expect(download.environment).toBeUndefined();
  });

  test("der Import liest den Datenordner nur lesend, verlangt, dass er existiert, und spricht nur lokale Dienste an", () => {
    const bunVersion = (JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as { packageManager: string }).packageManager.replace("bun@", "");
    expect(importer.image).toBe(`oven/bun:${bunVersion}-slim`);
    expect(download.image).toBe(importer.image);
    expect(importer.entrypoint).toEqual(["bun", "server/rag.ts"]);
    // Without arguments the service only previews; writing needs the ID of a previewed plan.
    expect(importer.command).toEqual(["preview"]);
    expect(importer.environment).toMatchObject({ QDRANT_URL: "http://qdrant:6333", EMBEDDING_URL: "http://embedding:80", EMBEDDING_MODEL: "BAAI/bge-m3", RAG_DATA_DIR: "/data" });
    expect(importer.environment?.QDRANT_API_KEY).toStartWith("${QDRANT_API_KEY:?");
    expect(Object.keys(importer.environment ?? {}).filter((key) => /OPENROUTER|OPENAI|API_KEY/.test(key))).toEqual(["QDRANT_API_KEY"]);
    expect(importer.volumes).toEqual([
      "./server:/app/server:ro",
      { type: "bind", source: "${RAG_DATA_DIR:-~/.local/share/its-me/data}", target: "/data", read_only: true, bind: { create_host_path: false } },
    ]);
    expect(importer.depends_on).toEqual({ qdrant: { condition: "service_healthy" }, embedding: { condition: "service_healthy" } });
  });

  test("nichts startet den Import von selbst: Profile, kein Neustart, der Backend-Start bleibt unverändert", () => {
    expect(embedding.profiles).toEqual(["rag", "chat", "benchmark"]);
    expect(importer.profiles).toEqual(["rag"]);
    expect(download.profiles).toEqual(["rag-setup"]);
    for (const service of Object.values(compose.services)) expect(service.restart).toBeUndefined();
    expect(backend.profiles).toBeUndefined();
    expect(compose.services.qdrant.profiles).toBeUndefined();
    expect(backend.command).toEqual(["bun", "server/main.ts"]);
  });

  test("das Modell ist auf Revision, Größe und SHA-256 jeder Datei festgelegt und passt zu compose.yaml", () => {
    const manifest = JSON.parse(readFileSync(join(ROOT, "scripts/embedding-model.json"), "utf8")) as { model: string; revision: string; directory: string; files: { path: string; size: number; sha256: string }[] };
    expect(manifest.model).toBe(importer.environment?.EMBEDDING_MODEL ?? "");
    expect(embedding.command?.[1]).toBe(`/models/${manifest.directory}`);
    expect(manifest.revision).toMatch(/^[0-9a-f]{40}$/);
    expect(manifest.files.length).toBeGreaterThan(0);
    for (const file of manifest.files) {
      expect(file.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(Number.isInteger(file.size) && file.size > 0).toBe(true);
      expect(file.path).not.toMatch(/^\/|\.\./);
    }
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
    // The RAG import test uses a simulated model on 127.0.0.1 in CI; there is no model download and no data directory.
    expect(job.env?.EMBEDDING_URL).toBeUndefined();
    expect(job.env?.RAG_DATA_DIR).toBeUndefined();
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
    // The settings of the import are documented as comments; without them the defaults of compose.yaml apply.
    const template = readFileSync(join(ROOT, ".env.example"), "utf8");
    for (const key of ["RAG_DATA_DIR", "RAG_COLLECTION", "EMBEDDING_TIMEOUT_MS"]) expect(template).toMatch(new RegExp(`^# ${key}=`, "m"));
    // So are the settings of the image tool for the journey; the key of an image service only as a placeholder.
    for (const key of ["TIMELINE_DIR", "IMAGE_PROVIDER", "IMAGE_API_URL", "IMAGE_MODEL", "IMAGE_API_KEY", "IMAGE_SIZE", "IMAGE_TIMEOUT_MS"]) expect(template).toMatch(new RegExp(`^# ${key}=`, "m"));
    expect(template).toContain("# IMAGE_API_KEY=<key-of-the-image-service>");
    // And the data store and the hosting directory of the release tool, both outside every repository.
    for (const key of ["SITE_DATA_DIR", "SITE_DIR"]) expect(template).toMatch(new RegExp(`^# ${key}=`, "m"));
    // And the chat API with examples for the three model services; the key of a model service only as a placeholder.
    for (const key of ["CHAT_PORT", "CHAT_MODEL_URL", "CHAT_MODEL_ID", "CHAT_MODEL_API_KEY", "CHAT_MODEL_TIMEOUT_MS", "CHAT_MIN_SCORE", "CHAT_FAQ_SCORE", "CHAT_SOURCE_LANGUAGE", "LLAMA_MODEL_DIR", "LLAMA_MODEL_FILE", "LLAMA_THREADS"]) {
      expect(template).toMatch(new RegExp(`^# ${key}=`, "m"));
    }
    for (const example of ["CHAT_MODEL_URL=http://llama-server:8080", "CHAT_MODEL_URL=http://ollama:11434", "CHAT_MODEL_URL=http://vllm:8000"]) expect(template).toContain(example);
    // And the folder of the chat benchmark with the owner its container runs as.
    for (const key of ["CHAT_BENCHMARK_DIR", "CHAT_BENCHMARK_USER"]) expect(template).toMatch(new RegExp(`^# ${key}=`, "m"));
    expect(template).toContain("# CHAT_MODEL_API_KEY=<key-of-the-model-service>");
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
