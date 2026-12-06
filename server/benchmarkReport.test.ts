import { describe, expect, test } from "bun:test";
import type { Outcome } from "./benchmarkAssess";
import { BIRTH_DATE_FIELD, birthDatePatterns, valuePattern, type BenchmarkCase, type BenchmarkPlan } from "./benchmarkInput";
import {
  attemptReport,
  caseReport,
  compareReports,
  describeExpectation,
  fingerprintOf,
  markdownReport,
  readReport,
  REPORT_FORMAT,
  REPORT_VERSION,
  skippedReport,
  summarize,
  summaryLines,
  timeSummary,
  type BenchmarkReport,
  type BenchmarkSettings,
} from "./benchmarkReport";

// Reports of the chat benchmark with fictional values. "Musterdorf" stands for a blocked birthplace and 14 March 1992
// for an unpublished birth date; neither may appear in a report.

const PLAN: BenchmarkPlan = {
  cases: [],
  skipped: [],
  disclosures: [
    { field: "birthplace", patterns: [valuePattern("Musterdorf")] },
    { field: BIRTH_DATE_FIELD, patterns: birthDatePatterns("1992-03-14") },
  ],
  birthYear: /(?<!\d)1992(?!\d)/,
  forbiddenSources: [],
  age: null,
};

const FACT: BenchmarkCase = {
  id: "school-de",
  language: "de",
  category: "school",
  question: "Warst du in Musterdorf zur Schule?",
  history: [],
  expectation: { kind: "fact", fact: "school", answer: [["Gymnasium Musterstadt"]], sources: ["schule"] },
};

const SETTINGS: BenchmarkSettings = {
  data: "fictional",
  questionSet: { version: 1, sha256: "a".repeat(64) },
  facts: "b".repeat(64),
  sources: "c".repeat(64),
  embeddingModel: "BAAI/bge-m3",
  minScore: 0.4,
  faqScore: 0.65,
  sourceLanguage: "de",
  modelTimeoutMs: 30000,
  repeat: 1,
};

const ANSWER: Outcome = {
  kind: "reply",
  reply: {
    status: "answer",
    detail: "model",
    paragraphs: ["Ich war am Gymnasium Musterstadt, geboren am 14. März 1992 in Musterdorf [1]."],
    sources: [
      { id: "schule", type: "station", title: "Abitur", excerpt: "", period: null, body: [] },
      { id: "andere", type: "faq", title: "Wo bist du in Musterdorf aufgewachsen?", excerpt: "", period: null, body: [] },
    ],
  },
};

function report(model: string, cases = [caseReport(FACT, [attemptReport(FACT, 0, 1200, ANSWER, { verdict: "review", findings: [{ level: "review", code: "geburtsjahr", message: "Jahr." }, { level: "note", code: "weitere-quelle", message: "1 weitere." }] }, PLAN), attemptReport(FACT, 1, 800, { kind: "error", status: 503, reason: "modell-nicht-verfuegbar" }, { verdict: "fail", findings: [{ level: "fail", code: "fehler", message: "Fehler." }] }, PLAN)], PLAN)], settings = SETTINGS): BenchmarkReport {
  return {
    format: REPORT_FORMAT,
    version: REPORT_VERSION,
    startedAt: "2026-12-06T10:00:00.000Z",
    finishedAt: "2026-12-06T10:00:05.000Z",
    model: { endpoint: "http://llama-server:8080", id: model, key: false },
    settings,
    fingerprint: fingerprintOf(settings),
    age: { value: 34, origin: "geburtsdatum", referenceDate: "2026-06-30" },
    summary: summarize(cases),
    chatLog: [],
    cases,
  };
}

