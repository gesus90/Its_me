import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { act } from "react";
import type { Root } from "react-dom/client";
import { applyApiReply, chatHistory, type AssistantMessage, type ChatMessage } from "../src/chat";
import { askChat, CHAT_API_PATH, CHAT_ATTRIBUTE, DIRECT_KINDS, MAX_HISTORY_TEXT, MAX_HISTORY_TURNS, parseChatReply, readChatMode, type ApiReply, type ApiSource, type ChatTurn } from "../src/chatApi";
import { answerSources, panelSources } from "../src/components/AssistantReply";
import type { Language } from "../src/language";
import { EXAMPLE_START_NAME, type StartName } from "../src/startName";
import { renderStaticPage } from "../src/staticPage";
import { UI_TEXTS } from "../src/texts";
import { buttonByText, click, element, registerDom, typeInto, unregisterDom, wait } from "./dom";

// The chat with the chat API of the same site (CHAT_MODE=api): the client, the strict reading of the reply, the history
// of the tab that accompanies a question, and the interface with fictional replies. The network is replaced; the chat
// API itself is tested under server/.
const SCHOOL: ApiSource = {
  id: "0f6e7c1a-2b3d-8e4f-9a5b-6c7d8e9f0a1b",
  type: "station",
  title: "Abitur",
  excerpt: "Musterschule, Musterstadt",
  period: { from: "2004-08", to: "2013-06" },
  body: ["Station: Abitur bei Musterschule", "Zeitraum: 2004-08 bis 2013-06"],
};
const FAQ: ApiSource = { id: "1a2b3c4d-5e6f-8a7b-9c8d-0e1f2a3b4c5d", type: "faq", title: "Arbeitest du remote?", excerpt: "Fiktiv: ja.", period: null, body: ["Frage: Arbeitest du remote?", "Antwort: Fiktiv: ja."] };
const ANSWER = { status: "answer", origin: "model", language: "de", paragraphs: ["Mein Abitur habe ich 2013 an der Musterschule gemacht [1]."], sources: [SCHOOL] };

