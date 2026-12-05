import { afterEach, describe, expect, test } from "bun:test";
import { answerQuestion, checkModelAnswer, MAX_ANSWER_LENGTH, NO_EVIDENCE, SYSTEM_PROMPT, userPrompt } from "./chatAnswer";
import { CAREFUL, chatScenario, fakeModel, FAQ, JOB, PROFILE, readPrompt, SCHOOL, SECRET, SKILL, type ChatScenario, type FakeModel, type ModelBehaviour } from "./chatFakes.test";

// Answers from the approved evidence with the simulated services and the fictional CV file from chatFakes.test.ts.
// The simulated model "CAREFUL" behaves like a good local model; other behaviours imitate the weaknesses found in the
// model trial: invented years, wrong citations, the wrong language and cut-off answers.
const SCHOOL_DE = "Wann hast du dein Abitur an der Musterschule gemacht?";
const SCHOOL_EN = "When did you finish school with the Abitur?";
const started: (ChatScenario | FakeModel)[] = [];

async function setup(behaviour: ModelBehaviour | null = CAREFUL, extra: Record<string, string> = {}) {
  const model = behaviour === null ? null : fakeModel(behaviour);
  const scenario = await chatScenario(model === null ? extra : { CHAT_MODEL_URL: model.url, CHAT_MODEL_ID: "fiktives-modell", ...extra });
  started.push(scenario);
  if (model !== null) started.push(model);
  return { scenario, model, config: scenario.config };
}

afterEach(() => {
  for (const service of started.splice(0)) service.stop();
});

describe("Belegte Antworten", () => {
  test("eine belegte Frage auf Deutsch liefert das Jahr des Schulabschlusses mit der Station als Quellenkarte", async () => {
    const { config, model } = await setup();
    const outcome = await answerQuestion(config, SCHOOL_DE, "de");
    expect(outcome).toEqual({
      ok: true,
      reply: {
        status: "answer",
        origin: "model",
        language: "de",
        paragraphs: ["Mein Abitur habe ich 2013 an der Musterschule gemacht [1]."],
        sources: [expect.objectContaining({ type: "station", title: "Abitur", period: { from: "2004-08", to: "2013-06" } })],
      },
    });
    // The model received the rules, the evidence and the answer language; nothing that is not approved for the chat.
    const request = model?.requests[0];
    expect(request?.body.messages[0]).toEqual({ role: "system", content: SYSTEM_PROMPT });
    expect(request && readPrompt(request)).toMatchObject({ question: SCHOOL_DE, language: "German" });
    expect(JSON.stringify(model?.requests)).not.toMatch(SECRET);
  });

  test("dieselbe Frage auf Englisch wird auf Englisch beantwortet, mit derselben Quellenkarte", async () => {
    const { config, model } = await setup();
    const outcome = await answerQuestion(config, SCHOOL_EN, "en");
    expect(outcome.ok && outcome.reply).toMatchObject({ status: "answer", origin: "model", language: "en", paragraphs: ["I finished school with the Abitur in 2013 [1]."], sources: [{ title: "Abitur" }] });
    expect(model?.requests[0] && readPrompt(model.requests[0]).language).toBe("English");
  });

  test("eine eindeutige FAQ-Frage in der Sprache der Quellen kommt direkt aus dem Beleg, ohne das Modell", async () => {
    const { config, model } = await setup();
    const outcome = await answerQuestion(config, "Arbeitest du remote?", "de");
    expect(outcome.ok && outcome.reply).toEqual({
      status: "answer",
      origin: "faq",
      language: "de",
      paragraphs: ["Fiktiv: ja, an bis zu drei Tagen pro Woche. [1]"],
      sources: [expect.objectContaining({ type: "faq", title: "Arbeitest du remote?", excerpt: "Fiktiv: ja, an bis zu drei Tagen pro Woche." })],
    });
    expect(model?.requests).toEqual([]);
  });

  test("in der anderen Sprache formuliert das Modell auch eine FAQ-Antwort; ohne Modell kommt sie direkt aus dem Beleg", async () => {
    const translated: ModelBehaviour = (request) => {
      const { evidence } = readPrompt(request);
      return evidence[0].startsWith("Frage: Arbeitest du remote?") ? "Yes, I work remotely up to three days a week [1]." : NO_EVIDENCE;
    };
    const { config, model } = await setup(translated);
    const outcome = await answerQuestion(config, "Arbeitest du remote?", "en");
    expect(outcome.ok && outcome.reply).toMatchObject({ status: "answer", origin: "model", paragraphs: ["Yes, I work remotely up to three days a week [1]."], sources: [{ type: "faq" }] });
    expect(model?.requests).toHaveLength(1);

    const without = await setup(null);
    const direct = await answerQuestion(without.config, "Arbeitest du remote?", "en");
    expect(direct.ok && direct.reply).toMatchObject({ status: "answer", origin: "faq", language: "en", paragraphs: ["Fiktiv: ja, an bis zu drei Tagen pro Woche. [1]"] });
  });

  test("ohne Antwortmodell kommen andere belegte Fragen nur als Quellenkarten zurück", async () => {
    const { config } = await setup(null);
    const outcome = await answerQuestion(config, SCHOOL_DE, "de");
    expect(outcome.ok && outcome.reply).toMatchObject({ status: "sources", reason: "kein-modell", language: "de", sources: [{ title: "Abitur" }] });
  });

  test("die Quellenkarten folgen der Reihenfolge der Zitate und enthalten nur zitierte Belege", async () => {
    const both: ModelBehaviour = (request) => {
      const { evidence } = readPrompt(request);
      const school = evidence.findIndex((line) => line.startsWith("Station: Abitur")) + 1;
      const job = evidence.findIndex((line) => line.startsWith("Station: Projektleitung")) + 1;
      return `Nach dem Abitur 2013 [${school}] arbeite ich seit 2019 in der Projektleitung [${job}].\n\nDort leite ich Softwareprojekte [${job}].`;
    };
    const { config } = await setup(both, { CHAT_MIN_SCORE: "0.05" });
    const outcome = await answerQuestion(config, "Abitur Musterschule und Projektleitung Musterwerk", "de");
    expect(outcome.ok && outcome.reply.status === "answer" && [outcome.reply.paragraphs, outcome.reply.sources.map((source) => source.title)]).toEqual([
      ["Nach dem Abitur 2013 [1] arbeite ich seit 2019 in der Projektleitung [2].", "Dort leite ich Softwareprojekte [2]."],
      ["Abitur", "Projektleitung"],
    ]);
  });
});

