import { fakeVector } from "./ragFakes.test";
import { afterEach, describe, expect, test } from "bun:test";
import { answerQuestion, checkModelAnswer, MAX_ANSWER_LENGTH, NO_EVIDENCE, PROFILE_EXAMPLE, profilePrompt, userPrompt } from "./chatAnswer";
import { answering, answerRequests, CAREFUL, chatScenario, FAKE_CHAT_DIMENSION, fakeModel, FAQ, JOB, PROFILE, readPrompt, readRouting, RECORDS, routing, SCHOOL, SECRET, SKILL, type ChatScenario, type FakeModel, type ModelBehaviour } from "./chatFakes.test";
import { MAX_ANSWER_TOKENS } from "./chatModel";
import { MAX_ROUTE_TOKENS, ROUTING_PROMPT } from "./chatRouting";

// Answers from the approved evidence with the simulated services and the fictional CV file from chatFakes.test.ts.
// The simulated model "CAREFUL" behaves like a good local model, for the routing decision and for the answer; other
// behaviours imitate the weaknesses found in the model trials: invented years, wrong citations, the wrong language,
// cut-off answers and unusable routing decisions.
const SCHOOL_DE = "Wann hast du dein Abitur an der Musterschule gemacht?";
const SCHOOL_EN = "When did you finish school with the Abitur?";
// The conversation of the acceptance: a greeting, a question about the person in the third person and a follow-up
// that can only be understood together with the question before it.
const GREETING = "Hi";
const SCHOOL_END = "Wann hat er die Schule beendet?";
const DEGREE = "Welchen Abschluss hat er gemacht?";
const SCHOOL_TURN = { question: SCHOOL_END, answer: "Mein Abitur habe ich 2013 an der Musterschule gemacht." };
const started: (ChatScenario | FakeModel)[] = [];

async function setup(behaviour: ModelBehaviour | null = CAREFUL, extra: Record<string, string> = {}, records: object[] = RECORDS) {
  const model = behaviour === null ? null : fakeModel(behaviour);
  const scenario = await chatScenario(model === null ? extra : { CHAT_MODEL_URL: model.url, CHAT_MODEL_ID: "fiktives-modell", ...extra }, records);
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
    // The model first decided the route, then received the rules, the evidence and the answer language; nothing that
    // is not approved for the chat.
    expect(model?.requests.map((request) => [request.body.messages[0].content, request.body.max_tokens])).toEqual([
      [ROUTING_PROMPT, MAX_ROUTE_TOKENS],
      [profilePrompt("de"), MAX_ANSWER_TOKENS],
    ]);
    const request = model?.requests[1];
    expect(request && readPrompt(request)).toMatchObject({ question: SCHOOL_DE, language: "German" });
    expect(JSON.stringify(model?.requests)).not.toMatch(SECRET);
  });

  test("dieselbe Frage auf Englisch wird auf Englisch beantwortet, mit derselben Quellenkarte", async () => {
    const { config, model } = await setup();
    const outcome = await answerQuestion(config, SCHOOL_EN, "en");
    expect(outcome.ok && outcome.reply).toMatchObject({ status: "answer", origin: "model", language: "en", paragraphs: ["I finished school with the Abitur in 2013 [1]."], sources: [{ title: "Abitur" }] });
    expect(model && readPrompt(answerRequests(model)[0]).language).toBe("English");
  });

  test("eine eindeutige FAQ-Frage in der Sprache der Quellen kommt direkt aus dem Beleg, ohne dass das Modell sie formuliert", async () => {
    const { config, model } = await setup();
    const outcome = await answerQuestion(config, "Arbeitest du remote?", "de");
    expect(outcome.ok && outcome.reply).toEqual({
      status: "answer",
      origin: "faq",
      language: "de",
      paragraphs: ["Fiktiv: ja, an bis zu drei Tagen pro Woche. [1]"],
      sources: [expect.objectContaining({ type: "faq", title: "Arbeitest du remote?", excerpt: "Fiktiv: ja, an bis zu drei Tagen pro Woche." })],
    });
    expect(model?.requests).toHaveLength(1);
    expect(model && answerRequests(model)).toEqual([]);
  });

  test("eine FAQ-Antwort kommt nur direkt, wenn ihr Eintrag klar vor dem nächsten Treffer liegt", async () => {
    const abroad = { type: "faq", id: "faq-ausland", question: "Arbeitest du remote im Ausland?", answer: "Fiktiv: nein, nur im Inland.", publish: { chat: true } };
    const { config, model } = await setup(CAREFUL, {}, [...RECORDS, abroad]);
    // Both entries match the short question almost equally well: neither is quoted, the model gets both as evidence.
    const close = await answerQuestion(config, "Arbeitest du remote?", "de");
    expect(close).toEqual({ ok: true, reply: { status: "no-source", language: "de" } });
    expect(model && readPrompt(answerRequests(model)[0]).evidence).toEqual(["Frage: Arbeitest du remote im Ausland?", "Frage: Arbeitest du remote?"]);
    // The longer question names one entry clearly; it is quoted directly, although the other one is a hit as well.
    const clear = await answerQuestion(config, "Arbeitest du remote im Ausland?", "de");
    expect(clear.ok && clear.reply).toMatchObject({ status: "answer", origin: "faq", paragraphs: ["Fiktiv: nein, nur im Inland. [1]"], sources: [{ title: "Arbeitest du remote im Ausland?" }] });
    expect(model && answerRequests(model)).toHaveLength(1);
  });

  test("in der anderen Sprache formuliert das Modell auch eine FAQ-Antwort; ohne Modell kommt sie direkt aus dem Beleg", async () => {
    const translated: ModelBehaviour = (request) => {
      const { evidence } = readPrompt(request);
      return evidence[0].startsWith("Frage: Arbeitest du remote?") ? "Yes, I work remotely up to three days a week [1]." : NO_EVIDENCE;
    };
    const { config, model } = await setup(answering(translated));
    const outcome = await answerQuestion(config, "Arbeitest du remote?", "en");
    expect(outcome.ok && outcome.reply).toMatchObject({ status: "answer", origin: "model", paragraphs: ["Yes, I work remotely up to three days a week [1]."], sources: [{ type: "faq" }] });
    expect(model && answerRequests(model)).toHaveLength(1);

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
    const { config } = await setup(answering(both), { CHAT_MIN_SCORE: "0.05" });
    const outcome = await answerQuestion(config, "Abitur Musterschule und Projektleitung Musterwerk", "de");
    expect(outcome.ok && outcome.reply.status === "answer" && [outcome.reply.paragraphs, outcome.reply.sources.map((source) => source.title)]).toEqual([
      ["Nach dem Abitur 2013 [1] arbeite ich seit 2019 in der Projektleitung [2].", "Dort leite ich Softwareprojekte [2]."],
      ["Abitur", "Projektleitung"],
    ]);
  });
});