describe("Antwort der Chat-API lesen", () => {
  test("Antworten, Quellen ohne Worte und keine passende Quelle werden übernommen", () => {
    expect(parseChatReply(ANSWER)).toEqual({ status: "answer", answer: { origin: "model", paragraphs: ANSWER.paragraphs, sources: [SCHOOL] } });
    expect(parseChatReply({ ...ANSWER, origin: "faq", sources: [FAQ] })).toEqual({ status: "answer", answer: { origin: "faq", paragraphs: ANSWER.paragraphs, sources: [FAQ] } });
    expect(parseChatReply({ status: "sources", reason: "kein-modell", language: "de", sources: [SCHOOL, FAQ] })).toEqual({ status: "answer", answer: { origin: "sources", paragraphs: [], sources: [SCHOOL, FAQ] } });
    expect(parseChatReply({ status: "no-source", language: "en" })).toEqual({ status: "no-source" });
  });

  test("general answers have text and no source cards", () => {
    expect(parseChatReply({ status: "general", paragraphs: ["The atmosphere scatters sunlight."] })).toEqual({
      status: "answer", answer: { origin: "general", paragraphs: ["The atmosphere scatters sunlight."], sources: [] },
    });
    expect(parseChatReply({ status: "general", paragraphs: [] })).toEqual({ status: "error" });
  });

  test("eine direkte Antwort nennt nur ihre Art; jede Art hat einen festen Satz in beiden Sprachen", () => {
    for (const kind of DIRECT_KINDS) {
      expect(parseChatReply({ status: "direct", kind, language: "de" })).toEqual({ status: "direct", kind });
      for (const language of ["de", "en"] as const) expect(UI_TEXTS[language].api.direct[kind]).toMatch(/\S[.!?]$/);
    }
    expect(Object.keys(UI_TEXTS.de.api.direct)).toEqual([...DIRECT_KINDS]);
    expect(Object.keys(UI_TEXTS.en.api.direct)).toEqual([...DIRECT_KINDS]);
    // A text of the reply itself never reaches the chat, and an unknown kind is an error.
    expect(parseChatReply({ status: "direct", kind: "greeting", language: "de", text: "Ich bin Kim." })).toEqual({ status: "direct", kind: "greeting" });
    for (const body of [{ status: "direct" }, { status: "direct", kind: "vorstellung" }, { status: "direct", kind: 1 }, { status: "direct", text: "Hallo!" }]) {
      expect(parseChatReply(body)).toEqual({ status: "error" });
    }
  });

  test("alles, was nicht dem Vertrag entspricht, gilt als Fehler", () => {
    const broken: unknown[] = [
      null,
      [],
      "answer",
      { status: "answer" },
      { ...ANSWER, sources: [] },
      { ...ANSWER, sources: Array(5).fill(SCHOOL) },
      { ...ANSWER, sources: [null] },
      { ...ANSWER, sources: [{ ...SCHOOL, type: "geheim" }] },
      { ...ANSWER, sources: [{ ...SCHOOL, title: 1 }] },
      { ...ANSWER, sources: [{ ...SCHOOL, body: [] }] },
      { ...ANSWER, sources: [{ ...SCHOOL, period: { from: "2004-08", to: 2013 } }] },
      { ...ANSWER, sources: [{ ...SCHOOL, period: "2004" }] },
      { ...ANSWER, origin: "erfunden" },
      { ...ANSWER, paragraphs: [] },
      { ...ANSWER, paragraphs: ["a", "b", "c", "d"] },
      { ...ANSWER, paragraphs: [1] },
      { ...ANSWER, status: "error" },
    ];
    for (const body of broken) expect(parseChatReply(body)).toEqual({ status: "error" });
  });

  test("die Chat-Art steht nur bei api im Wurzelelement; alles andere bleibt die Demo", () => {
    registerDom();
    try {
      const root = document.createElement("div");
      expect(readChatMode(root)).toBe("demo");
      root.setAttribute(CHAT_ATTRIBUTE, "api");
      expect(readChatMode(root)).toBe("api");
      root.setAttribute(CHAT_ATTRIBUTE, "API");
      expect(readChatMode(root)).toBe("demo");
    } finally {
      void unregisterDom();
    }
  });
});

