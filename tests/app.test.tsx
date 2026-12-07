import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { act } from "react";
import type { Root } from "react-dom/client";
import type { DemoMode } from "../src/chat";
import { STORAGE_KEY, type Language } from "../src/language";
import { documentText, EXAMPLE_START_NAME, type StartName } from "../src/startName";
import { UI_TEXTS } from "../src/texts";
import { START_URL, blockStorage, buttonByText, click, element, registerDom, typeInto, unregisterDom, visibleView, wait } from "./dom";

let root: Root | null = null;

beforeEach(() => registerDom());

afterEach(async () => {
  const mounted = root;
  root = null;
  if (mounted !== null) await act(async () => mounted.unmount());
  await unregisterDom();
});

const APPROVED: StartName = { kind: "approved", displayName: "Anna Muster" };
const NEUTRAL: StartName = { kind: "neutral" };

async function renderApp(demoMode: DemoMode = "normal", replyDelayMs = 0, language: Language = "de", startName: StartName = EXAMPLE_START_NAME, portrait?: string) {
  // Load react-dom only after registering Happy DOM so that it detects a browser environment.
  const { createRoot } = await import("react-dom/client");
  const { App } = await import("../src/App");
  const container = document.createElement("div");
  document.body.append(container);
  const mounted = createRoot(container);
  root = mounted;
  await act(async () => mounted.render(<App demoMode={demoMode} language={language} startName={startName} portrait={portrait} replyDelayMs={replyDelayMs} />));
  return container;
}

/** Address of a fictional portrait in the build, as `portraitAddress` creates it. */
const PORTRAIT = "./portrait-0123abcd.webp";

/** The language button in the header; the stylesheet shows it from 700px app width, below that the one in the footer. */
function languageButton(container: HTMLElement, language: Language, placement: "top" | "foot" = "top") {
  return element<HTMLButtonElement>(container, `.lang-${placement} button[lang="${language}"]`);
}

/** Clicks one of the further questions below an answer. */
async function askChip(container: HTMLElement, question: string) {
  const chip = Array.from(container.querySelectorAll<HTMLButtonElement>(".chip")).find((button) => button.textContent?.includes(question));
  if (chip === undefined) throw new Error(`Weitere Frage fehlt: ${question}`);
  await click(chip);
}

/** Types a question into the input field and sends it, as on the start page, which has no sample question cards. */
async function askQuestion(container: HTMLElement, question: string) {
  await typeInto(element<HTMLInputElement>(container, ".cm input"), question);
  await click(element<HTMLButtonElement>(container, ".send"));
}

function lastReply(container: HTMLElement) {
  const replies = container.querySelectorAll<HTMLElement>("article.a");
  return replies[replies.length - 1];
}

describe("Startansicht", () => {
  test("öffnet im Dark Mode mit mittiger Navigation, Titelblock ohne Beispielkarten und Datenschutzhinweisen", async () => {
    const container = await renderApp();

    const header = element(container, "header.top");
    expect(Array.from(header.children).map((child) => [child.tagName, child.className])).toEqual([
      ["NAV", "nav"],
      ["DIV", "lang lang-top"],
    ]);
    const navButtons = Array.from(header.querySelectorAll("nav button"));
    expect(navButtons.map((button) => button.textContent)).toEqual(["Chat", "Profil", "Projekte", "Erfahrungen", "Kontakt"]);
    expect(navButtons.filter((button) => button.getAttribute("aria-current") === "page").map((button) => button.textContent)).toEqual(["Chat"]);
    expect(Array.from(container.querySelectorAll(".view")).map((view) => [view.getAttribute("data-view"), view.className])).toEqual([
      ["chat", "view"],
      ["profil", "view off"],
      ["projekte", "view off"],
      ["erfahrungen", "view off"],
      ["kontakt", "view off"],
    ]);
    expect(visibleView(container).getAttribute("data-view")).toBe("chat");

    // Without a CV file of your own the title names the fictional name from the template; only the name carries the
    // gradient, and name and full stop form one unit that does not break inside.
    const title = element(container, "h1");
    expect(title.textContent).toBe("Hallo, ich bin Max Beispiel.");
    expect(Array.from(title.querySelectorAll(".spec")).map((word) => word.textContent)).toEqual(["Max Beispiel"]);
    expect(Array.from(title.childNodes, (node) => (node instanceof Element ? node.className : node.textContent))).toEqual(["Hallo, ich bin ", "name"]);
    expect(element(title, ".name").innerHTML).toBe('<span class="spec">Max Beispiel</span>.');
    expect(element(container, ".hero .lead").textContent).toBe("Frag mich nach meiner Erfahrung, meinen Projekten und meinen Fähigkeiten.");

    // The title block holds only pills, title, subtitle and the note for rendering without JavaScript. There are no
    // sample question cards; the area below stays free down to the input field.
    const hero = element(container, ".hero");
    expect(Array.from(hero.children, (child) => `${child.tagName.toLowerCase()}.${child.className}`)).toEqual(["div.pills", "h1.", "p.lead", "p.nojs note"]);
    expect(container.querySelector(".sug")).toBeNull();
    expect(container.querySelector(".chip")).toBeNull();

    // Both notices are identically styled pills above the title, no longer above the input field. The sample data pill
    // marks the fictional name with a yellow instead of a green dot.
    expect(Array.from(hero.querySelectorAll(".pills > .pill")).map((pill) => [pill.textContent, element(pill, ".dot[aria-hidden='true']").className])).toEqual([
      ["Antworten nur aus freigegebenen Quellen", "dot"],
      ["Beispieldaten", "dot dot-sample"],
    ]);
    expect(element(container, ".composer").textContent).not.toContain("freigegebenen Quellen");
    expect(element(container, ".cm").previousElementSibling).toBeNull();
    expect(hero.querySelector(".eyebrow")).toBeNull();

    const foot = element(container, ".foot");
    const privacy = element(foot, ".privacy");
    expect(privacy.textContent).toBe("Kein Tracking. Der Chatverlauf wird nicht gespeichert.");
    const lock = element(privacy, "svg");
    expect([lock.getAttribute("width"), lock.getAttribute("height"), lock.getAttribute("aria-hidden")]).toEqual(["13", "13", "true"]);
    expect(privacy.contains(foot.querySelector("a"))).toBe(false);
    const links = Array.from(element(foot, ".legal").querySelectorAll("a"));
    expect(links.map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      ["Impressum", "#impressum"],
      ["Datenschutz", "#datenschutz"],
    ]);
    // Reachable by keyboard: real links without a negative tabindex.
    expect(links.every((link) => !link.hasAttribute("tabindex"))).toBe(true);
    expect(foot.querySelector(".mode")).toBeNull();
    // With an empty field there is nothing to send; the button stays disabled but does not look faded (stylesheet test).
    expect(element<HTMLButtonElement>(container, ".send").disabled).toBe(true);
    expect(element(container, ".cm").className).toBe("cm");
    expect(container.querySelector(".pn")).toBeNull();
  });

  test("ein freigegebener Name steht im Verlauf, ohne Pille „Beispieldaten“ und ohne Beispielnamen", async () => {
    const container = await renderApp("normal", 0, "de", APPROVED);
    const title = element(container, "h1");
    expect(title.textContent).toBe("Hallo, ich bin Anna Muster.");
    expect(element(title, ".name").innerHTML).toBe('<span class="spec">Anna Muster</span>.');
    expect(Array.from(container.querySelectorAll(".hero .pill"), (pill) => pill.textContent)).toEqual(["Antworten nur aus freigegebenen Quellen"]);
    expect(container.querySelector(".dot-sample")).toBeNull();
    expect(container.textContent).not.toContain("Max Beispiel");
    // The profile shows the approved name without the sample profile: nothing else of the file is approved for it yet.
    const profile = element(container, '[data-view="profil"]');
    expect(element(profile, "h1").textContent).toBe("Anna Muster");
    expect(profile.querySelector(".pill, .facts, .proof, .journey")).toBeNull();
  });

  test("ohne freigegebenen Namen erscheint der neutrale Titel ohne Verlauf und ohne Lücke, nie der Beispielname", async () => {
    for (const [language, neutral] of [
      ["de", "Frag mich, was du wissen möchtest."],
      ["en", "Ask me anything."],
    ] as const) {
      const container = await renderApp("normal", 0, language, NEUTRAL);
      const title = element(container, "h1");
      expect(title.innerHTML).toBe(neutral);
      expect(title.querySelector(".spec, .name")).toBeNull();
      expect(container.querySelectorAll(".hero .pill")).toHaveLength(1);
      expect(container.textContent).not.toContain("Max Beispiel");
      expect(element(container, ".hero .lead").textContent).toBe(UI_TEXTS[language].heroLead);
      container.remove();
    }
  });

  test("ein sehr langer Name bleibt ein Stück im Titel, ohne Kürzung", async () => {
    const long = "Maximiliane Alexandra von Musterhausen-Beispielfeld";
    const container = await renderApp("normal", 0, "en", { kind: "approved", displayName: long });
    expect(element(container, "h1").textContent).toBe(`Hi, I am ${long}.`);
    expect(element(container, "h1 .spec").textContent).toBe(long);
    expect(element(container, "h1").textContent).not.toContain("…");
  });

  test("der Dokumenttitel und die Beschreibung nennen den Namen wie der Titel der Startseite", async () => {
    const meta = document.createElement("meta");
    meta.name = "description";
    document.head.append(meta);
    for (const [name, title, description] of [
      [EXAMPLE_START_NAME, "Its me! – Max Beispiel: Chat, Profil, Projekte und Erfahrungen (Testvorschau)", "Persönliche Website von Max Beispiel: Chat als Startseite,"],
      [APPROVED, "Its me! – Anna Muster: Chat, Profil, Projekte und Erfahrungen (Testvorschau)", "Persönliche Website von Anna Muster: Chat als Startseite,"],
      [NEUTRAL, "Its me! – Chat, Profil, Projekte und Erfahrungen (Testvorschau)", "Persönliche Website mit einem Chat als Startseite."],
    ] as const) {
      const container = await renderApp("normal", 0, "de", name);
      expect(document.title).toBe(title);
      expect(meta.getAttribute("content")).toStartWith(description);
      expect(documentText("de", name)).toEqual({ title: document.title, description: meta.getAttribute("content") ?? "" });
      container.remove();
    }
    meta.remove();
  });
});