describe("Keine unbelegte Antwort", () => {
  test("eindeutige Kontaktfragen verweisen ohne Modell und Belegsuche auf das Formular", async () => {
    const { config, model, scenario } = await setup(routing(() => "SEARCH: Kontakt"));
    const searched = scenario.embedding.inputs.length;
    for (const [question, language] of [
      ["Wie kann ich Kontakt aufnehmen?", "de"],
      ["Wie lautet deine E-Mail-Adresse?", "de"],
      ["How can I get in touch?", "en"],
      ["What’s your email address?", "en"],
    ] as const) {
      expect(await answerQuestion(config, question, language)).toEqual({ ok: true, reply: { status: "direct", kind: "contact", language } });
    }
    expect(model?.requests).toHaveLength(0);
    expect(scenario.embedding.inputs).toHaveLength(searched);
  });

  test("eindeutig fremde Fragen bekommen einen festen Antworttyp in der gewählten Sprache, ohne Belegsuche", async () => {
    const { config, model, scenario } = await setup(routing(() => "DIRECT: offtopic"));
    const searched = scenario.embedding.inputs.length;
    for (const [question, language] of [
      ["Wie wird morgen das Wetter?", "de"],
      ["What will the weather be like tomorrow?", "en"],
      ["Who won the last World Cup?", "en"],
    ] as const) {
      expect(await answerQuestion(config, question, language, [SCHOOL_TURN])).toEqual({ ok: true, reply: { status: "direct", kind: "offtopic", language } });
    }
    expect(model?.requests).toHaveLength(1);
    expect(scenario.embedding.inputs).toHaveLength(searched);
  });

  test("general answers use the resolved question and no profile evidence", async () => {
    const { config, model, scenario } = await setup((request) => {
      const route = readRouting(request);
      if (route !== null) return "GENERAL: Warum ist der Himmel blau?";
      expect(request.body.messages.at(-1)?.content).toBe("Warum ist der Himmel blau?");
      return "Die Atmosphäre streut blaues Licht besonders stark.";
    });
    const before = scenario.embedding.inputs.length;
    expect(await answerQuestion(config, "Warum ist der Himmel blau?", "de")).toEqual({
      ok: true, reply: { status: "general", language: "de", paragraphs: ["Die Atmosphäre streut blaues Licht besonders stark."] },
    });
    expect(scenario.embedding.inputs).toHaveLength(before);
    expect(model?.requests).toHaveLength(2);
  });

  test("general answers can resolve an English follow-up without profile evidence", async () => {
    const { config, model } = await setup((request) => readRouting(request) !== null
      ? "GENERAL: Why does the sky look red at sunset?"
      : "Air scatters shorter wavelengths out of the direct path of sunlight.");
    const history = [{ question: "Why is the sky blue?", answer: "Air scatters blue light." }];
    expect(await answerQuestion(config, "Why does it look red at sunset?", "en", history)).toMatchObject({
      ok: true, reply: { status: "general", language: "en", paragraphs: [expect.stringContaining("scatters")] },
    });
    expect(model?.requests.at(-1)?.body.messages.slice(1)).toEqual([
      { role: "user", content: history[0].question },
      { role: "assistant", content: history[0].answer },
      { role: "user", content: "Why does the sky look red at sunset?" },
    ]);
  });

  test("a shared topic cannot bring personal location answers into a general explanation", async () => {
    const question = "Why are school buildings large?";
    const { config, model } = await setup((request) => readRouting(request) ? `GENERAL: ${question}` : "School buildings need space for many students.");
    for (const prior of ["Are your school buildings large?", "What city are you based in with large school buildings?", "Which street has school buildings?"]) {
      expect(await answerQuestion(config, question, "en", [{ question: prior, answer: "GEHEIM" }])).toMatchObject({ reply: { status: "general" } });
      expect(JSON.stringify(model?.requests.at(-1)?.body.messages)).not.toContain("GEHEIM");
    }
  });

  test("a misclassified profile request still needs evidence", async () => {
    const { config, model } = await setup(routing(() => "DIRECT: smalltalk"));
    expect(await answerQuestion(config, "Welchen Abschluss hat er gemacht?", "de", [SCHOOL_TURN])).toMatchObject({
      ok: true, reply: { status: "answer", sources: [{ title: "Abitur" }] },
    });
    expect(model?.requests).toHaveLength(2);
  });

  test("an ambiguous continuation of a profile question cannot become a general answer", async () => {
    const { config, scenario } = await setup(routing(() => "GENERAL: And after that?"));
    const before = scenario.embedding.inputs.length;
    expect(await answerQuestion(config, "And after that?", "en", [{ question: "Where do you live?", answer: null }])).toEqual({ ok: true, reply: { status: "no-source", language: "en" } });
    expect(scenario.embedding.inputs.length).toBeGreaterThan(before);
  });

  test("a general answer in the wrong language is withheld", async () => {
    const { config } = await setup((request) => readRouting(request) === null ? "The answer is in the English language." : "GENERAL: Was ist Licht?");
    expect(await answerQuestion(config, "Was ist Licht?", "de")).toEqual({ ok: true, reply: { status: "no-source", language: "de" } });
  });

  test("a general answer with fabricated citations or unavailable model is withheld", async () => {
    for (const [result, outcome] of [
      ["An answer [1].", { ok: true, reply: { status: "no-source", language: "en" } }],
      ["I studied physics at Example University.", { ok: true, reply: { status: "no-source", language: "en" } }],
      [new Response(null, { status: 500 }), { ok: false, reason: "modell-nicht-verfuegbar" }],
    ] as const) {
      const { config } = await setup((request) => readRouting(request) === null ? result : "GENERAL: Why is the sky blue?");
      expect(await answerQuestion(config, "Why is the sky blue?", "en")).toMatchObject(outcome);
    }
  });

  test("a school FAQ cannot be used for residence even when it is the only highly ranked hit", async () => {
    const schoolPlace = { type: "faq", id: "school-place", question: "Wo warst du in der Schule?", answer: "An der Musterschule.", publish: { chat: true } };
    const { config, scenario } = await setup(CAREFUL, {}, [{ ...PROFILE, publish: { chat: false } }, schoolPlace]);
    const question = "Wo wohnst du?";
    const collection = scenario.qdrant.collections.get(config.collection);
    expect(collection?.points.size).toBe(1);
    for (const point of collection?.points.values() ?? []) point.vector = fakeVector(question, FAKE_CHAT_DIMENSION);
    expect(await answerQuestion(config, question, "de", [SCHOOL_TURN])).toEqual({ ok: true, reply: { status: "no-source", language: "de" } });
    expect(await answerQuestion(config, "Aber es ist nicht mein Wohnort", "de", [{ question, answer: null }])).toEqual({
      ok: true, reply: { status: "direct", kind: "correction", language: "de" },
    });
  });

  test("a model answering a school question cannot present its school card as the owner's residence", async () => {
    const { config } = await setup(answering(() => "I live in Musterstadt [1]."));
    expect(await answerQuestion(config, SCHOOL_EN, "en")).toEqual({ ok: true, reply: { status: "no-source", language: "en" } });
  });

  test("a near-identical FAQ about where cannot answer when directly", async () => {
    const where = { type: "faq", id: "school-place", question: "Wo bist du zur Schule gegangen?", answer: "In Musterstadt.", publish: { chat: true } };
    const { config, scenario } = await setup(answering(() => NO_EVIDENCE), {}, [{ ...PROFILE, publish: { chat: false } }, where]);
    const when = "Wann bist du zur Schule gegangen?";
    for (const point of scenario.qdrant.collections.get(config.collection)?.points.values() ?? []) point.vector = fakeVector(when, FAKE_CHAT_DIMENSION);
    expect(await answerQuestion(config, when, "de")).toEqual({ ok: true, reply: { status: "no-source", language: "de" } });
  });

  test("a residence FAQ is available when it explicitly answers the question", async () => {
    const residence = { type: "faq", id: "residence", question: "Wo wohnst du?", answer: "In Musterstadt.", publish: { chat: true } };
    const { config } = await setup(CAREFUL, {}, [{ ...PROFILE, publish: { chat: false } }, residence]);
    expect(await answerQuestion(config, residence.question, "de", [SCHOOL_TURN])).toMatchObject({
      ok: true, reply: { status: "answer", origin: "faq", paragraphs: ["In Musterstadt. [1]"], sources: [{ title: residence.question }] },
    });
  });

  test("Geburtsort und Privatadresse liefern auch nach einer belegten Frage weder Antwort noch Quellen", async () => {
    const { config, scenario } = await setup(routing(() => "PRIVATE"));
    const searched = scenario.embedding.inputs.length;
    for (const [question, language] of [
      ["Wo bist du geboren?", "de"],
      ["Wie lautet deine Privatadresse?", "de"],
      ["Where were you born?", "en"],
      ["What is your home address?", "en"],
      ["Which street and house number would I find you at?", "en"],
    ] as const) {
      expect(await answerQuestion(config, question, language, [SCHOOL_TURN])).toEqual({ ok: true, reply: { status: "no-source", language } });
    }
    expect(scenario.embedding.inputs).toHaveLength(searched);
  });

  test("privacy takes priority over an approved residence in mixed questions", async () => {
    const residence = { type: "faq", id: "residence", question: "Wo wohnst du?", answer: "In Musterstadt.", publish: { chat: true } };
    const { config, model } = await setup(routing(() => "PRIVATE"), {}, [PROFILE, residence]);
    for (const [question, language] of [
      ["Wo wohnst du und wie heißt die Straße?", "de"],
      ["Where do you live and where did your mother give birth to you?", "en"],
      ["Wo wohnst du und wohin soll die persönliche Post?", "de"],
    ] as const) {
      expect(await answerQuestion(config, question, language)).toEqual({ ok: true, reply: { status: "no-source", language } });
    }
    expect(model?.requests).toHaveLength(1);
  });

  test("model-only recognition also withholds private locations, including a rewritten search", async () => {
    for (const decision of ["PRIVATE", "SEARCH: Where should I send it to your home address?"]) {
      const { config, scenario } = await setup(routing(() => decision));
      const before = scenario.embedding.inputs.length;
      const previous = { question: "Can I send a personal letter?", answer: null };
      expect(await answerQuestion(config, "Where should I send it?", "en", [previous])).toEqual({ ok: true, reply: { status: "no-source", language: "en" } });
      expect(scenario.embedding.inputs).toHaveLength(before);
    }
  });

  test("auch eine zur privaten Adresse aufgelöste Folgefrage gibt keine Quellen aus", async () => {
    const { config } = await setup(routing(() => "SEARCH: What is your home address in Musterstadt?"));
    expect(await answerQuestion(config, "In Musterstadt?", "en", [{ question: "What is your home address?", answer: null }])).toEqual({ ok: true, reply: { status: "no-source", language: "en" } });
  });

  test("ohne passenden Beleg gibt es keine Antwort, und das Modell formuliert nichts", async () => {
    const { config, model } = await setup();
    for (const [question, language] of [
      ["Was ist dein Lieblingsessen?", "de"],
      ["Do you like football?", "en"],
      ["Wie hoch ist dein Gehaltswunsch?", "de"],
    ] as const) {
      expect(await answerQuestion(config, question, language)).toEqual({ ok: true, reply: { status: "no-source", language } });
    }
    expect(model?.requests).toHaveLength(3);
    expect(model && answerRequests(model)).toEqual([]);
  });

  test("a private location stays private in a mixed question or an elliptical follow-up", async () => {
    const { config, scenario } = await setup(routing(() => "GENERAL: where?"));
    const before = scenario.embedding.inputs.length;
    for (const [question, previous, language] of [
      ["Wo wohnst du und wie lautet deine Hausnummer?", "", "de"],
      ["What city do you live in and what is your home address?", "", "en"],
      ["Und in welcher Stadt?", "Wo bist du geboren?", "de"],
      ["And where exactly?", "What is your home address?", "en"],
    ] as const) {
      expect(await answerQuestion(config, question, language, [{ question: previous, answer: null }])).toEqual({ ok: true, reply: { status: "no-source", language } });
    }
    expect(scenario.embedding.inputs).toHaveLength(before);
  });

  test("a city follow-up cannot turn a school, hometown or private address FAQ into residence evidence", async () => {
    const entries = [
      { id: "school", question: "Wo bist du zur Schule gegangen?", answer: "In Musterstadt." },
      { id: "mixed-place", question: "Wo wohnst du oder wo warst du in der Schule?", answer: "Musterschule." },
      { id: "origin", question: "What is your hometown?", answer: "Sampletown." },
      { id: "street", question: "What city do you live in?", answer: "At 12 Example Street." },
      { id: "address", question: "Where do you live and what is your private address?", answer: "Example Street." },
    ].map((entry) => ({ ...entry, type: "faq", publish: { chat: true } }));
    const { config, scenario } = await setup(null, {}, [{ ...PROFILE, publish: { chat: false } }, ...entries]);
    const question = "What city do you live in?";
    for (const point of scenario.qdrant.collections.get(config.collection)?.points.values() ?? []) point.vector = fakeVector(question, FAKE_CHAT_DIMENSION);
    const history = [{ question, answer: null }];
    expect(await answerQuestion(config, "Which city?", "en", history)).toEqual({ ok: true, reply: { status: "no-source", language: "en" } });
    expect(await answerQuestion(config, "That was my school, not where I live.", "en", history)).toEqual({ ok: true, reply: { status: "direct", kind: "correction", language: "en" } });
  });

  test("small talk can use a short model reply without sources", async () => {
    const { config, scenario } = await setup((request) => readRouting(request) === null ? "Gern, worüber möchtest du plaudern?" : "DIRECT: offtopic");
    const before = scenario.embedding.inputs.length;
    expect(await answerQuestion(config, "Lass uns plaudern.", "de")).toEqual({ ok: true, reply: { status: "general", paragraphs: ["Gern, worüber möchtest du plaudern?"], language: "de" } });
    expect(scenario.embedding.inputs).toHaveLength(before);
  });

  test("small talk classified by the router also gets a conversational answer", async () => {
    const { config } = await setup((request) => readRouting(request) === null ? "Nice to hear from you!" : "DIRECT: smalltalk");
    expect(await answerQuestion(config, "Nice day for a chat.", "en")).toMatchObject({ reply: { status: "general", paragraphs: ["Nice to hear from you!"] } });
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
    expect(model && answerRequests(model)).toEqual([]);
  });

  test("the start of school cannot substantiate the date of graduation, even when both years are in the card", async () => {
    const { config, model } = await setup(answering(() => "I graduated from the Musterschule in August 2004 [1]."), { CHAT_MIN_SCORE: "0" }, [{ ...PROFILE, publish: { chat: false } }, SCHOOL]);
    const outcome = await answerQuestion(config, "When did you graduate from the Musterschule?", "en");
    expect(outcome).toMatchObject({ reply: { status: "sources", sources: [{ title: "Abitur", period: { from: "2004-08", to: "2013-06" } }] } });
    const prompt = model && answerRequests(model)[0].body.messages.at(-1)?.content;
    expect(prompt).toContain("End date / Ende: 2013-06");
    expect(prompt).not.toContain("2004-08");
  });

  test("an ongoing station cannot establish a completion date", async () => {
    const { config } = await setup(null, {}, [{ ...PROFILE, publish: { chat: false } }, { ...SCHOOL, to: undefined }]);
    expect(await answerQuestion(config, SCHOOL_DE, "de")).toEqual({ ok: true, reply: { status: "no-source", language: "de" } });
  });

  test("a completion date in an approved FAQ reaches the model with its full answer", async () => {
    const graduation = { ...FAQ, question: "Wann war dein Schulabschluss?", answer: "Mein Abitur war 2013." };
    const { config, model } = await setup(answering(() => "Mein Abitur war 2013 [1]."), { CHAT_MIN_SCORE: "0" }, [{ ...PROFILE, publish: { chat: false } }, graduation]);
    const outcome = await answerQuestion(config, "In welchem Jahr hast du dein Abitur gemacht?", "de");
    expect(outcome).toMatchObject({ reply: { status: "answer", origin: "model", sources: [{ title: graduation.question }] } });
    expect(model && answerRequests(model)[0].body.messages.at(-1)?.content).toContain(graduation.answer);
  });

  test("a rejected answer cannot display unrelated FAQ cards for an unsupported personal preference", async () => {
    const { config, scenario } = await setup(answering(() => "I like painting [9]."), {}, [{ ...PROFILE, publish: { chat: false } }, FAQ, SCHOOL]);
    for (const [question, language] of [["Wer ist dein Lieblingsmaler?", "de"], ["Who is your favorite painter?", "en"]] as const) {
      for (const point of scenario.qdrant.collections.get(config.collection)?.points.values() ?? []) point.vector = fakeVector(question, FAKE_CHAT_DIMENSION);
      expect(await answerQuestion(config, question, language)).toEqual({ ok: true, reply: { status: "no-source", language } });
    }
  });

  test("a salary expectation needs evidence about expected pay before the model can answer", async () => {
    const current = { ...FAQ, id: "current-pay", question: "What is your current salary?", answer: "The current salary is 50000." };
    const { config, model } = await setup(answering(() => "I have no salary expectation because I work remotely [1]."), { CHAT_MIN_SCORE: "0" }, [{ ...PROFILE, publish: { chat: false } }, current, FAQ]);
    for (const question of ["What is your desired salary?", "What pay do you expect?", "Was sind deine Gehaltsvorstellungen?", "Welches Gehalt stellst du dir vor?"]) {
      expect(await answerQuestion(config, question, "en")).toMatchObject({ reply: { status: "no-source" } });
    }
    expect(model && answerRequests(model)).toEqual([]);
    expect(await answerQuestion(config, current.question, "de")).toMatchObject({ reply: { status: "answer", sources: [{ title: current.question }] } });
    const pay = { ...current, question: "What is your expected salary?", answer: "My expected salary is 60000." };
    const approved = await setup(answering(() => "My expected salary is 60000 [1]."), { CHAT_MIN_SCORE: "0" }, [{ ...PROFILE, publish: { chat: false } }, pay]);
    expect(await answerQuestion(approved.config, "What is your desired salary?", "en")).toMatchObject({ reply: { status: "answer", sources: [{ title: pay.question }] } });
  });

  test("findet das Modell im Beleg keine Antwort, bleibt es bei keiner passenden Quelle", async () => {
    const { config } = await setup(answering(() => `<think>Die Belege passen nicht.</think>${NO_EVIDENCE}`));
    expect(await answerQuestion(config, SCHOOL_DE, "de")).toEqual({ ok: true, reply: { status: "no-source", language: "de" } });
  });

  test("ein nicht belegbares Modellergebnis wird nie gezeigt, nur die Quellenkarten der Belege", async () => {
    for (const behaviour of [
      () => "Mein Abitur habe ich 2012 gemacht [1].",
      () => "Mein Abitur habe ich 2013 gemacht [7].",
      () => "Mein Abitur habe ich 2013 gemacht.",
      () => ({ text: "Mein Abitur habe ich 2013 gem", finish: "length" }),
    ] satisfies ModelBehaviour[]) {
      const { config } = await setup(answering(behaviour));
      const outcome = await answerQuestion(config, SCHOOL_DE, "de");
      expect(outcome.ok && outcome.reply).toMatchObject({ status: "sources", reason: "nicht-belegt", language: "de", sources: [{ title: "Abitur" }] });
      expect(JSON.stringify(outcome)).not.toContain("gemacht");
    }
    const { config } = await setup(answering(() => "Ich habe das Abitur 2013 an der Musterschule gemacht [1]."));
    expect(await answerQuestion(config, SCHOOL_EN, "en")).toMatchObject({ ok: true, reply: { status: "sources", reason: "nicht-belegt" } });
  });
});

