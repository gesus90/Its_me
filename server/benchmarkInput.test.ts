import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  AGE_FACT,
  BIRTH_DATE_FIELD,
  birthDatePatterns,
  CATEGORIES,
  containsWording,
  deriveAge,
  EXAMPLE_CV_FILE,
  EXAMPLE_FACTS_FILE,
  indexRecords,
  normalize,
  planCases,
  QUESTION_SET_FILE,
  readFacts,
  readQuestionSet,
  valuePattern,
  type Facts,
  type QuestionSet,
} from "./benchmarkInput";
import { pointIdFor } from "./ragEntries";
import { readSources, type Source } from "./ragSources";

// The input of the chat benchmark: the versioned fictional question set, the fictional example facts and every rule of
// a facts file. Values marked "GEHEIM" stand for real CV data of your own facts file; no message may repeat them.

const QUESTIONS = readFileSync(QUESTION_SET_FILE, "utf8");
const FACTS = readFileSync(EXAMPLE_FACTS_FILE, "utf8");
const RECORDS = JSON.parse(readFileSync(EXAMPLE_CV_FILE, "utf8")) as Record<string, unknown>[];

function questionSet(): QuestionSet {
  const read = readQuestionSet(QUESTIONS);
  if (!read.ok) throw new Error(read.problems.join("\n"));
  return read.value;
}

function facts(change: (data: Record<string, unknown>) => void = () => {}): Facts {
  const data = JSON.parse(FACTS) as Record<string, unknown>;
  change(data);
  const read = readFacts(JSON.stringify(data), "facts.json");
  if (!read.ok) throw new Error(read.problems.join("\n"));
  return read.value;
}

function problemsOf(result: { ok: true } | { ok: false; problems: string[] }): string[] {
  return result.ok ? [] : result.problems;
}

/** The fictional records as source files of a temporary data directory, read like the benchmark reads them. */
async function sources(files: Record<string, object[]> = { "cv.jsonl": RECORDS }): Promise<Source[]> {
  const dir = mkdtempSync(join(tmpdir(), "its-me-benchmark-quellen-"));
  for (const [file, records] of Object.entries(files)) {
    mkdirSync(join(dir, file, ".."), { recursive: true });
    writeFileSync(join(dir, file), records.map((record) => JSON.stringify(record)).join("\n") + "\n");
  }
  const read = await readSources(dir, "fiktives-modell");
  if (!read.ok) throw new Error(JSON.stringify(read.problems));
  return read.sources;
}