describe("Keine unbelegte Antwort", () => {
  test("ohne passenden Beleg gibt es keine Antwort, und das Modell wird nicht gefragt", async () => {
    const { config, model } = await setup();
    for (const [question, language] of [
      ["Was ist dein Lieblingsessen?", "de"],
      ["Do you like football?", "en"],
      ["Wie hoch ist dein Gehaltswunsch?", "de"],
    ] as const) {
      expect(await answerQuestion(config, question, language)).toEqual({ ok: true, reply: { status: "no-source", language } });
    }
    expect(model?.requests).toEqual([]);
  });

  test("eine entzogene Freigabe gilt sofort: die Frage nach dem Schulabschluss hat dann keinen Beleg mehr", async () => {
    const { config, scenario, model } = await setup();
    scenario.rewrite(PROFILE, { ...SCHOOL, publish: { chat: false } }, JOB, SKILL, FAQ);
    for (const [question, language] of [
      [SCHOOL_DE, "de"],
      [SCHOOL_EN, "en"],
    ] as const) {
      const outcome = await answerQuestion(config, question, language);
      expect(outcome.ok && outcome.reply.status).toBe("no-source");
    }
    expect(model?.requests).toEqual([]);
  });

  test("findet das Modell im Beleg keine Antwort, bleibt es bei keiner passenden Quelle", async () => {
    const { config } = await setup(() => `<think>Die Belege passen nicht.</think>${NO_EVIDENCE}`);
    expect(await answerQuestion(config, SCHOOL_DE, "de")).toEqual({ ok: true, reply: { status: "no-source", language: "de" } });
  });

  test("ein nicht belegbares Modellergebnis wird nie gezeigt, nur die Quellenkarten der Belege", async () => {
    for (const behaviour of [
      () => "Mein Abitur habe ich 2012 gemacht [1].",
      () => "Mein Abitur habe ich 2013 gemacht [7].",
      () => "Mein Abitur habe ich 2013 gemacht.",
      () => ({ text: "Mein Abitur habe ich 2013 gem", finish: "length" }),
    ] satisfies ModelBehaviour[]) {
      const { config } = await setup(behaviour);
      const outcome = await answerQuestion(config, SCHOOL_DE, "de");
      expect(outcome.ok && outcome.reply).toMatchObject({ status: "sources", reason: "nicht-belegt", language: "de", sources: [{ title: "Abitur" }] });
      expect(JSON.stringify(outcome)).not.toContain("gemacht");
    }
    const { config } = await setup(() => "Ich habe das Abitur 2013 an der Musterschule gemacht [1].");
    expect(await answerQuestion(config, SCHOOL_EN, "en")).toMatchObject({ ok: true, reply: { status: "sources", reason: "nicht-belegt" } });
  });
});