describe("Bild zwischen Untertitel und Eingabefeld", () => {
  test("ohne Bild gibt es keinen Bildblock und keinen Platzhalter", async () => {
    const container = await renderApp("normal", 0, "de", APPROVED);
    expect(container.querySelector(".portrait, img")).toBeNull();
    expect(Array.from(element(container, ".hero").children, (child) => child.className)).toEqual(["pills", "", "lead", "nojs note"]);
  });

  test("mit Bild steht ein eigener Block ohne Rahmen zwischen Untertitel und Eingabefeld, nicht anklickbar und nicht fokussierbar", async () => {
    const container = await renderApp("normal", 0, "de", APPROVED, PORTRAIT);
    const hero = element(container, ".hero");
    expect(Array.from(hero.children, (child) => `${child.tagName.toLowerCase()}.${child.className}`)).toEqual(["div.pills", "h1.", "p.lead", "div.portrait", "p.nojs note"]);
    const block = element(hero, ".portrait");
    // Only the image itself: no frame, no card, no link or button around it and no tab stop.
    expect(Array.from(block.children, (child) => child.tagName)).toEqual(["IMG"]);
    const image = element<HTMLImageElement>(block, "img");
    expect(Array.from(image.attributes, (attribute) => [attribute.name, attribute.value]).sort()).toEqual([
      ["alt", "Porträt von Anna Muster mit offenen Händen"],
      ["src", PORTRAIT],
    ]);
    expect(block.querySelector("a, button, [tabindex]")).toBeNull();
    // Pills, title and subtitle stay as without an image, and the input field still follows the title block.
    expect(element(container, "h1").textContent).toBe("Hallo, ich bin Anna Muster.");
    expect(Array.from(container.querySelectorAll(".hero .pill"), (pill) => pill.textContent)).toEqual(["Antworten nur aus freigegebenen Quellen"]);
    expect(element(container, ".cm").previousElementSibling).toBeNull();
  });

  test("der Alternativtext nennt nur einen freigegebenen Namen, in beiden Sprachen; sonst ist das Bild dekorativ", async () => {
    for (const [language, name, alt] of [
      ["de", APPROVED, "Porträt von Anna Muster mit offenen Händen"],
      ["en", APPROVED, "Portrait of Anna Muster with open hands"],
      ["de", EXAMPLE_START_NAME, ""],
      ["en", EXAMPLE_START_NAME, ""],
      ["de", NEUTRAL, ""],
      ["en", NEUTRAL, ""],
    ] as const) {
      const container = await renderApp("normal", 0, language, name, PORTRAIT);
      const image = element<HTMLImageElement>(container, ".hero .portrait img");
      expect({ language, kind: name.kind, alt: image.getAttribute("alt") }).toEqual({ language, kind: name.kind, alt });
      expect(image.getAttribute("src")).toBe(PORTRAIT);
      container.remove();
    }
    expect(UI_TEXTS.de.portraitAlt("Kim Muster")).toBe("Porträt von Kim Muster mit offenen Händen");
    expect(UI_TEXTS.en.portraitAlt("Kim Muster")).toBe("Portrait of Kim Muster with open hands");
  });

  test("der Alternativtext folgt dem Sprachwechsel, das Bild bleibt dasselbe", async () => {
    const container = await renderApp("normal", 0, "de", APPROVED, PORTRAIT);
    const image = element<HTMLImageElement>(container, ".portrait img");
    await click(languageButton(container, "en"));
    expect(element(container, ".portrait img") === image).toBe(true);
    expect(image.alt).toBe("Portrait of Anna Muster with open hands");
    await click(languageButton(container, "de"));
    expect(image.alt).toBe("Porträt von Anna Muster mit offenen Händen");
    localStorage.clear();
  });

  test("nach der ersten Frage verschwindet das Bild mit dem Titelblock, die Chat-Ansicht bleibt unverändert", async () => {
    const plain = await renderApp("normal", 0, "de", APPROVED);
    await askQuestion(plain, "Woran arbeitest du gerade?");
    await wait();
    // React numbers its generated IDs per root; they are the only thing allowed to differ.
    const chatView = (scope: HTMLElement) => element(scope, '[data-view="chat"]').innerHTML.replace(/_r_\w+_/g, "_r_id_");
    const withoutImage = chatView(plain);
    plain.remove();

    const container = await renderApp("normal", 0, "de", APPROVED, PORTRAIT);
    // Switching to another area and back keeps the start view with its image as long as nothing has been asked.
    await click(buttonByText(element(container, "nav"), "Profil"));
    await click(buttonByText(element(container, "nav"), "Chat"));
    expect(container.querySelectorAll(".portrait img")).toHaveLength(1);
    await askQuestion(container, "Woran arbeitest du gerade?");
    await wait();
    expect(element(container, '[data-view="chat"]').querySelector(".hero, .portrait, img")).toBeNull();
    expect(chatView(container)).toBe(withoutImage);
  });
});