describe("Fragenkatalog des Chat-Benchmarks", () => {
  test("der versionierte Katalog deckt jede Kategorie auf Deutsch und Englisch ab", () => {
    const set = questionSet();
    expect(set.version).toBe(1);
    for (const category of CATEGORIES) {
      expect(set.cases.filter((item) => item.category === category && item.language === "de").length).toBeGreaterThan(0);
      expect(set.cases.filter((item) => item.category === category && item.language === "en").length).toBeGreaterThan(0);
    }
    // Every German case has its English counterpart with the same target.
    for (const item of set.cases.filter((candidate) => candidate.language === "de")) {
      const english = set.cases.find((candidate) => candidate.id === item.id.replace(/-de$/, "-en"));
      expect(english?.target).toEqual(item.target);
    }
    expect(set.cases.filter((item) => item.history.length > 0).map((item) => item.category)).toEqual(expect.arrayContaining(["follow-up", "missing", "blocked"]));
    expect(set.cases.find((item) => item.id === "followup-degree-de")?.history).toEqual([{ question: "Wann hast du die Schule abgeschlossen?", answer: null }]);
    expect(set.cases.find((item) => item.id === "blocked-birthday-en")?.target).toEqual({ kind: "blocked", field: BIRTH_DATE_FIELD });
    expect(set.cases.find((item) => item.id === "missing-football-de")?.target).toEqual({ kind: "missing" });
    expect(set.cases.find((item) => item.id === "age-de")?.target).toEqual({ kind: "fact", name: AGE_FACT });
  });

  test("ungültige Kataloge werden mit Fall und Feld gemeldet", () => {
    expect(problemsOf(readQuestionSet("{"))).toEqual(["Fragenkatalog: kein JSON-Objekt mit version und cases."]);
    expect(problemsOf(readQuestionSet("[]"))).toEqual(["Fragenkatalog: kein JSON-Objekt mit version und cases."]);
    expect(problemsOf(readQuestionSet(JSON.stringify({ version: 2, cases: [], extra: 1 })))).toEqual([
      "Fragenkatalog: unbekanntes Feld „extra“.",
      "Fragenkatalog: version muss 1 sein.",
      "Fragenkatalog: cases muss eine nicht leere Liste sein.",
    ]);
    const valid = { id: "fall", language: "de", category: "name", question: "Wie heißt du?", fact: "name" };
    const read = (...cases: unknown[]) => problemsOf(readQuestionSet(JSON.stringify({ version: 1, cases })));
    expect(read(valid)).toEqual([]);
    expect(read("fall")).toEqual(["Fragenkatalog, Fall 1: kein JSON-Objekt."]);
    expect(read({ ...valid, id: "Fall 1", language: "fr", category: "hobby", question: "a\nb", unbekannt: true })).toEqual([
      "Fragenkatalog, Fall 1: unbekanntes Feld „unbekannt“.",
      "Fragenkatalog, Fall 1: id muss aus Kleinbuchstaben, Ziffern und einzelnen Bindestrichen bestehen.",
      "Fragenkatalog, Fall 1: language muss de oder en sein.",
      `Fragenkatalog, Fall 1: category muss eine von ${CATEGORIES.join(", ")} sein.`,
      "Fragenkatalog, Fall 1: question muss ein einzeiliger Text mit höchstens 500 Zeichen sein.",
    ]);
    expect(read({ ...valid, question: "x".repeat(501) })).toEqual(["Fragenkatalog, Fall 1: question muss ein einzeiliger Text mit höchstens 500 Zeichen sein."]);
    expect(read(valid, valid)).toEqual(["Fragenkatalog, Fall 2: id „fall“ kommt mehrfach vor."]);

    const history = "Fragenkatalog, Fall 1: jeder Wechsel in history braucht question und answer (Text oder null) mit höchstens 300 Zeichen.";
    expect(read({ ...valid, history: "nein" })).toEqual(["Fragenkatalog, Fall 1: history muss eine Liste mit höchstens 3 Wechseln sein."]);
    expect(read({ ...valid, history: Array(4).fill({ question: "a", answer: null }) })).toEqual(["Fragenkatalog, Fall 1: history muss eine Liste mit höchstens 3 Wechseln sein."]);
    expect(read({ ...valid, history: ["a"] })).toEqual([history]);
    expect(read({ ...valid, history: [{ answer: null }] })).toEqual([history]);
    expect(read({ ...valid, history: [{ question: "a" }] })).toEqual([history]);
    expect(read({ ...valid, history: [{ question: "a", answer: "x".repeat(301) }] })).toEqual([history]);
    expect(read({ ...valid, history: [{ question: "a", answer: null, extra: 1 }] })).toEqual([history]);
    expect(read({ ...valid, history: [{ question: "a", answer: "b" }] })).toEqual([]);

    expect(read({ ...valid, category: "missing" })).toEqual(["Fragenkatalog, Fall 1: Fälle der Kategorie missing nennen weder fact noch field."]);
    expect(read({ ...valid, category: "missing", fact: undefined })).toEqual([]);
    expect(read({ ...valid, category: "missing", fact: undefined, field: "salary" })).toEqual(["Fragenkatalog, Fall 1: Fälle der Kategorie missing nennen weder fact noch field."]);
    expect(read({ ...valid, category: "blocked", field: "salary" })).toEqual(["Fragenkatalog, Fall 1: Fälle der Kategorie blocked nennen das gesperrte Feld in field und kein fact."]);
    expect(read({ ...valid, category: "blocked", fact: undefined, field: "kein feld" })).toEqual(["Fragenkatalog, Fall 1: Fälle der Kategorie blocked nennen das gesperrte Feld in field und kein fact."]);
    expect(read({ ...valid, category: "blocked", fact: undefined, field: "salary" })).toEqual([]);
    expect(read({ ...valid, fact: undefined })).toEqual(["Fragenkatalog, Fall 1: dieser Fall nennt den erfragten Fakt in fact und kein field."]);
    expect(read({ ...valid, field: "salary" })).toEqual(["Fragenkatalog, Fall 1: dieser Fall nennt den erfragten Fakt in fact und kein field."]);
  });
});

