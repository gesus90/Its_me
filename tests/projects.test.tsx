import { afterEach, beforeEach, describe, expect, mock, spyOn, test } from "bun:test";
import { readFileSync } from "node:fs";
import { act, type ReactNode } from "react";
import type { Root } from "react-dom/client";
import { ProjectPanel } from "../src/components/ProjectPanel";
import { ProjectsView } from "../src/components/ProjectsView";
import type { Language } from "../src/language";
import {
  coverOf,
  embedHost,
  filterSeparates,
  findProject,
  formatDuration,
  highlightCode,
  isCover,
  MEDIA_KINDS,
  mediaKinds,
  projectLabel,
  projectLinks,
  projectMedia,
  projectsFor,
  projectSkills,
  projectsWithSkill,
  sampleProjects,
  stillOf,
  type Project,
  type ProjectMedium,
  type ProjectsContent,
} from "../src/projects";
import { captionsAddress, dashboardPoster, mapAnimation, mapAnimationStill, mapImage, SAMPLE_VIDEO } from "../src/sampleMedia";
import { EXAMPLE_START_NAME, type StartName } from "../src/startName";
import { LanguageContext, UI_TEXTS } from "../src/texts";
import { buttonByText, click, element, registerDom, unregisterDom, visibleView, wait } from "./dom";

let root: Root | null = null;

beforeEach(() => registerDom());

afterEach(async () => {
  const mounted = root;
  root = null;
  if (mounted !== null) await act(async () => mounted.unmount());
  await unregisterDom();
});

/** Renders a component in a language and returns its container and a function that renders new content into it. */
async function render(node: ReactNode, language: Language = "de") {
  // Load react-dom only after registering Happy DOM so that it detects a browser environment.
  const { createRoot } = await import("react-dom/client");
  const container = document.createElement("div");
  document.body.append(container);
  const mounted = createRoot(container);
  root = mounted;
  const show = (content: ReactNode, shown: Language = language) => act(async () => mounted.render(<LanguageContext.Provider value={shown}>{content}</LanguageContext.Provider>));
  await show(node);
  return { container, rerender: show };
}

const APPROVED: StartName = { kind: "approved", displayName: "Anna Muster" };

async function renderApp(options: { startName?: StartName; projects?: Project[] | null; language?: Language } = {}) {
  const { App } = await import("../src/App");
  const { container } = await render(<App demoMode="normal" language={options.language ?? "de"} startName={options.startName ?? EXAMPLE_START_NAME} projects={options.projects ?? null} replyDelayMs={0} />);
  return container;
}

async function press(target: EventTarget, key: string) {
  await act(async () => {
    target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  });
}

async function fire(target: EventTarget, type: string) {
  await act(async () => {
    target.dispatchEvent(new Event(type));
  });
}

function rows(container: ParentNode) {
  return Array.from(container.querySelectorAll<HTMLElement>(".project"));
}

function rowOf(container: ParentNode, title: string): HTMLElement {
  const found = rows(container).find((row) => element(row, "h2").textContent === title);
  if (found === undefined) throw new Error(`Projekt nicht gefunden: ${title}`);
  return found;
}

function panel(container: ParentNode = document): HTMLElement {
  return element(container, "aside.project-panel");
}

function texts(scope: ParentNode, selector: string) {
  return Array.from(scope.querySelectorAll(selector), (node) => node.textContent);
}

/** A fictional project of a file of your own with the fields and media a test needs. */
function project(overrides: Partial<Project> = {}): Project {
  return { id: "probe", title: "Probe", summary: "Fiktiv: ein Projekt.", skills: [], links: [], media: [], chat: true, ...overrides };
}

const IMAGE: ProjectMedium = { id: "bild", kind: "image", src: "./project-bild.webp", alt: "Fiktives Bild", caption: "Bildunterschrift." };
const SECOND: ProjectMedium = { id: "zweites", kind: "image", src: "./project-zweites.webp", alt: "Zweites Bild" };
const CODE: ProjectMedium = { id: "code", kind: "code", language: "Python", code: "# Kommentar\ndef plan(x):\n    return x" };
const EMBED: ProjectMedium = { id: "seite", kind: "embed", url: "https://example.org/demo", title: "Fiktive Seite" };
const VIDEO: ProjectMedium = { id: "film", kind: "video", src: "./project-film.webm", type: "video/webm", poster: "./project-film.webp", alt: "Fiktives Video", duration: 83 };