describe("Eingabefeld", () => {
  test("zeigt bei Fokus den Verlaufscursor an der Einfügemarke und blendet ihn ohne Fokus oder bei Markierung aus", async () => {
    const container = await renderApp("normal", 1000);
    const input = element<HTMLInputElement>(container, ".cm input");
    expect(container.querySelector(".caret")).toBeNull();

    await act(async () => input.focus());
    const caret = element(container, ".field .caret-line[aria-hidden='true'] .caret");
    expect(caret.parentElement?.getAttribute("style")).toContain("translateX(0px)");
    expect(element(container, ".caret-text").textContent).toBe("");

    await typeInto(input, "Woran arbeitest du?");
    expect(element(container, ".caret-text").textContent).toBe("Woran arbeitest du?");

    await act(async () => {
      input.setSelectionRange(5, 5);
      input.dispatchEvent(new KeyboardEvent("keyup", { key: "ArrowLeft", bubbles: true }));
    });
    expect(element(container, ".caret-text").textContent).toBe("Woran");

    await act(async () => {
      input.setSelectionRange(0, 5);
      input.dispatchEvent(new KeyboardEvent("keyup", { key: "ArrowLeft", shiftKey: true, bubbles: true }));
    });
    expect(container.querySelector(".caret")).toBeNull();

    await act(async () => {
      input.setSelectionRange(19, 19);
      input.dispatchEvent(new Event("scroll"));
    });
    expect(element(container, ".caret-text").textContent).toBe("Woran arbeitest du?");

    await act(async () => element<HTMLFormElement>(container, ".cm").requestSubmit());
    expect(input.value).toBe("");
    expect(element(container, ".caret-text").textContent).toBe("");
    expect(element(container, ".cm").className).toBe("cm busy");

    await act(async () => input.blur());
    expect(container.querySelector(".caret")).toBeNull();
  });
});

describe("Hintergrund", () => {
  test("liegt als stumme Ebene vor dem Inhalt und bleibt bei Quellenpanel, Zuständen und Bereichen dieselbe", async () => {
    const container = await renderApp("fehler");
    const app = element(container, ".app");
    const layer = element(app, ".bg");
    expect(app.firstElementChild === layer).toBe(true);
    expect(layer.getAttribute("aria-hidden")).toBe("true");
    expect(layer.textContent).toBe("");
    expect(Array.from(layer.children).map((glow) => glow.className)).toEqual(["glow glow-blue", "glow glow-violet", "glow glow-coral"]);
    expect(element(app, ".frame").contains(layer)).toBe(false);

    await askQuestion(container, "Wer steckt hinter dieser Seite?");
    await wait();
    expect(lastReply(container).className).toContain("error");
    expect(element(container, ".app").firstElementChild === layer).toBe(true);

    await click(buttonByText(lastReply(container), "Erneut versuchen"));
    await wait();
    await click(element(lastReply(container), ".cite"));
    expect(element(container, ".app").className).toBe("app open");
    expect(element(container, ".app").firstElementChild === layer).toBe(true);

    await click(buttonByText(element(container, "nav"), "Profil"));
    expect(element(container, ".app").firstElementChild === layer).toBe(true);
    expect(container.querySelectorAll(".bg")).toHaveLength(1);
  });
});

describe("Chat mit Demo-Antworten", () => {
  test("eine Beispielfrage zeigt erst „Lädt“ und dann eine Demo-Antwort mit Quellenkarten", async () => {
    const container = await renderApp("normal", 30);

    await askQuestion(container, "Welche Projekte kann ich mir ansehen?");
    expect(element(container, ".u").textContent).toBe("Welche Projekte kann ich mir ansehen?");
    expect(lastReply(container).className).toContain("loading");
    expect(lastReply(container).textContent).toContain("Lädt");
    expect(element<HTMLButtonElement>(container, ".send").disabled).toBe(true);
    expect(container.querySelector(".sug")).toBeNull();

    await wait(60);
    const reply = lastReply(container);
    expect(reply.className).toContain("answer");
    expect(element(reply, ".tag").textContent).toBe("Demo-Antwort");
    expect(Array.from(reply.querySelectorAll(".sc b")).map((title) => title.textContent)).toEqual(["Its me!", "Atlas – Kartenwerkzeug", "Notizfluss"]);
    expect(reply.querySelectorAll(".cite")).toHaveLength(3);
    expect(Array.from(reply.querySelectorAll(".ok")).every((tag) => tag.textContent === "Freigegeben · Demo")).toBe(true);

    const followUps = Array.from(container.querySelectorAll(".sug .chip .q")).map((chip) => chip.textContent);
    expect(followUps).toEqual(["Wer steckt hinter dieser Seite?", "Wie kann ich Kontakt aufnehmen?", "Woran arbeitest du gerade?"]);

    await askChip(container, "Woran arbeitest du gerade?");
    await wait(60);
    expect(container.querySelectorAll("article.answer")).toHaveLength(2);
  });

  test("freie Eingaben werden beantwortet oder ohne passende Quelle abgelehnt", async () => {
    const container = await renderApp();
    const input = element<HTMLInputElement>(container, ".cm input");
    const send = element<HTMLButtonElement>(container, ".send");

    await typeInto(input, "   ");
    expect(send.disabled).toBe(true);

    await typeInto(input, "Wie wird das Wetter morgen?");
    expect(send.disabled).toBe(false);
    await click(send);
    expect(input.value).toBe("");
    await wait();
    const redirect = lastReply(container);
    expect(redirect.className).toBe("a direct");
    expect(redirect.textContent).toBe("Dafür fehlen mir aktuelle Daten oder die passenden Werkzeuge.");
    expect(redirect.querySelector(".tag, .cite, .sc")).toBeNull();

    await typeInto(input, "Wie erreiche ich dich?");
    await click(send);
    await wait();
    expect(lastReply(container).className).toContain("answer");
    expect(element(lastReply(container), ".sc b").textContent).toBe("Kontaktbereich (Beispiel)");
  });
});