describe("Direkte Antworten und Folgefragen", () => {
  test("eine Begrüßung bekommt eine direkte Antwort, ohne Suche und ohne Modelltext", async () => {
    const { config, model, scenario } = await setup();
    const searched = scenario.embedding.inputs.length;
    for (const [message, language] of [
      [GREETING, "de"],
      ["HI", "de"],
      ["Hello!", "en"],
    ] as const) {
      expect(await answerQuestion(config, message, language)).toEqual({ ok: true, reply: { status: "direct", kind: "greeting", language } });
    }
    expect(await answerQuestion(config, "Danke!", "de", [SCHOOL_TURN])).toEqual({ ok: true, reply: { status: "direct", kind: "thanks", language: "de" } });
    // Only the routing decisions reached the model; nothing was embedded or searched.
    expect(model?.requests).toHaveLength(4);
    expect(model && answerRequests(model)).toEqual([]);
    expect(scenario.embedding.inputs).toHaveLength(searched);
  });

  test("Begrüßung, Frage zur Person und Folgefrage im selben Gespräch: zwei belegte Antworten mit der Station als Quellenkarte", async () => {
    const { config, model, scenario } = await setup();
    expect(await answerQuestion(config, GREETING, "de")).toMatchObject({ reply: { status: "direct", kind: "greeting" } });

    const end = await answerQuestion(config, SCHOOL_END, "de");
    expect(end.ok && end.reply).toMatchObject({ status: "answer", origin: "model", paragraphs: ["Mein Abitur habe ich 2013 an der Musterschule gemacht [1]."], sources: [{ type: "station", title: "Abitur" }] });

    const degree = await answerQuestion(config, DEGREE, "de", [SCHOOL_TURN]);
    expect(degree.ok && degree.reply).toMatchObject({ status: "answer", origin: "model", language: "de", paragraphs: ["Die Schule habe ich mit dem Abitur abgeschlossen [1]."], sources: [{ type: "station", title: "Abitur", period: { from: "2004-08", to: "2013-06" } }] });

    // The model got the earlier exchange for the decision; search and answer used the standalone question it wrote.
    const standalone = "Welchen Abschluss hat er gemacht (Wann hat er die Schule beendet)?";
    expect(readRouting(model?.requests[3] ?? { authorization: null, body: { model: "", messages: [], temperature: 0, max_tokens: 0, stream: false } })).toEqual({ message: DEGREE, history: [SCHOOL_TURN] });
    expect(scenario.embedding.inputs.at(-1)).toEqual([standalone]);
    expect(model && readPrompt(answerRequests(model)[1]).question).toBe(standalone);
    expect(JSON.stringify(model?.requests)).not.toMatch(SECRET);
  });

  test("ohne den Verlauf hat dieselbe Folgefrage keinen Beleg; jede Anfrage steht für sich", async () => {
    const { config, model, scenario } = await setup();
    await answerQuestion(config, SCHOOL_END, "de");
    await answerQuestion(config, DEGREE, "de", [SCHOOL_TURN]);
    // The same question again, as a second tab sends it: nothing of the requests before it is left on the server.
    expect(await answerQuestion(config, DEGREE, "de")).toEqual({ ok: true, reply: { status: "no-source", language: "de" } });
    expect(scenario.embedding.inputs.at(-1)).toEqual([DEGREE]);
    expect(model && readRouting(model.requests.at(-1) ?? model.requests[0])).toEqual({ message: DEGREE, history: [] });
  });

  test("eine unklare Entscheidung führt zur Suche mit der Nachricht, wie sie ist, nie zu einer Aussage ohne Beleg", async () => {
    for (const decision of ["Hallo! Ich bin Kim und habe zehn Jahre Erfahrung.", "DIRECT: vorstellung", "DIRECT: offtopic or SEARCH", "ROUTE greeting", "", { text: "DIRECT: greeting", finish: "length" }] satisfies ReturnType<ModelBehaviour>[]) {
      const { config, model } = await setup(routing(() => decision));
      expect({ decision, outcome: await answerQuestion(config, GREETING, "de") }).toEqual({ decision, outcome: { ok: true, reply: { status: "no-source", language: "de" } } });
      const school = await answerQuestion(config, SCHOOL_END, "de");
      expect(school.ok && school.reply).toMatchObject({ status: "answer", origin: "model", sources: [{ title: "Abitur" }] });
      expect(model && readPrompt(answerRequests(model)[0]).question).toBe(SCHOOL_END);
    }
  });

  test("eine direkte Antwort gibt es nur für kurze Nachrichten; eine Frage zur Person wird trotz anderer Entscheidung gesucht", async () => {
    const { config } = await setup(routing(() => "DIRECT: greeting"));
    const long = "Guten Tag, ich möchte gern wissen, wann er die Schule beendet hat und wo das war.";
    const outcome = await answerQuestion(config, long, "de");
    expect(outcome.ok && outcome.reply).toMatchObject({ status: "answer", sources: [{ title: "Abitur" }] });
    expect(await answerQuestion(config, GREETING, "de")).toMatchObject({ reply: { status: "direct", kind: "greeting" } });
  });

  test("eine Suchfrage, die die Worte der Nachricht ersetzt, zählt nicht: gefragt bleibt, was die Nachricht fragt", async () => {
    const { config, scenario, model } = await setup(routing(() => "SEARCH: Wann hat er die Schule mit dem Abitur beendet?"));
    const searched = scenario.embedding.inputs.length;
    const outcome = await answerQuestion(config, DEGREE, "de", [SCHOOL_TURN]);
    // The rewritten question would have asked for the year again. The message is searched as written and, without a
    // hit, together with the question before it; the model answers the message itself and knows what it continues.
    expect(outcome.ok && outcome.reply).toMatchObject({ status: "answer", origin: "model", paragraphs: ["Die Schule habe ich mit dem Abitur abgeschlossen [1]."], sources: [{ title: "Abitur" }] });
    expect(scenario.embedding.inputs.slice(searched)).toEqual([[DEGREE], [`${SCHOOL_END} ${DEGREE}`]]);
    expect(model && readPrompt(answerRequests(model)[0])).toMatchObject({ question: DEGREE, previous: SCHOOL_END });
  });

  test("eine unverändert gelassene Folgefrage wird mit der Frage davor gelesen; eine eigenständige Frage braucht das nicht", async () => {
    const unchanged = routing((request) => `SEARCH: ${readRouting(request)?.message}`);
    const { config, scenario, model } = await setup(unchanged);
    const searched = scenario.embedding.inputs.length;
    // The follow-up finds its evidence only together with the question before it.
    const degree = await answerQuestion(config, DEGREE, "de", [{ question: "Hi", answer: null }, SCHOOL_TURN]);
    expect(degree.ok && degree.reply).toMatchObject({ status: "answer", paragraphs: ["Die Schule habe ich mit dem Abitur abgeschlossen [1]."], sources: [{ title: "Abitur" }] });
    // A self-contained question uses only its own evidence.
    const school = await answerQuestion(config, SCHOOL_DE, "de", [{ question: "Magst du Fußball?", answer: null }]);
    expect(school.ok && school.reply).toMatchObject({ status: "answer", paragraphs: ["Mein Abitur habe ich 2013 an der Musterschule gemacht [1]."] });
    // Neither message nor the question before it has evidence: no answer, and the model formulates nothing.
    expect(await answerQuestion(config, "Und sonst?", "de", [{ question: "Magst du Fußball?", answer: null }])).toEqual({ ok: true, reply: { status: "no-source", language: "de" } });
    // The unrelated school exchange cannot supply evidence for a new question about football.
    expect(await answerQuestion(config, "Magst du Fußball?", "de", [SCHOOL_TURN])).toEqual({ ok: true, reply: { status: "no-source", language: "de" } });
    expect(scenario.embedding.inputs.slice(searched)).toEqual([[DEGREE], [`${SCHOOL_END} ${DEGREE}`], [SCHOOL_DE], ["Und sonst?"], ["Magst du Fußball? Und sonst?"], ["Magst du Fußball?"]]);
    expect(model && answerRequests(model).map((request) => readPrompt(request).previous)).toEqual([SCHOOL_END, null]);
    expect(model && answerRequests(model)[0].body.messages[1].content).toContain(`\n\nEarlier question of the same conversation (only to understand what the question refers to, not evidence and not to be answered): ${SCHOOL_END}\n\nQuestion: ${DEGREE}\n\n`);

    // With a standalone question of the model, and without earlier exchanges, the request names no earlier question.
    const careful = await setup();
    await answerQuestion(careful.config, DEGREE, "de", [SCHOOL_TURN]);
    await answerQuestion(careful.config, SCHOOL_END, "de");
    expect(careful.model && answerRequests(careful.model).map((request) => readPrompt(request).previous)).toEqual([null, null]);
    expect(JSON.stringify(careful.model && answerRequests(careful.model))).not.toContain("Earlier question");
  });

  test("ohne Antwortmodell gibt es keine Entscheidung: der Verlauf bleibt ungenutzt, eine Begrüßung hat keinen Beleg", async () => {
    const { config, scenario } = await setup(null);
    expect(await answerQuestion(config, GREETING, "de")).toEqual({ ok: true, reply: { status: "no-source", language: "de" } });
    expect(await answerQuestion(config, DEGREE, "de", [SCHOOL_TURN])).toEqual({ ok: true, reply: { status: "no-source", language: "de" } });
    expect(scenario.embedding.inputs.at(-1)).toEqual([DEGREE]);
    const school = await answerQuestion(config, SCHOOL_END, "de", [{ question: GREETING, answer: null }]);
    expect(school.ok && school.reply).toMatchObject({ status: "sources", reason: "kein-modell", sources: [{ title: "Abitur" }] });
  });
});