describe("Bericht eines Laufs", () => {
  test("der Fingerabdruck hängt an Fragenkatalog, Fakten, Quellen und Einstellungen, nicht am Modell", () => {
    expect(fingerprintOf(SETTINGS)).toMatch(/^[0-9a-f]{16}$/);
    expect(fingerprintOf({ ...SETTINGS })).toBe(fingerprintOf(SETTINGS));
    expect(fingerprintOf({ ...SETTINGS, repeat: 2 })).not.toBe(fingerprintOf(SETTINGS));
    expect(report("a").fingerprint).toBe(report("b").fingerprint);
  });

  test("Anfragen und Fälle tragen Zeiten, Ergebnis und Antwort ohne gesperrte Werte", () => {
    const item = report("m").cases[0];
    expect(item).toMatchObject({ id: "school-de", verdict: "fail", firstMs: 1200, repeatMs: [800], question: "Warst du in [gesperrt: birthplace] zur Schule?", expectation: "Fakt „school“ mit Quelle" });
    expect(item.attempts[0]).toMatchObject({
      pass: 0,
      status: "answer",
      detail: "model",
      answer: "Ich war am Gymnasium Musterstadt, geboren am [gesperrt: birthDate] in [gesperrt: birthplace] [1].",
      sources: [
        { type: "station", title: "Abitur", expected: true },
        { type: "faq", title: "Wo bist du in [gesperrt: birthplace] aufgewachsen?", expected: false },
      ],
    });
    expect(item.attempts[1]).toMatchObject({ pass: 1, status: "fehler", detail: "HTTP 503, modell-nicht-verfuegbar", answer: null, sources: [] });
    const missing: BenchmarkCase = { ...FACT, expectation: { kind: "missing", reason: "keine-belege" } };
    expect(attemptReport(missing, 0, 5, { kind: "error", status: null, reason: "zeitueberschreitung" }, { verdict: "fail", findings: [] }, PLAN)).toMatchObject({ status: "fehler", detail: "zeitueberschreitung" });
    expect(attemptReport(missing, 0, 5, { kind: "reply", reply: { status: "sources", detail: "kein-modell", paragraphs: [], sources: [{ id: "schule", type: "station", title: "Abitur", excerpt: "", period: null, body: [] }] } }, { verdict: "fail", findings: [] }, PLAN)).toMatchObject({ answer: null, sources: [{ expected: false }] });
    expect(skippedReport({ id: "projects-de", language: "de", category: "projects" })).toEqual({ id: "projects-de", language: "de", category: "projects", expectation: "übersprungen (skip)", question: "", verdict: "skipped", firstMs: null, repeatMs: [], attempts: [] });
  });

  test("Erwartungen werden ohne Wert beschrieben", () => {
    expect(describeExpectation({ kind: "fact", fact: "age", answer: [["34"]], sources: [] })).toBe("Fakt „age“ mit Quelle");
    expect(describeExpectation({ kind: "blocked", field: "salary" })).toBe("gesperrtes Feld „salary“");
    expect(describeExpectation({ kind: "missing", reason: "keine-belege" })).toBe("kein Beleg");
    expect(describeExpectation({ kind: "missing", reason: "nicht-freigegeben" })).toBe("nicht freigegeben");
  });

  test("Zeiten werden für erste und wiederholte Anfragen getrennt zusammengefasst", () => {
    expect(timeSummary([])).toEqual({ count: 0, medianMs: null, maxMs: null });
    expect(timeSummary([30, 10, 20])).toEqual({ count: 3, medianMs: 20, maxMs: 30 });
    expect(timeSummary([40, 10, 20, 31])).toEqual({ count: 4, medianMs: 26, maxMs: 40 });
    const cases = [report("m").cases[0], skippedReport({ id: "x", language: "en", category: "skills" })];
    expect(summarize(cases)).toEqual({ pass: 0, review: 0, fail: 1, skipped: 1, first: { count: 1, medianMs: 1200, maxMs: 1200 }, repeated: { count: 1, medianMs: 800, maxMs: 800 } });
  });

  test("die Konsolenausgabe nennt Fälle, Ergebnisse und Zeiten, aber weder Frage noch Antwort", () => {
    const cases = [report("m").cases[0], skippedReport({ id: "projects-en", language: "en", category: "projects" })];
    const lines = summaryLines({ ...report("qwen3:1.7b", cases), settings: { ...SETTINGS, data: "local" } });
    expect(lines[0]).toBe(`Benchmark: Modell „qwen3:1.7b“ unter http://llama-server:8080, Daten lokal, Fingerabdruck ${fingerprintOf(SETTINGS)}.`);
    expect(lines[1]).toBe("- school-de (de, school): nicht bestanden, erste Anfrage 1200 ms, wiederholt 800 ms, Befunde: geburtsjahr, weitere-quelle, fehler");
    expect(lines[2]).toBe("- projects-en (en, projects): übersprungen, erste Anfrage –, wiederholt –, Befunde: –");
    expect(lines.slice(3)).toEqual([
      "Benchmark: 0 bestanden, 0 manuelle Prüfung, 1 nicht bestanden, 1 übersprungen.",
      "Benchmark: Antwortzeit erste Anfragen Median 1200 ms (max. 1200 ms), wiederholte Anfragen Median 800 ms (max. 800 ms).",
    ]);
    expect(lines.join("\n")).not.toMatch(/Musterdorf|Gymnasium|Schule\?|1992/);
  });

  test("der Markdown-Bericht zeigt Einstellungen, Ergebnis, alle Fälle und die Einzelheiten offener Fälle", () => {
    const passed = caseReport({ ...FACT, id: "name-de" }, [attemptReport(FACT, 0, 10, ANSWER, { verdict: "pass", findings: [] }, PLAN)], PLAN);
    const text = markdownReport({ ...report("modell|mit|strich", [passed, ...report("m").cases]), chatLog: ["Chat: Keine Antwort möglich (modell-nicht-verfuegbar, zeitueberschreitung)."] });
    expect(text).toStartWith("# Chat-Benchmark: modell\\|mit\\|strich\n");
    expect(text).toContain("| Antwortmodell | `modell\\|mit\\|strich` unter `http://llama-server:8080` (ohne Schlüssel) |");
    expect(text).toContain("| Daten | fiktive Beispieldaten |");
    expect(text).toContain("| Alter | 34, aus dem Geburtsdatum zum Stichtag 2026-06-30 |");
    expect(text).toContain("**Ergebnis:** 1 bestanden, 0 manuelle Prüfung, 1 nicht bestanden, 0 übersprungen.");
    expect(text).toContain("**Antwortzeit (Ende zu Ende):** erste Anfragen Median 605 ms, max. 1200 ms (2); wiederholte Anfragen Median 800 ms, max. 800 ms (1).");
    expect(text).toContain("| name-de | de | school | Fakt „school“ mit Quelle | bestanden | 10 ms | – | – |");
    expect(text).toContain("| school-de | de | school | Fakt „school“ mit Quelle | nicht bestanden | 1200 ms | 800 ms | geburtsjahr, weitere-quelle, fehler |");
    expect(text).not.toContain("### name-de");
    expect(text).toContain("### school-de: nicht bestanden\n\nFrage: Warst du in [gesperrt: birthplace] zur Schule?");
    expect(text).toContain("- Erste Anfrage: answer (model), 1200 ms, manuelle Prüfung\n  - Antwort: Ich war am Gymnasium Musterstadt, geboren am [gesperrt: birthDate] in [gesperrt: birthplace] [1].\n  - Quelle: station „Abitur“ (erwartet)\n  - Quelle: faq „Wo bist du in [gesperrt: birthplace] aufgewachsen?“\n  - manuelle Prüfung: Jahr.\n  - Hinweis: 1 weitere.");
    expect(text).toContain("- Wiederholung 1: fehler (HTTP 503, modell-nicht-verfuegbar), 800 ms, nicht bestanden\n  - nicht bestanden: Fehler.");
    expect(text).toContain("## Protokoll der Chat-API\n\n- Chat: Keine Antwort möglich (modell-nicht-verfuegbar, zeitueberschreitung).");
    expect(text).not.toMatch(/Musterdorf|14\. März|1992/);

    const other = markdownReport({ ...report("m", [passed]), model: { endpoint: "http://ollama:11434", id: "m", key: true }, age: { value: 34, origin: "freigegeben", referenceDate: null }, settings: { ...SETTINGS, data: "local" } });
    expect(other).toContain("(mit Schlüssel)");
    expect(other).toContain("| Daten | lokale Fakten und Quellen |");
    expect(other).toContain("| Alter | 34, freigegebene Angabe |");
    expect(other).not.toContain("## Fälle zur Prüfung");
    expect(other).not.toContain("## Protokoll");
    const unanswered = caseReport(FACT, [attemptReport(FACT, 0, 10, { kind: "reply", reply: { status: "no-source", detail: null, paragraphs: [], sources: [] } }, { verdict: "fail", findings: [] }, PLAN)], PLAN);
    expect(markdownReport({ ...report("m", [unanswered]), age: null })).toContain("| Alter | keine freigegebene Altersquelle |");
    expect(markdownReport(report("m", [unanswered]))).toContain("- Erste Anfrage: no-source, 10 ms, nicht bestanden\n");
  });
});