describe("Anfrage an die Chat-API", () => {
  test("sendet Frage, Sprache und Verlauf an die Adresse derselben Website und liest die Antwort", async () => {
    const calls: [string, RequestInit | undefined][] = [];
    const request = (async (input: string | URL | Request, init?: RequestInit) => {
      calls.push([String(input), init]);
      return Response.json(ANSWER);
    }) as typeof fetch;
    const history: ChatTurn[] = [{ question: "Wo?", answer: "In Musterstadt." }, { question: "Und sonst?" }];
    expect(await askChat("Wann?", "en", history, new AbortController().signal, request)).toMatchObject({ status: "answer", answer: { origin: "model" } });
    expect(await askChat("Hi", "de", [], new AbortController().signal, request)).toMatchObject({ status: "answer" });
    expect(calls).toHaveLength(2);
    const [address, init] = calls[0];
    expect(address).toBe(CHAT_API_PATH);
    expect(init).toMatchObject({ method: "POST", credentials: "same-origin", cache: "no-store", body: JSON.stringify({ question: "Wann?", language: "en", history }), headers: { "content-type": "application/json", accept: "application/json" } });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    expect(calls[1][1]?.body).toBe('{"question":"Hi","language":"de","history":[]}');
  });

  test("Fehlerstatus, kein JSON, ein Netzwerkfehler und ein Abbruch enden als Fehler", async () => {
    const signal = new AbortController().signal;
    const replies: (() => Promise<Response>)[] = [
      async () => Response.json({ status: "error", reason: "modell-nicht-verfuegbar" }, { status: 503 }),
      async () => new Response("kein JSON"),
      async () => {
        throw new TypeError("Failed to fetch");
      },
    ];
    for (const reply of replies) expect(await askChat("Frage", "de", [], signal, reply as unknown as typeof fetch)).toEqual({ status: "error" });
    const controller = new AbortController();
    controller.abort();
    const aborted = (async (_input: string | URL | Request, init?: RequestInit) => {
      init?.signal?.throwIfAborted();
      return Response.json(ANSWER);
    }) as typeof fetch;
    expect(await askChat("Frage", "de", [], controller.signal, aborted)).toEqual({ status: "error" });
  });

  test("ohne eigene Anfragefunktion nutzt der Client fetch des Browsers; ohne Seite gibt es keine Adresse und damit einen Fehler", async () => {
    // Outside a page the relative address cannot be resolved, so nothing is sent anywhere.
    expect(await askChat("Frage", "de", [], new AbortController().signal)).toEqual({ status: "error" });
  });

  test("eine Antwort der Chat-API vervollständigt die wartende Frage", () => {
    const pending: AssistantMessage = { id: "antwort-1", role: "assistant", question: "Wann?", status: "loading", attempt: 1, answerId: null, language: "de", api: null, direct: null };
    const answer = { origin: "model" as const, paragraphs: ["Antwort [1]."], sources: [SCHOOL] };
    expect(applyApiReply(pending, { status: "answer", answer })).toEqual({ ...pending, status: "answer", api: answer });
    expect(applyApiReply(pending, { status: "direct", kind: "thanks" })).toEqual({ ...pending, status: "direct", direct: "thanks" });
    expect(applyApiReply(pending, { status: "no-source" })).toEqual({ ...pending, status: "no-source" });
    expect(applyApiReply(pending, { status: "error" })).toEqual({ ...pending, status: "error" });
  });

  test("Quellen für Karten und Panel: Kategorie nach Typ, Zeitraum vor dem Auszug, keine für unbekannte Antworten", () => {
    const message: AssistantMessage = { id: "antwort-1", role: "assistant", question: "Wann?", status: "answer", attempt: 1, answerId: null, language: "de", direct: null, api: { origin: "model", paragraphs: [], sources: [SCHOOL, FAQ, { ...SCHOOL, id: "x", period: { from: "2019-04", to: null }, excerpt: "" }] } };
    expect(answerSources(message, "de", UI_TEXTS.de).map((source) => [source.category, source.excerpt])).toEqual([
      ["Station", "2004-08 – 2013-06 · Musterschule, Musterstadt"],
      ["FAQ", "Fiktiv: ja."],
      ["Station", "seit 2019-04"],
    ]);
    expect(answerSources(message, "en", UI_TEXTS.en)[2].excerpt).toBe("since 2019-04");
    expect(answerSources({ ...message, api: null, status: "no-source" }, "de", UI_TEXTS.de)).toEqual([]);
    expect(panelSources([message], "antwort-2", "de", UI_TEXTS.de)).toEqual([]);
    expect(panelSources([{ id: "antwort-1", role: "user", text: "Wann?" }, message], "antwort-1", "de", UI_TEXTS.de)).toHaveLength(3);
  });
});

