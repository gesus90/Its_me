import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import { act } from "react";
import { STORAGE_KEY } from "../src/language";
import { linkFontFiles, renderStaticPage } from "../src/staticPage";
import { UI_TEXTS } from "../src/texts";
import { START_URL, buttonByText, click, element, registerDom, typeInto, unregisterDom, visibleView, wait } from "./dom";

async function template() {
  return Bun.file(new URL("../index.html", import.meta.url)).text();
}

/** Text of an HTML fragment without tags, as a browser shows it without JavaScript and without a stylesheet. */
function plainText(html: string) {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");
}

beforeEach(() => registerDom());
afterEach(async () => {
  Reflect.deleteProperty(navigator, "languages");
  await unregisterDom();
});

/** Sets the preferred browser locales, as the browser reports them in `navigator.languages`. */
function preferLocales(...locales: string[]) {
  Object.defineProperty(navigator, "languages", { configurable: true, get: () => locales });
}

/** Loads a built page into the document and runs its inline script for the language, as the browser does while parsing. */
function loadBuiltPage(html: string) {
  const page = new DOMParser().parseFromString(html, "text/html");
  document.documentElement.lang = page.documentElement.lang;
  document.title = page.title;
  document.body.innerHTML = page.body.innerHTML;
  new Function(page.querySelector("body script:not([src])")?.textContent ?? "")();
}

test("der Einstieg rendert die Chat-Startseite ohne vorgerendertes HTML in der Sprache der Locale", async () => {
  const html = await Bun.file(new URL("../index.html", import.meta.url)).text();
  const page = new DOMParser().parseFromString(html, "text/html");
  document.body.innerHTML = page.body.innerHTML;
  preferLocales("de-AT", "en-US");

  const { mountStartPage } = await act(async () => import("../src/main"));

  const app = document.querySelector("#root > .app");
  expect(app?.querySelector("nav")?.getAttribute("aria-label")).toBe("Hauptnavigation");
  expect(app?.querySelector("h1")?.textContent).toContain("was du wissen möchtest");
  expect(document.documentElement.lang).toBe("de");
  expect(document.title).toBe(UI_TEXTS.de.document.title);

  document.querySelector("#root")?.remove();
  expect(mountStartPage).toThrow("Der Startpunkt der Startseite fehlt.");
});

