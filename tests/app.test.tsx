import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { act } from "react";
import type { Root } from "react-dom/client";
import type { DemoMode } from "../src/chat";
import { START_URL, buttonByText, click, element, registerDom, typeInto, unregisterDom, visibleView, wait } from "./dom";

let root: Root | null = null;

beforeEach(() => registerDom());

afterEach(async () => {
  const mounted = root;
  root = null;
  if (mounted !== null) await act(async () => mounted.unmount());
  await unregisterDom();
});

async function renderApp(demoMode: DemoMode = "normal", replyDelayMs = 0) {
  // Load react-dom only after registering Happy DOM so that it detects a browser environment.
  const { createRoot } = await import("react-dom/client");
  const { App } = await import("../src/App");
  const container = document.createElement("div");
  document.body.append(container);
  const mounted = createRoot(container);
  root = mounted;
  await act(async () => mounted.render(<App demoMode={demoMode} replyDelayMs={replyDelayMs} />));
  return container;
}

async function askChip(container: HTMLElement, question: string) {
  const chip = Array.from(container.querySelectorAll<HTMLButtonElement>(".chip")).find((button) => button.textContent?.includes(question));
  if (chip === undefined) throw new Error(`Beispielfrage fehlt: ${question}`);
  await click(chip);
}

function lastReply(container: HTMLElement) {
  const replies = container.querySelectorAll<HTMLElement>("article.a");
  return replies[replies.length - 1];
}