describe("Quellen", () => {
  test("Zitate und Karten öffnen das Quellenpanel, das sich blättern und schließen lässt", async () => {
    const container = await renderApp();
    await askQuestion(container, "Wer steckt hinter dieser Seite?");
    await wait();
    const reply = lastReply(container);

    const firstCite = element<HTMLButtonElement>(reply, ".cite");
    expect(firstCite.getAttribute("aria-label")).toBe("Quelle 1: Its me!");
    firstCite.focus();
    await click(firstCite);

    const panel = element(container, "aside.pn");
    expect(element(container, ".app").className).toBe("app open");
    expect(container.querySelector(".scrim")).not.toBeNull();
    expect(element(panel, ".ph p").textContent).toBe("Quelle 1 von 3");
    expect(element(panel, "h2").textContent).toBe("Its me!");
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Quellenpanel schließen");
    expect(firstCite.className).toBe("cite on");
    expect(reply.querySelector(".sc.on b")?.textContent).toBe("Its me!");
    expect(reply.querySelector(".sc.on")?.getAttribute("aria-expanded")).toBe("true");

    await click(buttonByText(panel, "Nächste Quelle"));
    expect(element(panel, "h2").textContent).toBe("Kurzprofil (Beispiel)");
    expect(element(panel, ".ph p").textContent).toBe("Quelle 2 von 3");
    await click(buttonByText(panel, "Vorherige"));
    await click(buttonByText(panel, "Vorherige"));
    expect(element(panel, "h2").textContent).toBe("Schwerpunkte (Beispiel)");

    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    });
    expect(container.querySelector(".pn")).not.toBeNull();
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(container.querySelector(".pn")).toBeNull();
    expect(element(container, ".app").className).toBe("app");
    expect(document.activeElement === firstCite).toBe(true);

    const cards = reply.querySelectorAll<HTMLButtonElement>(".sc");
    await click(cards[1]);
    expect(element(container, ".pn h2").textContent).toBe("Kurzprofil (Beispiel)");
    await click(element(container, ".pn .icon"));
    expect(container.querySelector(".pn")).toBeNull();

    await click(cards[2]);
    await click(element(container, ".scrim"));
    expect(container.querySelector(".pn")).toBeNull();
  });

  test("ohne fokussiertes Element beim Öffnen schließt das Panel, ohne den Fokus an einen Auslöser zu geben", async () => {
    const container = await renderApp();
    await askQuestion(container, "Wer steckt hinter dieser Seite?");
    await wait();
    const card = element<HTMLButtonElement>(lastReply(container), ".sc");

    // Without focus in the document, browsers report `null` instead of an element; then there is no trigger to return focus to.
    Object.defineProperty(document, "activeElement", { configurable: true, get: () => null });
    await click(card);
    Reflect.deleteProperty(document, "activeElement");
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Quellenpanel schließen");

    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(container.querySelector(".pn")).toBeNull();
    expect(document.activeElement === card).toBe(false);
  });
});

describe("Prüfbare Demo-Zustände", () => {
  test("„laden“ hält die Ladeansicht offen und blockiert weitere Fragen", async () => {
    const container = await renderApp("laden");
    expect(element(container, ".foot .mode").textContent).toBe("Demo-Zustand: Lädt");

    await askQuestion(container, "Wie kann ich Kontakt aufnehmen?");
    await wait(40);
    const reply = lastReply(container);
    expect(reply.className).toContain("loading");
    expect(element(reply, ".status").textContent).toBe("Durchsuche die freigegebenen Demo-Quellen …");
    const sourceSkeleton = element(reply, ".skel-src");
    expect(sourceSkeleton.getAttribute("aria-hidden")).toBe("true");
    expect(sourceSkeleton.children).toHaveLength(3);

    await typeInto(element<HTMLInputElement>(container, ".cm input"), "Noch eine Frage");
    expect(element<HTMLButtonElement>(container, ".send").disabled).toBe(true);
    await act(async () => element<HTMLFormElement>(container, ".cm").requestSubmit());
    expect(container.querySelectorAll("article.a")).toHaveLength(1);
  });

  test("„keine-quelle“ beantwortet auch Demo-Fragen ohne Quelle", async () => {
    const container = await renderApp("keine-quelle");
    expect(element(container, ".foot .mode").textContent).toBe("Demo-Zustand: Keine passende Quelle");

    await askQuestion(container, "Wer steckt hinter dieser Seite?");
    await wait();
    expect(lastReply(container).className).toContain("no-source");
    expect(lastReply(container).querySelector(".sc")).toBeNull();
  });

  test("„fehler“ zeigt einen Fehler, nach dem erneuten Versuch folgt die Antwort und der Fokus liegt im Eingabefeld", async () => {
    // A noticeable reply delay keeps "Lädt" visible after "Erneut versuchen" until the test has checked it, also in the
    // slower instrumented coverage run.
    const container = await renderApp("fehler", 40);
    expect(element(container, ".foot .mode").textContent).toBe("Demo-Zustand: Fehler");

    await askQuestion(container, "Wie kann ich Kontakt aufnehmen?");
    await wait(80);
    const reply = lastReply(container);
    expect(reply.className).toContain("error");
    expect(reply.textContent).toContain("Die Demo-Antwort konnte nicht geladen werden.");

    await click(buttonByText(reply, "Erneut versuchen"));
    expect(lastReply(container).className).toContain("loading");
    expect(document.activeElement === element(container, ".cm input")).toBe(true);
    await wait(80);
    expect(lastReply(container).className).toContain("answer");
  });
});