test("das HTML-Dokument ist ohne Skript englisch, nicht indexierbar und lädt nichts von fremden Servern", async () => {
  const html = await template();

  expect(html).toContain('<html lang="en">');
  expect(html).toContain('<meta name="robots" content="noindex, nofollow">');
  expect(html).not.toContain('rel="canonical"');
  expect(html).toContain('<meta name="color-scheme" content="dark">');
  expect(html).not.toMatch(/https?:\/\//);
});

test("das HTML-Dokument hat einen aussagekräftigen Titel und eine Beschreibung in beiden Sprachen", async () => {
  const page = new DOMParser().parseFromString(await template(), "text/html");

  // index.html carries the texts of the default language, so the dev server shows the same as the build before React.
  expect(page.title).toBe(UI_TEXTS.en.document.title);
  expect(page.querySelector('meta[name="description"]')?.getAttribute("content")).toBe(UI_TEXTS.en.document.description);
  expect(UI_TEXTS.en.document.title).toBe("Its me! – Chat, profile, projects and experience (test preview)");
  expect(UI_TEXTS.de.document.title).toBe("Its me! – Chat, Profil, Projekte und Erfahrungen (Testvorschau)");
  expect(UI_TEXTS.de.document.description).toStartWith("Persönliche Website mit einem Chat als Startseite.");
  expect(UI_TEXTS.en.document.description).toStartWith("Personal website with a chat as its start page.");
  for (const { description } of [UI_TEXTS.de.document, UI_TEXTS.en.document]) {
    expect(description.length).toBeGreaterThan(50);
    expect(description.length).toBeLessThanOrEqual(160);
  }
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
  // The preload hints come before the stylesheet so that the browser requests the fonts as early as possible.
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

test("die vorgerenderte Startseite enthält Profil, Projekte, Erfahrungen und Kontakt in beiden Sprachen als lesbaren Text", async () => {
  const html = renderStaticPage(await template());
  const root = html.slice(html.indexOf('<div id="root">'), html.indexOf('<template data-language="de">'));
  const german = html.slice(html.indexOf('<template data-language="de">'), html.indexOf("</template>"));
  const views = /class="view( off)?" data-view="[a-z]+"/g;
  const expectedViews = [
    'class="view" data-view="chat"',
    'class="view off" data-view="profil"',
    'class="view off" data-view="projekte"',
    'class="view off" data-view="erfahrungen"',
    'class="view off" data-view="kontakt"',
  ];

  // Without a script the browser shows the root element in English; the German markup waits inert in its template.
  expect(html).toContain('<meta name="robots" content="noindex, nofollow">');
  expect(html).toContain('<html lang="en">');
  expect(html).toContain(`<title>${UI_TEXTS.en.document.title}</title>`);
  expect(root).toStartWith('<div id="root"><div class="app">');
  expect(Array.from(root.match(views) ?? [])).toEqual(expectedViews);
  expect(german).toStartWith('<template data-language="de"><div class="app">');
  expect(Array.from(german.match(views) ?? [])).toEqual(expectedViews);
  expect(html.match(/<template /g)).toHaveLength(1);
  expect(html.indexOf("<script>(function(){")).toBeGreaterThan(html.indexOf("</template>"));

  // The gradient word sits in its own element; without a stylesheet the title still reads as one sentence.
  const title = (markup: string) => /<h1 id="hero-title">([\s\S]*?)<\/h1>/.exec(markup)?.[1].replace(/<[^>]+>/g, "");
  expect(title(root)).toBe("Ask me anything you want to know.");
  expect(title(german)).toBe("Frag mich, was du wissen möchtest.");
  for (const content of [
    "The chat needs JavaScript.",
    "Alex Beispiel is a fictional sample name. The profile will appear here later.",
    "A selection of projects.",
    "Automation sample project",
    "CV with career path, skills and work samples.",
    "Career path",
    "Stations to follow",
    "Work sample 1 · This website",
    "what I have implemented, how the single-page application is built, which tasks the backend is meant to take on, what Qdrant is intended for and how I check everything",
    "Status: The infrastructure and the reading of the CV data are prepared.",
    "Tasks of the backend: It is meant to accept the questions from the chat",
    "Purpose of Qdrant: Qdrant is a vector database.",
    "Not implemented yet",
    "Build, tests and page need no backend.",
    "Search and model answers are not available yet",
    "Skills: Tests and CI",
    "Demonstrated in the work samples: Architecture, React and TypeScript, Responsive design, Accessibility, Tests and CI, Privacy.",
    "Preferred ways to get in touch appear in this area",
    "Legal notice",
  ]) {
    expect(plainText(root)).toContain(content);
  }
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
    "Impressum",
  ]) {
    expect(plainText(german)).toContain(content);
  }
  // Without a script the form must not be submittable, otherwise the URL would change.
  for (const markup of [root, german]) {
    expect(markup).toMatch(/<input[^>]* disabled=""/);
    expect(markup).not.toMatch(/Demo-Zustand|Demo state/);
    expect(markup).not.toMatch(/href="(?!#impressum"|#datenschutz")/);
    // Both switches are in the markup; the stylesheet shows one of them per width and none without JavaScript.
    expect(markup.match(/<div class="lang lang-(top|foot)" role="group"/g)).toHaveLength(2);
  }
});

test("ohne leeren Startpunkt bricht das Vorrendern ab", () => {
  expect(() => renderStaticPage("<body></body>")).toThrow("Das HTML-Dokument braucht genau einen leeren Startpunkt.");
  expect(() => renderStaticPage('<div id="root"></div><div id="root"></div>')).toThrow("genau einen leeren Startpunkt");
});

test("React übernimmt das vorgerenderte HTML ohne Abweichung und macht die Seite interaktiv", async () => {
  loadBuiltPage(renderStaticPage(await template()));
  const prerendered = element(document, "#root > .app");
  const errors = spyOn(console, "error");
  history.replaceState(null, "", "/?zustand=fehler");

  const { mountStartPage } = await act(async () => import("../src/main"));
  await act(async () => mountStartPage());

  expect(errors).not.toHaveBeenCalled();
  errors.mockRestore();
  expect(element(document, "#root > .app") === prerendered).toBe(true);
  expect(document.documentElement.lang).toBe("en");
  expect(element(document, ".foot .mode").textContent).toBe("Demo state: Error");
  const input = element<HTMLInputElement>(document, ".cm input");
  expect(input.disabled).toBe(false);

  await click(buttonByText(element(document, "nav"), "Experience"));
  expect(visibleView(document).getAttribute("data-view")).toBe("erfahrungen");
  await click(buttonByText(element(document, "nav"), "Chat"));
  await typeInto(input, "What are you working on right now?");
  await click(element(document, ".send"));
  await wait(950);
  expect(element(document, "article.a").className).toContain("error");
  expect(location.href).toBe(`${START_URL}?zustand=fehler`);
});

test("mit deutscher Region übernimmt React das deutsche HTML aus der Vorlage ohne Abweichung", async () => {
  preferLocales("de-CH");
  loadBuiltPage(renderStaticPage(await template()));
  expect(document.documentElement.lang).toBe("de");
  expect(document.title).toBe(UI_TEXTS.de.document.title);
  expect(document.querySelector("template")).toBeNull();
  const prerendered = element(document, "#root > .app");
  const errors = spyOn(console, "error");

  const { mountStartPage } = await act(async () => import("../src/main"));
  await act(async () => mountStartPage());

  expect(errors).not.toHaveBeenCalled();
  errors.mockRestore();
  expect(element(document, "#root > .app") === prerendered).toBe(true);
  expect(element(document, "h1").textContent).toBe("Frag mich, was du wissen möchtest.");
  expect(element<HTMLInputElement>(document, ".cm input").disabled).toBe(false);

  // A switch replaces the texts in place, without a reload, and remembers the choice for the next visit.
  const english = element<HTMLButtonElement>(document, '.lang-top button[lang="en"]');
  english.focus();
  await click(english);
  expect(element(document, "#root > .app") === prerendered).toBe(true);
  expect(element(document, "h1").textContent).toBe("Ask me anything you want to know.");
  expect(document.documentElement.lang).toBe("en");
  expect(document.activeElement === english).toBe(true);
  expect(localStorage.getItem(STORAGE_KEY)).toBe("en");
  localStorage.clear();
});
