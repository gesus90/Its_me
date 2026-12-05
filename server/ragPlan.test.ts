import { describe, expect, test } from "bun:test";
import type { Cv } from "./cv";
import { PROFILE_WITHOUT_EXTRAS, profilePublish } from "./cvFixtures.test";
import { chatEntries, sha256 } from "./ragEntries";
import type { IndexState } from "./ragIndex";
import { buildPlan, describePlan, planId, type PlanInput } from "./ragPlan";
import type { Source } from "./ragSources";

// Comparison of approved entries with the index. All values are fictional; "GEHEIM" marks source data that must not
// appear in the description of the plan.
const CV: Cv = {
  profile: { id: "profil", line: 1, name: "GEHEIM", displayName: null, publish: profilePublish({ chat: true }), title: "GEHEIM-TITEL", location: null, summary: "GEHEIM", ...PROFILE_WITHOUT_EXTRAS },
  stations: [],
  skills: [],
  projects: [],
  faq: [
    { id: "faq-a", line: 2, publish: { chat: true }, question: "GEHEIM?", answer: "GEHEIM" },
    { id: "faq-b", line: 3, publish: { chat: true }, question: "GEHEIM?", answer: "GEHEIM" },
  ],
};

function source(file: string, cv: Cv = CV): Source {
  return { sourceId: chatEntries(cv, file, "modell")[0].sourceId, file, sha256: sha256(JSON.stringify(cv)), records: 3, entries: chatEntries(cv, file, "modell"), cv };
}

function input(sources: Source[], index: IndexState, removeMissing = false): PlanInput {
  return { collection: "wissen", model: "modell", removeMissing, sources, skipped: 0, index };
}

/** Index with the entries of the given sources, as written by a previous import. */
function indexOf(...sources: Source[]): Extract<IndexState, { exists: true }> {
  return { exists: true, size: 4, points: sources.flatMap((entry) => entry.entries).map((entry) => ({ id: entry.pointId, sourceId: entry.sourceId, type: entry.type, contentHash: entry.contentHash })) };
}

describe("Plan des Imports", () => {
  test("neue, aktualisierte, entfernte und unveränderte Einträge werden getrennt", () => {
    const old = source("geheim.jsonl");
    const changed: Cv = { ...CV, faq: [{ ...CV.faq[0], answer: "GEHEIM geändert" }] };
    const plan = buildPlan(input([source("geheim.jsonl", changed)], indexOf(old)));
    expect(plan.changes.map((change) => [change.kind, change.pointId])).toEqual([
      ["aktualisiert", old.entries[1].pointId],
      ["entfernt", old.entries[2].pointId],
    ]);
    expect(plan.unchanged).toBe(1);
    expect(plan.kept).toEqual([]);
  });

  test("Einträge fehlender Quellen und fremde Einträge bleiben, außer ihr Entfernen ist ausdrücklich angefordert", () => {
    const gone = source("weg.jsonl");
    const foreign = { id: "fremd", sourceId: null, type: null, contentHash: null };
    const index: IndexState = { exists: true, size: 4, points: [...indexOf(gone).points, foreign] };
    const keep = buildPlan(input([], index));
    expect(keep.changes).toEqual([]);
    expect(keep.kept).toHaveLength(4);
    expect(describePlan(keep).at(-1)).toBe(`Behalten: 4 Einträge aus fehlenden Quellen bleiben im Index: ${gone.sourceId} (3), ohne Quelle (1). Entfernen nur ausdrücklich mit --remove-missing.`);

    const remove = buildPlan(input([], index, true));
    expect(remove.changes.map((change) => change.kind)).toEqual(["entfernt", "entfernt", "entfernt", "entfernt"]);
    expect(describePlan(remove)).toContain("- entfernt: Punkt fremd, Typ unbekannt, Quelle unbekannt (Quelle fehlt, Entfernen ausdrücklich angefordert)");
  });

  test("die Plan-ID hängt von Quellen, Index, Collection, Modell und Option ab, nicht von der Reihenfolge im Index", () => {
    const base = input([source("a.jsonl")], indexOf(source("a.jsonl")));
    const id = planId(base);
    expect(id).toMatch(/^[0-9a-f]{16}$/);
    const reversed = base.index.exists ? { ...base.index, points: [...base.index.points].reverse() } : base.index;
    expect(planId({ ...base, index: reversed })).toBe(id);
    expect(planId({ ...base, removeMissing: true })).not.toBe(id);
    expect(planId({ ...base, collection: "andere" })).not.toBe(id);
    expect(planId({ ...base, model: "anderes" })).not.toBe(id);
    expect(planId({ ...base, sources: [{ ...base.sources[0], sha256: "0".repeat(64) }] })).not.toBe(id);
    expect(planId({ ...base, index: { exists: false } })).not.toBe(id);
    expect(planId({ ...base, index: { exists: true, size: 8, points: [] } })).not.toBe(planId({ ...base, index: { exists: true, size: 4, points: [] } }));
  });

  test("die Beschreibung nennt Anzahlen, Typen, Zeilen und technische IDs, aber keine Dateinamen, Datensatz-IDs oder Texte", () => {
    const plan = buildPlan({ ...input([source("lebenslauf-geheim.jsonl")], { exists: false }), skipped: 1 });
    const lines = describePlan(plan);
    expect(lines.slice(0, 4)).toEqual([
      "Quellen: 1 JSONL-Datei gültig, 3 Datensätze, davon 3 für den öffentlichen Chat freigegeben. 1 andere Datei übersprungen.",
      `- Quelle ${plan.sources[0].sourceId}: 3 Datensätze, 3 freigegeben.`,
      "Index: Collection „wissen“ gibt es noch nicht.",
      "Änderungen: 3 neu, 0 aktualisiert, 0 entfernt, 0 unverändert.",
    ]);
    expect(lines.join("\n")).not.toMatch(/GEHEIM|geheim|faq-a|\bprofil\b/);
    const one = buildPlan(input([], { exists: true, size: 4, points: [{ id: "p", sourceId: "q-1", type: "faq", contentHash: "h" }] }));
    expect(describePlan(one)).toContain("Index: Collection „wissen“ mit 1 Eintrag (Vektorgröße 4).");
  });
});
