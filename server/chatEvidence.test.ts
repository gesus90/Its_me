import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chatScenario, JOB, PROFILE, SCHOOL, SECRET, SKILL, FAQ, type ChatScenario } from "./chatFakes.test";
import { describeRecord, excerpt, EVIDENCE_LIMIT, EXCERPT_LENGTH, findEvidence } from "./chatEvidence";
import type { Cv } from "./cv";
import { PROFILE_WITHOUT_EXTRAS, profilePublish } from "./cvFixtures.test";
import { chatEntries } from "./ragEntries";

// Search for evidence with the simulated Qdrant and embedding model and the fictional CV file from chatFakes.test.ts,
// imported with the real import. Hits count only if they are still approved and unchanged in the current source file.
const scenarios: ChatScenario[] = [];

async function scenario(...args: Parameters<typeof chatScenario>): Promise<ChatScenario> {
  const created = await chatScenario(...args);
  scenarios.push(created);
  return created;
}

afterEach(() => {
  for (const created of scenarios.splice(0)) created.stop();
});

describe("Belege für eine Frage", () => {
  test("eine belegte Frage findet die Station mit Quellenkarte aus dem freigegebenen Datensatz", async () => {
    const { config } = await scenario();
    const found = await findEvidence(config, "Wann hast du dein Abitur an der Musterschule gemacht?");
    if (!found.ok) throw new Error(found.message);
    expect(found.evidence[0].card).toEqual({
      id: expect.stringMatching(/^[0-9a-f-]{36}$/),
      type: "station",
      title: "Abitur",
      excerpt: "Musterschule, Musterstadt",
      period: { from: "2004-08", to: "2013-06" },
      body: ["Station: Abitur bei Musterschule", "Ort: Musterstadt", "Zeitraum: 2004-08 bis 2013-06", "Fiktiv: Schulabschluss mit Abitur an der Musterschule."],
    });
    expect(found.evidence[0].faqAnswer).toBeNull();
    expect(found.evidence.every((item) => item.score >= config.minScore)).toBe(true);
    expect(JSON.stringify(found)).not.toMatch(SECRET);
  });

  test("ohne passenden Treffer, ohne Collection und ohne freigegebene Einträge gibt es keine Belege", async () => {
    const { config, qdrant } = await scenario();
    expect(await findEvidence(config, "Was ist dein Lieblingsessen?")).toEqual({ ok: true, evidence: [] });
    expect(await findEvidence({ ...config, collection: "gibt-es-nicht" }, "Arbeitest du remote?")).toEqual({ ok: true, evidence: [] });

    const empty = mkdtempSync(join(tmpdir(), "its-me-chat-leer-"));
    const searches = qdrant.requests.length;
    expect(await findEvidence({ ...config, dataDir: empty }, "Arbeitest du remote?")).toEqual({ ok: true, evidence: [] });
    // Without any approved entry in the sources, neither the model nor Qdrant is asked.
    expect(qdrant.requests.length).toBe(searches);
  });

  test("eine entzogene Freigabe oder ein geänderter Text zählt sofort nicht mehr, auch vor dem nächsten Import", async () => {
    const created = await scenario();
    const question = "Wann hast du dein Abitur an der Musterschule gemacht?";
    created.rewrite(PROFILE, { ...SCHOOL, publish: { chat: false } }, JOB, SKILL, FAQ);
    const withdrawn = await findEvidence(created.config, question);
    expect(withdrawn.ok && withdrawn.evidence.map((item) => item.card.title)).not.toContain("Abitur");

    created.rewrite(PROFILE, { ...SCHOOL, to: "2012-06" }, JOB, SKILL, FAQ);
    const changed = await findEvidence(created.config, question);
    expect(changed.ok && changed.evidence.map((item) => item.card.title)).not.toContain("Abitur");

    created.rewrite(PROFILE, SCHOOL, JOB, SKILL, FAQ);
    const restored = await findEvidence(created.config, question);
    expect(restored.ok && restored.evidence[0].card.title).toBe("Abitur");
  });

  test("höchstens vier Belege, sortiert nach Ähnlichkeit", async () => {
    const stations = Array.from({ length: 6 }, (_, index) => ({ ...JOB, id: `station-${index}`, title: `Projektleitung ${index}` }));
    const { config } = await scenario({ CHAT_MIN_SCORE: "0.05" }, [PROFILE, ...stations]);
    const found = await findEvidence(config, "Projektleitung Musterwerk");
    if (!found.ok) throw new Error(found.message);
    expect(found.evidence).toHaveLength(EVIDENCE_LIMIT);
    expect(found.evidence.map((item) => item.score)).toEqual([...found.evidence.map((item) => item.score)].sort((a, b) => b - a));
  });

  test("ungültige Quellen, ein ausgefallenes Embedding-Modell und eine ausgefallene Suche werden ohne Inhalte gemeldet", async () => {
    const created = await scenario();
    writeFileSync(join(created.dataDir, "kaputt.jsonl"), "GEHEIM kein JSON\n");
    const invalid = await findEvidence(created.config, "Arbeitest du remote?");
    expect(invalid).toMatchObject({ ok: false, reason: "quellen-ungueltig", message: expect.stringMatching(/^Die Quellen im Datenordner sind nicht gültig \(1 Fehler, zuerst: Quelle q-[0-9a-f]{12}, Zeile 1: /) });
    expect(JSON.stringify(invalid)).not.toMatch(/GEHEIM|kaputt/);

    const other = await scenario();
    other.embedding.stop();
    expect(await findEvidence(other.config, "Arbeitest du remote?")).toMatchObject({ ok: false, reason: "suche-nicht-verfuegbar", message: expect.stringMatching(/^Embedding-Modell nicht verfügbar \(nicht-erreichbar\)\./) });

    const third = await scenario();
    third.qdrant.stop();
    expect(await findEvidence(third.config, "Arbeitest du remote?")).toMatchObject({ ok: false, reason: "suche-nicht-verfuegbar", message: expect.stringMatching(/^Suche in Qdrant fehlgeschlagen \(nicht-erreichbar\)\./) });
  });
});

describe("Quellenkarten", () => {
  const CV: Cv = {
    profile: { id: "profil", line: 1, name: "GEHEIM-NAME", displayName: null, publish: profilePublish({ chat: true }), title: "Projektleitung", location: null, summary: "Kurzprofil", ...PROFILE_WITHOUT_EXTRAS },
    stations: [{ id: "laufend", line: 2, publish: { chat: true, profile: false }, kind: null, title: "Leitung", organization: "Musterwerk AG", location: null, from: "2019-04", to: null, description: "Fiktiv" }],
    skills: [
      { id: "planung", line: 3, publish: { chat: true, profile: false }, name: "Planung", category: null, summary: "GEHEIM", evidence: [] },
      { id: "tests", line: 4, publish: { chat: true, profile: false }, name: "Tests", category: "Qualität", summary: null, evidence: [] },
    ],
    projects: [{ id: "umzug", line: 5, publish: { chat: true, profile: false }, title: "Umzug", summary: "Rechenzentrum", role: null, year: 2023, skills: [], contribution: "GEHEIM", result: "GEHEIM", sourceUrl: null }],
    faq: [{ id: "faq-a", line: 6, publish: { chat: true }, question: "Frage?", answer: "Antwort." }],
  };
  const entries = chatEntries(CV, "cv.jsonl", "modell");

  test("Titel und Auszug kommen nur aus Feldern, die im Beleg stehen", () => {
    const cards = entries.map((entry) => describeRecord(entry, CV));
    expect(cards.map(({ card }) => [card.type, card.title, card.excerpt, card.period])).toEqual([
      ["profile", "Projektleitung", "Kurzprofil", null],
      ["station", "Leitung", "Musterwerk AG", { from: "2019-04", to: null }],
      ["skill", "Planung", "", null],
      ["skill", "Tests", "Qualität", null],
      ["project", "Umzug", "Rechenzentrum", null],
      ["faq", "Frage?", "Antwort.", null],
    ]);
    expect(cards.map(({ faqAnswer }) => faqAnswer)).toEqual([null, null, null, null, null, "Antwort."]);
    expect(JSON.stringify(cards)).not.toMatch(SECRET);
  });

  test("passt kein Datensatz mehr zum Eintrag, trägt die erste Belegzeile den Titel", () => {
    const empty: Cv = { ...CV, profile: { ...CV.profile, id: "anderes" }, stations: [], skills: [], projects: [], faq: [] };
    expect(entries.map((entry) => describeRecord(entry, empty).card.title)).toEqual(["Projektleitung", "Leitung bei Musterwerk AG", "Planung", "Tests", "Umzug", "Frage?"]);
    expect(describeRecord(entries[1], empty).card.excerpt).toBe("Zeitraum: 2019-04 bis heute Fiktiv");
  });

  test("lange Auszüge werden an einer Wortgrenze gekürzt", () => {
    expect(excerpt("  kurz \n und knapp ")).toBe("kurz und knapp");
    const long = excerpt(`${"Wort ".repeat(60)}Ende`);
    expect(long.length).toBeLessThanOrEqual(EXCERPT_LENGTH);
    expect(long).toEndWith("Wort…");
    const word = excerpt("x".repeat(400));
    expect(word).toBe(`${"x".repeat(EXCERPT_LENGTH - 1)}…`);
  });
});