describe("Verlauf des Tabs für die Chat-API", () => {
  let count = 0;

  /** A question and its settled answer as the chat keeps them in memory. */
  function exchange(question: string, reply: ApiReply): ChatMessage[] {
    count += 1;
    const pending: AssistantMessage = { id: `antwort-${count}`, role: "assistant", question, status: "loading", attempt: 1, answerId: null, language: "de", api: null, direct: null };
    return [{ id: `frage-${count}`, role: "user", text: question }, applyApiReply(pending, reply)];
  }

  /** The history for a new question after these messages. */
  function historyAfter(messages: ChatMessage[]): ChatTurn[] {
    return chatHistory([...messages, ...exchange("Neue Frage?", { status: "error" })], `antwort-${count}`);
  }

  test("die erste Frage hat keinen Verlauf; eine Antwort in Worten begleitet die nächste Frage ohne Zitatmarken", () => {
    expect(historyAfter([])).toEqual([]);
    const school = exchange("Wann hat er die Schule beendet?", parseChatReply(ANSWER));
    expect(historyAfter(school)).toEqual([{ question: "Wann hat er die Schule beendet?", answer: "Mein Abitur habe ich 2013 an der Musterschule gemacht." }]);
    const faq = exchange("Arbeitest du remote?", { status: "answer", answer: { origin: "faq", paragraphs: ["Fiktiv: ja. [1]", "Bis zu drei Tage [1][2]."], sources: [FAQ] } });
    expect(historyAfter(faq)).toEqual([{ question: "Arbeitest du remote?", answer: "Fiktiv: ja. Bis zu drei Tage." }]);
  });

  test("Begrüßungen bleiben draußen; Fragen ohne Antwort in Worten gehen nur als Frage mit", () => {
    const messages = [
      ...exchange("Hi", { status: "direct", kind: "greeting" }),
      ...exchange("Magst du Fußball?", { status: "no-source" }),
      ...exchange("Was kannst du?", { status: "answer", answer: { origin: "sources", paragraphs: [], sources: [SCHOOL] } }),
      ...exchange("Wo arbeitest du?", { status: "error" }),
      ...exchange("Danke!", { status: "direct", kind: "thanks" }),
    ];
    expect(historyAfter(messages)).toEqual([{ question: "Magst du Fußball?" }, { question: "Was kannst du?" }, { question: "Wo arbeitest du?" }]);
  });

  test("höchstens die letzten drei Wechsel, und nur die vor der wartenden Frage", () => {
    const messages = ["Eins?", "Zwei?", "Drei?", "Vier?"].flatMap((question) => exchange(question, { status: "no-source" }));
    expect(historyAfter(messages)).toEqual([{ question: "Zwei?" }, { question: "Drei?" }, { question: "Vier?" }]);
    expect(MAX_HISTORY_TURNS).toBe(3);
    // The answer to the first question is pending again after "Erneut versuchen": nothing was asked before it.
    expect(chatHistory(messages, messages[1].id)).toEqual([]);
    expect(chatHistory(messages, messages[5].id)).toEqual([{ question: "Eins?" }, { question: "Zwei?" }]);
  });

  test("Texte gehen einzeilig, ohne Steuerzeichen und auf 300 Zeichen gekürzt mit, nie mitten in einem Zeichen", () => {
    const long = "Antwort ".repeat(60);
    const messages = [
      ...exchange("Wann\n hast du\u0000\u0007 dein\tAbitur   gemacht?", { status: "answer", answer: { origin: "model", paragraphs: [long, "Zweiter Absatz [1]."], sources: [SCHOOL] } }),
      ...exchange(`${"x".repeat(MAX_HISTORY_TEXT - 1)}😀 und mehr`, { status: "no-source" }),
      ...exchange(`${"y".repeat(MAX_HISTORY_TEXT - 2)} 😀`, { status: "no-source" }),
    ];
    const [first, second, third] = historyAfter(messages);
    expect(first.question).toBe("Wann hast du dein Abitur gemacht?");
    expect(first.answer).toBe(long.slice(0, MAX_HISTORY_TEXT).trimEnd());
    expect(first.answer?.length).toBeLessThanOrEqual(MAX_HISTORY_TEXT);
    // The emoji would be cut in half at the limit; it is left out as a whole, and so is a space before the cut.
    expect(second).toEqual({ question: "x".repeat(MAX_HISTORY_TEXT - 1) });
    expect(third).toEqual({ question: "y".repeat(MAX_HISTORY_TEXT - 2) });
    expect(MAX_HISTORY_TEXT).toBe(300);
  });

  test("Grenzen und Arten stimmen mit denen der Chat-API überein", async () => {
    const server = await Bun.file(new URL("../server/chatRouting.ts", import.meta.url)).text();
    expect(server).toContain(`export const MAX_HISTORY_TURNS = ${MAX_HISTORY_TURNS};`);
    expect(server).toContain(`export const MAX_HISTORY_TEXT = ${MAX_HISTORY_TEXT};`);
    expect(server).toContain(`export const DIRECT_KINDS = ${JSON.stringify(DIRECT_KINDS).replaceAll(",", ", ")} as const;`);
  });
});

