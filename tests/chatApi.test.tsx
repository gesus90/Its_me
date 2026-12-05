import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { act } from "react";
import type { Root } from "react-dom/client";
import { applyApiReply, type AssistantMessage } from "../src/chat";
import { askChat, CHAT_API_PATH, CHAT_ATTRIBUTE, parseChatReply, readChatMode, type ApiReply, type ApiSource } from "../src/chatApi";
import { answerSources, panelSources } from "../src/components/AssistantReply";
import type { Language } from "../src/language";
import { EXAMPLE_START_NAME, type StartName } from "../src/startName";
import { renderStaticPage } from "../src/staticPage";
import { UI_TEXTS } from "../src/texts";
import { buttonByText, click, element, registerDom, typeInto, unregisterDom, wait } from "./dom";

// The chat with the chat API of the same site (CHAT_MODE=api): the client, the strict reading of the reply and the
// interface with fictional replies. The network is replaced; the chat API itself is tested under server/.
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
  test("sendet Frage und Sprache an die Adresse derselben Website und liest die Antwort", async () => {
    const calls: [string, RequestInit | undefined][] = [];
    const request = (async (input: string | URL | Request, init?: RequestInit) => {
      calls.push([String(input), init]);
      return Response.json(ANSWER);
    }) as typeof fetch;
    expect(await askChat("Wann?", "en", new AbortController().signal, request)).toMatchObject({ status: "answer", answer: { origin: "model" } });
    expect(calls).toHaveLength(1);
    const [address, init] = calls[0];
    expect(address).toBe(CHAT_API_PATH);
    expect(init).toMatchObject({ method: "POST", credentials: "same-origin", cache: "no-store", body: JSON.stringify({ question: "Wann?", language: "en" }), headers: { "content-type": "application/json", accept: "application/json" } });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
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
    for (const reply of replies) expect(await askChat("Frage", "de", signal, reply as unknown as typeof fetch)).toEqual({ status: "error" });
    const controller = new AbortController();
    controller.abort();
    const aborted = (async (_input: string | URL | Request, init?: RequestInit) => {
      init?.signal?.throwIfAborted();
      return Response.json(ANSWER);
    }) as typeof fetch;
    expect(await askChat("Frage", "de", controller.signal, aborted)).toEqual({ status: "error" });
  });

  test("ohne eigene Anfragefunktion nutzt der Client fetch des Browsers; ohne Seite gibt es keine Adresse und damit einen Fehler", async () => {
    // Outside a page the relative address cannot be resolved, so nothing is sent anywhere.
    expect(await askChat("Frage", "de", new AbortController().signal)).toEqual({ status: "error" });
  });

  test("eine Antwort der Chat-API vervollständigt die wartende Frage", () => {
    const pending: AssistantMessage = { id: "antwort-1", role: "assistant", question: "Wann?", status: "loading", attempt: 1, answerId: null, language: "de", api: null };
    const answer = { origin: "model" as const, paragraphs: ["Antwort [1]."], sources: [SCHOOL] };
    expect(applyApiReply(pending, { status: "answer", answer })).toEqual({ ...pending, status: "answer", api: answer });
    expect(applyApiReply(pending, { status: "no-source" })).toEqual({ ...pending, status: "no-source" });
    expect(applyApiReply(pending, { status: "error" })).toEqual({ ...pending, status: "error" });
  });

  test("Quellen für Karten und Panel: Kategorie nach Typ, Zeitraum vor dem Auszug, keine für unbekannte Antworten", () => {
    const message: AssistantMessage = { id: "antwort-1", role: "assistant", question: "Wann?", status: "answer", attempt: 1, answerId: null, language: "de", api: { origin: "model", paragraphs: [], sources: [SCHOOL, FAQ, { ...SCHOOL, id: "x", period: { from: "2019-04", to: null }, excerpt: "" }] } };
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
    const requests: { question: string; language: Language; signal: AbortSignal }[] = [];
    const requestAnswer = async (question: string, language: Language, signal: AbortSignal) => {
      requests.push({ question, language, signal });
      return (await replies.shift()) ?? { status: "error" as const };
    };
    return { requests, requestAnswer };
  }

  async function renderApi(api: ReturnType<typeof chatApi>, language: Language = "de", demoMode: "normal" | "fehler" = "normal", startName: StartName = EXAMPLE_START_NAME) {
    const { createRoot } = await import("react-dom/client");
    const { App } = await import("../src/App");
    const container = document.createElement("div");
    document.body.append(container);
    const mounted = createRoot(container);
    root = mounted;
    await act(async () => mounted.render(<App demoMode={demoMode} language={language} startName={startName} chatMode="api" requestAnswer={api.requestAnswer} replyDelayMs={0} />));
    return container;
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
    expect(element(lastReply(container), ".status").textContent).toBe("Durchsuche die freigegebenen Quellen …");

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
      "There is no matching source for “Do you like football?” in the approved sources. Without a source, there is no answer.",
      "Ask, for example, about education, stations, projects or skills.",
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
      "Zu „Magst du Fußball?“ gibt es in den freigegebenen Quellen keine passende Quelle. Ohne Quelle gibt es keine Antwort.",
      "Frag zum Beispiel nach Ausbildung, Stationen, Projekten oder Fähigkeiten.",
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
