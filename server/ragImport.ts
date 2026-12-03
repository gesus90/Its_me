import { mkdir, readdir, stat } from "node:fs/promises";
import type { Environment } from "./config";
import { embedTexts } from "./embedding";
import { readDataDir, readRagConfig, type RagConfig } from "./ragConfig";
import { payloadFor } from "./ragEntries";
import { createCollection, deletePoints, readIndex, searchIndex, upsertPoints } from "./ragIndex";
import { buildPlan, count, countChanges, describePlan, type Change, type Plan } from "./ragPlan";
import { formatSourceProblem, readSources } from "./ragSources";
import type { Log } from "./start";

/**
 * Exit codes of the import: success, outage or rejection of Qdrant or the embedding model, configuration or call
 * invalid, sources invalid or unreadable, plan no longer matching the input.
 */
export const RAG_EXIT = { ok: 0, service: 1, config: 2, sources: 3, plan: 4 } as const;

/** Prefix of every line, so that the lines can be told apart from other output. */
const PREFIX = "RAG-Import:";

/** Fixed text for the availability check of the model in the preview. It contains no source data. */
export const PROBE_TEXT = "Verfügbarkeitsprüfung des lokalen Embedding-Modells";

/** Maximum length of a test question for `query`. */
export const MAX_QUESTION_LENGTH = 2000;

/** Number of hits `query` lists. */
export const QUERY_LIMIT = 3;

export const USAGE = [
  "Aufruf: bun server/rag.ts <befehl> (in compose.yaml: docker compose run --rm rag-import <befehl>)",
  "  init                          Datenordner außerhalb des Repositorys anlegen; vorhandene Dateien bleiben unverändert.",
  "  preview [--remove-missing]    Quellen prüfen und Änderungen am Index zeigen, ohne zu schreiben.",
  "  apply <plan> [--remove-missing]  Den freigegebenen Plan aus der Vorschau anwenden.",
  "  query <frage>                 Testfrage mit demselben lokalen Modell; zeigt nur technische IDs der Treffer.",
];

/**
 * Entry point of the import (`bun server/rag.ts`). Nothing happens on its own: placing files in the data directory
 * changes nothing, only `apply` with the ID of a previewed plan writes to Qdrant.
 */
export async function runRag(args: string[], env: Environment, log: Log): Promise<number> {
  const [command, ...rest] = args;
  const removeMissing = rest.includes("--remove-missing");
  const positional = rest.filter((arg) => arg !== "--remove-missing");
  if (command === "init" && rest.length === 0) return init(env, log);
  if (command === "preview" && positional.length === 0) return withConfig(env, log, (config) => preview(config, removeMissing, log));
  if (command === "apply" && positional.length === 1 && /^[0-9a-f]{16}$/.test(positional[0])) {
    return withConfig(env, log, (config) => apply(config, positional[0], removeMissing, log));
  }
  if (command === "query" && !removeMissing && positional.join(" ").trim() !== "") return withConfig(env, log, (config) => query(config, positional.join(" ").trim(), log));
  for (const line of USAGE) log.error(line);
  return RAG_EXIT.config;
}

async function withConfig(env: Environment, log: Log, run: (config: RagConfig) => Promise<number>): Promise<number> {
  const config = readRagConfig(env);
  if (!config.ok) {
    log.error(`${PREFIX} Konfiguration unvollständig. ${config.message}`);
    return RAG_EXIT.config;
  }
  return run(config.config);
}

/**
 * Creates the data directory if it is missing (only for the owner) and otherwise leaves it and every file in it
 * untouched. It contacts neither Qdrant nor the model, so a fresh installation has an empty index.
 */
async function init(env: Environment, log: Log): Promise<number> {
  const location = readDataDir(env);
  if (!location.ok) {
    log.error(`${PREFIX} Konfiguration unvollständig. ${location.message}`);
    return RAG_EXIT.config;
  }
  const label = (env.RAG_DATA_DIR?.trim() ?? "") === "" ? "Der Datenordner (Standard ~/.local/share/its-me/data)" : "Der Datenordner aus RAG_DATA_DIR";
  const info = await stat(location.dataDir).catch((error: unknown) => String((error as { code?: unknown }).code));
  if (typeof info !== "string") {
    if (!info.isDirectory()) {
      log.error(`${PREFIX} ${label} ist kein Ordner. Nichts wurde verändert.`);
      return RAG_EXIT.config;
    }
    const entries = await readdir(location.dataDir, { recursive: true, withFileTypes: true }).catch((error: unknown) => String((error as { code?: unknown }).code));
    if (typeof entries === "string") {
      log.error(`${PREFIX} ${label} ist nicht lesbar (${entries}). Nichts wurde verändert.`);
      return RAG_EXIT.config;
    }
    const files = entries.filter((entry) => !entry.isDirectory()).length;
    log.log(`${PREFIX} ${label} ist vorhanden und bleibt unverändert (${count(files, "Datei", "Dateien")}).`);
  } else if (info === "ENOENT") {
    const created = await mkdir(location.dataDir, { recursive: true, mode: 0o700 }).then(
      () => null,
      (error: unknown) => String((error as { code?: unknown }).code),
    );
    if (created !== null) {
      log.error(`${PREFIX} ${label} konnte nicht angelegt werden (${created}).`);
      return RAG_EXIT.config;
    }
    log.log(`${PREFIX} ${label} wurde leer angelegt. Der Index bleibt leer, bis ein Plan freigegeben und angewendet wird.`);
  } else {
    log.error(`${PREFIX} ${label} ist nicht lesbar (${info}).`);
    return RAG_EXIT.config;
  }
  log.log(`${PREFIX} Das Ablegen von Dateien startet keinen Import. Nächster Schritt: preview.`);
  return RAG_EXIT.ok;
}