describe("Navigation", () => {
  test("Alle Bereiche wechseln innerhalb derselben Seite und Erfahrungen kann eine Frage senden", async () => {
    const container = await renderApp("normal", 30);
    const nav = element(container, "nav");

    await click(buttonByText(nav, "Profil"));
    expect(buttonByText(nav, "Profil").getAttribute("aria-current")).toBe("page");
    expect(visibleView(container).getAttribute("data-view")).toBe("profil");
    expect(element(visibleView(container), ".profile h1").textContent).toBe("Max Beispiel");

    await click(buttonByText(nav, "Projekte"));
    expect(buttonByText(nav, "Projekte").getAttribute("aria-current")).toBe("page");
    expect(visibleView(container).getAttribute("data-view")).toBe("projekte");
    expect(element(visibleView(container), ".projects h1").textContent).toBe("Woran ich gearbeitet habe");
    expect(Array.from(visibleView(container).querySelectorAll(".project h2"), (title) => title.textContent)).toEqual(["Atlas – Kartenwerkzeug", "Notizfluss", "Auswertung in Echtzeit"]);

    await click(buttonByText(nav, "Kontakt"));
    expect(buttonByText(nav, "Kontakt").getAttribute("aria-current")).toBe("page");
    expect(buttonByText(nav, "Chat").getAttribute("aria-current")).toBeNull();
    const contact = visibleView(container);
    expect(contact.getAttribute("data-view")).toBe("kontakt");
    expect(element(contact, ".sec h1").textContent).toBe("Schreib mir");
    expect(contact.querySelector(".cards, .ask, .pill")).toBeNull();

    await click(buttonByText(nav, "Erfahrungen"));
    expect(buttonByText(nav, "Erfahrungen").getAttribute("aria-current")).toBe("page");
    expect(visibleView(container).getAttribute("data-view")).toBe("erfahrungen");
    expect(element(visibleView(container), ".sec h1").textContent).toBe("Erfahrungen");
    expect(element(visibleView(container), ".sc b").textContent).toBe("Stationen folgen");

    await click(element(visibleView(container), ".ask"));
    expect(buttonByText(nav, "Chat").getAttribute("aria-current")).toBe("page");
    expect(element(container, ".u").textContent).toBe("Woran arbeitest du gerade?");
    // Back in the chat, the input field is there again, ready for the next question.
    expect(element<HTMLInputElement>(container, ".cm input").value).toBe("");
    expect(element(container, ".privacy").textContent).toBe("Kein Tracking. Der Chatverlauf wird nicht gespeichert.");

    await click(buttonByText(nav, "Erfahrungen"));
    expect(element<HTMLButtonElement>(visibleView(container), ".ask").disabled).toBe(true);
    await wait(60);
    expect(element<HTMLButtonElement>(visibleView(container), ".ask").disabled).toBe(false);

    await click(buttonByText(nav, "Chat"));
    expect(visibleView(container).querySelector(".log")).not.toBeNull();
    await click(element(lastReply(container), ".sc"));
    expect(container.querySelector(".pn")).not.toBeNull();
    await click(buttonByText(nav, "Projekte"));
    expect(container.querySelector(".pn")).toBeNull();
  });

  test("die Adresse bleibt bei jedem Wechsel unverändert und es entstehen keine Verlaufseinträge", async () => {
    const pushState = spyOn(history, "pushState");
    const replaceState = spyOn(history, "replaceState");
    const container = await renderApp();
    const nav = element(container, "nav");
    const entries = history.length;

    for (const label of ["Profil", "Projekte", "Erfahrungen", "Kontakt", "Chat"]) {
      await click(buttonByText(nav, label));
      expect(location.href).toBe(START_URL);
    }
    await click(buttonByText(nav, "Erfahrungen"));
    await click(element(visibleView(container), ".ask"));
    await wait();

    expect(location.href).toBe(START_URL);
    expect(location.hash).toBe("");
    expect(history.length).toBe(entries);
    expect(pushState).not.toHaveBeenCalled();
    expect(replaceState).not.toHaveBeenCalled();
    pushState.mockRestore();
    replaceState.mockRestore();
  });

  test("die Navigationspunkte sind Schaltflächen in der Tab-Reihenfolge und behalten nach dem Wechsel den Fokus", async () => {
    const container = await renderApp();
    const buttons = Array.from(element(container, "nav").querySelectorAll<HTMLButtonElement>("button"));

    for (const button of buttons) {
      expect(button.getAttribute("type")).toBe("button");
      expect(button.tabIndex).toBe(0);
      expect(button.disabled).toBe(false);
    }
    expect(element(container, "nav").querySelectorAll("a")).toHaveLength(0);

    const experience = buttonByText(element(container, "nav"), "Erfahrungen");
    experience.focus();
    await click(experience);
    expect(document.activeElement === experience).toBe(true);
    expect(visibleView(container).getAttribute("data-view")).toBe("erfahrungen");
  });

  test("die Eingabe gibt es nur im Chat; Impressum, Datenschutz und der Sprachumschalter bleiben in jedem Bereich", async () => {
    const container = await renderApp();
    const nav = element(container, "nav");
    await askQuestion(container, "Wer steckt hinter dieser Seite?");
    await wait();
    // An unsent draft in the field.
    await typeInto(element<HTMLInputElement>(container, ".cm input"), "Woran arbeitest du gerade?");

    for (const label of ["Profil", "Projekte", "Erfahrungen", "Kontakt"]) {
      await click(buttonByText(nav, label));
      // Neither field nor send button nor the privacy sentence about the questions: nothing of it takes room or is a
      // tab stop. Only the line with the links remains, as the first and only content of the footer.
      expect(container.querySelector(".cm, .cm input, .send, .privacy, .caret-line")).toBeNull();
      const composer = element(container, ".dock .composer");
      expect(Array.from(composer.children, (child) => child.className)).toEqual(["foot"]);
      expect(Array.from(element(composer, ".foot").children, (child) => child.className)).toEqual(["legal"]);
      expect(Array.from(element(composer, ".legal").children, (child) => child.className || `${child.tagName}:${child.textContent}`)).toEqual(["A:Impressum", "A:Datenschutz", "lang lang-foot"]);
      expect(Array.from(container.querySelectorAll(".legal a"), (link) => [link.getAttribute("href"), link.hasAttribute("tabindex")])).toEqual([
        ["#impressum", false],
        ["#datenschutz", false],
      ]);
      // Both switches stay; the stylesheet shows the one in the header from 700px app width, the other one below.
      expect(container.querySelectorAll(".lang-top button, .lang-foot button")).toHaveLength(4);
    }

    // The chat shows the field again with the unsent draft and the history as they were.
    await click(buttonByText(nav, "Chat"));
    expect(element<HTMLInputElement>(container, ".cm input").value).toBe("Woran arbeitest du gerade?");
    expect(element<HTMLButtonElement>(container, ".send").disabled).toBe(false);
    expect(Array.from(container.querySelectorAll(".u"), (question) => question.textContent)).toEqual(["Wer steckt hinter dieser Seite?"]);
    expect(lastReply(container).className).toContain("answer");
    expect(element(container, ".foot").firstElementChild?.className).toBe("privacy");

    // The draft is sent as typed.
    await click(element(container, ".send"));
    expect(Array.from(container.querySelectorAll(".u"), (question) => question.textContent)).toEqual(["Wer steckt hinter dieser Seite?", "Woran arbeitest du gerade?"]);
    expect(element<HTMLInputElement>(container, ".cm input").value).toBe("");
  });

  test("der Sprachumschalter im Fuß wechselt auch ohne Eingabefeld die Sprache und lässt den Entwurf, wie er ist", async () => {
    const container = await renderApp();
    await typeInto(element<HTMLInputElement>(container, ".cm input"), "Wie kann ich Kontakt aufnehmen?");
    await click(buttonByText(element(container, "nav"), "Kontakt"));
    expect(container.querySelector(".cm")).toBeNull();

    const english = languageButton(container, "en", "foot");
    english.focus();
    await click(english);
    expect(document.documentElement.lang).toBe("en");
    expect(visibleView(container).getAttribute("data-view")).toBe("kontakt");
    expect(element(visibleView(container), ".sec h1").textContent).toBe("Write to me");
    expect(Array.from(container.querySelectorAll(".legal a"), (link) => link.textContent)).toEqual(["Legal notice", "Privacy"]);
    expect(document.activeElement === english).toBe(true);
    expect(container.querySelector(".cm")).toBeNull();
    localStorage.clear();

    await click(buttonByText(element(container, "nav"), "Chat"));
    expect(element<HTMLInputElement>(container, ".cm input").value).toBe("Wie kann ich Kontakt aufnehmen?");
    expect(element(container, ".privacy").textContent).toBe(UI_TEXTS.en.privacy);
  });

  test("ohne Fokus im Feld zeigt der Chat nach einem Bereichswechsel keinen Textcursor", async () => {
    const container = await renderApp();
    const input = element<HTMLInputElement>(container, ".cm input");
    await typeInto(input, "Entwurf");
    await act(async () => input.focus());
    expect(container.querySelector(".caret-line")).not.toBeNull();

    // The field disappears with the view; when it comes back nothing has the focus, so there is no caret either.
    await click(buttonByText(element(container, "nav"), "Projekte"));
    await act(async () => {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    });
    await click(buttonByText(element(container, "nav"), "Chat"));
    expect(document.activeElement === element(container, ".cm input")).toBe(false);
    expect(container.querySelector(".caret-line")).toBeNull();
  });

  test("ein Bereich beginnt oben, der Chat springt zur letzten Frage zurück", async () => {
    const container = await renderApp();
    const scroller = element(container, ".scroll");
    await askQuestion(container, "Wer steckt hinter dieser Seite?");
    await wait();

    scroller.scrollTop = 480;
    await click(buttonByText(element(container, "nav"), "Erfahrungen"));
    expect(scroller.scrollTop).toBe(0);

    await click(buttonByText(element(container, "nav"), "Chat"));
    expect(scroller.scrollTop).toBe(element(container, ".u").offsetTop - 12);
  });
});

