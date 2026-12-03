import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import { act } from "react";
import { linkFontFiles, renderStaticPage } from "../src/staticPage";
import { START_URL, buttonByText, click, element, registerDom, typeInto, unregisterDom, visibleView, wait } from "./dom";

async function template() {
  return Bun.file(new URL("../index.html", import.meta.url)).text();
}

/** Text eines HTML-Fragments ohne Tags, so wie ihn ein Browser ohne JavaScript und ohne Stylesheet zeigt. */
function plainText(html: string) {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");
}

beforeEach(() => registerDom());
afterEach(() => unregisterDom());

test("der Einstieg rendert die Chat-Startseite in das HTML-Dokument", async () => {
  const html = await Bun.file(new URL("../index.html", import.meta.url)).text();
  const page = new DOMParser().parseFromString(html, "text/html");
  document.body.innerHTML = page.body.innerHTML;

  const { mountStartPage } = await act(async () => import("../src/main"));

  const app = document.querySelector("#root > .app");
  expect(app?.querySelector("nav")?.getAttribute("aria-label")).toBe("Hauptnavigation");
  expect(app?.querySelector("h1")?.textContent).toContain("was du wissen möchtest");

  document.querySelector("#root")?.remove();
  expect(mountStartPage).toThrow("Der Startpunkt der Startseite fehlt.");
});