type Prepared = { ok: true; plan: Plan; size: number } | { ok: false; code: number };

/**
 * Shared part of preview and apply: validate all sources, check the model, read the index and compare. Only read
 * requests reach Qdrant; the model only receives the fixed check text.
 */
async function prepare(config: RagConfig, removeMissing: boolean, log: Log): Promise<Prepared> {
  const sources = await readSources(config.dataDir, config.embedding.model);
  if (!sources.ok) {
    log.error(`${PREFIX} Quellen ungültig oder nicht lesbar, ${count(sources.total, "Fehler", "Fehler")}. Nichts wurde geschrieben, der Index bleibt unverändert:`);
    for (const problem of sources.problems) log.error(`- ${formatSourceProblem(problem)}`);
    if (sources.total > sources.problems.length) log.error(`- … und ${sources.total - sources.problems.length} weitere.`);
    return { ok: false, code: RAG_EXIT.sources };
  }

  const probe = await embedTexts(config.embedding, [PROBE_TEXT]);
  if (!probe.ok) {
    log.error(`${PREFIX} Embedding-Modell nicht verfügbar (${probe.reason}). ${probe.message} Nichts wurde geschrieben.`);
    return { ok: false, code: RAG_EXIT.service };
  }
  const size = probe.vectors[0].length;

  const index = await readIndex(config.qdrant, config.collection);
  if (!index.ok) {
    log.error(`${PREFIX} Index nicht lesbar (${index.reason}). ${index.message} Nichts wurde geschrieben.`);
    return { ok: false, code: RAG_EXIT.service };
  }
  if (index.value.exists && index.value.size !== size) {
    log.error(
      `${PREFIX} Die Collection „${config.collection}“ hat die Vektorgröße ${index.value.size}, das Modell „${config.embedding.model}“ liefert ${size}. Für ein anderes Modell eine eigene Collection in RAG_COLLECTION wählen. Nichts wurde geschrieben.`,
    );
    return { ok: false, code: RAG_EXIT.config };
  }
  return { ok: true, plan: buildPlan({ collection: config.collection, model: config.embedding.model, removeMissing, sources: sources.sources, skipped: sources.skipped, index: index.value }), size };
}

async function preview(config: RagConfig, removeMissing: boolean, log: Log): Promise<number> {
  const prepared = await prepare(config, removeMissing, log);
  if (!prepared.ok) return prepared.code;
  const { plan } = prepared;
  log.log(`${PREFIX} Vorschau ohne Schreibzugriff. Collection „${plan.collection}“, Modell „${plan.model}“ (Vektorgröße ${prepared.size}).`);
  for (const line of describePlan(plan)) log.log(line);
  if (plan.changes.length === 0) {
    log.log(`Plan ${plan.id}: keine Änderungen, es gibt nichts anzuwenden. Nichts wurde geschrieben.`);
  } else {
    log.log(`Plan ${plan.id}: nichts wurde geschrieben. Anwenden erst nach ausdrücklicher Freigabe mit: apply ${plan.id}${removeMissing ? " --remove-missing" : ""}`);
  }
  return RAG_EXIT.ok;
}

/**
 * Applies a previewed plan. The plan is recomputed from the same sources and the same index; if the ID differs, the
 * input has changed since the preview and nothing is written. Embeddings are computed completely before the first
 * write, so an outage of the model never leaves a partial import behind.
 */