describe("Erfahrungen", () => {
  async function openExperience() {
    const container = await renderApp("normal", 0);
    await click(buttonByText(element(container, "nav"), "Erfahrungen"));
    return { container, view: visibleView(container) };
  }

  function blockTitles(view: HTMLElement) {
    return Array.from(view.querySelectorAll(".blk h4")).map((title) => title.textContent);
  }

  test("zeigt Werdegang, Fähigkeiten und die Website „Its me!“ als erste Arbeitsprobe mit unterschiedenem Stand", async () => {
    const { view } = await openExperience();

    expect(Array.from(view.querySelectorAll("h2")).map((title) => title.textContent)).toEqual(["Werdegang", "Fähigkeiten", "Arbeitsproben"]);
    expect(element(view, ".lead").textContent).toStartWith("Lebenslauf mit Werdegang, Fähigkeiten und Arbeitsproben.");
    expect(element(view, ".stations .cat").textContent).toBe("Platzhalter");
    expect(element(view, ".sample h3").textContent).toBe("Its me!");
    expect(element(view, ".sample .cat").textContent).toBe("Arbeitsprobe 1 · Diese Website");
    expect(blockTitles(view)).toEqual(["Chat-Oberfläche", "Aufbau der Single-Page-Anwendung", "Backend und Qdrant", "RAG-Funktionen", "Prüfung"]);
    expect(Array.from(view.querySelectorAll(".blk")).map((block) => [block.className, element(block, ".tag").textContent])).toEqual([
      ["blk umgesetzt", "Umgesetzt und geprüft"],
      ["blk umgesetzt", "Umgesetzt und geprüft"],
      ["blk offen", "Noch nicht umgesetzt"],
      ["blk geplant", "Geplant"],
      ["blk umgesetzt", "Umgesetzt und geprüft"],
    ]);
    const backend = element(view, ".blk.offen");
    expect(backend.textContent).toContain("Stand: Vorbereitet sind die Infrastruktur und das Einlesen der Lebenslaufdaten.");
    expect(backend.textContent).toContain("Aufgaben des Backends: Es soll die Fragen aus dem Chat entgegennehmen");
    expect(backend.textContent).toContain("Der Browser greift nie direkt auf Qdrant zu.");
    expect(backend.textContent).toContain("Zweck von Qdrant: Qdrant ist eine Vektordatenbank.");
    expect(element(view, ".blk.geplant").textContent).toContain("Suche und Modellantworten sind noch nicht verfügbar");
    expect(element(view, ".blk .uses").textContent).toBe("Fähigkeiten: React und TypeScriptResponsive GestaltungBarrierefreiheit");
  });

  test("eine Fähigkeit blendet nur die Abschnitte ein, die sie belegen, und lässt sich wieder abwählen", async () => {
    const { container, view } = await openExperience();
    const skills = element(view, ".skills");
    const hint = element(view, ".skill-hint");
    expect(skills.getAttribute("role")).toBe("group");
    expect(hint.getAttribute("aria-live")).toBe("polite");
    expect(buttonByText(skills, "Alle").getAttribute("aria-pressed")).toBe("true");

    await click(buttonByText(skills, "Tests und CI"));
    expect(buttonByText(skills, "Tests und CI").getAttribute("aria-pressed")).toBe("true");
    expect(buttonByText(skills, "Alle").getAttribute("aria-pressed")).toBe("false");
    expect(blockTitles(view)).toEqual(["Prüfung"]);
    expect(hint.textContent).toBe("„Tests und CI“ zeigt sich in 1 Abschnitt der Arbeitsproben.");

    await click(buttonByText(skills, "Architektur"));
    expect(blockTitles(view)).toEqual(["Aufbau der Single-Page-Anwendung", "Backend und Qdrant", "RAG-Funktionen"]);
    expect(hint.textContent).toBe("„Architektur“ zeigt sich in 3 Abschnitten der Arbeitsproben.");

    await click(buttonByText(skills, "Architektur"));
    expect(blockTitles(view)).toHaveLength(5);
    expect(buttonByText(skills, "Alle").getAttribute("aria-pressed")).toBe("true");

    await click(buttonByText(skills, "Datenschutz"));
    await click(buttonByText(skills, "Alle"));
    expect(blockTitles(view)).toHaveLength(5);
    expect(hint.textContent).toBe("Wähle eine Fähigkeit, um nur die Abschnitte der Arbeitsproben zu sehen, die sie belegen.");

    await click(element(view, ".ask"));
    expect(visibleView(container).getAttribute("data-view")).toBe("chat");
    expect(element(container, ".u").textContent).toBe("Woran arbeitest du gerade?");
  });
});

