import { afterEach, describe, expect, test } from "bun:test";
import type { AnswerModelConfig } from "./chatConfig";
import { fakeModel, readRouting, type FakeModel } from "./chatFakes.test";
import { DIRECT_KINDS, MAX_DIRECT_LENGTH, MAX_HISTORY_TEXT, MAX_HISTORY_TURNS, MAX_QUERY_LENGTH, MAX_ROUTE_TOKENS, readRoute, routeMessage, routingMessages, routingRequest, ROUTING_EXAMPLES, ROUTING_PROMPT, type ChatTurn, type Route } from "./chatRouting";

// The routing decision: what the model is asked, how its reply is read and what happens when it is unusable. The model
// is simulated; every message, exchange and name is fictional. "GEHEIM" stands for the content of a message.
const SCHOOL: ChatTurn = { question: "Wann hat er die Schule beendet?", answer: "Ich habe die Schule 2013 mit dem Abitur beendet." };
const DEGREE = "Welchen Abschluss hat er gemacht?";
const models: FakeModel[] = [];

function start(...args: Parameters<typeof fakeModel>): FakeModel {
  const model = fakeModel(...args);
  models.push(model);
  return model;
}

function config(url: string, extra: Partial<AnswerModelConfig> = {}): AnswerModelConfig {
  return { url, model: "fiktives-modell", apiKey: null, timeoutMs: 2000, ...extra };
}

afterEach(() => {
  for (const model of models.splice(0)) model.stop();
});

describe("Anfrage für die Entscheidung", () => {
  test("die Nutzernachricht nummeriert die früheren Wechsel und nennt die neue Nachricht zuletzt", () => {
    expect(routingRequest([], "Hi")).toBe("Earlier exchanges: none\n\nNew message: Hi");
    expect(routingRequest([{ question: "Hi", answer: null }, SCHOOL], DEGREE)).toBe(
      "Earlier exchanges:\n1. Visitor: Hi\n2. Visitor: Wann hat er die Schule beendet?\n   Answer: Ich habe die Schule 2013 mit dem Abitur beendet.\n\nNew message: Welchen Abschluss hat er gemacht?",
    );
  });

  test("das Gespräch beginnt mit den Regeln, zeigt jede Form an einem fiktiven Beispiel und endet mit der Anfrage", () => {
    const messages = routingMessages([SCHOOL], DEGREE);
    expect(messages[0]).toEqual({ role: "system", content: ROUTING_PROMPT });
    expect(messages.at(-1)).toEqual({ role: "user", content: routingRequest([SCHOOL], DEGREE) });
    expect(messages).toHaveLength(2 + 2 * ROUTING_EXAMPLES.length);
    expect(messages.slice(1, -1).map((message) => message.role)).toEqual(ROUTING_EXAMPLES.flatMap(() => ["user", "assistant"]));
    expect(ROUTING_PROMPT).toContain("SEARCH: followed by the standalone question");
    expect(ROUTING_PROMPT).toContain("GENERAL: followed by the standalone question");
    expect(ROUTING_PROMPT).toContain("For a private address or birthplace write just PRIVATE");
    for (const example of ROUTING_EXAMPLES) {
      expect(readRoute(example.decision, true, example.message, example.history)).toEqual({
        ...(example.decision === "DIRECT: greeting" ? { kind: "direct", reply: "greeting" } : {
          kind: example.decision.startsWith("GENERAL:") ? "general" : "search",
          query: example.decision.split(": ")[1],
        }),
      });
    }
  });

  test("die Modellanfrage enthält nur den passenden Wechsel oder den letzten Wechsel", () => {
    const earlier = { question: "Welchen Abschluss hat er gemacht?", answer: "Abitur" };
    const recent = { question: "Was ist die Hauptstadt von Frankreich?", answer: "Paris" };
    expect(routingMessages([earlier, recent], "Welchen Abschluss hat er gemacht?").at(-1)?.content).not.toContain("Paris");
    expect(routingMessages([earlier, recent], "Wie groß ist sie?").at(-1)?.content).not.toContain("Abitur");
    expect(routingMessages([earlier, recent], "Why is the ocean salty?").at(-1)?.content).toBe(routingRequest([], "Why is the ocean salty?"));
    expect(routingMessages([SCHOOL], DEGREE).map((message) => message.content).join("").length).toBeLessThan(1700);
  });

  test("die Grenzen des Verlaufs passen zu einer kleinen Anfrage", () => {
    expect([MAX_HISTORY_TURNS, MAX_HISTORY_TEXT, MAX_DIRECT_LENGTH, MAX_QUERY_LENGTH, MAX_ROUTE_TOKENS]).toEqual([3, 300, 60, 300, 96]);
  });
});