describe("Vorgerenderte Seite mit der Chat-API", () => {
  const TEMPLATE = '<!doctype html><html lang="en"><head><title>x</title><meta name="description" content="x"></head><body><div id="root"></div></body></html>';

  test("das Wurzelelement trägt die Chat-Art, und Eingabefeld und Hinweis sprechen nicht von der Demo", () => {
    const html = renderStaticPage(TEMPLATE, EXAMPLE_START_NAME, null, null, "api");
    expect(html).toContain(`${CHAT_ATTRIBUTE}="api"`);
    expect(html).toContain(UI_TEXTS.en.api.placeholder);
    expect(html).toContain(UI_TEXTS.en.api.privacy);
    expect(html).toContain(UI_TEXTS.de.api.privacy);
    expect(html).not.toContain(UI_TEXTS.en.placeholder);
    const demo = renderStaticPage(TEMPLATE, EXAMPLE_START_NAME);
    expect(demo).not.toContain(CHAT_ATTRIBUTE);
    expect(demo).toContain(UI_TEXTS.en.placeholder);
  });
});

describe("Chat mit der Chat-API", () => {
  let root: Root | null = null;

  beforeEach(() => registerDom());

  afterEach(async () => {
    const mounted = root;
    root = null;
    if (mounted !== null) await act(async () => mounted.unmount());
    await unregisterDom();
  });

  /** Replies of the simulated chat API in the order of the requests, and the requests it received. */
  function chatApi(...replies: (ApiReply | Promise<ApiReply>)[]) {
    const requests: { question: string; language: Language; history: ChatTurn[]; signal: AbortSignal }[] = [];
    const requestAnswer = async (question: string, language: Language, history: ChatTurn[], signal: AbortSignal) => {
      requests.push({ question, language, history, signal });
      return (await replies.shift()) ?? { status: "error" as const };
    };
    return { requests, requestAnswer };
  }

  /** The site in a tab of its own: every mounted app has its own messages, as every tab of a browser has. */
  async function renderTab(api: ReturnType<typeof chatApi>, language: Language = "de", demoMode: "normal" | "fehler" = "normal", startName: StartName = EXAMPLE_START_NAME) {
    const { createRoot } = await import("react-dom/client");
    const { App } = await import("../src/App");
    const container = document.createElement("div");
    document.body.append(container);
    const mounted = createRoot(container);
    await act(async () => mounted.render(<App demoMode={demoMode} language={language} startName={startName} chatMode="api" requestAnswer={api.requestAnswer} replyDelayMs={0} />));
    return { container, root: mounted };
  }

  async function renderApi(...args: Parameters<typeof renderTab>) {
    const tab = await renderTab(...args);
    root = tab.root;
    return tab.container;
  }

  async function ask(container: HTMLElement, question: string) {
    await typeInto(element<HTMLInputElement>(container, ".cm input"), question);
    await click(element<HTMLButtonElement>(container, ".send"));
  }

  function lastReply(container: HTMLElement): HTMLElement {
    const replies = container.querySelectorAll<HTMLElement>("article.a");
    return replies[replies.length - 1];
  }

  test("eine belegte Frage zeigt die Antwort mit anklickbarer Quellenkarte; das Panel zeigt den Beleg", async () => {
    let answer: (reply: ApiReply) => void = () => {};
    const api = chatApi(new Promise<ApiReply>((resolve) => (answer = resolve)));
    const container = await renderApi(api);
    expect(element<HTMLInputElement>(container, ".cm input").placeholder).toBe("Stell eine Frage …");
    expect(element(container, ".privacy").textContent).toBe("Kein Tracking. Fragen gehen nur an diese Website und werden nicht gespeichert.");

    await ask(container, "Wann hast du dein Abitur gemacht?");
    expect(api.requests.map(({ question, language }) => [question, language])).toEqual([["Wann hast du dein Abitur gemacht?", "de"]]);
    expect(lastReply(container).className).toBe("a loading");
    expect(element(lastReply(container), ".status").textContent).toBe("Antwort wird vorbereitet …");

    await act(async () => answer(parseChatReply(ANSWER)));
    await wait();
    const reply = lastReply(container);
    expect(reply.className).toBe("a answer");
    expect(element(reply, ".tag").textContent).toBe("Antwort aus freigegebenen Quellen");
    expect(element(reply, "[lang]").getAttribute("lang")).toBe("de");
    expect(element(reply, ".ab p:not(.tag)").textContent).toBe("Mein Abitur habe ich 2013 an der Musterschule gemacht 1.");
    expect(Array.from(reply.querySelectorAll(".sc")).map((card) => card.textContent)).toEqual(["1 · StationAbitur2004-08 – 2013-06 · Musterschule, MusterstadtFreigegeben"]);
    // No demo questions follow an answer from your own sources.
    expect(container.querySelector(".sug")).toBeNull();

    await click(element<HTMLButtonElement>(reply, ".sc"));
    const panel = element(container, "aside.pn");
    expect(element(panel, "h2").textContent).toBe("Abitur");
    expect(element(panel, ".ok").textContent).toBe("Freigegebene Quelle");
    expect(Array.from(panel.querySelectorAll(".pb > p:not(.cat):not(.ok)")).map((paragraph) => paragraph.textContent)).toEqual(SCHOOL.body);
    await click(element<HTMLButtonElement>(panel, "button.icon"));
    expect(container.querySelector("aside.pn")).toBeNull();
    await click(element<HTMLButtonElement>(reply, "button.cite"));
    expect(element(container, "aside.pn h2").textContent).toBe("Abitur");
  });

  test("auf Englisch: englische Texte, die Frage geht mit en; nach einem Wechsel bleibt die Antwort in ihrer Sprache", async () => {
    const api = chatApi({ status: "no-source" }, { status: "answer", answer: { origin: "model", paragraphs: ["I finished school in 2013 [1]."], sources: [SCHOOL] } });
    const container = await renderApi(api, "en");
    expect(element<HTMLInputElement>(container, ".cm input").placeholder).toBe("Ask a question …");
    await ask(container, "Do you like football?");
    await wait();
    expect(Array.from(lastReply(container).querySelectorAll(".notice p:not(.tag)")).map((paragraph) => paragraph.textContent)).toEqual([
      "I don’t have an approved source for that.",
    ]);
    await ask(container, "When did you finish school?");
    await wait();
    expect(api.requests.map((request) => request.language)).toEqual(["en", "en"]);
    expect(element(lastReply(container), ".tag").textContent).toBe("Answer from approved sources");
    expect(element(lastReply(container), ".sc .ok").textContent).toBe("Approved");
    await click(element<HTMLButtonElement>(container, '.lang-top button[lang="de"]'));
    expect(element(lastReply(container), "[lang]").getAttribute("lang")).toBe("en");
    expect(element(lastReply(container), ".ab p:not(.tag)").textContent).toBe("I finished school in 2013 1.");
    expect(element(lastReply(container), ".tag").textContent).toBe("Antwort aus freigegebenen Quellen");
  });

  test("a general reply renders only its answer text in the requested language", async () => {
    const container = await renderApi(chatApi(parseChatReply({ status: "general", paragraphs: ["Die Hauptstadt von Frankreich ist Paris."] })));
    await ask(container, "Was ist die Hauptstadt von Frankreich?");
    await wait();
    const reply = lastReply(container);
    expect(element(reply, "[lang=de]").textContent).toBe("Die Hauptstadt von Frankreich ist Paris.");
    expect(reply.querySelector(".tag, .cards, .cite")).toBeNull();
  });

  test("FAQ-Antworten, Quellen ohne Worte und Marker ohne Quelle", async () => {
    const api = chatApi(
      { status: "answer", answer: { origin: "faq", paragraphs: ["Fiktiv: ja, siehe Punkt [7]. [1]"], sources: [FAQ] } },
      { status: "answer", answer: { origin: "sources", paragraphs: [], sources: [SCHOOL, FAQ] } },
    );
    const container = await renderApi(api);
    await ask(container, "Arbeitest du remote?");
    await wait();
    expect(element(lastReply(container), ".tag").textContent).toBe("Antwort aus den FAQ");
    expect(element(lastReply(container), ".ab p:not(.tag)").textContent).toBe("Fiktiv: ja, siehe Punkt [7]. 1");
    expect(lastReply(container).querySelectorAll("button.cite")).toHaveLength(1);

    await ask(container, "Erzähl mehr über die Schule");
    await wait();
    expect(element(lastReply(container), ".tag").textContent).toBe("Passende Quellen");
    expect(element(lastReply(container), ".ab p:not(.tag)").textContent).toBe(UI_TEXTS.de.api.sourcesOnly);
    expect(lastReply(container).querySelectorAll(".sc")).toHaveLength(2);
  });

  test("ohne passende Quelle und bei einem Fehler: eigene Texte ohne Demo, Erneut versuchen fragt noch einmal", async () => {
    const api = chatApi({ status: "no-source" }, { status: "error" }, parseChatReply(ANSWER));
    // A forced demo state does not apply to the chat API.
    const container = await renderApi(api, "de", "fehler");
    expect(container.querySelector(".mode")).toBeNull();
    await ask(container, "Magst du Fußball?");
    await wait();
    expect(lastReply(container).className).toBe("a no-source");
    expect(Array.from(lastReply(container).querySelectorAll(".notice p")).map((paragraph) => paragraph.textContent)).toEqual([
      "Keine passende Quelle",
      "Dazu habe ich keine freigegebene Angabe.",
    ]);

    await ask(container, "Wann hast du dein Abitur gemacht?");
    await wait();
    expect(lastReply(container).className).toBe("a error");
    expect(element(lastReply(container), ".notice p:not(.tag)").textContent).toBe("Die Antwort konnte gerade nicht erstellt werden. Der Chatverlauf wird nicht gespeichert.");
    await click(buttonByText(lastReply(container), "Erneut versuchen"));
    await wait();
    expect(api.requests.map((request) => request.question)).toEqual(["Magst du Fußball?", "Wann hast du dein Abitur gemacht?", "Wann hast du dein Abitur gemacht?"]);
    expect(lastReply(container).className).toBe("a answer");
  });

  test("Begrüßung, Frage und Folgefrage im selben Tab: fester Satz ohne Quellen, dann zwei Antworten; die Folgefrage nimmt den Verlauf mit", async () => {
    const degree: ApiReply = { status: "answer", answer: { origin: "model", paragraphs: ["Die Schule habe ich mit dem Abitur abgeschlossen [1]."], sources: [SCHOOL] } };
    const api = chatApi({ status: "direct", kind: "greeting" }, parseChatReply(ANSWER), degree);
    const container = await renderApi(api);
    await ask(container, "Hi");
    await wait();
    const greeting = lastReply(container);
    expect(greeting.className).toBe("a direct");
    expect(Array.from(greeting.querySelectorAll(".ab > *")).map((part) => [part.tagName, part.textContent])).toEqual([["P", "Hallo! Was möchtest du wissen?"]]);
    expect(greeting.querySelector(".tag, .cards, .sc, button")).toBeNull();
    expect(container.querySelector(".sug")).toBeNull();

    await ask(container, "Wann hat er die Schule beendet?");
    await wait();
    expect(lastReply(container).className).toBe("a answer");
    expect(lastReply(container).querySelectorAll(".sc")).toHaveLength(1);
    await ask(container, "Welchen Abschluss hat er gemacht?");
    await wait();
    expect(element(lastReply(container), ".ab p:not(.tag)").textContent).toBe("Die Schule habe ich mit dem Abitur abgeschlossen 1.");
    expect(Array.from(lastReply(container).querySelectorAll(".sc b")).map((title) => title.textContent)).toEqual(["Abitur"]);
    // The greeting is no context for a follow-up; the answered question is, with its words but without the citation.
    expect(api.requests.map(({ question, history }) => [question, history])).toEqual([
      ["Hi", []],
      ["Wann hat er die Schule beendet?", []],
      ["Welchen Abschluss hat er gemacht?", [{ question: "Wann hat er die Schule beendet?", answer: "Mein Abitur habe ich 2013 an der Musterschule gemacht." }]],
    ]);
    // The fixed sentence follows the language switch like every fixed text; answers from sources keep their language.
    await click(element<HTMLButtonElement>(container, '.lang-top button[lang="en"]'));
    expect(element(container, "article.a.direct p").textContent).toBe("Hi! What would you like to know?");
    // Nothing of the conversation was stored in the browser; only the manual language choice is.
    expect(Object.keys(localStorage)).toEqual(["its-me.language"]);
    expect(sessionStorage).toHaveLength(0);
    expect(document.cookie).toBe("");
  });

  test("ein zweiter Tab beginnt ohne Verlauf, und Erneut versuchen fragt mit demselben Verlauf noch einmal", async () => {
    const first = chatApi(parseChatReply(ANSWER), { status: "error" }, { status: "no-source" });
    const container = await renderApi(first);
    await ask(container, "Wann hat er die Schule beendet?");
    await wait();
    await ask(container, "Welchen Abschluss hat er gemacht?");
    await wait();
    await click(buttonByText(lastReply(container), "Erneut versuchen"));
    await wait();
    const turn = { question: "Wann hat er die Schule beendet?", answer: "Mein Abitur habe ich 2013 an der Musterschule gemacht." };
    expect(first.requests.map(({ question, history }) => [question, history])).toEqual([
      ["Wann hat er die Schule beendet?", []],
      ["Welchen Abschluss hat er gemacht?", [turn]],
      ["Welchen Abschluss hat er gemacht?", [turn]],
    ]);

    // The same site in another tab: its own messages, so the same follow-up goes without any history.
    const second = chatApi({ status: "no-source" });
    const other = await renderTab(second);
    expect(other.container.querySelector("article.a")).toBeNull();
    await ask(other.container, "Welchen Abschluss hat er gemacht?");
    await wait();
    expect(second.requests.map(({ question, history }) => [question, history])).toEqual([["Welchen Abschluss hat er gemacht?", []]]);
    expect(lastReply(other.container).className).toBe("a no-source");
    expect(container.querySelectorAll("article.a")).toHaveLength(2);
    await act(async () => other.root.unmount());
  });

  test("eine späte Antwort nach dem Verlassen der Seite ändert nichts, die Anfrage wird abgebrochen", async () => {
    let answer: (reply: ApiReply) => void = () => {};
    const api = chatApi(new Promise<ApiReply>((resolve) => (answer = resolve)));
    const container = await renderApi(api);
    await ask(container, "Wann hast du dein Abitur gemacht?");
    const mounted = root;
    root = null;
    await act(async () => mounted?.unmount());
    expect(api.requests[0].signal.aborted).toBe(true);
    await act(async () => answer(parseChatReply(ANSWER)));
    expect(container.querySelector("article.a")).toBeNull();
  });
});