describe("Regeln der Projekte", () => {
  test("die Beispielprojekte haben in beiden Sprachen dieselben Projekte und Medien in derselben Reihenfolge", () => {
    const shape = (language: Language) => sampleProjects(language).map((entry) => ({ id: entry.id, media: entry.media.map((medium) => [medium.id, medium.kind]), skills: entry.skills.length, links: entry.links.map((link) => link.url), year: entry.year, role: entry.role !== undefined, chat: entry.chat }));
    expect(shape("en")).toEqual(shape("de"));
    expect(sampleProjects("de").map((entry) => entry.id)).toEqual(["atlas", "notizfluss", "auswertung"]);
    // Every kind of medium appears in the sample, every picture has an alternative text, every link and embed uses https.
    const media = sampleProjects("de").flatMap((entry) => entry.media);
    expect(new Set(media.map((medium) => medium.kind))).toEqual(new Set(MEDIA_KINDS));
    for (const medium of media) if (isCover(medium)) expect(medium.alt.length).toBeGreaterThan(10);
    for (const entry of sampleProjects("en")) for (const link of entry.links) expect(link.url).toStartWith("https://example.");
    // The cases of the design: no year is required, a project may lack role, year and links.
    expect(sampleProjects("de").map(projectLabel)).toEqual(["Entwicklung · 2024", "Product Owner", ""]);
    expect(sampleProjects("de")[2].links).toEqual([]);
  });

  test("ohne eigene Datei erscheinen die Beispielprojekte, mit eigener Datei nur deren freigegebene Projekte", () => {
    expect(projectsFor("de", EXAMPLE_START_NAME)).toEqual({ sample: true, projects: sampleProjects("de") });
    expect(projectsFor("en", EXAMPLE_START_NAME, [project()])).toEqual({ sample: true, projects: sampleProjects("en") });
    expect(projectsFor("de", APPROVED)).toEqual({ sample: false, projects: [] });
    expect(projectsFor("de", { kind: "neutral" }, [project()])).toEqual({ sample: false, projects: [project()] });
    expect(findProject(sampleProjects("de"), "notizfluss")?.title).toBe("Notizfluss");
    expect(findProject(sampleProjects("de"), "gibt-es-nicht")).toBeUndefined();
  });

  test("der Host einer Einbettung kommt aus ihrer https-Adresse; andere Adressen werden weder Link noch Einbettung", () => {
    expect(embedHost("https://example.org/atlas")).toBe("example.org");
    expect(embedHost("https://demo.example.net:8443/a?b=c")).toBe("demo.example.net:8443");
    for (const address of ["http://example.org/", "javascript:alert(1)", "data:text/html,x", "kein Link", ""]) expect(embedHost(address)).toBe("");
    const mixed = project({
      links: [
        { label: "Gut", url: "https://example.org/" },
        { label: "Unsicher", url: "http://example.org/" },
        { label: "Skript", url: "javascript:alert(1)" },
      ],
      media: [IMAGE, { ...EMBED, url: "http://example.org/" }, EMBED, CODE],
    });
    expect(projectLinks(mixed).map((link) => link.label)).toEqual(["Gut"]);
    expect(projectMedia(mixed).map((medium) => medium.id)).toEqual(["bild", "seite", "code"]);
  });

  test("das Titelbild ist das erste Bild, GIF oder Video; Code und Einbettungen stehen nie in der Liste", () => {
    const gif: ProjectMedium = { id: "gif", kind: "gif", src: "./a.gif", still: "./a.png", alt: "GIF" };
    expect(coverOf([CODE, EMBED, gif, IMAGE])).toBe(gif);
    expect(coverOf([CODE, VIDEO])).toBe(VIDEO);
    expect(coverOf([CODE, EMBED])).toBeUndefined();
    expect(coverOf([])).toBeUndefined();
    // The list shows the first frame of a GIF and the poster of a video, never the moving picture.
    expect([IMAGE, gif, VIDEO].map((medium) => (isCover(medium) ? stillOf(medium) : null))).toEqual(["./project-bild.webp", "./a.png", "./project-film.webp"]);
    expect(mediaKinds([CODE, EMBED, CODE])).toEqual(["code", "embed"]);
  });

  test("das Etikett nennt Rolle und, falls vorhanden, Jahr; ohne beides ist es leer", () => {
    expect(projectLabel(project({ role: "Entwicklung", year: 2024 }))).toBe("Entwicklung · 2024");
    expect(projectLabel(project({ role: "Product Owner" }))).toBe("Product Owner");
    expect(projectLabel(project({ year: 2021 }))).toBe("2021");
    expect(projectLabel(project())).toBe("");
  });

  test("der Filter zeigt nur Fähigkeiten der gezeigten Projekte und entfällt, wenn er nichts trennt", () => {
    const a = project({ id: "a", skills: ["Python", "Scrum"] });
    const b = project({ id: "b", skills: ["Scrum", "Go"] });
    expect(projectSkills([a, b])).toEqual(["Python", "Scrum", "Go"]);
    expect(projectsWithSkill([a, b], "Go")).toEqual([b]);
    expect(projectsWithSkill([a, b], null)).toEqual([a, b]);
    expect(filterSeparates([a, b])).toBe(true);
    // One project, projects that all share every skill, or no skills at all: the filter separates nothing.
    expect(filterSeparates([a])).toBe(false);
    expect(filterSeparates([a, { ...a, id: "c" }])).toBe(false);
    expect(filterSeparates([project({ id: "x" }), project({ id: "y" })])).toBe(false);
    expect(filterSeparates([])).toBe(false);
    expect(projectSkills(sampleProjects("de"))).toEqual(["Python", "TypeScript", "Scrum", "Teamführung", "Datenanalyse"]);
  });

  test("die Länge eines Videos steht als Minuten und Sekunden, ab einer Stunde mit Stunden", () => {
    expect([0, 4, 24, 83, 600, 3723, -5, 59.6].map(formatDuration)).toEqual(["0:00", "0:04", "0:24", "1:23", "10:00", "1:02:03", "0:00", "1:00"]);
  });

  test("der Code wird in Schlüsselwörter, Funktionsnamen, Kommentare und Text zerlegt, ohne ein Zeichen zu ändern", () => {
    const code = '// Notizen\nexport function gruppiere(n: Notiz[]) {\n  return map.get("a") ?? n;\n}\n# Python';
    const tokens = highlightCode(code);
    expect(tokens.map((token) => token.text).join("")).toBe(code);
    expect(tokens.filter((token) => token.kind !== "text")).toEqual([
      { kind: "comment", text: "// Notizen" },
      { kind: "keyword", text: "export" },
      { kind: "keyword", text: "function" },
      { kind: "function", text: "gruppiere" },
      { kind: "keyword", text: "return" },
      { kind: "function", text: "get" },
      { kind: "comment", text: "# Python" },
    ]);
    // Plain text between coloured tokens is merged into one token; a string with a keyword inside stays text.
    expect(highlightCode('x = "return"')).toEqual([{ kind: "text", text: 'x = "return"' }]);
    expect(highlightCode("const a = `for`; let b = 'if'")).toEqual([
      { kind: "keyword", text: "const" },
      { kind: "text", text: " a = `for`; " },
      { kind: "keyword", text: "let" },
      { kind: "text", text: " b = 'if'" },
    ]);
  });

  test("die Platzhaltermedien sind data:-Adressen ohne Anfrage, gekennzeichnet in der sichtbaren Sprache", () => {
    for (const address of [mapImage("Platzhalter"), mapAnimation("Platzhalter"), mapAnimationStill("Platzhalter"), dashboardPoster("Placeholder")]) {
      expect(address).toStartWith("data:image/svg+xml,");
      expect(decodeURIComponent(address)).toContain('viewBox="0 0 640 400"');
    }
    expect(decodeURIComponent(mapImage("Platzhalter"))).toContain(">PLATZHALTER<");
    expect(decodeURIComponent(dashboardPoster("Placeholder"))).toContain(">PLACEHOLDER<");
    // Only the GIF stand-in moves; its first frame and the screenshot stand still.
    expect(decodeURIComponent(mapAnimation("x"))).toContain("<animate");
    expect(decodeURIComponent(mapAnimationStill("x"))).not.toContain("<animate");
    expect(decodeURIComponent(captionsAddress(["Eins", "Zwei"]))).toBe("data:text/vtt;charset=utf-8,WEBVTT\n\n1\n00:00.000 --> 00:02.000\nEins\n\n2\n00:02.000 --> 00:04.000\nZwei\n");
    // The sample video is a small WebM file in the code, without sound and without a request.
    expect(SAMPLE_VIDEO).toStartWith("data:video/webm;base64,GkXfo");
    expect(Buffer.from(SAMPLE_VIDEO.slice(SAMPLE_VIDEO.indexOf(",") + 1), "base64").length).toBeLessThan(8 * 1024);
  });

  test("alle Texte der Projekte gibt es auf Deutsch und Englisch", () => {
    const de = UI_TEXTS.de.projects;
    const en = UI_TEXTS.en.projects;
    expect(Object.keys(en).sort()).toEqual(Object.keys(de).sort());
    expect(Object.keys(en.kinds)).toEqual([...MEDIA_KINDS]);
    expect([de.filtered("Python", 1), de.filtered("Python", 2), en.filtered("Python", 1), en.filtered("Python", 2)]).toEqual(["„Python“: 1 Projekt", "„Python“: 2 Projekte", "“Python”: 1 project", "“Python”: 2 projects"]);
    expect([de.mediaCount(4), en.mediaCount(4), de.position(1, 4, "Bild"), en.thumb(2, 4, "GIF")]).toEqual(["4 Medien", "4 media", "1 / 4 · Bild", "Medium 2 of 4: GIF"]);
    expect([de.question("Atlas"), en.question("Atlas"), de.embedFrom("example.org"), en.openPage("example.org")]).toEqual([
      "Wie wurde das Projekt „Atlas“ umgesetzt?",
      "How was the project “Atlas” built?",
      "von example.org",
      "Open in a new tab: example.org",
    ]);
    expect([de.detailsOf("Atlas"), en.watch("Atlas"), de.panelLabel("Atlas"), en.codeLabel("Go"), en.embedFrom("example.org")]).toEqual(["Details zu Atlas", "Watch video: Atlas", "Projekt · Atlas", "Code: Go", "from example.org"]);
  });
});