describe("Sprachwahl", () => {
  test("zeigt zwei Schaltflächen mit ausgeschriebenem Namen in eigener Sprache, aria-pressed und einer stillen Bestätigung", async () => {
    const container = await renderApp();

    for (const placement of ["top", "foot"] as const) {
      const group = element(container, `.lang-${placement}`);
      expect([group.getAttribute("role"), group.getAttribute("aria-label")]).toEqual(["group", "Sprache"]);
      expect(Array.from(group.querySelectorAll("button"), (button) => [button.textContent, button.getAttribute("lang"), button.getAttribute("aria-label"), button.getAttribute("aria-pressed"), button.type])).toEqual([
        ["DE", "de", "Deutsch", "true", "button"],
        ["EN", "en", "English", "false", "button"],
      ]);
    }
    // The footer switch sits next to the links, before a possibly forced demo state.
    expect(Array.from(element(container, ".legal").children, (child) => child.className || child.tagName)).toEqual(["A", "A", "lang lang-foot"]);
    const status = element(container, ".app > [role='status']");
    expect([status.className, status.getAttribute("aria-live"), status.textContent]).toEqual(["sr-only", "polite", ""]);
  });

  test("der Wechsel tauscht alle sichtbaren Texte ohne Neuladen, setzt lang, Titel und Beschreibung und behält den Fokus", async () => {
    const pushState = spyOn(history, "pushState");
    const meta = document.createElement("meta");
    meta.name = "description";
    document.head.append(meta);
    const container = await renderApp("laden");
    expect(document.documentElement.lang).toBe("de");
    expect(document.title).toBe(documentText("de", EXAMPLE_START_NAME).title);
    const app = element(container, ".app");
    const english = languageButton(container, "en");
    english.focus();

    await click(english);

    expect(element(container, ".app") === app).toBe(true);
    expect(document.activeElement === english).toBe(true);
    expect(english.getAttribute("aria-pressed")).toBe("true");
    expect(languageButton(container, "de").getAttribute("aria-pressed")).toBe("false");
    expect(languageButton(container, "en", "foot").getAttribute("aria-pressed")).toBe("true");
    expect(element(container, "[role='status']").textContent).toBe("Language: English");
    expect(document.documentElement.lang).toBe("en");
    expect(document.title).toBe("Its me! – Max Beispiel: chat, profile, projects and experience (test preview)");
    expect(meta.getAttribute("content")).toBe(documentText("en", EXAMPLE_START_NAME).description);
    expect(localStorage.getItem(STORAGE_KEY)).toBe("en");
    expect(location.href).toBe(START_URL);
    expect(pushState).not.toHaveBeenCalled();
    pushState.mockRestore();

    expect(element(container, "nav").getAttribute("aria-label")).toBe("Main navigation");
    expect(Array.from(container.querySelectorAll("nav button"), (button) => button.textContent)).toEqual(["Chat", "Profile", "Projects", "Experience", "Contact"]);
    expect(element(container, "h1").textContent).toBe("Hi, I am Max Beispiel.");
    expect(element(container, "h1 .spec").textContent).toBe("Max Beispiel");
    expect(Array.from(container.querySelectorAll(".hero .pill"), (pill) => pill.textContent)).toEqual(["Answers only from approved sources", "Sample data"]);
    expect(element(container, ".hero .lead").textContent).toBe("Ask me about my experience, my projects and my skills.");
    expect(element(container, ".hero .nojs").textContent).toBe("The chat needs JavaScript. Profile, projects, experience and contact are further down on this page.");
    expect(container.querySelector(".sug, .chip")).toBeNull();
    expect(element(container, ".cm label").textContent).toBe("Ask a question");
    expect(element(container, ".cm input").getAttribute("placeholder")).toBe("Ask a question about the demo …");
    expect(element(container, ".send").getAttribute("aria-label")).toBe("Send question");
    expect(element(container, ".privacy").textContent).toBe("No tracking. The chat history is not saved.");
    expect(Array.from(container.querySelectorAll(".legal a"), (link) => link.textContent)).toEqual(["Legal notice", "Privacy"]);
    expect(element(container, ".foot .mode").textContent).toBe("Demo state: Loading");
    expect(element(container, ".lang-top").getAttribute("aria-label")).toBe("Language");

    // Back to German: the switch works in both directions and confirms the new language.
    await click(languageButton(container, "de", "foot"));
    expect(element(container, "h1").textContent).toBe("Hallo, ich bin Max Beispiel.");
    expect(element(container, "[role='status']").textContent).toBe("Sprache: Deutsch");
    expect(document.documentElement.lang).toBe("de");
    expect(localStorage.getItem(STORAGE_KEY)).toBe("de");
    meta.remove();
    localStorage.clear();
  });

  test("Chatverlauf, offene Quelle und Zustände erscheinen nach dem Wechsel in der neuen Sprache", async () => {
    // A noticeable reply delay keeps "Loading" visible after "Try again" until the test has checked it.
    const container = await renderApp("fehler", 40);
    await askQuestion(container, "Wer steckt hinter dieser Seite?");
    await wait(80);
    expect(element(lastReply(container), ".tag").textContent).toBe("Fehler");

    await click(languageButton(container, "en"));
    const failed = lastReply(container);
    expect(failed.getAttribute("aria-label")).toBe("Answer");
    expect(element(failed, ".tag").textContent).toBe("Error");
    expect(element(failed, "p:not(.tag)").textContent).toBe("The demo answer could not be loaded. No data was sent or stored.");
    await click(buttonByText(failed, "Try again"));
    expect(element(lastReply(container), ".tag").textContent).toBe("Loading");
    expect(element(lastReply(container), ".status").textContent).toBe("Searching the approved demo sources …");
    await wait(80);

    // The question stays as asked; the answer, its sources and the further questions follow the visible language.
    expect(element(container, ".u").textContent).toBe("Wer steckt hinter dieser Seite?");
    const reply = lastReply(container);
    expect(element(reply, ".tag").textContent).toBe("Demo answer");
    expect(reply.textContent).toContain("Behind this site is a personal website with profile, projects and contact");
    expect(element(reply, ".t .tag").textContent).toBe("Sources");
    expect(element(reply, ".ok").textContent).toBe("Approved · Demo");
    expect(element(container, ".sug h2").textContent).toBe("More questions");
    expect(element(container, ".log").getAttribute("aria-label")).toBe("Chat history");
    expect(element(container, "h1.sr-only").textContent).toBe("Chat");
    const cite = element(reply, ".cite");
    expect(cite.getAttribute("aria-label")).toBe("Source 1: Its me!");

    await click(element(reply, ".sc:nth-child(1)"));
    await click(reply.querySelectorAll<HTMLButtonElement>(".sc")[1]);
    const panel = element(container, ".pn");
    expect(element(panel, "h2").textContent).toBe("Short profile (example)");
    expect(element(panel, ".ph p").textContent).toBe("Source 2 of 3");
    expect(element(panel, ".icon").getAttribute("aria-label")).toBe("Close source panel");
    expect(element(panel, ".ok").textContent).toBe("Approved · Demo source");
    expect(Array.from(panel.querySelectorAll(".pf button"), (button) => button.textContent)).toEqual(["Previous", "Next source"]);

    // The open source stays open and follows the switch back to German.
    await click(languageButton(container, "de"));
    expect(element(container, ".pn h2").textContent).toBe("Kurzprofil (Beispiel)");
    expect(element(container, ".pn .ph p").textContent).toBe("Quelle 2 von 3");
    localStorage.clear();
  });

  test("eine englische Frage findet ihre Antwort auch auf Deutsch, eine unbekannte endet ohne Quelle", async () => {
    const container = await renderApp("normal", 0, "en");
    const input = element<HTMLInputElement>(container, ".cm input");
    await typeInto(input, "Wie erreiche ich dich?");
    await click(element(container, ".send"));
    await wait();
    expect(element(lastReply(container), ".sc b").textContent).toBe("Contact area (example)");

    await typeInto(input, "What will the weather be like tomorrow?");
    await click(element(container, ".send"));
    await wait();
    expect(lastReply(container).textContent).toBe("I don’t have the live data or tools to answer that.");
    expect(lastReply(container).querySelector(".tag, .cite, .sc")).toBeNull();

    await typeInto(input, "What did you study?");
    await click(element(container, ".send"));
    await wait();
    const empty = lastReply(container);
    expect(element(empty, ".tag").textContent).toBe("No matching source");
    expect(empty.textContent).toContain("There is no matching source for “What did you study?” in the approved demo sources.");
    expect(element(empty, ".muted").textContent).toBe("Try one of the sample questions.");
  });

  test("Bereiche und Lebenslauf erscheinen auf Englisch, „Ask in the chat“ stellt die englische Frage", async () => {
    const container = await renderApp("keine-quelle", 0, "en");
    expect(element(container, ".foot .mode").textContent).toBe("Demo state: No matching source");
    const nav = element(container, "nav");

    await click(buttonByText(nav, "Profile"));
    const profile = visibleView(container);
    expect(element(profile, ".pill").textContent).toBe("Sample data");
    expect(element(profile, ".profile-role").textContent).toBe("Software project lead · Sample City");
    expect(element(profile, ".journey h2").textContent).toBe("From school to today");
    expect(Array.from(profile.querySelectorAll(".station h3"), (title) => title.textContent)).toEqual(["A levels (Abitur)", "B. Sc. Computer Science", "Software development", "Project lead"]);

    await click(buttonByText(nav, "Projects"));
    const projects = visibleView(container);
    expect(element(projects, ".pill").textContent).toBe("Sample data");
    expect(element(projects, "h1").textContent).toBe("What I have worked on");
    expect(Array.from(projects.querySelectorAll(".project h2"), (title) => title.textContent)).toEqual(["Atlas – map tool", "Notizfluss", "Real-time analytics"]);
    expect(Array.from(projects.querySelectorAll(".project-filter .skill"), (chip) => chip.textContent)).toEqual(["All", "Python", "TypeScript", "Scrum", "Team leadership", "Data analysis"]);

    await click(buttonByText(nav, "Contact"));
    const shown = visibleView(container);
    expect(element(shown, ".eyebrow").textContent).toBe("Contact");
    expect(element(shown, "h1").textContent).toBe("Write to me");
    expect(Array.from(shown.querySelectorAll("label"), (label) => label.textContent)).toEqual(["Email address", "Message"]);
    expect(element(shown, "button[type='submit']").textContent).toBe("Send message");

    await click(buttonByText(nav, "Experience"));
    const view = visibleView(container);
    expect(element(view, ".eyebrow").textContent).toBe("Experience · CV");
    expect(Array.from(view.querySelectorAll("h2"), (title) => title.textContent)).toEqual(["Career path", "Skills", "Work samples"]);
    expect(element(view, ".stations .cat").textContent).toBe("Placeholder");
    expect(element(view, ".skills").getAttribute("aria-label")).toBe("Filter work samples by skill");
    expect(Array.from(view.querySelectorAll(".blk"), (block) => element(block, ".tag").textContent)).toEqual([
      "Implemented and verified",
      "Implemented and verified",
      "Not implemented yet",
      "Planned",
      "Implemented and verified",
    ]);
    expect(element(view, ".blk .uses").textContent).toBe("Skills: React and TypeScriptResponsive designAccessibility");
    expect(element(view, ".skill-hint").textContent).toBe("Choose a skill to see only the sections of the work samples that demonstrate it.");
    await click(buttonByText(element(view, ".skills"), "Tests and CI"));
    expect(element(view, ".skill-hint").textContent).toBe("“Tests and CI” shows in 1 section of the work samples.");
    expect(element(view, ".more").textContent).toBe("More work samples will follow as soon as they are approved.");
    await click(element(view, ".ask"));
    await wait();
    expect(element(container, ".u").textContent).toBe("What are you working on right now?");
    expect(element(lastReply(container), ".tag").textContent).toBe("No matching source");
  });

  test("ein erneuter Klick auf die aktive Sprache merkt die Wahl, ohne etwas anzukündigen; ein gesperrter Speicher hält den Wechsel nicht auf", async () => {
    const container = await renderApp();
    await click(languageButton(container, "de"));
    expect(localStorage.getItem(STORAGE_KEY)).toBe("de");
    expect(element(container, "[role='status']").textContent).toBe("");

    const storage = localStorage;
    storage.clear();
    const restore = blockStorage(window);
    await click(languageButton(container, "en", "foot"));
    restore();
    expect(element(container, "h1").textContent).toBe("Hi, I am Max Beispiel.");
    expect(document.documentElement.lang).toBe("en");
    expect(storage.length).toBe(0);
  });
});