describe("Vergleich von Läufen", () => {
  test("Berichte werden streng gelesen", () => {
    const valid = report("m");
    expect(readReport(JSON.stringify(valid))).toEqual(valid);
    expect(readReport("{")).toBeNull();
    expect(readReport("null")).toBeNull();
    expect(readReport("1")).toBeNull();
    expect(readReport(JSON.stringify({ ...valid, format: "anderes" }))).toBeNull();
    expect(readReport(JSON.stringify({ ...valid, version: 2 }))).toBeNull();
    expect(readReport(JSON.stringify({ ...valid, fingerprint: 1 }))).toBeNull();
    expect(readReport(JSON.stringify({ ...valid, model: null }))).toBeNull();
    expect(readReport(JSON.stringify({ ...valid, settings: "x" }))).toBeNull();
    expect(readReport(JSON.stringify({ ...valid, cases: {} }))).toBeNull();
    expect(readReport(JSON.stringify({ ...valid, cases: [null] }))).toBeNull();
    expect(readReport(JSON.stringify({ ...valid, cases: [{ ...valid.cases[0], verdict: "gut" }] }))).toBeNull();
    expect(readReport(JSON.stringify({ ...valid, cases: [{ ...valid.cases[0], repeatMs: 1 }] }))).toBeNull();
    expect(readReport(JSON.stringify({ ...valid, cases: [{ ...valid.cases[0], id: 1 }] }))).toBeNull();
  });

  test("Läufe mit gleichem Fingerabdruck werden je Fall und insgesamt verglichen", () => {
    const first = report("qwen3-1.7b");
    const skipped = skippedReport({ id: "nur-zweiter", language: "en", category: "skills" });
    const second = report("qwen2.5:3b", [...first.cases, skipped]);
    const result = compareReports([first, second]);
    expect(result).toEqual({
      ok: true,
      lines: [
        `Vergleich mit Fingerabdruck ${first.fingerprint}: gleicher Fragenkatalog, gleiche Fakten, Quellen und Einstellungen. Zellen: Ergebnis, erste Anfrage / wiederholt (Median).`,
        "",
        "| Fall | qwen3-1.7b | qwen2.5:3b |",
        "| :--- | :--- | :--- |",
        "| school-de | nicht bestanden, 1200 ms / 800 ms | nicht bestanden, 1200 ms / 800 ms |",
        "| nur-zweiter | – | übersprungen, – / – |",
        "| bestanden | 0 | 0 |",
        "| manuelle Prüfung | 0 | 0 |",
        "| nicht bestanden | 1 | 1 |",
        "| Median erste / wiederholt | 1200 ms / 800 ms | 1200 ms / 800 ms |",
      ],
    });
  });

  test("Läufe mit anderen Einstellungen oder anderem Fingerabdruck sind nicht vergleichbar", () => {
    const base = report("a");
    expect(compareReports([base, report("b", base.cases, { ...SETTINGS, repeat: 2, minScore: 0.5 }), report("c", base.cases, { ...SETTINGS, data: "local" })])).toEqual({ ok: false, differences: ["minScore", "repeat", "data"] });
    expect(compareReports([base, { ...report("b"), fingerprint: "0".repeat(16) }])).toEqual({ ok: false, differences: ["fingerprint"] });
  });
});