describe("Liste der Projekte", () => {
  async function renderList(content: ProjectsContent = projectsFor("de", EXAMPLE_START_NAME), language: Language = "de") {
    const onOpen = mock((id: string, medium: number, trigger: HTMLElement) => [id, medium, trigger]);
    const onPrefill = mock((question: string) => question);
    const view = await render(<ProjectsView content={content} openProject={null} onOpen={onOpen} onPrefill={onPrefill} />, language);
    return { ...view, onOpen, onPrefill };
  }

  test("ohne eigene Datei: Pille „Beispieldaten“, Titel, Einleitung, Filter und eine Zeile je Projekt in der Reihenfolge der Daten", async () => {
    const { container } = await renderList();
    expect(element(container, ".projects .pill").textContent).toBe("Beispieldaten");
    expect(element(container, ".projects h1").textContent).toBe("Woran ich gearbeitet habe");
    expect(element(container, ".projects-lead").textContent).toBe("Eine Auswahl mit Bildern, kurzen Erklärungen und Verweisen. Mehr dazu erzählt dir der Chat.");
    expect(element(container, ".project-filter").getAttribute("role")).toBe("group");
    expect(element(container, ".project-filter").getAttribute("aria-label")).toBe("Projekte nach Fähigkeit filtern");
    expect(texts(container, ".project-filter .skill")).toEqual(["Alle", "Python", "TypeScript", "Scrum", "Teamführung", "Datenanalyse"]);
    expect(texts(container, ".project h2")).toEqual(["Atlas – Kartenwerkzeug", "Notizfluss", "Auswertung in Echtzeit"]);
    // No cards: rows are list items with a line, never .sc cards.
    expect(container.querySelector(".projects .sc")).toBeNull();
  });

  test("eine Zeile zeigt Etikett, Titel, Kurztext, Fähigkeiten, „Details“ und Links; das Titelbild mit Zähler steht rechts", async () => {
    const { container } = await renderList();
    const atlas = rowOf(container, "Atlas – Kartenwerkzeug");
    expect(atlas.className).toBe("project with-media");
    expect(element(atlas, ".project-label").textContent).toBe("Entwicklung · 2024");
    expect(element(atlas, ".project-summary").textContent).toStartWith("Erzeugt aus offenen Kartendaten");
    expect(element(atlas, ".project-skills").textContent).toBe("Fähigkeiten: Python · TypeScript");
    expect(texts(atlas, ".project-skill")).toEqual(["Python", "TypeScript"]);
    expect(element(atlas, ".project-details").textContent).toBe("DetailsDetails zu Atlas – Kartenwerkzeug");
    const links = Array.from(atlas.querySelectorAll<HTMLAnchorElement>(".project-link"));
    expect(links.map((link) => [link.textContent, link.getAttribute("href"), link.target, link.rel])).toEqual([
      ["Live-Demo (öffnet in einem neuen Tab)", "https://example.org/atlas", "_blank", "noopener noreferrer"],
      ["Quellcode (öffnet in einem neuen Tab)", "https://example.org/atlas/code", "_blank", "noopener noreferrer"],
    ]);
    const cover = element<HTMLImageElement>(atlas, ".project-cover img");
    expect(cover.getAttribute("src")).toBe(mapImage("Platzhalter"));
    expect(cover.alt).toStartWith("Bildschirmfoto von Atlas");
    expect(element(atlas, ".project-count").textContent).toBe("4 Medien");
    expect(atlas.querySelector(".project-play, .project-kinds")).toBeNull();
    // Without JavaScript the fields of the panel stay readable in the row.
    expect(texts(atlas, ".project-facts dt")).toEqual(["Meine Rolle", "Mein Beitrag", "Ergebnis"]);
  });

  test("ohne Bild, GIF oder Video entfällt die rechte Spalte, der Text nimmt die volle Breite und nennt die Arten der Medien", async () => {
    const { container } = await renderList();
    const notes = rowOf(container, "Notizfluss");
    expect(notes.className).toBe("project");
    expect(notes.querySelector(".project-media, .project-cover, img")).toBeNull();
    expect(element(notes, ".project-label").textContent).toBe("Product Owner");
    expect(element(notes, ".project-kinds").textContent).toBe("Code, Einbettung");
    expect(texts(notes, ".project-link")).toEqual(["Quellcode (öffnet in einem neuen Tab)", "Artikel dazu (öffnet in einem neuen Tab)"]);
  });

  test("ohne Rolle und Jahr entfällt das Etikett, ohne Links bleibt nur „Details“; ein Video zeigt Poster, Abspielknopf und Länge", async () => {
    const { container, onOpen } = await renderList();
    const video = rowOf(container, "Auswertung in Echtzeit");
    expect(video.querySelector(".project-label")).toBeNull();
    expect(element(video, ".project-text").firstElementChild?.tagName).toBe("H2");
    expect(video.querySelectorAll(".project-links > *")).toHaveLength(1);
    expect(element(video, ".project-count").textContent).toBe("Video · 0:04");
    expect(element(video, ".project-cover img").getAttribute("src")).toBe(dashboardPoster("Platzhalter"));
    // Nothing plays in the list: there is no video element, only the poster and a button that opens the panel.
    expect(container.querySelector("video, iframe, picture")).toBeNull();
    const play = element<HTMLButtonElement>(video, ".project-play");
    expect(play.getAttribute("aria-label")).toBe("Video ansehen: Auswertung in Echtzeit");
    await click(play);
    expect(onOpen).toHaveBeenCalledWith("auswertung", 0, play);
    await click(element(video, ".project-details"));
    expect(onOpen).toHaveBeenLastCalledWith("auswertung", 0, element(video, ".project-details"));
  });

  test("ein Video nach anderen Medien öffnet das Panel an seiner Stelle und nennt Länge und Zahl der Medien", async () => {
    const { container, onOpen } = await renderList({ sample: false, projects: [project({ media: [CODE, VIDEO, IMAGE] })] });
    expect(element(container, ".project-count").textContent).toBe("Video · 1:23 · 3 Medien");
    await click(element(container, ".project-play"));
    expect(onOpen).toHaveBeenCalledWith("probe", 1, element(container, ".project-play"));
  });

  test("ein Titelbild, das nicht lädt, entfällt still; die Zeile bleibt Text ohne Lücke", async () => {
    const { container } = await renderList();
    const atlas = rowOf(container, "Atlas – Kartenwerkzeug");
    await fire(element(atlas, ".project-cover img"), "error");
    expect(atlas.className).toBe("project");
    expect(atlas.querySelector(".project-media")).toBeNull();
    expect(element(atlas, "h2").textContent).toBe("Atlas – Kartenwerkzeug");
  });

  test("der Filter zeigt nur passende Projekte; ein zweiter Klick oder „Alle“ hebt die Auswahl auf", async () => {
    const { container } = await renderList();
    const live = element(container, '.projects [aria-live="polite"]');
    expect(live.textContent).toBe("");
    await click(buttonByText(element(container, ".project-filter"), "Python"));
    expect(texts(container, ".project h2")).toEqual(["Atlas – Kartenwerkzeug", "Notizfluss"]);
    expect(buttonByText(element(container, ".project-filter"), "Python").getAttribute("aria-pressed")).toBe("true");
    expect(buttonByText(element(container, ".project-filter"), "Alle").getAttribute("aria-pressed")).toBe("false");
    expect(live.textContent).toBe("„Python“: 2 Projekte");
    await click(buttonByText(element(container, ".project-filter"), "Datenanalyse"));
    expect(texts(container, ".project h2")).toEqual(["Auswertung in Echtzeit"]);
    expect(live.textContent).toBe("„Datenanalyse“: 1 Projekt");
    await click(buttonByText(element(container, ".project-filter"), "Datenanalyse"));
    expect(rows(container)).toHaveLength(3);
    await click(buttonByText(element(container, ".project-filter"), "Scrum"));
    await click(buttonByText(element(container, ".project-filter"), "Alle"));
    expect(rows(container)).toHaveLength(3);
    expect(live.textContent).toBe("");
  });

  test("eine Auswahl, die es in der anderen Sprache nicht gibt, zeigt wieder alle Projekte", async () => {
    const { container, rerender } = await renderList();
    await click(buttonByText(element(container, ".project-filter"), "Teamführung"));
    expect(rows(container)).toHaveLength(1);
    await rerender(<ProjectsView content={projectsFor("en", EXAMPLE_START_NAME)} openProject={null} onOpen={() => {}} onPrefill={() => {}} />, "en");
    expect(rows(container)).toHaveLength(3);
    expect(buttonByText(element(container, ".project-filter"), "All").getAttribute("aria-pressed")).toBe("true");
  });

  test("bei nur einem Projekt oder Fähigkeiten, die nichts trennen, entfällt der Filter", async () => {
    const single = await renderList({ sample: false, projects: [project({ skills: ["Python", "Go"] })] });
    expect(single.container.querySelector(".project-filter")).toBeNull();
    await single.rerender(<ProjectsView content={{ sample: false, projects: [project({ id: "a", skills: ["Go"] }), project({ id: "b", skills: ["Go"] })] }} openProject={null} onOpen={() => {}} onPrefill={() => {}} />);
    expect(single.container.querySelector(".project-filter")).toBeNull();
    expect(rows(single.container)).toHaveLength(2);
  });

  test("ein Projekt ohne Medium, Fähigkeiten und Links ist reiner Text in voller Breite, ohne Hinweis und ohne leere Fläche", async () => {
    const { container } = await renderList({ sample: false, projects: [project()] });
    const row = rowOf(container, "Probe");
    expect(row.className).toBe("project");
    expect(row.querySelector(".project-media, .project-kinds, .project-skills, .project-label, .project-facts, img")).toBeNull();
    expect(texts(row, ".project-links > *")).toEqual(["DetailsDetails zu Probe"]);
    expect(container.querySelector(".pill")).toBeNull();
  });

  test("eine eigene Datei ohne freigegebene Projekte zeigt einen neutralen Satz mit Weg zum Chat, ohne Filter und ohne Liste", async () => {
    const { container, onPrefill } = await renderList({ sample: false, projects: [] });
    expect(element(container, ".projects h1").textContent).toBe("Woran ich gearbeitet habe");
    expect(element(container, ".projects-lead").textContent).toBe("Hier stehen noch keine freigegebenen Projekte. Frag im Chat nach meiner Arbeit.");
    expect(container.querySelector(".pill, .project-filter, .project-list, .project")).toBeNull();
    await click(element(container, ".projects-ask"));
    expect(onPrefill).toHaveBeenCalledWith("Woran hast du gearbeitet?");
  });

  test("auf Englisch stehen alle Texte der Liste auf Englisch", async () => {
    const { container } = await renderList(projectsFor("en", EXAMPLE_START_NAME), "en");
    expect(element(container, ".pill").textContent).toBe("Sample data");
    expect(element(container, "h1").textContent).toBe("What I have worked on");
    expect(element(rowOf(container, "Atlas – map tool"), ".project-skills").textContent).toBe("Skills: Python · TypeScript");
    expect(element(rowOf(container, "Atlas – map tool"), ".project-count").textContent).toBe("4 media");
    expect(element(rowOf(container, "Notizfluss"), ".project-kinds").textContent).toBe("Code, Embed");
    expect(element(rowOf(container, "Real-time analytics"), ".project-play").getAttribute("aria-label")).toBe("Watch video: Real-time analytics");
  });
});