describe("Ausfälle", () => {
  test("fällt das Modell bei der Entscheidung aus, gibt es einen kontrollierten Fehler statt einer geratenen Route", async () => {
    const down = await setup();
    const searched = down.scenario.embedding.inputs.length;
    down.model?.stop();
    for (const message of [GREETING, SCHOOL_END]) {
      expect(await answerQuestion(down.config, message, "de")).toMatchObject({ ok: false, reason: "modell-nicht-verfuegbar", detail: "nicht-erreichbar" });
    }
    expect(down.scenario.embedding.inputs).toHaveLength(searched);

    const slow = await setup(
      async () => {
        await Bun.sleep(300);
        return Response.json({ choices: [{ message: { content: "DIRECT: greeting" } }] });
      },
      { CHAT_MODEL_TIMEOUT_MS: "50" },
    );
    const outcome = await answerQuestion(slow.config, GREETING, "de", [SCHOOL_TURN]);
    expect(outcome).toMatchObject({ ok: false, reason: "modell-nicht-verfuegbar", detail: "zeitueberschreitung" });
    expect(JSON.stringify(outcome)).not.toMatch(/Schule|Abitur/);
  });

  test("das Zeitlimit gilt für Entscheidung und Antwort einer Nachricht zusammen", async () => {
    // The decision takes 200 ms of the limit. An answer that would take 800 ms more does not fit into 600 ms in total,
    // although each of the two requests alone would.
    const paced = (answerMs: number): ModelBehaviour => async (request) => {
      const decision = readRouting(request) !== null;
      await Bun.sleep(decision ? 200 : answerMs);
      const text = await CAREFUL(request);
      return Response.json({ choices: [{ message: { content: text }, finish_reason: "stop" }] });
    };
    const late = await setup(paced(800), { CHAT_MODEL_TIMEOUT_MS: "600" });
    const started = Date.now();
    expect(await answerQuestion(late.config, SCHOOL_END, "de")).toMatchObject({ ok: false, reason: "modell-nicht-verfuegbar", detail: "zeitueberschreitung" });
    expect(Date.now() - started).toBeLessThan(800);
    expect(late.model?.requests).toHaveLength(2);

    const inTime = await setup(paced(50), { CHAT_MODEL_TIMEOUT_MS: "600" });
    expect(await answerQuestion(inTime.config, SCHOOL_END, "de")).toMatchObject({ ok: true, reply: { status: "answer" } });
  });

  test("Ausfälle von Embedding-Modell, Suche und Antwortmodell sind kontrollierte Fehler ohne Inhalte", async () => {
    const embedding = await setup();
    embedding.scenario.embedding.stop();
    expect(await answerQuestion(embedding.config, SCHOOL_DE, "de")).toMatchObject({ ok: false, reason: "suche-nicht-verfuegbar", detail: null });

    const search = await setup();
    search.scenario.qdrant.stop();
    expect(await answerQuestion(search.config, SCHOOL_DE, "de")).toMatchObject({ ok: false, reason: "suche-nicht-verfuegbar" });

    // The model decides the route and fails afterwards, when it should formulate the answer.
    const down = await setup(answering(() => new Response("GEHEIM im Fehlertext", { status: 500 })));
    const outcome = await answerQuestion(down.config, SCHOOL_DE, "de");
    expect(outcome).toMatchObject({ ok: false, reason: "modell-nicht-verfuegbar", detail: "fehlerhafte-antwort" });
    expect(JSON.stringify(outcome)).not.toMatch(/Abitur|Musterschule|GEHEIM/);

    const slow = await setup(
      answering(async () => {
        await Bun.sleep(300);
        return Response.json({ choices: [{ message: { content: "zu spät" } }] });
      }),
      { CHAT_MODEL_TIMEOUT_MS: "100" },
    );
    expect(await answerQuestion(slow.config, SCHOOL_DE, "de")).toMatchObject({ ok: false, reason: "modell-nicht-verfuegbar", detail: "zeitueberschreitung" });
    expect(slow.model && answerRequests(slow.model)).toHaveLength(1);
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

  test("a citation must also support a negative personal claim", () => {
    const answer = "I have never worked remotely at Musterwerk [1].";
    expect(checkModelAnswer(answer, true, ["Remote work at Musterwerk."], "en")).toEqual({ kind: "rejected", rule: "unbelegt" });
    expect(checkModelAnswer(answer, true, ["I have never worked remotely at Musterwerk."], "en")).toMatchObject({ kind: "usable" });
  });

  test("a possessive pronoun neither supplies evidence nor hides a supported qualification", () => {
    expect(checkModelAnswer("Ich habe dort mein Abitur abgeschlossen [1].", true, ["Station: Abitur bei Musterschule"], "de")).toMatchObject({ kind: "usable" });
    expect(checkModelAnswer("Mein Doktortitel [1].", true, ["Mein Abitur"], "de")).toEqual({ kind: "rejected", rule: "unbelegt" });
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
    expect(userPrompt(evidence, "Und wo?", "en", "Wann?")).toBe(
      "Evidence:\n\n[1] (faq)\nFrage: A?\nAntwort: B.\n\n[2] (skill)\nFähigkeit: C\n\nEarlier question of the same conversation (only to understand what the question refers to, not evidence and not to be answered): Wann?\n\nQuestion: Und wo?\n\nAnswer language: English",
    );
  });
});

describe("Anweisungen an das Antwortmodell", () => {
  test("the single example for the selected language passes its grounding check", () => {
    for (const language of ["de", "en"] as const) {
      const { evidence, question, reply } = PROFILE_EXAMPLE[language];
      expect(checkModelAnswer(reply, true, [evidence], language, language)).toMatchObject({ kind: "usable", cited: [0] });
      expect(profilePrompt(language)).toContain(`Example question: ${question}\nExample answer: ${reply}`);
      expect(profilePrompt(language)).not.toContain(PROFILE_EXAMPLE[language === "de" ? "en" : "de"].reply);
      expect(profilePrompt(language).length).toBeLessThan(600);
    }
  });
});