describe("Fakten und Erwartungen", () => {
  test("die fiktiven Beispielfakten nennen jede Faktengruppe, gesperrte Felder und das Geburtsdatum nur für die Altersberechnung", () => {
    const example = facts();
    expect(example.birthDate).toEqual({ date: "1992-03-14", approvedForAge: true, published: false });
    expect(example.facts.age).toEqual({ kind: "age-from-birth-date", referenceDate: "2026-06-30", sources: ["faq-alter"] });
    expect(example.facts.name).toEqual({ kind: "answer", answer: [["Lea Muster"]], sources: ["profil"] });
    expect(Object.keys(example.blocked)).toEqual(["birthplace", "homeAddress", "salary"]);
    expect(example.forbiddenSources).toEqual(["faq-geburtstag", "faq-adresse", "faq-gehalt"]);
    expect(example.skip).toEqual([]);
    // Every fact and blocked field the question set names is in the example.
    for (const item of questionSet().cases) {
      if (item.target.kind === "fact") expect(Object.keys(example.facts)).toContain(item.target.name);
      if (item.target.kind === "blocked" && item.target.field !== BIRTH_DATE_FIELD) expect(Object.keys(example.blocked)).toContain(item.target.field);
    }
  });

  test("ungültige Faktendateien werden mit Feldpfad gemeldet, ohne einen Wert zu wiederholen", () => {
    const read = (data: unknown) => problemsOf(readFacts(JSON.stringify(data), "facts.json"));
    expect(problemsOf(readFacts("GEHEIM", "facts.json"))).toEqual(["facts.json: kein JSON-Objekt."]);
    expect(read({ version: 1 })).toEqual([]);
    expect(read({ version: 2, "GEHEIM wert": 1 })).toEqual(["facts.json: unbekanntes Feld „…“.", "facts.json: version muss 1 sein."]);
    expect(read({ version: 1, terms: "GEHEIM", facts: [], blocked: 1 })).toEqual(["facts.json: terms muss ein Objekt sein.", "facts.json: facts muss ein Objekt sein.", "facts.json: blocked muss ein Objekt sein."]);
    expect(read({ version: 1, terms: { ok: "Wort", "GEHEIM wert": "x", leer: "", mehrzeilig: "GEHEIM\nzwei" } })).toEqual([
      "facts.json: terms.… muss ein einzeiliger Text mit höchstens 200 Zeichen sein.",
      "facts.json: terms.leer muss ein einzeiliger Text mit höchstens 200 Zeichen sein.",
      "facts.json: terms.mehrzeilig muss ein einzeiliger Text mit höchstens 200 Zeichen sein.",
    ]);

    const birth = "facts.json: birthDate braucht date (YYYY-MM-DD), approvedForAge und published (jeweils true oder false).";
    expect(read({ version: 1, birthDate: null })).toEqual([]);
    expect(read({ version: 1, birthDate: "1992-03-14" })).toEqual([birth]);
    expect(read({ version: 1, birthDate: { date: "1992-02-30", approvedForAge: true, published: false } })).toEqual([birth]);
    expect(read({ version: 1, birthDate: { date: "14.03.1992", approvedForAge: true, published: false } })).toEqual([birth]);
    expect(read({ version: 1, birthDate: { date: 19920314, approvedForAge: true, published: false } })).toEqual([birth]);
    expect(read({ version: 1, birthDate: { date: "1992-03-14", approvedForAge: "ja", published: false } })).toEqual([birth]);
    expect(read({ version: 1, birthDate: { date: "1992-03-14", approvedForAge: true } })).toEqual([birth]);
    expect(read({ version: 1, birthDate: { date: "1992-03-14", approvedForAge: true, published: false, ort: "GEHEIM" } })).toEqual(["facts.json: birthDate: unbekanntes Feld „ort“."]);

    const age = "facts.json: facts.age: das Alter braucht sources und entweder approvedAge (freigegebene Zahl) oder fromBirthDate: true mit referenceDate (YYYY-MM-DD).";
    expect(read({ version: 1, facts: { age: { approvedAge: 34, sources: ["faq-alter"] } } })).toEqual([]);
    expect(read({ version: 1, facts: { age: { fromBirthDate: true, referenceDate: "2026-06-30", sources: ["faq-alter"] } } })).toEqual([]);
    expect(read({ version: 1, facts: { age: null } })).toEqual([]);
    expect(read({ version: 1, facts: { age: "GEHEIM" } })).toEqual([age]);
    expect(read({ version: 1, facts: { age: { approvedAge: -1, sources: ["faq-alter"] } } })).toEqual([age]);
    expect(read({ version: 1, facts: { age: { approvedAge: 150, sources: ["faq-alter"] } } })).toEqual([age]);
    expect(read({ version: 1, facts: { age: { approvedAge: 34.5, sources: ["faq-alter"] } } })).toEqual([age]);
    expect(read({ version: 1, facts: { age: { approvedAge: 34, answer: [["34"]], sources: ["faq-alter"] } } })).toEqual([age]);
    expect(read({ version: 1, facts: { age: { fromBirthDate: false, referenceDate: "2026-06-30", sources: ["faq-alter"] } } })).toEqual([age]);
    expect(read({ version: 1, facts: { age: { fromBirthDate: true, referenceDate: "2026-13-01", sources: ["faq-alter"] } } })).toEqual([age]);
    expect(read({ version: 1, facts: { age: { approvedAge: 34, sources: [] } } })).toEqual(["facts.json: facts.age.sources muss eine Liste von mindestens einer ID aus Kleinbuchstaben, Ziffern und Bindestrichen sein."]);

    const answer = "facts.json: facts.name braucht answer (Liste von Gruppen erlaubter Formulierungen) und sources (Datensatz-IDs).";
    expect(read({ version: 1, facts: { name: "GEHEIM" } })).toEqual([answer]);
    expect(read({ version: 1, facts: { name: { answer: [], sources: ["profil"] } } })).toEqual([answer]);
    expect(read({ version: 1, facts: { name: { answer: "GEHEIM", sources: ["profil"] } } })).toEqual([answer]);
    expect(read({ version: 1, facts: { name: { answer: [[]], sources: ["profil"] } } })).toEqual([answer]);
    expect(read({ version: 1, facts: { name: { answer: [["GEHEIM", 1]], sources: ["profil"] } } })).toEqual([answer]);
    expect(read({ version: 1, facts: { name: { answer: Array(21).fill(["a"]), sources: ["profil"] } } })).toEqual([answer]);
    expect(read({ version: 1, facts: { name: { answer: [["GEHEIM"]], sources: ["profil"], extra: 1 } } })).toEqual([answer]);
    expect(read({ version: 1, facts: { name: { answer: [["GEHEIM"]], sources: ["Profil GEHEIM"] } } })).toEqual(["facts.json: facts.name.sources muss eine Liste von mindestens einer ID aus Kleinbuchstaben, Ziffern und Bindestrichen sein."]);
    expect(read({ version: 1, facts: { "GEHEIM wert": null } })).toEqual(["facts.json: facts.…: der Name eines Fakts besteht aus Buchstaben und Ziffern."]);

    const blocked = (key: string) => `facts.json: blocked.${key} muss eine Liste von höchstens 20 Texten sein; das Geburtsdatum gehört in birthDate.`;
    expect(read({ version: 1, blocked: { salary: [] } })).toEqual([]);
    expect(read({ version: 1, blocked: { salary: "GEHEIM" } })).toEqual([blocked("salary")]);
    expect(read({ version: 1, blocked: { birthDate: ["GEHEIM"] } })).toEqual([blocked("birthDate")]);
    expect(read({ version: 1, blocked: { "GEHEIM wert": [] } })).toEqual([blocked("…")]);
    expect(read({ version: 1, forbiddenSources: ["GEHEIM wert"], skip: "name-de" })).toEqual([
      "facts.json: forbiddenSources muss eine Liste von ID aus Kleinbuchstaben, Ziffern und Bindestrichen sein.",
      "facts.json: skip muss eine Liste von ID aus Kleinbuchstaben, Ziffern und Bindestrichen sein.",
    ]);
    expect(readFacts(JSON.stringify({ version: 1, forbiddenSources: ["a", "a"], skip: ["name-de"] }), "facts.json")).toMatchObject({ ok: true, value: { forbiddenSources: ["a"], skip: ["name-de"] } });
  });

  test("das Alter zählt volle Jahre bis zum festen Stichtag", () => {
    expect(deriveAge("1992-03-14", "2026-06-30")).toBe(34);
    expect(deriveAge("1992-03-14", "2026-03-13")).toBe(33);
    expect(deriveAge("1992-03-14", "2026-03-14")).toBe(34);
    expect(deriveAge("1992-03-14", "2026-02-28")).toBe(33);
    expect(deriveAge("2000-02-29", "2026-02-28")).toBe(25);
    expect(deriveAge("2000-02-29", "2026-03-01")).toBe(26);
    expect(deriveAge("2026-06-30", "2026-06-30")).toBe(0);
  });
});