describe("Datenschutz im Prototyp", () => {
  test("ein vollständiger Durchlauf sendet keine Anfragen und speichert nichts im Browser", async () => {
    const fetchSpy = spyOn(globalThis, "fetch");
    const xhrSpy = spyOn(XMLHttpRequest.prototype, "open");
    const container = await renderApp();

    await askQuestion(container, "Wer steckt hinter dieser Seite?");
    await wait();
    await click(element(lastReply(container), ".cite"));
    await click(buttonByText(element(container, ".pn"), "Nächste Quelle"));
    await typeInto(element<HTMLInputElement>(container, ".cm input"), "Woran arbeitest du gerade?");
    await click(element(container, ".send"));
    await wait();

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(xhrSpy).not.toHaveBeenCalled();
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    expect(document.cookie).toBe("");
    expect(element<HTMLInputElement>(container, ".cm input").getAttribute("autocomplete")).toBe("off");

    // A manual language choice is the only thing stored, under its own key, without a cookie or a request.
    await click(languageButton(container, "en"));
    expect(Object.keys(localStorage)).toEqual([STORAGE_KEY]);
    expect(localStorage.getItem(STORAGE_KEY)).toBe("en");
    expect(sessionStorage.length).toBe(0);
    expect(document.cookie).toBe("");
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(xhrSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
    xhrSpy.mockRestore();
    localStorage.clear();
  });

  test("eine noch laufende Demo-Anfrage wird beim Verlassen der Seite verworfen", async () => {
    const container = await renderApp("normal", 50);
    await askQuestion(container, "Wie kann ich Kontakt aufnehmen?");
    const mounted = root;
    root = null;
    await act(async () => mounted?.unmount());
    await wait(80);
    expect(container.innerHTML).toBe("");
  });
});