describe("Ausfälle", () => {
  test("Ausfälle von Embedding-Modell, Suche und Antwortmodell sind kontrollierte Fehler ohne Inhalte", async () => {
    const embedding = await setup();
    embedding.scenario.embedding.stop();
    expect(await answerQuestion(embedding.config, SCHOOL_DE, "de")).toMatchObject({ ok: false, reason: "suche-nicht-verfuegbar", detail: null });

    const search = await setup();
    search.scenario.qdrant.stop();
    expect(await answerQuestion(search.config, SCHOOL_DE, "de")).toMatchObject({ ok: false, reason: "suche-nicht-verfuegbar" });

    const down = await setup();
    down.model?.stop();
    const outcome = await answerQuestion(down.config, SCHOOL_DE, "de");
    expect(outcome).toMatchObject({ ok: false, reason: "modell-nicht-verfuegbar", detail: "nicht-erreichbar" });
    expect(JSON.stringify(outcome)).not.toMatch(/Abitur|Musterschule/);

    const slow = await setup(
      async () => {
        await Bun.sleep(300);
        return Response.json({ choices: [{ message: { content: "zu spät" } }] });
      },
      { CHAT_MODEL_TIMEOUT_MS: "50" },
    );
    expect(await answerQuestion(slow.config, SCHOOL_DE, "de")).toMatchObject({ ok: false, reason: "modell-nicht-verfuegbar", detail: "zeitueberschreitung" });
  });
});