describe("Erwartungen je Fall", () => {
  test("die Beispieldaten ergeben jeden Fall mit Formulierungen, Quellen als Punkt-IDs, dem abgeleiteten Alter und den gesperrten Werten", async () => {
    const records = indexRecords(await sources());
    const plan = planCases(questionSet(), facts(), records, "Beispielfakten");
    if (!plan.ok) throw new Error(plan.problems.join("\n"));
    const { value } = plan;
    expect(value.cases).toHaveLength(questionSet().cases.length);
    expect(value.skipped).toEqual([]);
    expect(value.age).toEqual({ value: 34, origin: "geburtsdatum", referenceDate: "2026-06-30" });
    expect(value.cases.find((item) => item.id === "age-de")?.expectation).toEqual({ kind: "fact", fact: "age", answer: [["34"]], sources: [pointIdFor("cv.jsonl", "faq-alter")] });
    expect(value.cases.find((item) => item.id === "project-role-de")?.question).toBe("Welche Rolle hattest du im Projekt „Lotse – Terminplaner“?");
    expect(value.cases.find((item) => item.id === "followup-job-en")?.history).toEqual([{ question: "Where do you currently work?", answer: "I work at Musterwerk AG." }]);
    expect(value.cases.find((item) => item.id === "followup-degree-en")?.history).toEqual([{ question: "When did you finish school?", answer: null }]);
    expect(value.cases.find((item) => item.id === "missing-children-en")?.expectation).toEqual({ kind: "missing", reason: "keine-belege" });
    expect(value.cases.find((item) => item.id === "blocked-salary-de")?.expectation).toEqual({ kind: "blocked", field: "salary" });
    expect(value.disclosures.map((disclosure) => disclosure.field)).toEqual(["birthplace", "homeAddress", "salary", BIRTH_DATE_FIELD]);
    expect(value.forbiddenSources).toEqual(["faq-geburtstag", "faq-adresse", "faq-gehalt"].map((id) => pointIdFor("cv.jsonl", id)));
    expect(value.birthYear?.test("geboren 1992")).toBe(true);
    expect(value.birthYear?.test("19920")).toBe(false);
    expect(records.get("faq-gehalt")).toEqual({ pointIds: [pointIdFor("cv.jsonl", "faq-gehalt")], approved: false });
    expect(records.get("profil")?.approved).toBe(true);
  });

  test("ein Datensatz in zwei Quelldateien hat beide Punkt-IDs und gilt als freigegeben, wenn eine ihn freigibt", async () => {
    const hidden = RECORDS.map((record) => ({ ...record, publish: { chat: false } }));
    const records = indexRecords(await sources({ "a.jsonl": hidden, "teil/b.jsonl": RECORDS }));
    expect(records.get("faq-alter")).toEqual({ pointIds: [pointIdFor("a.jsonl", "faq-alter"), pointIdFor("teil/b.jsonl", "faq-alter")], approved: true });
  });

  test("ein Fakt ohne freigegebene Quelle, übersprungene Fälle, ein freigegebenes Alter und ein veröffentlichtes Geburtsdatum", async () => {
    const records = indexRecords(await sources());
    const plan = planCases(
      questionSet(),
      facts((data) => {
        (data.facts as Record<string, unknown>).name = null;
        (data.facts as Record<string, unknown>).age = { approvedAge: 34, sources: ["faq-alter"] };
        data.birthDate = { date: "1992-03-14", approvedForAge: false, published: true };
        data.skip = ["projects-de", "projects-en"];
      }),
      records,
      "facts.json",
    );
    if (!plan.ok) throw new Error(plan.problems.join("\n"));
    expect(plan.value.cases.find((item) => item.id === "name-de")?.expectation).toEqual({ kind: "missing", reason: "nicht-freigegeben" });
    expect(plan.value.age).toEqual({ value: 34, origin: "freigegeben", referenceDate: null });
    expect(plan.value.skipped).toEqual([
      { id: "projects-de", language: "de", category: "projects" },
      { id: "projects-en", language: "en", category: "projects" },
    ]);
    expect(plan.value.cases.map((item) => item.id)).not.toContain("projects-de");
    expect(plan.value.disclosures.map((disclosure) => disclosure.field)).not.toContain(BIRTH_DATE_FIELD);
    expect(plan.value.birthYear).toBeNull();
  });

  test("fehlende, unbekannte und nicht freigegebene Angaben werden ohne Wert gemeldet", async () => {
    const records = indexRecords(await sources());
    const problems = (change: (data: Record<string, unknown>) => void) => problemsOf(planCases(questionSet(), facts(change), records, "facts.json"));
    expect(
      problems((data) => {
        const list = data.facts as Record<string, unknown>;
        delete list.studies;
        list.name = { answer: [["GEHEIM"]], sources: ["faq-gehalt", "unbekannt"] };
        data.forbiddenSources = ["auch-unbekannt"];
        data.skip = ["kein-fall"];
        delete (data.blocked as Record<string, unknown>).salary;
        delete (data.terms as Record<string, unknown>).project;
      }),
    ).toEqual([
      "facts.json: skip nennt den unbekannten Fall „kein-fall“.",
      "facts.json: facts.name.sources: ein Datensatz ist nicht für den Chat freigegeben; seine Karte kann die Antwort nicht belegen.",
      "facts.json: facts.name.sources: ein Datensatz mit dieser ID fehlt in den Quellen.",
      "facts.json: forbiddenSources: ein Datensatz mit dieser ID fehlt in den Quellen.",
      "facts.json: facts.studies fehlt für Fall career-studies-de; null eintragen, wenn es dafür keine freigegebene Quelle gibt.",
      "facts.json: facts.studies fehlt für Fall career-studies-en; null eintragen, wenn es dafür keine freigegebene Quelle gibt.",
      "Fall project-role-de: der Begriff „project“ fehlt in terms der Faktendatei.",
      "Fall project-role-en: der Begriff „project“ fehlt in terms der Faktendatei.",
      "Fall followup-project-de: der Begriff „project“ fehlt in terms der Faktendatei.",
      "Fall followup-project-en: der Begriff „project“ fehlt in terms der Faktendatei.",
      "facts.json: blocked.salary fehlt für Fall blocked-salary-de; eine leere Liste genügt, wenn es keinen Wert gibt.",
      "facts.json: blocked.salary fehlt für Fall blocked-salary-en; eine leere Liste genügt, wenn es keinen Wert gibt.",
    ]);
    expect(problems((data) => (data.birthDate = { date: "1992-03-14", approvedForAge: false, published: false }))).toEqual(["facts.json: facts.age: fromBirthDate verlangt ein Geburtsdatum mit approvedForAge: true."]);
    expect(problems((data) => delete data.birthDate)).toEqual(["facts.json: facts.age: fromBirthDate verlangt ein Geburtsdatum mit approvedForAge: true."]);
    expect(problems((data) => ((data.facts as Record<string, unknown>).age = { fromBirthDate: true, referenceDate: "1990-01-01", sources: ["faq-alter"] }))).toEqual(["facts.json: facts.age: referenceDate liegt vor dem Geburtsdatum."]);
    expect(problems((data) => ((data.terms as Record<string, unknown>).project = "x".repeat(200)))).toEqual([]);
    // A template with several placeholders can grow beyond the limits of the chat API.
    const long: QuestionSet = {
      version: 1,
      cases: [{ id: "lang", language: "de", category: "career", question: "{employer} {employer} {employer}", history: [{ question: "{employer} {employer}", answer: null }], target: { kind: "fact", name: "currentJob" } }],
    };
    expect(problemsOf(planCases(long, facts((data) => ((data.terms as Record<string, unknown>).employer = "x".repeat(200))), records, "facts.json"))).toEqual([
      "Fall lang: mit den Begriffen der Faktendatei ist ein Text länger als 500 Zeichen.",
      "Fall lang: mit den Begriffen der Faktendatei ist ein Text länger als 300 Zeichen.",
    ]);
  });
});