describe("Entscheidung lesen", () => {
  test("eine direkte Antwort gilt für eine bekannte Art und eine kurze Nachricht", () => {
    for (const kind of DIRECT_KINDS.filter((kind) => kind !== "contact")) {
      expect(readRoute(`DIRECT: ${kind}`, true, "Hi", [])).toEqual({ kind: "direct", reply: kind });
    }
    expect(readRoute("DIRECT: contact", true, "Hi", [])).toEqual({ kind: "search", query: "Hi" });
    expect(readRoute("<think>Nur ein Gruß.</think>\n\n direct : Greeting.\nHallo! Wie kann ich helfen?", true, "HI", [SCHOOL])).toEqual({ kind: "direct", reply: "greeting" });
    // The kind is the first word, also in quotes or with the explanation of the form repeated after it.
    expect(readRoute('DIRECT: "thanks" - the new message is only thanks', true, "Danke", [])).toEqual({ kind: "direct", reply: "thanks" });
    expect(readRoute("DIRECT: no greeting", true, "Hi", [])).toEqual({ kind: "search", query: "Hi" });
    expect(readRoute("OFFTOPIC", true, "Wie backe ich einen Kuchen?", [])).toEqual({ kind: "direct", reply: "offtopic" });
    expect(readRoute("DIRECT: greeting", true, "x".repeat(MAX_DIRECT_LENGTH), [])).toEqual({ kind: "direct", reply: "greeting" });
    const long = "x".repeat(MAX_DIRECT_LENGTH + 1);
    expect(readRoute("DIRECT: greeting", true, long, [])).toEqual({ kind: "search", query: long });
  });

  test("ohne frühere Wechsel wird die Nachricht gesucht, wie sie ist, auch wenn das Modell sie umschreibt", () => {
    expect(readRoute("GENERAL:", true, SCHOOL.question, [])).toEqual({ kind: "search", query: SCHOOL.question });
    expect(readRoute("SEARCH: Wann hat Kim Muster 2013 die Schule beendet?", true, SCHOOL.question, [])).toEqual({ kind: "search", query: SCHOOL.question });
  });

  test("mit früheren Wechseln zählt die eigenständige Frage, wenn sie mindestens die Hälfte der Inhaltswörter der Nachricht behält", () => {
    const kept = "Welchen Abschluss hat er an der Musterschule gemacht?";
    expect(readRoute(`SEARCH: ${kept}`, true, DEGREE, [SCHOOL])).toEqual({ kind: "search", query: kept });
    expect(readRoute(`search:   "${kept}"  \nDas ist die Frage.`, true, DEGREE, [SCHOOL])).toEqual({ kind: "search", query: kept });
    expect(readRoute(`SEARCH: <${kept}>`, true, DEGREE, [SCHOOL])).toEqual({ kind: "search", query: kept });
    // Words that only refer to something, such as "danach" or "that", may be replaced by what they refer to.
    expect(readRoute("SEARCH: Was hat er nach der Schule gemacht?", true, "Und danach?", [SCHOOL])).toEqual({ kind: "search", query: "Was hat er nach der Schule gemacht?" });
    expect(readRoute("SEARCH: How long did the studies take?", true, "How long did that take?", [SCHOOL])).toEqual({ kind: "search", query: "How long did the studies take?" });
    // A reworded question still asks the same if it keeps half of the content words ("long" of "long" and "take").
    expect(readRoute("SEARCH: How long did he study for?", true, "How long did that take?", [SCHOOL])).toEqual({ kind: "search", query: "How long did he study for?" });
    expect(readRoute("SEARCH: Wie lange war er an der Schule?", true, "How long did that take?", [SCHOOL])).toEqual({ kind: "search", query: "How long did that take?" });
  });

  test("unklar ist alles andere: dann wird die Nachricht gesucht, wie sie ist", () => {
    const asWritten: Route = { kind: "search", query: DEGREE };
    const unusable: [string, boolean][] = [
      ["", true],
      ["Er hat das Abitur gemacht.", true],
      ["DIRECT: vorstellung", true],
      ["DIRECT: offtopic or SEARCH", true],
      ["OFFTOPIC?", true],
      ["DIRECT: offtopic\nSEARCH: school", true],
      ["DIRECT: offtopic", false],
      ["PRIVATE or SEARCH", true],
      ["DIRECT:", true],
      ["SEARCH:", true],
      ['SEARCH: ""', true],
      [`SEARCH: ${DEGREE.replace("?", "")} ${"x".repeat(MAX_QUERY_LENGTH)}?`, true],
      ["SEARCH: Welchen Abschluss hat er gemacht\u0000?", true],
      // The model answers or changes the subject instead of adding what the message refers to.
      ["SEARCH: Was hat er studiert?", true],
      ["SEARCH: Er hat das Abitur gemacht.", true],
      // A decision cut off at the token limit.
      ["SEARCH: Welchen Abschluss hat er an der Mus", false],
      ["DIRECT: greeting", false],
      ["<think>DIRECT: greeting</think>", true],
    ];
    for (const [text, complete] of unusable) expect({ text, route: readRoute(text, complete, DEGREE, [SCHOOL]) }).toEqual({ text, route: asWritten });
  });
});

