import type { ChatEntry } from "./ragEntries";
import type { IndexState, IndexedPoint } from "./ragIndex";
import { sha256 } from "./ragEntries";
import type { Source } from "./ragSources";

/** Kind of change for an entry in the index. */
export type ChangeKind = "neu" | "aktualisiert" | "entfernt";

/**
 * A change of the plan. New and updated entries carry the entry to embed; removals only the stored technical IDs.
 * `reason` explains a removal: the approval was withdrawn or the record deleted in a present file (`freigabe`), or the
 * source file is missing and its removal was requested explicitly (`quelle-fehlt`).
 */
export type Change =
  | { kind: "neu" | "aktualisiert"; pointId: string; type: string; sourceId: string; line: number; entry: ChatEntry }
  | { kind: "entfernt"; pointId: string; type: string | null; sourceId: string | null; reason: "freigabe" | "quelle-fehlt" };

/** Everything the preview compares: configuration, valid sources and the current state of the index. */
export interface PlanInput {
  collection: string;
  model: string;
  /** Also remove entries whose source file is missing. Without it they stay in the index. */
  removeMissing: boolean;
  sources: Source[];
  skipped: number;
  index: IndexState;
}

/**
 * Result of the comparison. `id` is a hash over configuration, the bytes of all sources and the state of the index.
 * `apply` recomputes the plan and writes only if the ID is still the same, so exactly the previewed input is applied.
 */
export interface Plan extends PlanInput {
  id: string;
  changes: Change[];
  unchanged: number;
  /** Entries of missing source files that stay in the index because their removal was not requested. */
  kept: IndexedPoint[];
}

/** Maximum number of entries listed per kind of change, so that a large import does not flood the output. */
export const MAX_LISTED = 50;

/** Compares the approved entries of all valid sources with the index. */
export function buildPlan(input: PlanInput): Plan {
  const wanted = new Map(input.sources.flatMap((source) => source.entries).map((entry) => [entry.pointId, entry]));
  const present = new Set(input.sources.map((source) => source.sourceId));
  const points = input.index.exists ? input.index.points : [];
  const stored = new Map(points.map((point) => [point.id, point]));

  const added: Change[] = [];
  const updated: Change[] = [];
  const removed: Change[] = [];
  const kept: IndexedPoint[] = [];
  let unchanged = 0;

  for (const entry of wanted.values()) {
    const point = stored.get(entry.pointId);
    const change = { pointId: entry.pointId, type: entry.type, sourceId: entry.sourceId, line: entry.line, entry };
    if (point === undefined) added.push({ kind: "neu", ...change });
    else if (point.contentHash !== entry.contentHash) updated.push({ kind: "aktualisiert", ...change });
    else unchanged += 1;
  }
  for (const point of points) {
    if (wanted.has(point.id)) continue;
    // A missing or unreadable source never leads to a silent cleanup: its entries stay unless removal was requested.
    if (point.sourceId !== null && present.has(point.sourceId)) removed.push({ kind: "entfernt", pointId: point.id, type: point.type, sourceId: point.sourceId, reason: "freigabe" });
    else if (input.removeMissing) removed.push({ kind: "entfernt", pointId: point.id, type: point.type, sourceId: point.sourceId, reason: "quelle-fehlt" });
    else kept.push(point);
  }

  return { ...input, id: planId(input), changes: [...added, ...updated, ...removed], unchanged, kept };
}

/** Plan ID: 16 hex digits of the SHA-256 over configuration, sources and index state. */
export function planId(input: PlanInput): string {
  const index = input.index.exists
    ? { size: input.index.size, points: input.index.points.map((point) => [point.id, point.sourceId, point.contentHash]).sort((a, b) => String(a[0]).localeCompare(String(b[0]))) }
    : null;
  const sources = input.sources.map((source) => [source.sourceId, source.sha256]);
  return sha256(JSON.stringify({ format: 1, collection: input.collection, model: input.model, removeMissing: input.removeMissing, sources, index })).slice(0, 16);
}

/** Number of changes per kind. */
export function countChanges(plan: Plan): Record<ChangeKind, number> {
  const counts: Record<ChangeKind, number> = { neu: 0, aktualisiert: 0, entfernt: 0 };
  for (const change of plan.changes) counts[change.kind] += 1;
  return counts;
}

/**
 * Lines of the preview. They contain only kinds of changes, counts, technical IDs, types and line numbers, never a file
 * name, a record ID, a text or a vector, so they can be passed on to a tool such as OpenCode without source data.
 */
export function describePlan(plan: Plan): string[] {
  const counts = countChanges(plan);
  const records = plan.sources.reduce((sum, source) => sum + source.records, 0);
  const approved = plan.sources.reduce((sum, source) => sum + source.entries.length, 0);
  const lines = [
    `Quellen: ${count(plan.sources.length, "JSONL-Datei", "JSONL-Dateien")} gültig, ${count(records, "Datensatz", "Datensätze")}, davon ${approved} für den öffentlichen Chat freigegeben.${plan.skipped > 0 ? ` ${count(plan.skipped, "andere Datei", "andere Dateien")} übersprungen.` : ""}`,
    ...plan.sources.map((source) => `- Quelle ${source.sourceId}: ${count(source.records, "Datensatz", "Datensätze")}, ${source.entries.length} freigegeben.`),
    plan.index.exists
      ? `Index: Collection „${plan.collection}“ mit ${count(plan.index.points.length, "Eintrag", "Einträgen")} (Vektorgröße ${plan.index.size}).`
      : `Index: Collection „${plan.collection}“ gibt es noch nicht.`,
    `Änderungen: ${counts.neu} neu, ${counts.aktualisiert} aktualisiert, ${counts.entfernt} entfernt, ${plan.unchanged} unverändert.`,
  ];
  for (const kind of ["neu", "aktualisiert", "entfernt"] as const) {
    const changes = plan.changes.filter((change) => change.kind === kind);
    lines.push(...changes.slice(0, MAX_LISTED).map(describeChange));
    if (changes.length > MAX_LISTED) lines.push(`- … und ${changes.length - MAX_LISTED} weitere ${kind === "neu" ? "neue" : kind === "aktualisiert" ? "aktualisierte" : "entfernte"} Einträge.`);
  }
  if (plan.kept.length > 0) {
    const bySource = new Map<string, number>();
    for (const point of plan.kept) bySource.set(point.sourceId ?? "ohne Quelle", (bySource.get(point.sourceId ?? "ohne Quelle") ?? 0) + 1);
    const list = [...bySource].map(([source, number]) => `${source} (${number})`).join(", ");
    lines.push(`Behalten: ${count(plan.kept.length, "Eintrag", "Einträge")} aus fehlenden Quellen ${plan.kept.length === 1 ? "bleibt" : "bleiben"} im Index: ${list}. Entfernen nur ausdrücklich mit --remove-missing.`);
  }
  return lines;
}

function describeChange(change: Change): string {
  if (change.kind === "entfernt") {
    const why = change.reason === "freigabe" ? "Freigabe zurückgezogen oder Datensatz gelöscht" : "Quelle fehlt, Entfernen ausdrücklich angefordert";
    return `- entfernt: Punkt ${change.pointId}, Typ ${change.type ?? "unbekannt"}, Quelle ${change.sourceId ?? "unbekannt"} (${why})`;
  }
  return `- ${change.kind}: Punkt ${change.pointId}, Typ ${change.type}, Quelle ${change.sourceId}, Zeile ${change.line}`;
}

/** Number with the singular or plural noun. */
export function count(value: number, one: string, many: string): string {
  return `${value} ${value === 1 ? one : many}`;
}