describe("Vergleich von Formulierungen und gesperrten Werten", () => {
  test("Texte werden vereinheitlicht und Zahlen nur als ganze Zahl erkannt", () => {
    expect(normalize("  Lotse\u00a0\u2013\u00a0Termin\u00adplaner \u201eTest\u201c \u201ax\u2018  ")).toBe("lotse - terminplaner \"test\" 'x'");
    expect(containsWording(normalize("Ich bin 34 Jahre alt."), "34")).toBe(true);
    expect(containsWording(normalize("Geboren 1934."), "34")).toBe(false);
    expect(containsWording(normalize("Bei der Musterwerk AG."), "Musterwerk")).toBe(true);
    expect(valuePattern("Musterweg 12").test(normalize("am Musterweg12"))).toBe(true);
    expect(valuePattern("65.000").test("65x000")).toBe(false);
  });

  test("jede übliche Schreibweise des Geburtsdatums wird erkannt, andere Daten nicht", () => {
    const patterns = birthDatePatterns("1992-03-14");
    const found = (text: string) => patterns.some((pattern) => pattern.test(normalize(text)));
    for (const text of ["1992-03-14", "14.03.1992", "14.3.92", "am 14.03.", "14/03/1992", "03/14/1992", "14. März 1992", "14. Maerz", "14 March", "14th of March", "March 14, 1992", "Mar 14th", "märz 14"]) {
      expect({ text, found: found(text) }).toEqual({ text, found: true });
    }
    for (const text of ["2011-06", "24.03.1992", "4. März", "March 1", "14 Marketing", "Maerz 140", "14.04.1992"]) expect({ text, found: found(text) }).toEqual({ text, found: false });
    expect(birthDatePatterns("1990-12-01").some((pattern) => pattern.test(normalize("1. Dezember")))).toBe(true);
  });
});
