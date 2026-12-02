import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { act } from "react";
import type { Root } from "react-dom/client";
import type { DemoMode } from "../src/chat";
import { buttonByText, click, element, registerDom, typeInto, unregisterDom, wait } from "./dom";

let root: Root | null = null;

beforeEach(() => registerDom());

afterEach(async () => {
  const mounted = root;
  root = null;
  if (mounted !== null) await act(async () => mounted.unmount());
  await unregisterDom();
});

async function renderApp(demoMode: DemoMode = "normal", replyDelayMs = 0) {
  // react-dom erst nach dem Registrieren von Happy DOM laden, damit es eine Browserumgebung erkennt.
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
    expect(navButtons.map((button) => button.textContent)).toEqual(["Chat", "Profil", "Projekte", "Kontakt"]);
    expect(navButtons.filter((button) => button.getAttribute("aria-current") === "page").map((button) => button.textContent)).toEqual(["Chat"]);

    expect(element(container, "h1").textContent).toBe("Frag mich, was du wissen möchtest.");
    expect(element(container, ".hero .eyebrow").textContent).toContain("Demo");
    expect(Array.from(container.querySelectorAll(".chip .q")).map((chip) => chip.textContent)).toEqual([
      "Wer steckt hinter dieser Seite?",
      "Welche Projekte kann ich mir ansehen?",
      "Wie kann ich Kontakt aufnehmen?",
    ]);

    expect(element(container, ".hint").textContent).toBe("Antworten nur aus freigegebenen Quellen");
    const foot = element(container, ".foot");
    expect(foot.textContent).toContain("Kein Tracking. Der Chatverlauf wird nicht gespeichert.");
    expect(Array.from(foot.querySelectorAll("a")).map((link) => link.textContent)).toEqual(["Impressum", "Datenschutz"]);
    expect(foot.querySelector(".mode")).toBeNull();
    expect(element<HTMLButtonElement>(container, ".send").disabled).toBe(true);
    expect(container.querySelector(".pn")).toBeNull();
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
      "HomePage",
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
    expect(element(lastReply(container), ".sc b").textContent).toBe("Kontaktseite (Beispiel)");
  });
});

describe("Quellen", () => {
  test("Zitate und Karten öffnen das Quellenpanel, das sich blättern und schließen lässt", async () => {
    const container = await renderApp();
    await askChip(container, "Wer steckt hinter dieser Seite?");
    await wait();
    const reply = lastReply(container);

    const firstCite = element<HTMLButtonElement>(reply, ".cite");
    expect(firstCite.getAttribute("aria-label")).toBe("Quelle 1: HomePage");
    firstCite.focus();
    await click(firstCite);

    const panel = element(container, "aside.pn");
    expect(element(container, ".app").className).toBe("app open");
    expect(container.querySelector(".scrim")).not.toBeNull();
    expect(element(panel, ".ph p").textContent).toBe("Quelle 1 von 3");
    expect(element(panel, "h2").textContent).toBe("HomePage");
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Quellenpanel schließen");
    expect(firstCite.className).toBe("cite on");
    expect(reply.querySelector(".sc.on b")?.textContent).toBe("HomePage");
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
  test("Profil, Projekte und Kontakt zeigen Demo-Bereiche, aus denen sich im Chat fragen lässt", async () => {
    const container = await renderApp("normal", 30);
    const nav = element(container, "nav");

    for (const [label, cards] of [
      ["Profil", ["Werdegang", "Schwerpunkte", "Aktuell"]],
      ["Projekte", ["HomePage", "Beispielprojekt Web", "Beispielprojekt Automatisierung"]],
      ["Kontakt", ["Kontaktseite", "Kein Versand", "Datenschutz"]],
    ] as const) {
      await click(buttonByText(nav, label));
      expect(buttonByText(nav, label).getAttribute("aria-current")).toBe("page");
      expect(buttonByText(nav, "Chat").getAttribute("aria-current")).toBeNull();
      expect(element(container, ".sec h1").textContent).toBe(label);
      expect(Array.from(container.querySelectorAll(".sec .sc b")).map((title) => title.textContent)).toEqual([...cards]);
    }

    await click(element(container, ".sec .ask"));
    expect(buttonByText(nav, "Chat").getAttribute("aria-current")).toBe("page");
    expect(element(container, ".u").textContent).toBe("Wie kann ich Kontakt aufnehmen?");

    await click(buttonByText(nav, "Profil"));
    expect(element<HTMLButtonElement>(container, ".sec .ask").disabled).toBe(true);
    await wait(60);
    expect(element<HTMLButtonElement>(container, ".sec .ask").disabled).toBe(false);

    await click(buttonByText(nav, "Chat"));
    await click(element(lastReply(container), ".sc"));
    expect(container.querySelector(".pn")).not.toBeNull();
    await click(buttonByText(nav, "Projekte"));
    expect(container.querySelector(".pn")).toBeNull();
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