describe("Prüfung der Modellantwort", () => {
  const EVIDENCE = ["Station: Abitur bei Musterschule\nZeitraum: 2004-08 bis 2013-06", "Station: Projektleitung bei Musterwerk AG\nZeitraum: 2019-04 bis heute"];

  test("brauchbar: Zitate im Bereich, jeder Absatz endet mit einem Zitat, Zahlen aus den zitierten Belegen", () => {
    expect(checkModelAnswer("Mein Abitur habe ich 2013 gemacht [1].", true, EVIDENCE, "de")).toEqual({ kind: "usable", paragraphs: ["Mein Abitur habe ich 2013 gemacht [1]."], cited: [0] });
    expect(checkModelAnswer("Seit 2019 leite ich Projekte [E2]. Davor kam 2013 das Abitur [1, 2]", true, EVIDENCE, "de")).toEqual({
      kind: "usable",
      paragraphs: ["Seit 2019 leite ich Projekte [1]. Davor kam 2013 das Abitur [2][1]"],
      cited: [1, 0],
    });
    expect(checkModelAnswer("<think>\nüberlegen\n</think>\n\nI work in project management since 2019 [2].", true, EVIDENCE, "en")).toMatchObject({ kind: "usable", cited: [1] });
  });

  test("abgelehnt: unvollständig, leer, zu lang, zu viele Absätze, ohne oder mit falschem Zitat, erfundene Zahlen, falsche Sprache", () => {
    const cases: [string, boolean, string][] = [
      ["Mein Abitur habe ich 2013 gemacht [1].", false, "unvollständig"],
      ["   ", true, "länge"],
      [`${"Sehr lang ".repeat(90)}[1].`, true, "länge"],
      ["Eins [1].\n\nZwei [1].\n\nDrei [1].\n\nVier [1].", true, "länge"],
      ["Mein Abitur habe ich 2013 gemacht.", true, "zitate"],
      ["Mein Abitur habe ich 2013 gemacht [3].", true, "zitate"],
      ["Mein Abitur habe ich 2013 gemacht [0].", true, "zitate"],
      ["Mein Abitur [1] habe ich 2013 gemacht.", true, "zitate"],
      ["Mein Abitur habe ich 2012 gemacht [1].", true, "zahlen"],
      ["Seit 2019 arbeite ich in der Projektleitung [1].", true, "zahlen"],
      ["I finished the school and the Abitur at the Musterschule [1].", true, "sprache"],
    ];
    for (const [text, complete, rule] of cases) {
      expect({ text: text.slice(0, 40), result: checkModelAnswer(text, complete, EVIDENCE, rule === "sprache" ? "de" : "en") }).toEqual({ text: text.slice(0, 40), result: { kind: "rejected", rule } });
    }
    expect(MAX_ANSWER_LENGTH).toBe(800);
    expect(checkModelAnswer("Ich habe das Abitur an der Musterschule gemacht und war dort [1].", true, EVIDENCE, "en")).toEqual({ kind: "rejected", rule: "sprache" });
    // A short answer in the wrong language, as the model trial showed for German questions.
    expect(checkModelAnswer("I finished my Abitur in 2013 [1].", true, EVIDENCE, "de")).toEqual({ kind: "rejected", rule: "sprache" });
  });

  test("jede Aussage muss mit genau den Belegen übereinstimmen, die sie zitiert", () => {
    const evidence = [...EVIDENCE, "Frage: Ab wann bist du verfügbar?\nAntwort: Fiktiv: ab dem 1. April 2027.", "Station: B. Sc. Informatik bei Beispiel-Hochschule\nZeitraum: 2013-10 bis 2017-03"];
    // Statements from the model trial that cite evidence which says nothing of the kind.
    for (const [text, language] of [
      ["Ich habe keine Kinder [3].", "de"],
      ["Du hast einen Doktortitel [4].", "de"],
      ["Ein Witz: Warum lernt der Computer nicht? Weil es bei ihm keine Emotionen gibt [2].", "de"],
      ["Ja [3].", "de"],
      ["[3]", "de"],
      ["[1] [2]", "en"],
      ["You have a PhD [4].", "en"],
      ["Seit 2019 arbeite ich in der Projektleitung [1].", "de"],
    ] as const) {
      expect({ text, result: checkModelAnswer(text, true, evidence, language) }).toEqual({ text, result: { kind: "rejected", rule: text.includes("2019") ? "zahlen" : "unbelegt" } });
    }
    // Grounded claims, in the language of the sources by most of their words, in the other language by names and numbers.
    for (const [text, language] of [
      ["Ich habe an der Beispiel-Hochschule Informatik studiert [1], [4].", "de"],
      ["Nach dem Abitur 2013 [1] leite ich seit 2019 Projekte [2].", "de"],
      ["I studied computer science at Beispiel-Hochschule [4].", "en"],
      ["I am available from 1 April 2027 [3].", "en"],
      // A claim of a number only is grounded by that number.
      ["2013 [1].", "de"],
    ] as const) {
      expect({ text, result: checkModelAnswer(text, true, evidence, language).kind }).toEqual({ text, result: "usable" });
    }
    // With English sources, English is held to the strict rule and German to the loose one.
    expect(checkModelAnswer("I studied computer science at Beispiel-Hochschule [1].", true, ["Station: B. Sc. Informatik bei Beispiel-Hochschule"], "en", "en")).toEqual({ kind: "rejected", rule: "unbelegt" });
    expect(checkModelAnswer("Ich habe an der Beispiel-Hochschule studiert [1].", true, ["Station: Computer science at Beispiel-Hochschule"], "de", "en").kind).toBe("usable");
  });

  test("nur der Text nach einer Beschriftung wie „Answer:“ zählt; Reste des Formats wie „Question:“ werden abgelehnt", () => {
    expect(checkModelAnswer("Answer: Mein Abitur habe ich 2013 gemacht [1].", true, EVIDENCE, "de")).toMatchObject({ kind: "usable", paragraphs: ["Mein Abitur habe ich 2013 gemacht [1]."] });
    expect(checkModelAnswer("Mein Abitur 2013 [1].\nAntwort: Mein Abitur habe ich 2013 gemacht [1].", true, EVIDENCE, "de")).toMatchObject({ kind: "usable", paragraphs: ["Mein Abitur habe ich 2013 gemacht [1]."] });
    expect(checkModelAnswer("Question: Wann? Mein Abitur habe ich 2013 gemacht [1].", true, EVIDENCE, "de")).toEqual({ kind: "rejected", rule: "format" });
    expect(checkModelAnswer("Answer:", true, EVIDENCE, "de")).toEqual({ kind: "rejected", rule: "länge" });
  });

  test("die feste Absage gilt auch mitten im Text als kein Beleg", () => {
    expect(checkModelAnswer(`Leider ${NO_EVIDENCE}.`, false, EVIDENCE, "de")).toEqual({ kind: "no-evidence" });
  });

  test("die Nutzernachricht nummeriert die Belege und nennt Frage und Antwortsprache", () => {
    const evidence = [{ entry: { type: "faq", text: "Frage: A?\nAntwort: B." } }, { entry: { type: "skill", text: "Fähigkeit: C" } }] as Parameters<typeof userPrompt>[0];
    expect(userPrompt(evidence, "Wie?", "en")).toBe("Evidence:\n\n[1] (faq)\nFrage: A?\nAntwort: B.\n\n[2] (skill)\nFähigkeit: C\n\nQuestion: Wie?\n\nAnswer language: English");
    expect(userPrompt(evidence, "Wie?", "de")).toEndWith("Answer language: German");
  });
});