describe("Detailpanel eines Projekts", () => {
  async function renderPanel(shown: Project, options: { initialMedium?: number; ask?: boolean; language?: Language } = {}) {
    const onClose = mock(() => {});
    const onAsk = mock((question: string) => question);
    const view = await render(<ProjectPanel project={shown} initialMedium={options.initialMedium ?? 0} onClose={onClose} onAsk={options.ask === false ? null : onAsk} />, options.language);
    return { ...view, onClose, onAsk };
  }

  const atlas = () => sampleProjects("de")[0];

  test("Kopf, Titel, Rolle und Jahr, das erste Medium mit Zähler, Pfeilen, Bildunterschrift und Vorschauleiste", async () => {
    const { container } = await renderPanel(atlas());
    const aside = panel(container);
    expect(aside.getAttribute("aria-labelledby")).toBe("project-panel-title");
    expect(element(aside, ".ph p").textContent).toBe("Projekt · Atlas – Kartenwerkzeug");
    // Focus goes into the panel, onto its close button.
    expect(document.activeElement === element(aside, ".ph .icon")).toBe(true);
    expect(element(aside, ".ph .icon").getAttribute("aria-label")).toBe("Projektdetails schließen");
    expect(element(aside, "h2").textContent).toBe("Atlas – Kartenwerkzeug");
    expect(element(aside, ".pm-meta").textContent).toBe("Entwicklung · 2024");
    expect(element<HTMLImageElement>(aside, ".pm-stage img").alt).toStartWith("Bildschirmfoto von Atlas");
    expect(element(aside, ".pm-count").textContent).toBe("1 / 4 · Bild");
    expect(texts(aside, ".pm-arrow").length).toBe(2);
    expect(Array.from(aside.querySelectorAll(".pm-arrow"), (arrow) => arrow.getAttribute("aria-label"))).toEqual(["Vorheriges Medium", "Nächstes Medium"]);
    expect(element(aside, ".pm-caption").textContent).toBe("Karte mit Stadtplan und Legende, links die Gebietsauswahl.");
    expect(element(aside, ".pm-thumbs").getAttribute("aria-label")).toBe("Medien");
    expect(Array.from(aside.querySelectorAll(".pm-thumb"), (thumb) => thumb.getAttribute("aria-label"))).toEqual(["Medium 1 von 4: Bild", "Medium 2 von 4: GIF", "Medium 3 von 4: Code", "Medium 4 von 4: Einbettung"]);
    expect(Array.from(aside.querySelectorAll(".pm-thumb"), (thumb) => thumb.getAttribute("aria-current"))).toEqual(["true", null, null, null]);
    // The preview strip: pictures of image and GIF (its first frame), the start of the code and a lock for the embed.
    expect(element(aside, ".pm-thumbs li:nth-child(1) img").getAttribute("src")).toBe(mapImage("Platzhalter"));
    expect(element(aside, ".pm-thumbs li:nth-child(2) img").getAttribute("src")).toBe(mapAnimationStill("Platzhalter"));
    expect(element(aside, ".pm-thumbs li:nth-child(3) .pm-thumb-code").textContent).toStartWith("// Legende aus den sichtbaren Kartenebenen");
    expect(element(aside, ".pm-thumbs li:nth-child(4) .pm-thumb-embed").textContent).toBe("Einbettung");
    expect(texts(aside, ".pm-fields dt")).toEqual(["Meine Rolle", "Mein Beitrag", "Ergebnis"]);
    expect(texts(aside, ".pm-fields dd")).toEqual(["Entwicklung", "Karte, Legende und Export als A3-Plan umgesetzt.", "Ein Plan entsteht in unter einer Minute."]);
    expect(element(aside, ".pm-links h3").textContent).toBe("Verweise");
    expect(Array.from(aside.querySelectorAll<HTMLAnchorElement>(".pm-links a"), (link) => [link.textContent, link.target, link.rel])).toEqual([
      ["Live-Demo (öffnet in einem neuen Tab)", "_blank", "noopener noreferrer"],
      ["Quellcode (öffnet in einem neuen Tab)", "_blank", "noopener noreferrer"],
    ]);
    expect(texts(aside, ".pf button")).toEqual(["Im Chat fragen", "Schließen"]);
  });

  test("Pfeilknöpfe, Pfeiltasten und die Vorschauleiste wechseln das Medium, rundum", async () => {
    const { container } = await renderPanel(atlas());
    const aside = panel(container);
    const [previous, next] = Array.from(aside.querySelectorAll<HTMLButtonElement>(".pm-arrow"));
    await click(next);
    expect(element(aside, ".pm-count").textContent).toBe("2 / 4 · GIF");
    await click(previous);
    await click(previous);
    expect(element(aside, ".pm-count").textContent).toBe("4 / 4 · Einbettung");
    await click(element(aside, ".pm-thumbs li:nth-child(3) .pm-thumb"));
    expect(element(aside, ".pm-count").textContent).toBe("3 / 4 · Code");
    // Arrow keys on a thumbnail move the medium and the focus together.
    const thumb = element<HTMLButtonElement>(aside, ".pm-thumbs li:nth-child(3) .pm-thumb");
    thumb.focus();
    await press(thumb, "ArrowRight");
    expect(element(aside, ".pm-count").textContent).toBe("4 / 4 · Einbettung");
    expect(document.activeElement === element(aside, ".pm-thumbs li:nth-child(4) .pm-thumb")).toBe(true);
    await press(element(aside, ".pm-thumbs li:nth-child(4) .pm-thumb"), "ArrowRight");
    expect(element(aside, ".pm-count").textContent).toBe("1 / 4 · Bild");
    // On an arrow button the medium changes and the focus stays; other keys change nothing.
    await press(next, "ArrowLeft");
    expect(element(aside, ".pm-count").textContent).toBe("4 / 4 · Einbettung");
    await press(next, "Enter");
    expect(element(aside, ".pm-count").textContent).toBe("4 / 4 · Einbettung");
  });

  test("ein GIF läuft nur im Panel und steht bei reduzierter Bewegung still, ohne Skript", async () => {
    const { container } = await renderPanel(atlas(), { initialMedium: 1 });
    const picture = element(panel(container), ".pm-stage picture");
    expect(element(picture, "source").getAttribute("media")).toBe("(prefers-reduced-motion: reduce)");
    expect(element(picture, "source").getAttribute("srcset")).toBe(mapAnimationStill("Platzhalter"));
    expect(element(picture, "img").getAttribute("src")).toBe(mapAnimation("Platzhalter"));
    expect(element<HTMLImageElement>(picture, "img").alt).toStartWith("Animation:");
    expect(element(panel(container), ".pm-caption").textContent).toBe("Der Export als A3-Plan läuft ohne Server.");
  });

  test("Code steht als Text mit Sprachetikett, farbigen Schlüsselwörtern und „Kopieren“; seine Pfeiltasten bleiben beim Code", async () => {
    const writeText = mock((text: string) => Promise.resolve(text));
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    const { container } = await renderPanel(atlas(), { initialMedium: 2 });
    const aside = panel(container);
    expect(element(aside, ".pm-lang").textContent).toBe("TypeScript");
    const pre = element(aside, ".pm-code pre");
    expect(pre.getAttribute("tabindex")).toBe("0");
    expect(pre.getAttribute("aria-label")).toBe("Code: TypeScript");
    expect(pre.textContent).toStartWith("// Legende aus den sichtbaren Kartenebenen erzeugen\nexport function legende(ebenen: Ebene[]): Eintrag[] {");
    expect(texts(pre, ".tok-keyword").slice(0, 3)).toEqual(["export", "function", "return"]);
    expect(texts(pre, ".tok-function")).toEqual(["legende", "filter", "map"]);
    expect(texts(pre, ".tok-comment")).toEqual(["// Legende aus den sichtbaren Kartenebenen erzeugen"]);
    await press(pre, "ArrowRight");
    expect(element(aside, ".pm-count").textContent).toBe("3 / 4 · Code");
    await click(element(aside, ".pm-copy"));
    await wait();
    expect(writeText).toHaveBeenCalledWith(pre.textContent ?? "");
    expect(element(aside, ".pm-copy").textContent).toBe("Kopiert");
    expect(element(aside, '.pm-code [aria-live="polite"]').textContent).toBe("Kopiert");
    Reflect.deleteProperty(navigator, "clipboard");
  });

  test("ohne Zwischenablage oder bei einem Fehler meldet „Kopieren“ das, der Code bleibt markierbar", async () => {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
    const { container } = await renderPanel(project({ media: [CODE] }));
    await click(element(container, ".pm-copy"));
    expect(element(container, ".pm-copy").textContent).toBe("Kopieren nicht möglich");
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: () => Promise.reject(new Error("verweigert")) } });
    const second = await renderPanel(project({ media: [CODE] }));
    await click(element(second.container, ".pm-copy"));
    await wait();
    expect(element(second.container, ".pm-copy").textContent).toBe("Kopieren nicht möglich");
    expect(element(second.container, '.pm-code [aria-live="polite"]').textContent).toBe("Kopieren nicht möglich");
    Reflect.deleteProperty(navigator, "clipboard");
  });

  test("eine Einbettung lädt nichts, bis man „Laden“ drückt; dann lädt sie in einer Sandbox, der Link bleibt", async () => {
    // Happy DOM reports every attempt to load a frame page; the test browser loads none, so each attempt shows up here.
    const attempts = spyOn(console, "error").mockImplementation(() => {});
    const { container } = await renderPanel(atlas(), { initialMedium: 3 });
    const aside = panel(container);
    expect(aside.querySelector("iframe")).toBeNull();
    expect(attempts).not.toHaveBeenCalled();
    expect(element(aside, ".pm-embed-host").textContent).toBe("von example.org");
    expect(element(aside, ".pm-embed-note").textContent).toBe("Fremder Inhalt. Er lädt erst nach einem Klick.");
    expect(element(aside, ".pm-embed svg")).not.toBeNull();
    const open = element<HTMLAnchorElement>(aside, ".pm-open");
    expect([open.textContent, open.getAttribute("href"), open.target, open.rel]).toEqual(["In neuem Tab öffnen: example.org (öffnet in einem neuen Tab)", "https://example.org/atlas", "_blank", "noopener noreferrer"]);
    await click(element(aside, ".pm-load"));
    const frame = element<HTMLIFrameElement>(aside, "iframe");
    expect(frame.getAttribute("src")).toBe("https://example.org/atlas");
    expect(frame.getAttribute("sandbox")).toBe("allow-scripts");
    expect(frame.getAttribute("referrerpolicy")).toBe("no-referrer");
    expect(frame.title).toBe("Live-Demo von Atlas");
    expect(String(attempts.mock.calls[0]?.[0])).toContain('Failed to load iframe page "https://example.org/atlas"');
    attempts.mockRestore();
    expect(aside.querySelector(".pm-open")).not.toBeNull();
    // Another medium and back: the embed is unloaded again and waits for a new click.
    await click(element(aside, ".pm-arrow"));
    await click(element(aside, ".pm-arrow:last-of-type"));
    expect(aside.querySelector("iframe")).toBeNull();
  });

  test("ein Video startet erst auf Klick, stumm, mit Steuerung und Untertitelspur, ohne automatische Wiedergabe", async () => {
    const { container } = await renderPanel(sampleProjects("de")[2]);
    const aside = panel(container);
    const video = element<HTMLVideoElement>(aside, ".pm-stage video");
    expect(video.controls).toBe(true);
    expect(video.muted).toBe(true);
    expect(video.autoplay).toBe(false);
    expect(video.getAttribute("preload")).toBe("none");
    expect(video.hasAttribute("playsinline")).toBe(true);
    expect(video.getAttribute("poster")).toBe(dashboardPoster("Platzhalter"));
    expect(video.getAttribute("aria-label")).toBe("Video: Balken mit Kennzahlen steigen und fallen");
    expect(element(video, "source").getAttribute("src")).toBe(SAMPLE_VIDEO);
    expect(element(video, "source").getAttribute("type")).toBe("video/webm");
    const track = element(video, "track");
    expect([track.getAttribute("kind"), track.getAttribute("srclang"), track.getAttribute("label")]).toEqual(["captions", "de", "Deutsch"]);
    // One medium: no counter, no arrows and no preview strip; no role and year: no meta line, no link section.
    expect(aside.querySelector(".pm-bar, .pm-arrow, .pm-thumbs, .pm-meta, .pm-links")).toBeNull();
    expect(texts(aside, ".pm-fields dt")).toEqual(["Ergebnis"]);
    // A video without a caption track has none; in the preview strip a video shows its poster with a play mark.
    const plain = await renderPanel(project({ media: [VIDEO, CODE] }));
    expect(element(plain.container, "video").querySelector("track")).toBeNull();
    expect(element(plain.container, ".pm-thumbs li:nth-child(1) img").getAttribute("src")).toBe("./project-film.webp");
    expect(element(plain.container, ".pm-thumbs li:nth-child(1) .pm-thumb-play")).not.toBeNull();
    expect(plain.container.querySelector(".pm-thumbs li:nth-child(2) .pm-thumb-play")).toBeNull();
  });

  test("Medien, die nicht laden, entfallen still; der Zähler und die Vorschauleiste rücken nach", async () => {
    const { container } = await renderPanel(project({ media: [IMAGE, SECOND, CODE] }));
    const aside = panel(container);
    expect(element(aside, ".pm-count").textContent).toBe("1 / 3 · Bild");
    await fire(element(aside, ".pm-stage img"), "error");
    expect(element(aside, ".pm-count").textContent).toBe("1 / 2 · Bild");
    expect(element<HTMLImageElement>(aside, ".pm-stage img").alt).toBe("Zweites Bild");
    await fire(element(aside, ".pm-thumbs li:nth-child(1) img"), "error");
    // Only code is left: no counter, no strip.
    expect(aside.querySelector(".pm-bar, .pm-thumbs")).toBeNull();
    expect(element(aside, ".pm-lang").textContent).toBe("Python");
    // A video whose source does not load drops out as well.
    const film = await renderPanel(project({ media: [VIDEO] }));
    await fire(element(film.container, "video source"), "error");
    expect(film.container.querySelector(".pm")).toBeNull();
  });

  test("ohne Medium, Felder und Links bleibt nur der Titel; ohne Freigabe für den Chat fehlt „Im Chat fragen“", async () => {
    const { container, onClose } = await renderPanel(project(), { ask: false });
    const aside = panel(container);
    expect(aside.querySelector(".pm, .pm-meta, .pm-fields, .pm-links")).toBeNull();
    expect(texts(aside, ".pf button")).toEqual(["Schließen"]);
    await click(buttonByText(aside, "Schließen"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test("„Im Chat fragen“ übergibt die Frage zum Projekt; Esc und der Schließen-Knopf schließen", async () => {
    const { container, onAsk, onClose } = await renderPanel(atlas());
    await click(element(container, ".pm-ask"));
    expect(onAsk).toHaveBeenCalledWith("Wie wurde das Projekt „Atlas – Kartenwerkzeug“ umgesetzt?");
    await press(document, "Escape");
    await press(document, "a");
    await click(element(container, ".ph .icon"));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  test("auf Englisch stehen Kopf, Zähler, Felder und Knöpfe auf Englisch", async () => {
    const { container } = await renderPanel(sampleProjects("en")[0], { language: "en" });
    const aside = panel(container);
    expect(element(aside, ".ph p").textContent).toBe("Project · Atlas – map tool");
    expect(element(aside, ".pm-count").textContent).toBe("1 / 4 · Image");
    expect(texts(aside, ".pm-fields dt")).toEqual(["My role", "My contribution", "Result"]);
    expect(element(aside, ".pm-links h3").textContent).toBe("Links");
    expect(texts(aside, ".pf button")).toEqual(["Ask in the chat", "Close"]);
  });
});

describe("Projekte in der Seite", () => {
  test("„Projekte“ steht zwischen „Profil“ und „Erfahrungen“; „Details“ öffnet das Panel, Esc schließt es und der Fokus kehrt zurück", async () => {
    const container = await renderApp();
    const nav = element(container, "nav");
    expect(texts(nav, "button")).toEqual(["Chat", "Profil", "Projekte", "Erfahrungen", "Kontakt"]);
    await click(buttonByText(nav, "Projekte"));
    const view = visibleView(container);
    const details = element<HTMLButtonElement>(rowOf(view, "Atlas – Kartenwerkzeug"), ".project-details");
    expect(details.getAttribute("aria-expanded")).toBe("false");
    await click(details);
    expect(element(container, ".app").className).toBe("app open");
    expect(element(panel(container), "h2").textContent).toBe("Atlas – Kartenwerkzeug");
    expect(details.getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement === element(panel(container), ".ph .icon")).toBe(true);
    await press(document, "Escape");
    expect(container.querySelector(".project-panel")).toBeNull();
    expect(element(container, ".app").className).toBe("app");
    expect(document.activeElement === details).toBe(true);
  });

  test("„Details“ eines anderen Projekts wechselt das offene Panel; Abdunklung, „Schließen“ und ein Bereichswechsel schließen es", async () => {
    const container = await renderApp();
    await click(buttonByText(element(container, "nav"), "Projekte"));
    const view = visibleView(container);
    await click(element(rowOf(view, "Atlas – Kartenwerkzeug"), ".project-details"));
    const notes = element<HTMLButtonElement>(rowOf(view, "Notizfluss"), ".project-details");
    await click(notes);
    expect(element(panel(container), "h2").textContent).toBe("Notizfluss");
    expect(element(panel(container), ".pm-count").textContent).toBe("1 / 2 · Code");
    expect(document.activeElement === element(panel(container), ".ph .icon")).toBe(true);
    await click(element(container, ".scrim"));
    expect(container.querySelector(".project-panel")).toBeNull();
    expect(document.activeElement === notes).toBe(true);

    await click(element(rowOf(view, "Auswertung in Echtzeit"), ".project-play"));
    expect(element(panel(container), "video")).not.toBeNull();
    await click(buttonByText(panel(container), "Schließen"));
    expect(document.activeElement === element(rowOf(view, "Auswertung in Echtzeit"), ".project-play")).toBe(true);

    await click(element(rowOf(view, "Atlas – Kartenwerkzeug"), ".project-details"));
    await click(buttonByText(element(container, "nav"), "Erfahrungen"));
    expect(container.querySelector(".project-panel")).toBeNull();
  });

  test("„Im Chat fragen“ im Panel öffnet den Chat mit editierbarer Frage und sendet nichts", async () => {
    const container = await renderApp();
    const { typeInto } = await import("./dom");
    await typeInto(element<HTMLInputElement>(container, ".cm input"), "Ein Entwurf");
    await click(buttonByText(element(container, "nav"), "Projekte"));
    // The projects have no input field; as before, the prepared question takes the place of an unsent draft.
    expect(container.querySelector(".cm")).toBeNull();
    await click(element(rowOf(visibleView(container), "Notizfluss"), ".project-details"));
    await click(element(panel(container), ".pm-ask"));
    expect(container.querySelector(".project-panel")).toBeNull();
    expect(visibleView(container).getAttribute("data-view")).toBe("chat");
    const input = element<HTMLInputElement>(container, ".cm input");
    expect(input.value).toBe("Wie wurde das Projekt „Notizfluss“ umgesetzt?");
    expect(document.activeElement === input).toBe(true);
    expect(container.querySelector(".u")).toBeNull();
  });

  test("eine Arbeitsprobe des Profils öffnet dieselbe Detailansicht wie die Projektliste", async () => {
    const container = await renderApp();
    await click(buttonByText(element(container, "nav"), "Profil"));
    const works = Array.from(visibleView(container).querySelectorAll<HTMLElement>(".work"));
    expect(works.map((work) => element(work, "b").textContent)).toEqual(["Atlas", "Notizfluss"]);
    // The row is a button that opens the panel; there are no details of its own, and without JavaScript it stays text.
    const open = element<HTMLButtonElement>(works[0], ".work-open");
    expect(works[0].querySelector("details, .work-ask")).toBeNull();
    expect(element(works[0], ".nojs.work-row").textContent).toBe("AtlasKartenwerkzeug · 2024");
    await click(open);
    expect(element(panel(container), "h2").textContent).toBe("Atlas – Kartenwerkzeug");
    expect(open.getAttribute("aria-expanded")).toBe("true");
    await press(document, "Escape");
    expect(document.activeElement === open).toBe(true);
  });

  test("Quellenkarten von Projekten öffnen dasselbe Panel; nur ein auf der Website freigegebenes Projekt zeigt ein Titelbild", async () => {
    const container = await renderApp();
    const input = element<HTMLInputElement>(container, ".cm input");
    const { typeInto } = await import("./dom");
    await typeInto(input, "Welche Projekte kann ich mir ansehen?");
    await click(element(container, ".send"));
    await wait(20);
    const cards = Array.from(container.querySelectorAll<HTMLButtonElement>(".a .sc"));
    expect(cards.map((card) => element(card, "b").textContent)).toEqual(["Its me!", "Atlas – Kartenwerkzeug", "Notizfluss"]);
    // Its me! is approved only for the chat: a text source without a picture. Notizfluss has no picture of its own.
    expect(cards.map((card) => card.querySelector(".sc-cover")?.getAttribute("src") ?? null)).toEqual([null, mapImage("Platzhalter"), null]);
    expect(element<HTMLImageElement>(cards[1], ".sc-cover").alt).toBe("");

    await click(cards[1]);
    expect(element(panel(container), "h2").textContent).toBe("Atlas – Kartenwerkzeug");
    expect(cards[1].className).toBe("sc on");
    expect(cards[1].getAttribute("aria-expanded")).toBe("true");
    await press(document, "Escape");
    expect(document.activeElement === cards[1]).toBe(true);

    // The citation of Notizfluss opens its panel as well; the text source opens the source panel and closes the other.
    await click(element(container, '.a .cite[aria-label="Quelle 3: Notizfluss"]'));
    expect(element(panel(container), "h2").textContent).toBe("Notizfluss");
    expect(element(container, '.a .cite[aria-label="Quelle 3: Notizfluss"]').className).toBe("cite on");
    await click(cards[0]);
    expect(container.querySelector(".project-panel")).toBeNull();
    expect(element(container, ".pn h2").textContent).toBe("Its me!");
    await click(cards[2]);
    expect(element(panel(container), "h2").textContent).toBe("Notizfluss");
    expect(container.querySelector(".pn:not(.project-panel)")).toBeNull();
  });

  test("ein Titelbild auf einer Quellenkarte, das nicht lädt, entfällt still", async () => {
    const container = await renderApp();
    const { typeInto } = await import("./dom");
    await typeInto(element<HTMLInputElement>(container, ".cm input"), "Welche Projekte kann ich mir ansehen?");
    await click(element(container, ".send"));
    await wait(20);
    await fire(element(container, ".sc-cover"), "error");
    expect(container.querySelector(".sc-cover")).toBeNull();
    expect(container.querySelectorAll(".a .sc")).toHaveLength(3);
  });

  test("mit eigener Datei ohne freigegebene Projekte: neutraler Satz, und Projektquellen bleiben Textquellen ohne Bild", async () => {
    const container = await renderApp({ startName: APPROVED });
    await click(buttonByText(element(container, "nav"), "Projekte"));
    expect(element(visibleView(container), ".projects-lead").textContent).toBe("Hier stehen noch keine freigegebenen Projekte. Frag im Chat nach meiner Arbeit.");
    await click(element(visibleView(container), ".projects-ask"));
    expect(element<HTMLInputElement>(container, ".cm input").value).toBe("Woran hast du gearbeitet?");

    const { typeInto } = await import("./dom");
    await typeInto(element<HTMLInputElement>(container, ".cm input"), "Welche Projekte kann ich mir ansehen?");
    await click(element(container, ".send"));
    await wait(20);
    expect(container.querySelector(".sc-cover")).toBeNull();
    await click(Array.from(container.querySelectorAll<HTMLButtonElement>(".a .sc"))[1]);
    expect(container.querySelector(".project-panel")).toBeNull();
    expect(element(container, ".pn h2").textContent).toBe("Atlas – Kartenwerkzeug");
  });

  test("freigegebene Projekte einer eigenen Datei erscheinen ohne Pille; ohne Chat-Freigabe bietet das Panel keine Frage an", async () => {
    const own = [project({ id: "eigen", title: "Eigenes Projekt", role: "Leitung", skills: ["Planung"], media: [IMAGE, EMBED], chat: false })];
    const container = await renderApp({ startName: APPROVED, projects: own, language: "en" });
    await click(buttonByText(element(container, "nav"), "Projects"));
    const view = visibleView(container);
    expect(view.querySelector(".pill, .project-filter")).toBeNull();
    expect(texts(view, ".project h2")).toEqual(["Eigenes Projekt"]);
    await click(element(view, ".project-details"));
    expect(texts(panel(container), ".pf button")).toEqual(["Close"]);
    expect(element(panel(container), ".pm-count").textContent).toBe("1 / 2 · Image");
  });

  test("ein Sprachwechsel bei offenem Panel zeigt dasselbe Projekt auf Englisch", async () => {
    const container = await renderApp();
    await click(buttonByText(element(container, "nav"), "Projekte"));
    await click(element(rowOf(visibleView(container), "Atlas – Kartenwerkzeug"), ".project-details"));
    await click(element(panel(container), ".pm-arrow:last-of-type"));
    await click(buttonByText(element(container, ".lang-top"), "EN"));
    expect(element(panel(container), "h2").textContent).toBe("Atlas – map tool");
    expect(element(panel(container), ".pm-count").textContent).toBe("2 / 4 · GIF");
  });
});

describe("Stylesheet der Projekte", () => {
  const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");

  /** The first rule with exactly this selector, including nested blocks. */
  function rule(selector: string, source = css): string {
    const start = source.indexOf(`\n${selector} {`) + 1;
    if (start === 0) throw new Error(`Regel fehlt: ${selector}`);
    let depth = 0;
    for (let index = source.indexOf("{", start); index < source.length; index += 1) {
      if (source[index] === "{") depth += 1;
      if (source[index] === "}" && --depth === 0) return source.slice(start, index + 1);
    }
    throw new Error(`Regel nicht geschlossen: ${selector}`);
  }

  function nested(container: string, selector: string): string {
    return rule(`  ${selector}`, rule(container));
  }

  test("Breite, Abstände, Titel und Liste ohne Karten folgen dem Entwurf", () => {
    expect(rule('.scroll > .col:has(> .view[data-view="projekte"]:not(.off))')).toContain("max-width: 1040px;");
    expect(rule(".projects")).toContain("container: projects / inline-size;");
    expect(rule(".projects")).toContain("padding: 44px 0 64px;");
    expect(rule(".projects h1")).toContain("font-size: 48px;");
    expect(rule(".projects h1")).toContain("line-height: 54px;");
    expect(rule(".projects h1")).toContain("letter-spacing: -0.035em;");
    expect(rule(".projects-lead")).toContain("max-width: 34em;");
    expect(rule(".projects-lead")).toContain("font-size: 17px;");
    expect(rule(".projects-lead")).toContain("line-height: 28px;");
    expect(rule(".project-filter .skill[aria-pressed=\"true\"]")).toContain("background: var(--muted);");
    expect(rule(".project")).toBe(".project {\n  padding: 48px 0;\n  border-top: 1px solid var(--border);\n}");
    expect(nested("@container projects (min-width: 640px)", ".project.with-media article")).toContain("grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr);");
    expect(nested("@container projects (min-width: 640px)", ".project.with-media article")).toContain("gap: 56px;");
    expect(nested("@container projects (max-width: 639px)", ".project-media")).toContain("order: -1;");
    expect(nested("@container projects (max-width: 559px)", ".projects h1")).toContain("font-size: 34px;");
    expect(nested("@container projects (max-width: 559px)", ".project")).toContain("padding: 32px 0;");
    expect(nested("@container projects (max-width: 559px)", ".project h2")).toContain("line-height: 32px;");
    expect(rule(".project h2")).toContain("font-size: 32px;");
    expect(rule(".project-label")).toContain("font: 500 12px/16px var(--font-mono);");
    expect(rule(".project-label")).toContain("text-transform: uppercase;");
    expect(rule(".project-summary")).toContain("max-width: 30em;");
    expect(rule(".project:not(.with-media) .project-summary")).toContain("max-width: 40em;");
    expect(rule(".project-skills")).toContain("font: 400 13px/20px var(--font-mono);");
    // No cards around the text: the rows have no surface, no frame and no radius.
    const list = css.slice(css.indexOf("\n.project-list {"), css.indexOf("\n/* Title picture"));
    expect(list).not.toMatch(/background: var\(--surface\)|border-radius|border: 1px/);
  });

  test("Titelbild, Abspielknopf, Zähler und Panel haben die Maße des Entwurfs; Code bricht nicht um", () => {
    expect(rule(".project-cover")).toContain("aspect-ratio: 16 / 10;");
    expect(rule(".project-cover")).toContain("border: 1px solid var(--bs);");
    expect(rule(".project-cover")).toContain("border-radius: 16px;");
    expect(rule(".project-cover")).toContain("box-shadow: 0 18px 50px rgb(0 0 0 / 45%);");
    expect(rule(".project-cover img")).toContain("object-fit: cover;");
    expect(rule(".project-play")).toContain("width: 64px;");
    expect(rule(".project-count")).toContain("height: 30px;");
    expect(rule(".project-count")).toContain("font: 500 12px/16px var(--font-mono);");
    expect(rule(".project-panel .ph")).toContain("min-height: 56px;");
    expect(rule(".pm-stage")).toContain("aspect-ratio: 16 / 10;");
    expect(rule(".pm-arrow")).toContain("width: 36px;");
    expect(rule(".pm-thumb")).toContain("height: 74px;");
    expect(rule('.pm-thumb[aria-current="true"]')).toContain("border-color: var(--primary);");
    expect(rule(".pm-fields dd")).toContain("font-size: 14.5px;");
    expect(rule(".pm-fields dd")).toContain("line-height: 23px;");
    expect(rule(".project-panel .pm-caption")).toContain("font-size: 13px;");
    expect(rule(".pm-code pre")).toContain("font: 400 12.5px/20px var(--font-mono);");
    expect(rule(".pm-code pre")).toContain("white-space: pre;");
    expect(rule(".pm-code pre")).toContain("overflow: auto;");
    expect(rule(".tok-keyword")).toContain("var(--code-keyword)");
    expect(rule(".tok-function")).toContain("var(--ph)");
    expect(rule(".tok-comment")).toContain("var(--code-comment)");
    expect(rule(":root")).toContain("--code-bg: #0b0c0f;");
    expect(rule(":root")).toContain("--code-keyword: #c58af9;");
    expect(rule(":root")).toContain("--code-comment: #7d8590;");
    // The panel sits where the source panel sits: the same element class and the same docking rules.
    expect(rule(".project-panel .pf button")).toContain("flex: none;");
  });

  test("Texte im Codeblock und auf den Flächen der Projekte halten mindestens 4,5 : 1", () => {
    const channels = (hex: string) => [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16) / 255);
    const luminance = (hex: string) => {
      const [r, g, b] = channels(hex).map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const contrast = (a: string, b: string) => {
      const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
      return (light + 0.05) / (dark + 0.05);
    };
    for (const text of ["#e8eaed", "#c58af9", "#8ab4f8", "#7d8590", "#9aa0a6"]) expect(contrast(text, "#0b0c0f")).toBeGreaterThanOrEqual(4.5);
    // Label, links and skills in --ph, short text and notes in --mfg on the background and on the panel surface.
    for (const surface of ["#0e0f13", "#17181d"]) for (const text of ["#8ab4f8", "#9aa0a6", "#e8eaed"]) expect(contrast(text, surface)).toBeGreaterThanOrEqual(4.5);
  });

  test("ohne JavaScript entfallen Filter, „Details“, Abspielknopf und Chat-Knopf; Arbeitsproben bleiben Text", () => {
    const noScript = rule("@media (scripting: none)");
    for (const selector of [".project-filter", ".project-details", ".project-play", ".projects-ask", ".work-open"]) expect(noScript).toContain(`${selector}`);
    expect(noScript).toContain(".work-row.nojs {\n    display: grid;\n  }");
    // Nothing in the projects is shortened with an ellipsis; a long title wraps.
    expect(css).not.toMatch(/text-overflow:\s*ellipsis/);
  });
});

test("die Projektansicht rendert ohne Konsolenfehler", async () => {
  const errors = spyOn(console, "error");
  await render(<ProjectsView content={projectsFor("de", EXAMPLE_START_NAME)} openProject="atlas" onOpen={() => {}} onPrefill={() => {}} />);
  expect(errors).not.toHaveBeenCalled();
  errors.mockRestore();
});