async function apply(config: RagConfig, requested: string, removeMissing: boolean, log: Log): Promise<number> {
  const prepared = await prepare(config, removeMissing, log);
  if (!prepared.ok) return prepared.code;
  const { plan, size } = prepared;
  if (plan.id !== requested) {
    log.error(
      `${PREFIX} Plan ${requested} passt nicht mehr zur Eingabe (aktuell ${plan.id}). Quellen, Index oder Optionen haben sich seit der Vorschau geändert. Nichts wurde geschrieben. Eine neue Vorschau erstellen und erneut freigeben.`,
    );
    return RAG_EXIT.plan;
  }
  const counts = countChanges(plan);
  if (plan.changes.length === 0) {
    log.log(`${PREFIX} Plan ${plan.id} enthält keine Änderungen. Nichts wurde geschrieben.`);
    return RAG_EXIT.ok;
  }

  const writes = plan.changes.filter((change): change is Extract<Change, { kind: "neu" | "aktualisiert" }> => change.kind !== "entfernt");
  const removals = plan.changes.filter((change) => change.kind === "entfernt").map((change) => change.pointId);
  const embedded = await embedTexts(
    config.embedding,
    writes.map((change) => change.entry.text),
  );
  if (!embedded.ok) {
    log.error(`${PREFIX} Embedding-Modell nicht verfügbar (${embedded.reason}). ${embedded.message} Nichts wurde geschrieben.`);
    return RAG_EXIT.service;
  }
  if (embedded.vectors.some((vector) => vector.length !== size)) {
    log.error(`${PREFIX} Das Embedding-Modell liefert eine andere Vektorgröße als bei der Prüfung. Nichts wurde geschrieben.`);
    return RAG_EXIT.service;
  }

  const partial = "Der Index kann teilweise aktualisiert sein; eine neue Vorschau zeigt den Stand.";
  if (!plan.index.exists) {
    const created = await createCollection(config.qdrant, config.collection, size);
    if (!created.ok) {
      log.error(`${PREFIX} Collection konnte nicht angelegt werden (${created.reason}). ${created.message} Nichts wurde geschrieben.`);
      return RAG_EXIT.service;
    }
  }
  const points = writes.map((change, index) => ({ id: change.pointId, vector: embedded.vectors[index], payload: payloadFor(change.entry, config.embedding.model) }));
  const written = await upsertPoints(config.qdrant, config.collection, points);
  if (!written.ok) {
    log.error(`${PREFIX} Schreiben fehlgeschlagen (${written.reason}). ${written.message} ${partial}`);
    return RAG_EXIT.service;
  }
  const deleted = await deletePoints(config.qdrant, config.collection, removals);
  if (!deleted.ok) {
    log.error(`${PREFIX} Entfernen fehlgeschlagen (${deleted.reason}). ${deleted.message} ${partial}`);
    return RAG_EXIT.service;
  }

  const before = plan.index.exists ? plan.index.points.length : 0;
  log.log(
    `${PREFIX} Plan ${plan.id} angewendet. Collection „${plan.collection}“: ${counts.neu} neu, ${counts.aktualisiert} aktualisiert, ${counts.entfernt} entfernt, ${plan.unchanged} unverändert. ${count(writes.length, "Eintrag", "Einträge")} lokal mit „${plan.model}“ eingebettet. Der Index enthält jetzt ${count(before + counts.neu - counts.entfernt, "Eintrag", "Einträge")}.`,
  );
  return RAG_EXIT.ok;
}

/** Test question with the same local model: lists the most similar entries with technical IDs and similarity only. */
async function query(config: RagConfig, question: string, log: Log): Promise<number> {
  if (question.length > MAX_QUESTION_LENGTH) {
    log.error(`${PREFIX} Die Testfrage ist länger als ${MAX_QUESTION_LENGTH} Zeichen.`);
    return RAG_EXIT.config;
  }
  const embedded = await embedTexts(config.embedding, [question]);
  if (!embedded.ok) {
    log.error(`${PREFIX} Embedding-Modell nicht verfügbar (${embedded.reason}). ${embedded.message}`);
    return RAG_EXIT.service;
  }
  const hits = await searchIndex(config.qdrant, config.collection, embedded.vectors[0], QUERY_LIMIT);
  if (!hits.ok) {
    if (hits.status === 404) {
      log.log(`${PREFIX} Die Collection „${config.collection}“ gibt es noch nicht; der Index ist leer.`);
      return RAG_EXIT.ok;
    }
    log.error(`${PREFIX} Suche fehlgeschlagen (${hits.reason}). ${hits.message}`);
    return RAG_EXIT.service;
  }
  log.log(`${PREFIX} Testfrage mit „${config.embedding.model}“ in „${config.collection}“: ${count(hits.value.length, "Treffer", "Treffer")}.`);
  hits.value.forEach((hit, index) => {
    log.log(`${index + 1}. Ähnlichkeit ${hit.score.toFixed(3)}: Punkt ${hit.id}, Typ ${hit.type ?? "unbekannt"}, Quelle ${hit.sourceId ?? "unbekannt"}`);
  });
  return RAG_EXIT.ok;
}