describe("Entscheidung des Modells", () => {
  test("das Modell bekommt Regeln, Beispiele und die Anfrage, mit einem kleinen Tokenlimit", async () => {
    const model = start();
    expect(await routeMessage(config(model.url), "Hi", [])).toEqual({ ok: true, route: { kind: "direct", reply: "greeting" } });
    expect(await routeMessage(config(model.url), DEGREE, [SCHOOL])).toEqual({ ok: true, route: { kind: "search", query: "Welchen Abschluss hat er gemacht (Wann hat er die Schule beendet)?" } });
    expect(model.requests[1].body).toEqual({ model: "fiktives-modell", messages: routingMessages([SCHOOL], DEGREE), temperature: 0, max_tokens: MAX_ROUTE_TOKENS, stream: false });
    expect(readRouting(model.requests[1])).toEqual({ message: DEGREE, history: [SCHOOL] });
  });

  test("ein Ausfall des Modells wird gemeldet, ohne Nachricht und ohne Verlauf", async () => {
    const down = start();
    down.stop();
    const unreachable = await routeMessage(config(down.url), "GEHEIM", [{ question: "GEHEIM", answer: "GEHEIM" }]);
    expect(unreachable).toMatchObject({ ok: false, reason: "nicht-erreichbar" });
    const slow = start(async () => {
      await Bun.sleep(300);
      return Response.json({ choices: [{ message: { content: "DIRECT: greeting" } }] });
    });
    const late = await routeMessage(config(slow.url, { timeoutMs: 50 }), "GEHEIM", []);
    expect(late).toEqual({ ok: false, reason: "zeitueberschreitung", message: `Das Antwortmodell unter ${slow.url} hat nicht innerhalb von 50 ms geantwortet.` });
    expect(JSON.stringify([unreachable, late])).not.toContain("GEHEIM");
  });
});
