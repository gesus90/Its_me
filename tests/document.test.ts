import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import { act } from "react";
import { STORAGE_KEY } from "../src/language";
import { documentText, EXAMPLE_START_NAME, readStartName, type StartName } from "../src/startName";
import { linkFontFiles, renderStaticPage } from "../src/staticPage";
import { START_URL, buttonByText, click, element, registerDom, typeInto, unregisterDom, visibleView, wait } from "./dom";

const APPROVED: StartName = { kind: "approved", displayName: "Anna Muster" };
const NEUTRAL: StartName = { kind: "neutral" };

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

/** Text of the first start page title in an HTML fragment, without the tags of the name. */
function heroTitle(markup: string) {
  return /<h1 id="hero-title">([\s\S]*?)<\/h1>/.exec(markup)?.[1].replace(/<[^>]+>/g, "");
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
  // The dev server reads no server configuration; the title shows the marked example name from the template.
  expect(app?.querySelector("h1")?.textContent).toBe("Hallo, ich bin Max Beispiel.");
  expect(app?.querySelectorAll(".hero .pill")).toHaveLength(2);
  expect(document.documentElement.lang).toBe("de");
  expect(document.title).toBe(documentText("de", EXAMPLE_START_NAME).title);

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

  // index.html carries the texts of the default language with the example name, so the dev server, which shows the
  // example name, looks the same before and after React. The build replaces them with the texts for its name.
  expect(page.title).toBe(documentText("en", EXAMPLE_START_NAME).title);
  expect(page.querySelector('meta[name="description"]')?.getAttribute("content")).toBe(documentText("en", EXAMPLE_START_NAME).description);
  expect(documentText("en", EXAMPLE_START_NAME).title).toBe("Its me! – Max Beispiel: chat, profile, projects and experience (test preview)");
  expect(documentText("de", APPROVED).title).toBe("Its me! – Anna Muster: Chat, Profil, Projekte und Erfahrungen (Testvorschau)");
  expect(documentText("de", APPROVED).description).toStartWith("Persönliche Website von Anna Muster: Chat als Startseite,");
  expect(documentText("en", APPROVED).description).toStartWith("Personal website of Anna Muster: a chat as its start page,");
  // Without an approved name, title and description name nobody.
  expect(documentText("en", NEUTRAL).title).toBe("Its me! – Chat, profile, projects and experience (test preview)");
  expect(documentText("de", NEUTRAL).title).toBe("Its me! – Chat, Profil, Projekte und Erfahrungen (Testvorschau)");
  expect(documentText("de", NEUTRAL).description).toStartWith("Persönliche Website mit einem Chat als Startseite.");
  expect(documentText("en", NEUTRAL).description).toStartWith("Personal website with a chat as its start page.");
  for (const name of [EXAMPLE_START_NAME, APPROVED, NEUTRAL]) {
    for (const { description } of [documentText("de", name), documentText("en", name)]) {
      expect(description.length).toBeGreaterThan(50);
      expect(description.length).toBeLessThanOrEqual(160);
    }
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
  const html = renderStaticPage(await template(), EXAMPLE_START_NAME);
  const root = html.slice(html.indexOf('<div id="root"'), html.indexOf('<template data-language="de">'));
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
  expect(html).toContain(`<title>${documentText("en", EXAMPLE_START_NAME).title}</title>`);
  expect(root).toStartWith('<div id="root" data-start-name="example" data-display-name="Max Beispiel"><div class="app">');
  expect(Array.from(root.match(views) ?? [])).toEqual(expectedViews);
  expect(german).toStartWith('<template data-language="de"><div class="app">');
  expect(Array.from(german.match(views) ?? [])).toEqual(expectedViews);
  expect(html.match(/<template /g)).toHaveLength(1);
  expect(html.indexOf("<script>(function(){")).toBeGreaterThan(html.indexOf("</template>"));

  // The name sits in its own elements; without a stylesheet the title still reads as one sentence. The title block
  // contains no sample question cards.
  expect(heroTitle(root)).toBe("Hi, I am Max Beispiel.");
  expect(heroTitle(german)).toBe("Hallo, ich bin Max Beispiel.");
  for (const markup of [root, german]) {
    expect(markup).toContain('<span class="name"><span class="spec">Max Beispiel</span>.</span>');
    expect(markup).toContain('<span class="dot dot-sample" aria-hidden="true"></span>');
    expect(markup).not.toContain('class="chip"');
  }
  for (const content of [
    "The chat needs JavaScript.",
    "Fictional profile: ten years of experience leading software projects",
    "From school to today",
    "B. Sc. Computer Science",
    "Skills: Python · Teamwork",
    "What I have worked on",
    "A selection with pictures, short explanations and links.",
    "Atlas – map tool",
    "Skills: Python · TypeScript",
    "My contribution",
    "Built the map, the legend and the export as an A3 plan.",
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
    "Write to me",
    "The form needs JavaScript.",
    "Legal notice",
  ]) {
    expect(plainText(root)).toContain(content);
  }
  for (const content of [
    "Der Chat braucht JavaScript.",
    "Fiktives Profil: zehn Jahre Erfahrung in der Leitung von Softwareprojekten",
    "Von der Schule bis heute",
    "B. Sc. Informatik",
    "Fähigkeiten: Python · Teamarbeit",
    "Woran ich gearbeitet habe",
    "Eine Auswahl mit Bildern, kurzen Erklärungen und Verweisen.",
    "Atlas – Kartenwerkzeug",
    "Fähigkeiten: Python · TypeScript",
    "Mein Beitrag",
    "Karte, Legende und Export als A3-Plan umgesetzt.",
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
    "Schreib mir",
    "Das Formular braucht JavaScript.",
    "Impressum",
  ]) {
    expect(plainText(german)).toContain(content);
  }
  // Without a script the form must not be submittable, otherwise the URL would change.
  for (const markup of [root, german]) {
    expect(markup).toMatch(/<input[^>]* disabled=""/);
    expect(markup).toMatch(/<form class="contact-form"[^>]*><fieldset disabled="">/);
    expect(markup).not.toMatch(/Demo-Zustand|Demo state/);
    // Besides "Impressum" and "Datenschutz", only https links of the sample projects, which open in a new tab and never
    // change the address of this page.
    expect(markup).not.toMatch(/href="(?!#impressum"|#datenschutz"|https:\/\/)/);
    const external = markup.match(/<a [^>]*href="https:[^>]*>/g) ?? [];
    expect(external.length).toBeGreaterThan(0);
    for (const link of external) expect(link).toMatch(/target="_blank" rel="noopener noreferrer"/);
    // Both switches are in the markup; the stylesheet shows one of them per width and none without JavaScript.
    expect(markup.match(/<div class="lang lang-(top|foot)" role="group"/g)).toHaveLength(2);
  }
});

test("ein freigegebener Name steht im ausgelieferten HTML im Verlauf, ohne Pille „Beispieldaten“ und ohne Beispielnamen", async () => {
  const html = renderStaticPage(await template(), APPROVED);
  expect(html).toContain('<div id="root" data-start-name="approved" data-display-name="Anna Muster"><div class="app">');
  expect(html).toContain("<title>Its me! – Anna Muster: chat, profile, projects and experience (test preview)</title>");
  expect(html).toContain('<meta name="description" content="Personal website of Anna Muster: a chat as its start page,');
  expect(heroTitle(html)).toBe("Hi, I am Anna Muster.");
  expect(heroTitle(html.slice(html.indexOf('<template data-language="de">')))).toBe("Hallo, ich bin Anna Muster.");
  expect(html.match(/<span class="name"><span class="spec">Anna Muster<\/span>\.<\/span>/g)).toHaveLength(2);
  // Title and description of German for the inline script name the person as well.
  expect(html).toContain("Its me! – Anna Muster: Chat, Profil, Projekte und Erfahrungen (Testvorschau)");
  expect(html).not.toContain("dot dot-sample");
  expect(html).not.toContain("Max Beispiel");
});

test("ohne freigegebenen Namen steht der neutrale Titel ohne Verlauf im HTML, nie der Beispielname", async () => {
  const html = renderStaticPage(await template(), NEUTRAL);
  expect(html).toContain('<div id="root" data-start-name="neutral"><div class="app">');
  expect(html).toContain('<h1 id="hero-title">Ask me anything.</h1>');
  expect(html).toContain('<h1 id="hero-title">Frag mich, was du wissen möchtest.</h1>');
  expect(html).toContain("<title>Its me! – Chat, profile, projects and experience (test preview)</title>");
  expect(html).not.toContain('class="spec"');
  expect(html).not.toContain("dot dot-sample");
  expect(html).not.toContain("Max Beispiel");
});

test("Sonderzeichen im Namen werden maskiert und nicht als Ersetzungsmuster gelesen", async () => {
  const name = 'Kim "K." <b>Muster</b> & $& $1';
  const html = renderStaticPage(await template(), { kind: "approved", displayName: name });
  const escaped = "Kim &quot;K.&quot; &lt;b&gt;Muster&lt;/b&gt; &amp; $&amp; $1";
  expect(html).toContain(`data-display-name="${escaped}"`);
  expect(html).toContain(`<title>Its me! – ${escaped}: chat, profile, projects and experience (test preview)</title>`);
  expect(html).toContain(`<meta name="description" content="Personal website of ${escaped}: a chat as its start page,`);
  expect(html).not.toContain("<b>Muster</b>");
  // The inline script carries the name as JSON in which "<" cannot end the script element.
  const script = html.slice(html.lastIndexOf("<script>"));
  expect(script).toContain("\\u003cb>Muster\\u003c/b>");
  loadBuiltPage(html);
  expect(readStartName(element(document, "#root"))).toEqual({ kind: "approved", displayName: name });
  expect(document.title).toBe(`Its me! – ${name}: chat, profile, projects and experience (test preview)`);
});

test("der Name wird aus dem Startpunkt gelesen, unklare Angaben ergeben den neutralen Titel", () => {
  const root = document.createElement("div");
  expect(readStartName(root)).toEqual(NEUTRAL);
  for (const [kind, name, expected] of [
    ["approved", "Anna Muster", APPROVED],
    ["example", "Max Beispiel", EXAMPLE_START_NAME],
    ["approved", "   ", NEUTRAL],
    ["example", null, NEUTRAL],
    ["neutral", "Anna Muster", NEUTRAL],
    ["unbekannt", "Anna Muster", NEUTRAL],
  ] as const) {
    root.setAttribute("data-start-name", kind);
    if (name === null) root.removeAttribute("data-display-name");
    else root.setAttribute("data-display-name", name);
    expect(readStartName(root)).toEqual(expected);
  }
});

test("ein Bild aus assets steht vorgerendert zwischen Untertitel und Eingabefeld, ohne Bild fehlt jede Spur davon", async () => {
  const portrait = "./portrait-0123abcd.png";
  const page = renderStaticPage(await template(), APPROVED, portrait);
  expect(page).toContain(`<div id="root" data-start-name="approved" data-display-name="Anna Muster" data-portrait="${portrait}">`);
  // The image block is part of the markup in both languages, with the alternative text of each language.
  const root = page.slice(page.indexOf('<div id="root"'), page.indexOf("<template"));
  const german = page.slice(page.indexOf('<template data-language="de">'), page.indexOf("</template>"));
  expect(root).toContain(`<p class="lead">Ask me about my experience, my projects and my skills.</p><div class="portrait"><img src="${portrait}" alt="Portrait of Anna Muster with open hands"/></div><p class="nojs note">`);
  expect(german).toContain(`<div class="portrait"><img src="${portrait}" alt="Porträt von Anna Muster mit offenen Händen"/></div><p class="nojs note">`);
  // With the example name the image stays decorative.
  expect(renderStaticPage(await template(), EXAMPLE_START_NAME, portrait)).toContain(`<img src="${portrait}" alt=""/>`);

  // Without an image the HTML is the same as before there was a portrait: no attribute, no block, no placeholder.
  for (const name of [EXAMPLE_START_NAME, APPROVED, NEUTRAL]) {
    const plain = renderStaticPage(await template(), name);
    expect(plain).toBe(renderStaticPage(await template(), name, null));
    // The sample projects have pictures of their own; none of them is a portrait.
    for (const trace of ["data-portrait", 'class="portrait"', 'src="./portrait-']) expect(plain).not.toContain(trace);
  }
});

/** Fictional public profile of a file of your own, with a character that the HTML attribute has to escape. */
const OWN_PROFILE = {
  role: "Projektleitung \"Software\" & Betrieb",
  facts: { role: "Projektleitung \"Software\" & Betrieb" },
  strengths: [{ title: "Teams führen", evidence: { title: "Musterwerk AG", chat: true } }],
  samples: [{ title: "Umzug <Rechenzentrum>", summary: "Ohne Ausfall", role: "Leitung", chat: true }],
  stations: [{ id: "station-1", kind: "job" as const, title: "Leitung <Betrieb>", place: "Musterwerk", from: "2018-04", text: "Fiktiv.", skills: [], image: "./journey-0123abcd.png", chat: false }],
};

test("das öffentliche Profil steht vorgerendert in beiden Sprachen und als JSON am Wurzelelement, für das Beispielprofil gar nicht", async () => {
  const page = renderStaticPage(await template(), APPROVED, null, {
    ...OWN_PROFILE,
    name: "GEHEIM-NAME",
    samples: [...OWN_PROFILE.samples, { title: "ohne Kurztext" }],
    stations: [...OWN_PROFILE.stations, { ...OWN_PROFILE.stations[0], id: "station-2", image: "https://example.org/GEHEIM.png" }],
  });
  const attribute = /<div id="root"[^>]* data-profile="([^"]*)">/.exec(page)?.[1] ?? "";
  // The build passes the profile through the same reader as the browser: unknown keys and incomplete entries are gone.
  const data: unknown = JSON.parse(attribute.replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&"));
  // An image address from another server is dropped; the station stays as text.
  const { image: dropped, ...withoutImage } = OWN_PROFILE.stations[0];
  expect(data).toEqual({ ...OWN_PROFILE, stations: [...OWN_PROFILE.stations, { ...withoutImage, id: "station-2" }] });
  expect(dropped).toBe("./journey-0123abcd.png");
  expect(page).not.toContain("GEHEIM");
  const root = page.slice(page.indexOf('<div id="root"'), page.indexOf("<template"));
  const german = page.slice(page.indexOf('<template data-language="de">'), page.indexOf("</template>"));
  expect(plainText(root)).toContain("Target role Projektleitung \"Software\" & Betrieb");
  expect(plainText(german)).toContain("Zielrolle Projektleitung \"Software\" & Betrieb");
  expect(german).toContain("<b>Umzug &lt;Rechenzentrum&gt;</b>");
  expect(plainText(german)).toContain("Meine Rolle Leitung");
  expect(plainText(root)).toContain("How was this project built?");
  // The approved AI image of the station is part of the markup in both languages, labelled as such.
  expect(root).toContain('<img class="on" src="./journey-0123abcd.png" alt="Portrait of Anna Muster at the station Leitung &lt;Betrieb&gt;" draggable="false"/>');
  expect(german).toContain('<img class="on" src="./journey-0123abcd.png" alt="Porträt von Anna Muster in der Station Leitung &lt;Betrieb&gt;" draggable="false"/>');
  expect(plainText(root)).toContain("AI image");
  expect(plainText(german)).toContain("KI-Bild");

  for (const name of [EXAMPLE_START_NAME, APPROVED, NEUTRAL]) expect(renderStaticPage(await template(), name)).not.toContain("data-profile");
});

test("React übernimmt das öffentliche Profil aus dem HTML ohne Abweichung", async () => {
  preferLocales("de-DE");
  loadBuiltPage(renderStaticPage(await template(), NEUTRAL, null, OWN_PROFILE));
  const prerendered = element(document, "#root > .app");
  const errors = spyOn(console, "error");
  const { mountStartPage } = await act(async () => import("../src/main"));
  await act(async () => mountStartPage());
  expect(errors).not.toHaveBeenCalled();
  errors.mockRestore();
  expect(element(document, "#root > .app") === prerendered).toBe(true);
  await click(buttonByText(element(document, "nav"), "Profil"));
  const profile = visibleView(document);
  expect(element(profile, "h1").textContent).toBe("Profil");
  expect(element(profile, ".profile-role").textContent).toBe('Projektleitung "Software" & Betrieb');
  // The station keeps its approved image with "KI-Bild" after the takeover.
  expect(element(profile, ".journey-frame img.on").getAttribute("src")).toBe("./journey-0123abcd.png");
  expect(element(profile, ".ai-tag").textContent).toBe("KI-Bild");
  await click(element(profile, ".work-ask"));
  expect(element<HTMLInputElement>(document, ".cm input").value).toBe("Wie wurde das Projekt „Umzug <Rechenzentrum>“ umgesetzt?");
  expect(document.querySelector(".u")).toBeNull();
});

test("ohne leeren Startpunkt bricht das Vorrendern ab", () => {
  expect(() => renderStaticPage("<body></body>", EXAMPLE_START_NAME)).toThrow("Das HTML-Dokument braucht genau einen leeren Startpunkt.");
  expect(() => renderStaticPage('<div id="root"></div><div id="root"></div>', EXAMPLE_START_NAME)).toThrow("genau einen leeren Startpunkt");
});

test("React übernimmt das vorgerenderte HTML ohne Abweichung und macht die Seite interaktiv", async () => {
  loadBuiltPage(renderStaticPage(await template(), EXAMPLE_START_NAME));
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
  expect(element<HTMLInputElement>(document, ".cm input").disabled).toBe(false);

  // The other views have no input field; the chat shows a new, usable one again.
  await click(buttonByText(element(document, "nav"), "Experience"));
  expect(visibleView(document).getAttribute("data-view")).toBe("erfahrungen");
  expect(document.querySelector(".cm")).toBeNull();
  await click(buttonByText(element(document, "nav"), "Chat"));
  const input = element<HTMLInputElement>(document, ".cm input");
  expect(input.disabled).toBe(false);
  await typeInto(input, "What are you working on right now?");
  await click(element(document, ".send"));
  await wait(950);
  expect(element(document, "article.a").className).toContain("error");
  expect(location.href).toBe(`${START_URL}?zustand=fehler`);
});

test("mit deutscher Region übernimmt React das deutsche HTML aus der Vorlage ohne Abweichung", async () => {
  preferLocales("de-CH");
  loadBuiltPage(renderStaticPage(await template(), EXAMPLE_START_NAME));
  expect(document.documentElement.lang).toBe("de");
  expect(document.title).toBe(documentText("de", EXAMPLE_START_NAME).title);
  expect(document.querySelector("template")).toBeNull();
  const prerendered = element(document, "#root > .app");
  const errors = spyOn(console, "error");

  const { mountStartPage } = await act(async () => import("../src/main"));
  await act(async () => mountStartPage());

  expect(errors).not.toHaveBeenCalled();
  errors.mockRestore();
  expect(element(document, "#root > .app") === prerendered).toBe(true);
  expect(element(document, "h1").textContent).toBe("Hallo, ich bin Max Beispiel.");
  expect(element<HTMLInputElement>(document, ".cm input").disabled).toBe(false);

  // A switch replaces the texts in place, without a reload, and remembers the choice for the next visit.
  const english = element<HTMLButtonElement>(document, '.lang-top button[lang="en"]');
  english.focus();
  await click(english);
  expect(element(document, "#root > .app") === prerendered).toBe(true);
  expect(element(document, "h1").textContent).toBe("Hi, I am Max Beispiel.");
  expect(document.documentElement.lang).toBe("en");
  expect(document.activeElement === english).toBe(true);
  expect(localStorage.getItem(STORAGE_KEY)).toBe("en");
  localStorage.clear();
});

test("React übernimmt das Bild aus dem HTML ohne Abweichung, auf Deutsch wie auf Englisch", async () => {
  const { mountStartPage } = await act(async () => import("../src/main"));
  for (const [locale, alt] of [
    ["de-DE", "Porträt von Anna Muster mit offenen Händen"],
    ["en-US", "Portrait of Anna Muster with open hands"],
  ] as const) {
    preferLocales(locale);
    loadBuiltPage(renderStaticPage(await template(), APPROVED, "./portrait-0123abcd.webp"));
    const image = element<HTMLImageElement>(document, "#root .hero .portrait img");
    const errors = spyOn(console, "error");
    await act(async () => mountStartPage());
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
    // React keeps the delivered image element instead of creating a new one, so nothing loads or moves twice.
    expect(element(document, "#root .hero .portrait img") === image).toBe(true);
    expect(image.getAttribute("src")).toBe("./portrait-0123abcd.webp");
    expect(image.alt).toBe(alt);
  }
});

test("React übernimmt einen freigegebenen Namen und den neutralen Titel aus dem HTML ohne Abweichung", async () => {
  preferLocales("de-DE");
  const { mountStartPage } = await act(async () => import("../src/main"));
  for (const [name, heading, title] of [
    [APPROVED, "Hallo, ich bin Anna Muster.", "Its me! – Anna Muster: Chat, Profil, Projekte und Erfahrungen (Testvorschau)"],
    [NEUTRAL, "Frag mich, was du wissen möchtest.", "Its me! – Chat, Profil, Projekte und Erfahrungen (Testvorschau)"],
  ] as const) {
    loadBuiltPage(renderStaticPage(await template(), name));
    const prerendered = element(document, "#root > .app");
    const errors = spyOn(console, "error");
    await act(async () => mountStartPage());
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
    expect(element(document, "#root > .app") === prerendered).toBe(true);
    expect(element(document, "h1").textContent).toBe(heading);
    expect(document.title).toBe(title);
    expect(document.body.textContent).not.toContain("Max Beispiel");
  }
});