describe("Startansicht", () => {
  test("öffnet im Dark Mode mit mittiger Navigation, Beispielfragen und Datenschutzhinweisen", async () => {
    const container = await renderApp();

    const header = element(container, "header.top");
    expect(header.children).toHaveLength(1);
    expect(header.firstElementChild?.tagName).toBe("NAV");
    const navButtons = Array.from(header.querySelectorAll("button"));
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

    expect(element(container, "h1").textContent).toBe("Frag mich, was du wissen möchtest.");
    // The gradient covers only the word "mich", not the whole sentence.
    expect(Array.from(container.querySelectorAll("h1 .spec")).map((word) => word.textContent)).toEqual(["mich"]);
    expect(Array.from(container.querySelectorAll(".chip .q")).map((chip) => chip.textContent)).toEqual([
      "Wer steckt hinter dieser Seite?",
      "Welche Projekte kann ich mir ansehen?",
      "Wie kann ich Kontakt aufnehmen?",
    ]);

    // Both notices are identically styled pills above the title, no longer above the input field.
    const hero = element(container, ".hero");
    expect(hero.firstElementChild?.className).toBe("pills");
    expect(Array.from(hero.querySelectorAll(".pills > .pill")).map((pill) => [pill.textContent, pill.querySelectorAll(".dot[aria-hidden='true']").length])).toEqual([
      ["Antworten nur aus freigegebenen Quellen", 1],
      ["Demo · Beispieldaten", 1],
    ]);
    expect(element(container, ".composer").textContent).not.toContain("freigegebenen Quellen");
    expect(element(container, ".cm").previousElementSibling).toBeNull();
    // The subheading is visually hidden because the cards carry their own labels. Screen readers still announce it.
    expect(hero.querySelector(".eyebrow")).toBeNull();
    const heading = element(hero, ".sug h2");
    expect([heading.textContent, heading.className]).toEqual(["Beispielfragen", "sr-only"]);
    expect(Array.from(hero.querySelectorAll(".chip .cat")).map((label) => label.textContent)).toEqual(["Profil", "Projekte", "Kontakt"]);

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

  test("die Demo-Pille entfällt mit echten Daten, die Pille zu den freigegebenen Quellen bleibt", async () => {
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { HeroPills } = await import("../src/components/HeroPills");
    const withDemo = renderToStaticMarkup(<HeroPills demo />);
    const withoutDemo = renderToStaticMarkup(<HeroPills demo={false} />);

    expect(withDemo).toContain("Demo · Beispieldaten");
    expect(withoutDemo).not.toContain("Demo");
    // Without the demo pill only its element is missing; the wrapper and the first pill stay unchanged.
    expect(withDemo.startsWith(withoutDemo.slice(0, withoutDemo.lastIndexOf("</div>")))).toBe(true);
    expect(withoutDemo.match(/class="pill"/g)).toHaveLength(1);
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

    await askChip(container, "Wer steckt hinter dieser Seite?");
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

    await askChip(container, "Welche Projekte kann ich mir ansehen?");
    expect(element(container, ".u").textContent).toBe("Welche Projekte kann ich mir ansehen?");
    expect(lastReply(container).className).toContain("loading");
    expect(lastReply(container).textContent).toContain("Lädt");
    expect(element<HTMLButtonElement>(container, ".send").disabled).toBe(true);
    expect(container.querySelector(".sug")).toBeNull();

    await wait(60);
    const reply = lastReply(container);
    expect(reply.className).toContain("answer");
    expect(element(reply, ".tag").textContent).toBe("Demo-Antwort");
    expect(Array.from(reply.querySelectorAll(".sc b")).map((title) => title.textContent)).toEqual([
      "Its me!",
      "Beispielprojekt Web",
      "Beispielprojekt Automatisierung",
    ]);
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
    const empty = lastReply(container);
    expect(empty.className).toContain("no-source");
    expect(empty.textContent).toContain("Keine passende Quelle");
    expect(empty.textContent).toContain("„Wie wird das Wetter morgen?“");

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
    await askChip(container, "Wer steckt hinter dieser Seite?");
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
    await askChip(container, "Wer steckt hinter dieser Seite?");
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

    await askChip(container, "Wie kann ich Kontakt aufnehmen?");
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

  test("„keine-quelle“ beantwortet auch Beispielfragen ohne Quelle", async () => {
    const container = await renderApp("keine-quelle");
    expect(element(container, ".foot .mode").textContent).toBe("Demo-Zustand: Keine passende Quelle");

    await askChip(container, "Wer steckt hinter dieser Seite?");
    await wait();
    expect(lastReply(container).className).toContain("no-source");
    expect(lastReply(container).querySelector(".sc")).toBeNull();
  });

  test("„fehler“ zeigt einen Fehler, nach dem erneuten Versuch folgt die Antwort und der Fokus liegt im Eingabefeld", async () => {
    const container = await renderApp("fehler");
    expect(element(container, ".foot .mode").textContent).toBe("Demo-Zustand: Fehler");

    await askChip(container, "Wie kann ich Kontakt aufnehmen?");
    await wait();
    const reply = lastReply(container);
    expect(reply.className).toContain("error");
    expect(reply.textContent).toContain("Die Demo-Antwort konnte nicht geladen werden.");

    await click(buttonByText(reply, "Erneut versuchen"));
    expect(lastReply(container).className).toContain("loading");
    expect(document.activeElement === element(container, ".cm input")).toBe(true);
    await wait();
    expect(lastReply(container).className).toContain("answer");
  });
});

describe("Navigation", () => {
  test("Profil, Projekte, Erfahrungen und Kontakt wechseln innerhalb derselben Seite, aus jedem Bereich lässt sich im Chat fragen", async () => {
    const container = await renderApp("normal", 30);
    const nav = element(container, "nav");

    for (const [label, view, cards] of [
      ["Profil", "profil", ["Werdegang", "Schwerpunkte", "Aktuell"]],
      ["Projekte", "projekte", ["Its me!", "Beispielprojekt Web", "Beispielprojekt Automatisierung"]],
      ["Erfahrungen", "erfahrungen", ["Stationen folgen"]],
      ["Kontakt", "kontakt", ["Kontaktwege", "Kein Versand", "Datenschutz"]],
    ] as const) {
      await click(buttonByText(nav, label));
      expect(buttonByText(nav, label).getAttribute("aria-current")).toBe("page");
      expect(buttonByText(nav, "Chat").getAttribute("aria-current")).toBeNull();
      const shown = visibleView(container);
      expect(shown.getAttribute("data-view")).toBe(view);
      expect(element(shown, ".sec h1").textContent).toBe(label);
      expect(Array.from(shown.querySelectorAll(".sc b")).map((title) => title.textContent)).toEqual([...cards]);
    }

    await click(element(visibleView(container), ".ask"));
    expect(buttonByText(nav, "Chat").getAttribute("aria-current")).toBe("page");
    expect(element(container, ".u").textContent).toBe("Wie kann ich Kontakt aufnehmen?");

    await click(buttonByText(nav, "Profil"));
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

  test("ein Bereich beginnt oben, der Chat springt zur letzten Frage zurück", async () => {
    const container = await renderApp();
    const scroller = element(container, ".scroll");
    await askChip(container, "Wer steckt hinter dieser Seite?");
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

describe("Datenschutz im Prototyp", () => {
  test("ein vollständiger Durchlauf sendet keine Anfragen und speichert nichts im Browser", async () => {
    const fetchSpy = spyOn(globalThis, "fetch");
    const xhrSpy = spyOn(XMLHttpRequest.prototype, "open");
    const container = await renderApp();

    await askChip(container, "Wer steckt hinter dieser Seite?");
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
    fetchSpy.mockRestore();
    xhrSpy.mockRestore();
  });

  test("eine noch laufende Demo-Anfrage wird beim Verlassen der Seite verworfen", async () => {
    const container = await renderApp("normal", 50);
    await askChip(container, "Wie kann ich Kontakt aufnehmen?");
    const mounted = root;
    root = null;
    await act(async () => mounted?.unmount());
    await wait(80);
    expect(container.innerHTML).toBe("");
  });
});