test("das HTML-Dokument ist deutsch, nicht indexierbar und lädt nichts von fremden Servern", async () => {
  const html = await template();

  expect(html).toContain('<html lang="de">');
  expect(html).toContain('<meta name="robots" content="noindex, nofollow">');
  expect(html).not.toContain('rel="canonical"');
  expect(html).toContain('<meta name="color-scheme" content="dark">');
  expect(html).not.toMatch(/https?:\/\//);
});

test("das HTML-Dokument hat einen aussagekräftigen Titel und eine Beschreibung", async () => {
  const page = new DOMParser().parseFromString(await template(), "text/html");

  expect(page.title).toBe("Its me! – Chat, Profil, Projekte und Erfahrungen (Testvorschau)");
  const description = page.querySelector('meta[name="description"]')?.getAttribute("content") ?? "";
  expect(description).toStartWith("Persönliche Website mit einem Chat als Startseite.");
  expect(description.length).toBeGreaterThan(50);
  expect(description.length).toBeLessThanOrEqual(160);
});

test("das HTML-Dokument lädt beide Schriften aus dem eigenen Build vor", async () => {
  const page = new DOMParser().parseFromString(await template(), "text/html");
  const preloads = Array.from(page.querySelectorAll('link[rel="preload"]'), (link) => [
    link.getAttribute("href"),
    link.getAttribute("as"),
    link.getAttribute("type"),
    link.hasAttribute("crossorigin"),
  ]);

  expect(preloads).toEqual([
    ["./fonts/Outfit.woff2", "font", "font/woff2", true],
    ["./fonts/GeistMono.woff2", "font", "font/woff2", true],
  ]);
  // Die Vorladeangaben stehen vor dem Stylesheet, damit der Browser die Schriften so früh wie möglich anfordert.
  const head = page.head.innerHTML;
  expect(head.indexOf("GeistMono.woff2")).toBeLessThan(head.indexOf('rel="stylesheet"'));
});

test("im Build verweist das Stylesheet auf die vorgeladenen Schriftdateien statt sie einzubetten", () => {
  const outfit = "d09GMgABAAAAAIo0";
  const mono = "d09GMgABAAAAAD9g";
  const files = new Map([
    [outfit, "Outfit-abc.woff2"],
    [mono, "GeistMono-def.woff2"],
  ]);
  const css = `@font-face{src:url(data:font/woff2;base64,${outfit})format(woff2)}@font-face{src:url("data:font/woff2;base64,${mono}")}.a{background:url(./bild.png)}`;

  expect(linkFontFiles(css, files)).toBe(
    '@font-face{src:url("./Outfit-abc.woff2")format(woff2)}@font-face{src:url("./GeistMono-def.woff2")}.a{background:url(./bild.png)}',
  );
  expect(() => linkFontFiles("@font-face{src:url(data:font/woff2;base64,AAAA)}", files)).toThrow("keine eigene Datei im Build");
});

test("die vorgerenderte Startseite enthält Profil, Projekte, Erfahrungen und Kontakt als lesbaren Text", async () => {
  const html = renderStaticPage(await template());
  const root = html.slice(html.indexOf('<div id="root">'), html.indexOf("</body>"));
  const text = plainText(root);

  expect(html).toContain('<meta name="robots" content="noindex, nofollow">');
  expect(root).toStartWith('<div id="root"><div class="app">');
  expect(root.match(/class="view( off)?" data-view="[a-z]+"/g)).toEqual([
    'class="view" data-view="chat"',
    'class="view off" data-view="profil"',
    'class="view off" data-view="projekte"',
    'class="view off" data-view="erfahrungen"',
    'class="view off" data-view="kontakt"',
  ]);
  // Das Verlaufswort steht in einem eigenen Element; ohne Stylesheet liest sich der Titel trotzdem als ein Satz.
  expect(/<h1 id="hero-title">([\s\S]*?)<\/h1>/.exec(root)?.[1].replace(/<[^>]+>/g, "")).toBe("Frag mich, was du wissen möchtest.");
  for (const content of [
    "Der Chat braucht JavaScript.",
    "Alex Beispiel ist ein fiktiver Beispielname. Hier erscheint später das Profil.",
    "Eine Auswahl von Projekten.",
    "Beispielprojekt Automatisierung",
    "Lebenslauf mit Werdegang, Fähigkeiten und Arbeitsproben.",
    "Werdegang",
    "Stationen folgen",
    "Arbeitsprobe 1 · Diese Website",
    "was ich umgesetzt habe, wie die Single-Page-Anwendung aufgebaut ist, welche Aufgaben das Backend übernehmen soll, wofür Qdrant gedacht ist und wie ich alles prüfe",
    "Stand: Vorbereitet sind die Infrastruktur und das Einlesen der Lebenslaufdaten.",
    "Aufgaben des Backends: Es soll die Fragen aus dem Chat entgegennehmen",
    "Zweck von Qdrant: Qdrant ist eine Vektordatenbank.",
    "Noch nicht umgesetzt",
    "Build, Tests und Seite brauchen kein Backend.",
    "Suche und Modellantworten sind noch nicht verfügbar",
    "Fähigkeiten: Tests und CI",
    "Gezeigt an den Arbeitsproben: Architektur, React und TypeScript, Responsive Gestaltung, Barrierefreiheit, Tests und CI, Datenschutz.",
    "Bevorzugte Kontaktwege erscheinen in diesem Bereich",
  ]) {
    expect(text).toContain(content);
  }
  // Ohne Skript darf das Formular nicht absendbar sein, sonst änderte sich die Adresse.
  expect(root).toMatch(/<input[^>]* disabled=""/);
  expect(root).not.toContain("Demo-Zustand");
  expect(root).not.toMatch(/href="(?!#impressum"|#datenschutz")/);
});

test("ohne leeren Startpunkt bricht das Vorrendern ab", () => {
  expect(() => renderStaticPage("<body></body>")).toThrow("Das HTML-Dokument braucht genau einen leeren Startpunkt.");
  expect(() => renderStaticPage('<div id="root"></div><div id="root"></div>')).toThrow("genau einen leeren Startpunkt");
});

test("React übernimmt das vorgerenderte HTML ohne Abweichung und macht die Seite interaktiv", async () => {
  const page = new DOMParser().parseFromString(renderStaticPage(await template()), "text/html");
  document.body.innerHTML = page.body.innerHTML;
  const prerendered = element(document, "#root > .app");
  const errors = spyOn(console, "error");
  history.replaceState(null, "", "/?zustand=fehler");

  const { mountStartPage } = await act(async () => import("../src/main"));
  await act(async () => mountStartPage());

  expect(errors).not.toHaveBeenCalled();
  errors.mockRestore();
  expect(element(document, "#root > .app") === prerendered).toBe(true);
  expect(element(document, ".foot .mode").textContent).toBe("Demo-Zustand: Fehler");
  const input = element<HTMLInputElement>(document, ".cm input");
  expect(input.disabled).toBe(false);

  await click(buttonByText(element(document, "nav"), "Erfahrungen"));
  expect(visibleView(document).getAttribute("data-view")).toBe("erfahrungen");
  await click(buttonByText(element(document, "nav"), "Chat"));
  await typeInto(input, "Woran arbeitest du gerade?");
  await click(element(document, ".send"));
  await wait(950);
  expect(element(document, "article.a").className).toContain("error");
  expect(location.href).toBe(`${START_URL}?zustand=fehler`);
});
