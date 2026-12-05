import { afterEach, beforeEach, describe, expect, mock, spyOn, test } from "bun:test";
import { readFileSync } from "node:fs";
import { act, type ReactNode } from "react";
import type { Root } from "react-dom/client";
import { Journey, activeIndex, progressColor, stationLabel, stationYears, LAPSE_MS, PROGRAMMATIC_SCROLL_MS, READING_LINE, SWIPE_PX } from "../src/components/Journey";
import { ProfileView } from "../src/components/ProfileView";
import { EXAMPLE_NAME } from "../src/demoData";
import type { Language } from "../src/language";
import { EMPTY_PROFILE, FACT_IDS, journeyImageAddress, MAX_SAMPLES, MAX_STATION_SKILLS, MAX_STATIONS, MAX_STRENGTHS, orderStations, parsePublicProfile, PROFILE_ATTRIBUTE, profileFor, readProfile, sampleProfile, sourceHost, yearOf, type JourneyStation, type ProfileContent, type PublicProfile } from "../src/profile";
import { EXAMPLE_START_NAME, type StartName } from "../src/startName";
import { LanguageContext, UI_TEXTS } from "../src/texts";
import { buttonByText, click, element, registerDom, typeInto, unregisterDom, visibleView, wait } from "./dom";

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
  const show = (content: ReactNode) => act(async () => mounted.render(<LanguageContext.Provider value={language}>{content}</LanguageContext.Provider>));
  await show(node);
  return { container, rerender: show };
}

async function renderApp(startName: StartName = EXAMPLE_START_NAME, replyDelayMs = 0, profile: PublicProfile | null = null) {
  const { App } = await import("../src/App");
  return (await render(<App demoMode="normal" language="de" startName={startName} profile={profile} replyDelayMs={replyDelayMs} />)).container;
}

/** Fictional stations: one with an image, one in a single year without image and skills, one ongoing with an image. */
const STATIONS: JourneyStation[] = [
  { id: "a", kind: "school", title: "Abschluss A", place: "Schule A", from: "2000-08", to: "2009-06", text: "Text A", skills: ["Neugier"], image: "./reise-a.webp", chat: true },
  { id: "b", kind: "study", title: "Studium B", place: "Hochschule B", from: "2009-10", to: "2009-12", text: "Text B", skills: [], chat: true },
  { id: "c", kind: "job", title: "Beruf C", place: "Firma C", from: "2010-01", text: "Text C", skills: ["Python", "Scrum"], image: "./reise-c.webp", chat: true },
];

const PROFILE: ProfileContent = {
  sample: false,
  name: "Anna Muster",
  facts: {},
  strengths: [],
  samples: [],
  stations: [],
};

/**
 * Fictional public profile of a CV file of your own, as the build delivers it: evidence and a work sample approved for
 * the chat, evidence and a work sample without that approval, and a work sample without any details.
 */
const OWN: PublicProfile = {
  role: "Projektleitung",
  location: "Musterstadt",
  summary: "Fiktiv: Leitung von Softwareprojekten.",
  facts: { role: "Projektleitung", languages: "Deutsch" },
  strengths: [
    { title: "Teams führen", text: "Acht Personen.", evidence: { title: "Musterwerk AG", chat: true } },
    { title: "Planung", evidence: { title: "Umzug", chat: false } },
    { title: "Prüfung" },
  ],
  samples: [
    { title: "Umzug", summary: "Rechenzentrum", year: 2023, role: "Projektleitung", contribution: "Plan aufgestellt.", result: "Kein Ausfall.", source: "https://example.org/umzug", chat: true },
    { title: "Werkzeug", summary: "Planung", contribution: "Gebaut.", chat: false },
  ],
  stations: [],
};

/**
 * Fictional stations of a CV file of your own, as the build delivers them: neutral IDs, an approved AI image at the
 * second station and a chat approval only at the first one.
 */
const OWN_STATIONS: JourneyStation[] = [
  { id: "station-1", kind: "study", title: "Studium", place: "Hochschule, Musterstadt", from: "2012-10", to: "2016-09", text: "Fiktiv: Informatik.", skills: ["Planung"], chat: true },
  { id: "station-2", kind: "job", title: "Projektleitung", place: "Musterwerk AG", from: "2016-10", text: "Fiktiv: Leitung.", skills: [], image: "./journey-0123abcd.png", chat: false },
];

function stationsOf(container: ParentNode) {
  return Array.from(container.querySelectorAll<HTMLElement>(".station"));
}

function activeTitle(container: ParentNode) {
  return element(container, ".station.on h3").textContent;
}

function dots(container: ParentNode) {
  return Array.from(container.querySelectorAll<HTMLButtonElement>(".station-dot"));
}

async function press(target: HTMLElement, key: string) {
  await act(async () => {
    target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  });
}

async function pointer(target: HTMLElement, type: "pointerdown" | "pointerup" | "pointercancel", x = 0, y = 0) {
  await act(async () => {
    target.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, bubbles: true }));
  });
}

async function fire(target: EventTarget, type: string) {
  await act(async () => {
    target.dispatchEvent(new Event(type));
  });
}

/** Waits until a condition holds, at most `timeout` milliseconds. */
async function until(condition: () => boolean, timeout = 2000) {
  const end = Date.now() + timeout;
  while (!condition()) {
    if (Date.now() > end) throw new Error("Bedingung nicht erreicht.");
    await wait(5);
  }
}

/** Gives an element a fixed box, as the browser would measure it. */
function setBox(target: Element, box: { top?: number; bottom?: number; left?: number; right?: number }) {
  const { top = 0, bottom = 0, left = 0, right = 0 } = box;
  target.getBoundingClientRect = () => ({ top, bottom, left, right, x: left, y: top, width: right - left, height: bottom - top, toJSON: () => ({}) }) as DOMRect;
}

/** Makes the browser report reduced motion; returns a function that undoes it. */
function reduceMotion() {
  const spy = spyOn(window, "matchMedia").mockImplementation((query: string) => ({ matches: query === "(prefers-reduced-motion: reduce)" }) as MediaQueryList);
  return () => spy.mockRestore();
}

describe("Profildaten", () => {
  test("das Beispielprofil hat in beiden Sprachen dieselben Einträge, Arten und Zeiten, nur die Texte unterscheiden sich", () => {
    const shape = (profile: ProfileContent) => ({
      facts: Object.keys(profile.facts),
      strengths: profile.strengths.map((strength) => [strength.evidence?.title, strength.evidence?.chat]),
      samples: profile.samples.map((sample) => [sample.title, sample.year, sample.chat, Object.keys(sample)]),
      stations: profile.stations.map((station) => [station.id, station.kind, station.from, station.to, station.skills.length, station.image]),
    });
    expect(shape(sampleProfile("en"))).toEqual(shape(sampleProfile("de")));
    const german = sampleProfile("de");
    expect(german).toMatchObject({ sample: true, name: EXAMPLE_NAME, role: "Projektleitung Software", location: "Beispielstadt" });
    expect(Object.keys(german.facts)).toEqual([...FACT_IDS]);
    expect(german.strengths).toHaveLength(MAX_STRENGTHS);
    expect(german.samples).toHaveLength(MAX_SAMPLES);
    // Only AI images from the image skill may appear in the journey; the sample has none and stays text with years.
    expect(german.stations.every((station) => station.image === undefined)).toBe(true);
    expect(orderStations(german.stations)).toEqual(german.stations);
  });

  test("eine eigene Datei zeigt nur ihr öffentliches Profil samt ihren Stationen; ohne eigene Datei erscheint das Beispielprofil", () => {
    expect(profileFor("de", EXAMPLE_START_NAME)).toEqual(sampleProfile("de"));
    // Even data handed in by mistake never replaces the marked sample profile.
    expect(profileFor("de", EXAMPLE_START_NAME, OWN)).toEqual(sampleProfile("de"));
    expect(profileFor("en", { kind: "approved", displayName: "Anna Muster" })).toEqual({ ...PROFILE });
    expect(profileFor("de", { kind: "neutral" })).toEqual({ ...PROFILE, name: null });
    expect(profileFor("de", { kind: "approved", displayName: "Anna Muster" }, OWN)).toEqual({ ...PROFILE, ...OWN });
    expect(profileFor("en", { kind: "neutral" }, EMPTY_PROFILE)).toEqual({ ...PROFILE, name: null });
    expect(profileFor("de", { kind: "neutral" }, { ...OWN, stations: OWN_STATIONS })).toEqual({ ...PROFILE, ...OWN, name: null, stations: OWN_STATIONS });
  });

  test("Stationen der öffentlichen Daten brauchen neutrale ID, Art, Titel, Ort, Beginn und Text; Bilder nur aus dem eigenen Build", () => {
    expect(parsePublicProfile({ ...OWN, stations: OWN_STATIONS })).toEqual({ ...OWN, stations: OWN_STATIONS });
    const open: JourneyStation = { id: "station-3", kind: "school", title: "Abitur", place: "Schule", from: "2004-08", text: "Text", skills: [], chat: false };
    const valid = { ...open, to: "2012-06" };
    const parsed = parsePublicProfile({
      ...OWN,
      stations: [
        valid,
        { ...valid, title: "Doppelt" },
        { ...valid, id: "station-geheim-id" },
        { ...valid, id: "station-0" },
        { ...valid, id: 4 },
        { ...valid, id: "station-5", kind: "GEHEIM-ART" },
        { ...valid, id: "station-6", title: " " },
        { ...valid, id: "station-7", place: 1 },
        { ...valid, id: "station-8", from: "2004-13" },
        { ...valid, id: "station-9", text: "" },
        "GEHEIM",
        {
          ...valid,
          id: "station-10",
          to: "2001-01",
          skills: ["Python", " ", 3, ...Array.from({ length: 20 }, (_, index) => `F${index}`)],
          image: "https://example.org/GEHEIM.png",
          chat: "ja",
          ref: "GEHEIM-ID",
        },
        { ...valid, id: "station-11", to: "Mai", skills: "Python", image: "./journey-0123abcd.webp" },
        { ...valid, id: "station-12", image: "./journey-89abcdef.png" },
      ],
    });
    // An end before the start and an invalid end are dropped; the station then counts as ongoing.
    expect(parsed.stations).toEqual([
      valid,
      { ...open, id: "station-10", skills: ["Python", ...Array.from({ length: MAX_STATION_SKILLS - 1 }, (_, index) => `F${index}`)] },
      { ...open, id: "station-11" },
      { ...valid, id: "station-12", image: "./journey-89abcdef.png" },
    ]);
    expect(JSON.stringify(parsed)).not.toContain("GEHEIM");
    const many = Array.from({ length: MAX_STATIONS + 5 }, (_, index) => ({ ...valid, id: `station-${index + 1}` }));
    expect(parsePublicProfile({ stations: many }).stations).toHaveLength(MAX_STATIONS);
    expect(journeyImageAddress("0123abcd")).toBe("./journey-0123abcd.png");
    expect(() => journeyImageAddress("../geheim")).toThrow("acht Hexadezimalziffern");
  });

  test("öffentliche Profildaten behalten nur bekannte, gültige Felder, höchstens drei Stärken und zwei Arbeitsproben", () => {
    expect(parsePublicProfile(OWN)).toEqual(OWN);
    expect(parsePublicProfile(JSON.parse(JSON.stringify(OWN)))).toEqual(OWN);
    for (const broken of [null, "Profil", 3, [OWN], {}]) expect(parsePublicProfile(broken)).toEqual(EMPTY_PROFILE);
    const parsed = parsePublicProfile({
      role: "  ",
      location: 7,
      summary: "Text",
      name: "GEHEIM-NAME",
      facts: { role: "Rolle", available: "", workMode: ["GEHEIM"], languages: "Deutsch", salary: "GEHEIM" },
      strengths: [{ title: "A", text: 1, evidence: { title: "" } }, { text: "ohne Titel" }, "GEHEIM", { title: "B", evidence: { title: "Beleg", chat: "ja" } }, { title: "C" }, { title: "D" }],
      samples: [
        { title: "Ohne Text" },
        { title: "P", summary: "S", year: 2023.5, role: "", source: "javascript:alert(1)", chat: 1, id: "GEHEIM-ID" },
        { title: "Q", summary: "S", year: 2020, source: "http://example.org/" },
        { title: "R", summary: "S" },
      ],
    });
    expect(parsed).toEqual({
      summary: "Text",
      facts: { role: "Rolle", languages: "Deutsch" },
      strengths: [{ title: "A" }, { title: "B", evidence: { title: "Beleg", chat: false } }, { title: "C" }],
      samples: [
        { title: "P", summary: "S", chat: false },
        { title: "Q", summary: "S", year: 2020, chat: false },
      ],
      stations: [],
    });
    expect(JSON.stringify(parsed)).not.toContain("GEHEIM");
    expect([sourceHost("https://example.org/umzug"), sourceHost("kein Link")]).toEqual(["example.org", "kein Link"]);
  });

  test("das öffentliche Profil steht als JSON am Wurzelelement; fehlt es oder ist es kaputt, gilt keines", () => {
    const root = document.createElement("div");
    expect(readProfile(root)).toBeNull();
    root.setAttribute(PROFILE_ATTRIBUTE, "{kaputt");
    expect(readProfile(root)).toBeNull();
    root.setAttribute(PROFILE_ATTRIBUTE, JSON.stringify(OWN));
    expect(readProfile(root)).toEqual(OWN);
    expect(PROFILE_ATTRIBUTE).toBe("data-profile");
  });

  test("die Reise folgt dem Beginn: Schule, dann Ausbildung oder Studium, dann alle weiteren Stationen", () => {
    const job = { ...STATIONS[2], id: "job", from: "2015-01" };
    const study = { ...STATIONS[1], id: "study", from: "2010-10" };
    const training = { ...STATIONS[1], id: "training", kind: "apprenticeship" as const, from: "2010-10" };
    const school = { ...STATIONS[0], id: "school", from: "2001-08" };
    const sameMonthJob = { ...STATIONS[2], id: "same", from: "2010-10" };
    expect(orderStations([job, sameMonthJob, study, school, training]).map((station) => station.id)).toEqual(["school", "study", "training", "same", "job"]);
    expect(yearOf("2013-10")).toBe("2013");
  });

  test("Jahre und Etiketten einer Station", () => {
    const labels = UI_TEXTS.de.journey;
    expect(stationYears(STATIONS[0], labels)).toBe("2000 – 2009");
    expect(stationYears(STATIONS[1], labels)).toBe("2009");
    expect(stationYears(STATIONS[2], labels)).toBe("seit 2010");
    expect(stationYears(STATIONS[2], UI_TEXTS.en.journey)).toBe("since 2010");
    expect(stationLabel(STATIONS[0], labels)).toBe("Schule · Abschluss");
    expect(stationLabel(STATIONS[1], labels)).toBe("Studium");
    expect(stationLabel(STATIONS[2], labels)).toBe("Beruf · Heute");
    expect(stationLabel({ ...STATIONS[1], kind: "apprenticeship" }, UI_TEXTS.en.journey)).toBe("Apprenticeship");
  });

  test("die Bezeichnungen über Stärken und Arbeitsproben nennen ihre Anzahl", () => {
    expect([1, 2, 3, 4].map((count) => UI_TEXTS.de.profile.strengths(count))).toEqual(["Eine Stärke, belegt", "Zwei Stärken, belegt", "Drei Stärken, belegt", "4 Stärken, belegt"]);
    expect([1, 2].map((count) => UI_TEXTS.de.profile.samples(count))).toEqual(["Eine Arbeitsprobe", "Zwei Arbeitsproben"]);
    expect([1, 3].map((count) => UI_TEXTS.en.profile.strengths(count))).toEqual(["One strength, with evidence", "Three strengths, with evidence"]);
    expect([1, 2].map((count) => UI_TEXTS.en.profile.samples(count))).toEqual(["One work sample", "Two work samples"]);
  });

  test("Fragen, Belege und Alternativtexte gibt es auf Deutsch und Englisch", () => {
    const { de, en } = UI_TEXTS;
    expect([de.profile.evidence("Atlas"), en.profile.evidence("Atlas")]).toEqual(["Beleg: Atlas", "Evidence: Atlas"]);
    expect([de.profile.evidenceQuestion("Teams führen", "Atlas"), en.profile.evidenceQuestion("Leading teams", "Atlas")]).toEqual([
      "Wie zeigt sich „Teams führen“ bei Atlas?",
      "How does “Leading teams” show at Atlas?",
    ]);
    expect([de.profile.sampleQuestion("Atlas"), en.profile.sampleQuestion("Atlas")]).toEqual(["Wie wurde das Projekt „Atlas“ umgesetzt?", "How was the project “Atlas” built?"]);
    expect([de.journey.stationQuestion("Abitur"), en.journey.stationQuestion("Abitur")]).toEqual(["Erzähl mir mehr über deine Station „Abitur“.", "Tell me more about your station “Abitur”."]);
    expect([de.journey.dot(1, 4, "Abitur"), en.journey.dot(1, 4, "Abitur")]).toEqual(["Station 1 von 4: Abitur", "Station 1 of 4: Abitur"]);
    expect([de.journey.imageAlt("Anna Muster", "Abitur"), en.journey.imageAlt("Anna Muster", "Abitur")]).toEqual([
      "Porträt von Anna Muster in der Station Abitur",
      "Portrait of Anna Muster at the station Abitur",
    ]);
    expect([de.journey.since("2022"), en.journey.since("2022")]).toEqual(["seit 2022", "since 2022"]);
    expect([de.profile.source("example.org"), en.profile.source("example.org")]).toEqual(["Quelle: example.org", "Source: example.org"]);
    expect([de.profile.sampleAsk, en.profile.sampleAsk]).toEqual(["Wie wurde dieses Projekt umgesetzt?", "How was this project built?"]);
    expect(Object.keys(en.profile.details)).toEqual(Object.keys(de.profile.details));
    // Both languages name the same fields and kinds.
    expect(Object.keys(en.profile.facts)).toEqual(Object.keys(de.profile.facts));
    expect(Object.keys(en.journey.kinds)).toEqual(Object.keys(de.journey.kinds));
  });

  test("Lesehöhe, Fortschrittsfarben und Zeiten", () => {
    expect(activeIndex([100, 300, 600], 280, false)).toBe(0);
    expect(activeIndex([-500, 200, 600], 280, false)).toBe(1);
    expect(activeIndex([-500, 200, 600], 280, true)).toBe(2);
    expect(progressColor(0)).toBe("rgb(66 133 244)");
    expect(progressColor(1)).toBe("rgb(155 114 203)");
    expect(progressColor(0.5)).toBe("rgb(111 124 224)");
    expect({ LAPSE_MS, PROGRAMMATIC_SCROLL_MS, SWIPE_PX, READING_LINE }).toEqual({ LAPSE_MS: 3000, PROGRAMMATIC_SCROLL_MS: 1000, SWIPE_PX: 40, READING_LINE: 0.35 });
  });
});

describe("Hauptprofil", () => {
  test("zeigt Beispieldaten mit Pille, Name, Zielrolle, Kurzprofil, vier Fakten, drei Stärken, zwei Arbeitsproben und der Reise", async () => {
    const { container } = await render(<ProfileView profile={sampleProfile("de")} portrait={null} approvedName={null} visible onPrefill={() => {}} />);
    expect(element(container, ".profile-head").className).toBe("profile-head");
    expect(container.querySelector(".profile-figure")).toBeNull();
    expect(element(container, ".pill").textContent).toBe("Beispieldaten");
    expect(element(container, ".pill .dot-sample").getAttribute("aria-hidden")).toBe("true");
    expect(element(container, "h1").textContent).toBe("Max Beispiel");
    expect(element(container, ".profile-role").textContent).toBe("Projektleitung Software · Beispielstadt");
    expect(element(container, ".profile-summary").textContent).toStartWith("Fiktives Profil:");
    expect(element(container, ".profile-ask").textContent).toBe("Im Chat fragen");
    expect(element(container, ".facts").getAttribute("aria-label")).toBe("Eckdaten");
    expect(Array.from(container.querySelectorAll(".fact"), (fact) => [element(fact, "dt").textContent, element(fact, "dd").textContent])).toEqual([
      ["Zielrolle", "Projektleitung Software"],
      ["Verfügbar", "ab 01.03.2027"],
      ["Arbeitsweise", "Hybrid, Beispielstadt"],
      ["Sprachen", "Deutsch, Englisch"],
    ]);
    expect(Array.from(container.querySelectorAll(".proof-label"), (label) => label.textContent)).toEqual(["Drei Stärken, belegt", "Zwei Arbeitsproben"]);
    expect(Array.from(container.querySelectorAll(".strength"), (strength) => [element(strength, ".strength-number").textContent, element(strength, "h3").textContent])).toEqual([
      ["01", "Teams führen"],
      ["02", "Aus Daten Werkzeuge bauen"],
      ["03", "Abläufe automatisieren"],
    ]);
    expect(element(container, ".evidence").textContent).toBe("Beleg: Beispiel GmbH → – Frage im Chat vorbereiten");
    expect(element(container, ".evidence-text").className).toBe("nojs evidence-text");
    expect(Array.from(container.querySelectorAll(".work"), (work) => [element(work, "b").textContent, element(work, ".work-sub").textContent])).toEqual([
      ["Atlas", "Kartenwerkzeug · 2024"],
      ["Notizfluss", "Kommandozeile · 2023"],
    ]);
    // Every work sample opens its details with role, contribution and result from its row, the summary of a <details>.
    const atlas = element(container, ".work");
    expect(element(atlas, "details > summary.work-row b").textContent).toBe("Atlas");
    expect(element(atlas, "details").hasAttribute("open")).toBe(false);
    expect(Array.from(atlas.querySelectorAll(".work-details dt"), (label) => label.textContent)).toEqual(["Meine Rolle", "Mein Beitrag", "Ergebnis"]);
    expect(element(atlas, ".work-details dd").textContent).toBe("Projektleitung und Entwicklung");
    expect(element(atlas, ".work-ask").textContent).toBe("Wie wurde dieses Projekt umgesetzt? → – Atlas");
    // The sample profile names no external address.
    expect(container.querySelector(".work-source")).toBeNull();
    // No cards: the profile uses neither the card classes of the other areas nor their surfaces.
    expect(container.querySelector(".sc, .sample, .note, .cards")).toBeNull();
    // Heading levels: name, the labels of strengths and work samples and the journey, then strengths and stations.
    expect(Array.from(container.querySelectorAll("h1, h2, h3"), (heading) => heading.tagName)).toEqual(["H1", "H2", "H3", "H3", "H3", "H2", "H2", "H3", "H3", "H3", "H3"]);
    expect(element(container, ".journey h2").textContent).toBe("Von der Schule bis heute");
    expect(stationsOf(container).map((station) => element(station, "h3").textContent)).toEqual(["Abitur", "B. Sc. Informatik", "Softwareentwicklung", "Projektleitung"]);
  });

  test("fehlende Felder entfallen ohne Lücke, die übrigen Fakten rücken zusammen, ohne Fakten entfällt die Zeile samt Linie", async () => {
    const partial: ProfileContent = {
      ...PROFILE,
      location: "Beispielstadt",
      facts: { languages: "Deutsch", role: "Projektleitung" },
      strengths: [{ title: "Ohne Beleg", text: "Text" }],
    };
    const { container, rerender } = await render(<ProfileView profile={partial} portrait={null} approvedName="Anna Muster" visible onPrefill={() => {}} />);
    expect(container.querySelector(".pill")).toBeNull();
    expect(element(container, ".profile-role").textContent).toBe("Beispielstadt");
    expect(container.querySelector(".profile-summary")).toBeNull();
    expect(Array.from(container.querySelectorAll(".fact dt"), (label) => label.textContent)).toEqual(["Zielrolle", "Sprachen"]);
    expect(Array.from(container.querySelectorAll(".proof-label"), (label) => label.textContent)).toEqual(["Eine Stärke, belegt"]);
    expect(container.querySelector(".evidence, .evidence-text, .works, .journey")).toBeNull();

    const many: ProfileContent = {
      ...PROFILE,
      strengths: [],
      samples: [1, 2, 3].map((number) => ({ title: `Probe ${number}`, summary: "Untertitel", chat: false })),
    };
    await rerender(<ProfileView profile={many} portrait={null} approvedName={null} visible onPrefill={() => {}} />);
    expect(container.querySelector(".profile-role, .facts, .strengths")).toBeNull();
    expect(Array.from(container.querySelectorAll(".work b"), (title) => title.textContent)).toEqual(["Probe 1", "Probe 2"]);
    // Without year, details and chat approval a work sample is a plain row: no details, no empty block, no question.
    expect(Array.from(container.querySelectorAll(".work-sub"), (subtitle) => subtitle.textContent)).toEqual(["Untertitel", "Untertitel"]);
    expect(container.querySelector(".work details, .work-ask, .work-toggle")).toBeNull();

    await rerender(<ProfileView profile={{ ...PROFILE, name: null }} portrait={null} approvedName={null} visible onPrefill={() => {}} />);
    expect(element(container, "h1").textContent).toBe("Profil");
    expect(container.querySelector(".facts, .proof, .journey")).toBeNull();
    expect(element(container, ".profile-intro").children).toHaveLength(2);
  });

  test("ein Porträt steht neben dem Namen, mit Alternativtext nur bei freigegebenem Namen", async () => {
    const { container, rerender } = await render(<ProfileView profile={sampleProfile("de")} portrait="./portrait-0123abcd.webp" approvedName={null} visible onPrefill={() => {}} />);
    expect(element(container, ".profile-head").className).toBe("profile-head with-figure");
    expect(element(container, ".profile-head").firstElementChild?.className).toBe("profile-figure");
    expect(element(container, ".profile-figure img").getAttribute("src")).toBe("./portrait-0123abcd.webp");
    expect(element(container, ".profile-figure img").getAttribute("alt")).toBe("");

    await rerender(<ProfileView profile={PROFILE} portrait="./portrait-0123abcd.webp" approvedName="Anna Muster" visible onPrefill={() => {}} />);
    expect(element(container, ".profile-figure img").getAttribute("alt")).toBe("Porträt von Anna Muster mit offenen Händen");
  });

  test("Knöpfe und Belege bereiten Fragen vor, ohne selbst etwas zu senden", async () => {
    const prefill = mock((question: string) => question);
    const { container } = await render(<ProfileView profile={sampleProfile("en")} portrait={null} approvedName={null} visible onPrefill={prefill} />, "en");
    await click(element(container, ".profile-ask"));
    await click(element(container, ".evidence"));
    await click(container.querySelectorAll<HTMLButtonElement>(".work-ask")[1]);
    await click(element(container, ".station-ask"));
    expect(prefill.mock.calls.map(([question]) => question)).toEqual([
      "Who is behind this site?",
      "How does “Leading teams” show at Beispiel GmbH?",
      "How was the project “Notizfluss” built?",
      "Tell me more about your station “A levels (Abitur)”.",
    ]);
  });
});

describe("Profil aus einer eigenen Datei", () => {
  test("zeigt Zielrolle, Stärken mit Beleg und Arbeitsproben mit Rolle, Beitrag und Ergebnis ohne leere Blöcke", async () => {
    const prefill = mock((question: string) => question);
    const { container } = await render(<ProfileView profile={{ ...PROFILE, ...OWN }} portrait={null} approvedName="Anna Muster" visible onPrefill={prefill} />);
    expect(container.querySelector(".pill, .journey")).toBeNull();
    expect(element(container, ".profile-role").textContent).toBe("Projektleitung · Musterstadt");
    expect(Array.from(container.querySelectorAll(".fact dt"), (label) => label.textContent)).toEqual(["Zielrolle", "Sprachen"]);
    expect(Array.from(container.querySelectorAll(".proof-label"), (label) => label.textContent)).toEqual(["Drei Stärken, belegt", "Zwei Arbeitsproben"]);

    // Strengths: text and evidence only where present; a question only for evidence approved for the chat.
    const [lead, plan, check] = Array.from(container.querySelectorAll<HTMLElement>(".strength"));
    expect(element(lead, ".evidence").textContent).toBe("Beleg: Musterwerk AG → – Frage im Chat vorbereiten");
    expect(plan.querySelector("p, .evidence")).toBeNull();
    expect(element(plan, ".evidence-text").className).toBe("evidence-text");
    expect(element(plan, ".evidence-text").textContent).toBe("Beleg: Umzug");
    expect(check.querySelector("p, .evidence, .evidence-text")).toBeNull();

    // Work samples: details with role, contribution, result and source; the question only with the chat approval.
    const [move, tool] = Array.from(container.querySelectorAll<HTMLElement>(".work"));
    expect(element(move, ".work-sub").textContent).toBe("Rechenzentrum · 2023");
    expect(Array.from(move.querySelectorAll(".work-details dt"), (label) => label.textContent)).toEqual(["Meine Rolle", "Mein Beitrag", "Ergebnis"]);
    expect(Array.from(move.querySelectorAll(".work-details dd"), (value) => value.textContent)).toEqual(["Projektleitung", "Plan aufgestellt.", "Kein Ausfall."]);
    const source = element<HTMLAnchorElement>(move, ".work-source");
    expect([source.getAttribute("href"), source.target, source.rel, source.textContent]).toEqual(["https://example.org/umzug", "_blank", "noopener noreferrer", "Quelle: example.org ↗ (öffnet in einem neuen Tab)"]);
    expect(element(tool, ".work-sub").textContent).toBe("Planung");
    expect(Array.from(tool.querySelectorAll(".work-details dt"), (label) => label.textContent)).toEqual(["Mein Beitrag"]);
    expect(tool.querySelector(".work-source, .work-ask")).toBeNull();

    await click(element(container, ".evidence"));
    await click(element(move, ".work-ask"));
    expect(prefill.mock.calls.map(([question]) => question)).toEqual(["Wie zeigt sich „Teams führen“ bei Musterwerk AG?", "Wie wurde das Projekt „Umzug“ umgesetzt?"]);
  });

  test("zeigt die freigegebenen Stationen als Reise, das freigegebene KI-Bild an seiner Station und „Frag mich dazu“ nur mit Chat-Freigabe", async () => {
    const prefill = mock((question: string) => question);
    const { container } = await render(<ProfileView profile={{ ...PROFILE, stations: OWN_STATIONS }} portrait={null} approvedName="Anna Muster" visible onPrefill={prefill} />);
    expect(element(container, ".journey h2").textContent).toBe("Von der Schule bis heute");
    const [study, job] = stationsOf(container);
    expect(Array.from([study, job], (station) => [element(station, ".station-kind").textContent, element(station, "h3").textContent, element(station, ".station-place").textContent])).toEqual([
      ["Studium", "Studium", "Hochschule, Musterstadt · 2012 – 2016"],
      ["Beruf · Heute", "Projektleitung", "Musterwerk AG · seit 2016"],
    ]);
    // Only the station approved for the chat has the link; the other one never shows it.
    expect(study.querySelector(".station-ask")).not.toBeNull();
    expect(job.querySelector(".station-ask")).toBeNull();
    // The first station has no image: the block shows only year and kind, the text of every station stays complete.
    expect(container.querySelector(".journey-frame, .ai-tag")).toBeNull();
    expect(element(container, ".journey-meta").textContent).toBe("Studium");
    expect(element(job, ".station-text").textContent).toBe("Fiktiv: Leitung.");
    // The image lies at the station it belongs to and appears with "KI-Bild" once that station is active.
    await click(dots(container)[1]);
    expect(Array.from(container.querySelectorAll(".journey-frame img"), (image) => image.getAttribute("src"))).toEqual(["./journey-0123abcd.png"]);
    expect(element(container, ".journey-frame img.on").getAttribute("src")).toBe("./journey-0123abcd.png");
    expect(element(container, ".journey-frame img.on").getAttribute("alt")).toBe("Porträt von Anna Muster in der Station Projektleitung");
    expect(element(container, ".journey-meta").textContent).toBe("KI-BildBeruf · Heute");
    await click(element(study, ".station-ask"));
    expect(prefill.mock.calls.map(([question]) => question)).toEqual(["Erzähl mir mehr über deine Station „Studium“."]);
  });

  test("eine Arbeitsprobe ohne Details, aber mit Chat-Freigabe bietet die Frage direkt unter ihrer Zeile an", async () => {
    const profile: ProfileContent = { ...PROFILE, samples: [{ title: "Kurz", summary: "Nur Chat", chat: true }] };
    const { container } = await render(<ProfileView profile={profile} portrait={null} approvedName={null} visible onPrefill={() => {}} />, "en");
    const work = element(container, ".work");
    expect(work.querySelector("details")).toBeNull();
    expect(Array.from(work.children, (child) => child.className)).toEqual(["work-row", "work-ask"]);
    expect(element(work, ".work-ask").textContent).toBe("How was this project built? → – Kurz");
  });

  test("in der Seite öffnet „Wie wurde dieses Projekt umgesetzt?“ den Chat mit editierbarer Frage, ohne zu senden", async () => {
    const container = await renderApp({ kind: "approved", displayName: "Anna Muster" }, 0, OWN);
    await click(buttonByText(element(container, "nav"), "Profil"));
    const profile = visibleView(container);
    expect(element(profile, "h1").textContent).toBe("Anna Muster");
    expect(profile.textContent).not.toContain(EXAMPLE_NAME);
    await click(element(profile, ".work-ask"));
    expect(visibleView(container).getAttribute("data-view")).toBe("chat");
    const input = element<HTMLInputElement>(container, ".cm input");
    expect(input.value).toBe("Wie wurde das Projekt „Umzug“ umgesetzt?");
    expect(document.activeElement === input).toBe(true);
    await wait(30);
    expect(container.querySelector(".u, article.a")).toBeNull();
  });
});

describe("Reise „Von der Schule bis heute“", () => {
  test("jede Station ist Text mit Etikett, Titel, Ort und Jahren, Kurztext und Fähigkeiten; nur die aktive bietet „Frag mich dazu“", async () => {
    const { container } = await render(<Journey stations={STATIONS} approvedName={null} visible onPrefill={() => {}} />);
    expect(element(container, ".journey-eyebrow").textContent).toBe("Profil · Meine Reise");
    expect(element(container, ".stations-line").getAttribute("aria-label")).toBe("Stationen");
    const [first, second, third] = stationsOf(container);
    expect(first.className).toBe("station on");
    expect(element(first, ".station-kind").textContent).toBe("Schule · Abschluss");
    expect(element(first, ".station-place").textContent).toBe("Schule A · 2000 – 2009");
    expect(element(first, ".station-text").textContent).toBe("Text A");
    expect(element(first, ".station-skills").textContent).toBe("Fähigkeiten: Neugier");
    expect(element(first, ".station-ask").textContent).toBe("Frag mich dazu");
    expect(second.className).toBe("station");
    expect(second.querySelector(".station-skills")).toBeNull();
    // The link keeps its space at every station; the stylesheet shows it only at the active one (stylesheet test).
    expect(container.querySelectorAll(".station-ask")).toHaveLength(3);
    expect(element(third, ".station-place").textContent).toBe("Firma C · seit 2010");
    expect(dots(container).map((dot) => dot.getAttribute("aria-label"))).toEqual(["Station 1 von 3: Abschluss A", "Station 2 von 3: Studium B", "Station 3 von 3: Beruf C"]);
    expect(dots(container).map((dot) => dot.getAttribute("aria-current"))).toEqual(["step", null, null]);
    expect(buttonByText(container, "Zeitraffer").className).toBe("btn2 lapse");
  });

  test("ein Punkt wählt seine Station: Bild, Jahr und Art wechseln links, der Fortschritt läuft bis dorthin", async () => {
    const { container } = await render(<Journey stations={STATIONS} approvedName="Anna Muster" visible onPrefill={() => {}} />);
    // The active first station has an image: it carries "KI-Bild" and, with an approved name, an alternative text.
    const images = Array.from(container.querySelectorAll<HTMLImageElement>(".journey-frame img"));
    expect(images.map((image) => [image.getAttribute("src"), image.className, image.getAttribute("alt")])).toEqual([
      ["./reise-a.webp", "on", "Porträt von Anna Muster in der Station Abschluss A"],
      ["./reise-c.webp", "", ""],
    ]);
    expect(element(container, ".journey-year .spec").textContent).toBe("2000");
    expect(element(container, ".journey-meta").textContent).toBe("KI-BildSchule · Abschluss");
    expect(container.querySelectorAll<HTMLElement>(".station-track[style]")).toHaveLength(0);

    // The second station has no image: the block shows only year and kind, without frame, label or gap.
    await click(dots(container)[1]);
    expect(activeTitle(container)).toBe("Studium B");
    expect(container.querySelector(".journey-frame, .ai-tag")).toBeNull();
    expect(element(container, ".journey-year").textContent).toBe("2009");
    expect(element(container, ".journey-meta").textContent).toBe("Studium");
    const tracks = Array.from(container.querySelectorAll<HTMLElement>(".station-track"), (track) => track.style.backgroundImage);
    expect(tracks).toEqual(["linear-gradient(rgb(66 133 244), rgb(155 114 203))", "", ""]);

    await click(dots(container)[2]);
    expect(element(container, ".journey-frame img.on").getAttribute("alt")).toBe("Porträt von Anna Muster in der Station Beruf C");
    expect(element(container, ".journey-meta").textContent).toBe("KI-BildBeruf · Heute");
    expect(Array.from(container.querySelectorAll<HTMLElement>(".station-track"), (track) => track.style.backgroundImage)).toEqual([
      "linear-gradient(rgb(66 133 244), rgb(111 124 224))",
      "linear-gradient(rgb(111 124 224), rgb(155 114 203))",
      "",
    ]);
  });

  test("ohne freigegebenen Namen bleiben die Bilder dekorativ; ein Bild, das nicht lädt, entfällt still", async () => {
    const { container } = await render(<Journey stations={STATIONS} approvedName={null} visible onPrefill={() => {}} />);
    expect(element(container, ".journey-frame img.on").getAttribute("alt")).toBe("");
    await fire(container.querySelectorAll(".journey-frame img")[1], "error");
    expect(container.querySelectorAll(".journey-frame img")).toHaveLength(1);
    await fire(element(container, ".journey-frame img"), "error");
    expect(container.querySelector(".journey-frame, .ai-tag, img")).toBeNull();
    expect(element(container, ".journey-year").textContent).toBe("2000");
    expect(stationsOf(container)).toHaveLength(3);
  });

  test("Pfeiltasten wechseln die Station; auf einem Punkt folgt der Fokus, an den Enden bleibt die Station stehen", async () => {
    const { container } = await render(<Journey stations={STATIONS} approvedName={null} visible onPrefill={() => {}} />);
    const [first, second] = dots(container);
    first.focus();
    await press(first, "ArrowRight");
    expect(activeTitle(container)).toBe("Studium B");
    expect(document.activeElement === second).toBe(true);
    await press(second, "ArrowLeft");
    await press(first, "ArrowLeft");
    expect(activeTitle(container)).toBe("Abschluss A");
    expect(document.activeElement === first).toBe(true);
    await press(first, "Enter");
    expect(activeTitle(container)).toBe("Abschluss A");

    // On another element of the journey the keys change the station as well, and focus stays where it is.
    const lapse = buttonByText(container, "Zeitraffer");
    lapse.focus();
    for (let step = 0; step < 3; step += 1) await press(lapse, "ArrowRight");
    expect(activeTitle(container)).toBe("Beruf C");
    expect(document.activeElement === lapse).toBe(true);
  });

  test("Wischen über das Bild wechselt die Station, kurze oder senkrechte Bewegungen nicht", async () => {
    const { container } = await render(<Journey stations={STATIONS} approvedName={null} visible onPrefill={() => {}} />);
    const visual = element(container, ".journey-visual");
    await pointer(visual, "pointerdown", 200, 100);
    await pointer(visual, "pointerup", 120, 110);
    expect(activeTitle(container)).toBe("Studium B");
    await pointer(visual, "pointerdown", 100, 100);
    await pointer(visual, "pointerup", 180, 100);
    expect(activeTitle(container)).toBe("Abschluss A");
    await pointer(visual, "pointerdown", 200, 100);
    await pointer(visual, "pointerup", 170, 100);
    await pointer(visual, "pointerdown", 200, 100);
    await pointer(visual, "pointerup", 140, 200);
    await pointer(visual, "pointerup", 0, 100);
    await pointer(visual, "pointerdown", 200, 100);
    await pointer(visual, "pointercancel");
    await pointer(visual, "pointerup", 0, 100);
    expect(activeTitle(container)).toBe("Abschluss A");
  });

  test("der Zeitraffer springt nacheinander durch alle Stationen, zeigt „Pause“ und endet an der letzten", async () => {
    const { container } = await render(<Journey stations={STATIONS} approvedName={null} visible onPrefill={() => {}} lapseMs={30} />);
    await click(dots(container)[2]);
    const lapse = element<HTMLButtonElement>(container, ".lapse");
    await click(lapse);
    // It always starts at the first station.
    expect(activeTitle(container)).toBe("Abschluss A");
    expect(lapse.textContent).toBe("Pause");
    await until(() => activeTitle(container) === "Studium B");
    await until(() => activeTitle(container) === "Beruf C");
    expect(lapse.textContent).toBe("Pause");
    await until(() => lapse.textContent === "Zeitraffer");
    expect(activeTitle(container)).toBe("Beruf C");
  });

  test("jede Bedienung von Hand hält den Zeitraffer an: „Pause“, ein Punkt, eine Pfeiltaste oder das Verlassen der Ansicht", async () => {
    const view = (visible: boolean) => <Journey stations={STATIONS} approvedName={null} visible={visible} onPrefill={() => {}} lapseMs={60_000} />;
    const { container, rerender } = await render(view(true));
    const lapse = element<HTMLButtonElement>(container, ".lapse");
    await click(lapse);
    await click(lapse);
    expect(lapse.textContent).toBe("Zeitraffer");
    await click(lapse);
    await click(dots(container)[1]);
    expect(lapse.textContent).toBe("Zeitraffer");
    await click(lapse);
    await press(lapse, "ArrowRight");
    expect(lapse.textContent).toBe("Zeitraffer");
    await click(lapse);
    await rerender(view(false));
    expect(lapse.textContent).toBe("Zeitraffer");
  });

  test("bei reduzierter Bewegung springt der Zeitraffer-Knopf nur eine Station weiter und spielt nicht ab", async () => {
    const restore = reduceMotion();
    try {
      const { container } = await render(<Journey stations={STATIONS} approvedName={null} visible onPrefill={() => {}} lapseMs={10} />);
      const lapse = element<HTMLButtonElement>(container, ".lapse");
      await click(lapse);
      expect(activeTitle(container)).toBe("Studium B");
      await wait(40);
      expect(activeTitle(container)).toBe("Studium B");
      expect(lapse.textContent).toBe("Zeitraffer");
      await click(lapse);
      await click(lapse);
      expect(activeTitle(container)).toBe("Abschluss A");
    } finally {
      restore();
    }
  });

  test("mit nur einer Station gibt es keinen Zeitraffer und einen Punkt", async () => {
    const { container } = await render(<Journey stations={[STATIONS[1]]} approvedName={null} visible onPrefill={() => {}} />);
    expect(container.querySelector(".lapse")).toBeNull();
    expect(dots(container)).toHaveLength(1);
    await press(dots(container)[0], "ArrowRight");
    expect(activeTitle(container)).toBe("Studium B");
  });
});

describe("Reise beim Scrollen", () => {
  /** The journey inside a scroll area with measured boxes; `stacked` puts the block above the stations as on a phone. */
  async function scrolling(stacked: boolean, visible = true) {
    const view = (shown: boolean) => (
      <div className="scroll">
        <Journey stations={STATIONS} approvedName={null} visible={shown} onPrefill={() => {}} lapseMs={60_000} />
      </div>
    );
    const rendered = await render(view(visible));
    const scroller = element(rendered.container, ".scroll");
    const scrollTo = mock((options?: ScrollToOptions) => options);
    scroller.scrollTo = scrollTo as unknown as typeof scroller.scrollTo;
    setBox(scroller, { top: 100, bottom: 900 });
    // Far from the end of the scroll area unless a test scrolls there.
    Object.defineProperty(scroller, "scrollHeight", { configurable: true, value: 3000 });
    Object.defineProperty(scroller, "clientHeight", { configurable: true, value: 800 });
    Object.defineProperty(scroller, "scrollTop", { configurable: true, writable: true, value: 0 });
    setBox(element(rendered.container, ".journey-visual"), stacked ? { left: 24, right: 366, bottom: 240 } : { left: 0, right: 440, bottom: 500 });
    setBox(element(rendered.container, ".stations-line"), { left: stacked ? 24 : 496 });
    const stations = stationsOf(rendered.container);
    const place = (tops: number[]) => tops.forEach((top, index) => setBox(stations[index], { top }));
    return { ...rendered, scroller, scrollTo, place, show: (shown: boolean) => rendered.rerender(view(shown)) };
  }

  test("aktiv ist die Station, deren Oberkante die Leselinie bei 35 % der sichtbaren Höhe überschritten hat", async () => {
    const { container, scroller, place } = await scrolling(false);
    // Reading line: 100 + 800 × 0.35 = 380.
    place([200, 390, 800]);
    await fire(scroller, "scroll");
    expect(activeTitle(container)).toBe("Abschluss A");
    place([-300, 370, 800]);
    await fire(scroller, "scroll");
    expect(activeTitle(container)).toBe("Studium B");
  });

  test("auf schmalen Bildschirmen beginnt die Lesefläche unter dem stehenden Block, am Ende ist die letzte Station aktiv", async () => {
    const { container, scroller, place } = await scrolling(true);
    // Below the block at 240: 240 + 660 × 0.35 = 471.
    place([-300, 400, 800]);
    await fire(scroller, "scroll");
    expect(activeTitle(container)).toBe("Studium B");
    place([-300, 480, 800]);
    await fire(scroller, "scroll");
    expect(activeTitle(container)).toBe("Abschluss A");
    scroller.scrollTop = 2200;
    await fire(scroller, "scroll");
    expect(activeTitle(container)).toBe("Beruf C");
  });

  test("Punkte scrollen ihre Station unter den Block; dieses Scrollen hält nichts an und wählt keine andere Station", async () => {
    const { container, scroller, scrollTo, place } = await scrolling(true);
    place([150, 400, 700]);
    await click(dots(container)[2]);
    // Target: 700 − 100 below the scroll top, minus the block (240 − 100) and 24px gap.
    expect(scrollTo.mock.calls.at(-1)?.[0]).toEqual({ top: 436, behavior: "smooth" });
    await fire(scroller, "scroll");
    expect(activeTitle(container)).toBe("Beruf C");

    // A wheel or a dragging finger is an operation by hand even right after the jump: the station follows again.
    await fire(scroller, "wheel");
    await fire(scroller, "scroll");
    expect(activeTitle(container)).toBe("Studium B");
    await click(dots(container)[2]);
    await fire(scroller, "touchmove");
    await fire(scroller, "scroll");
    expect(activeTitle(container)).toBe("Studium B");
  });

  test("Scrollen von Hand hält den Zeitraffer an; bei reduzierter Bewegung springt der Bereich ohne Animation", async () => {
    const { container, scroller, scrollTo, place } = await scrolling(false);
    place([150, 600, 900]);
    const lapse = element<HTMLButtonElement>(container, ".lapse");
    await click(lapse);
    expect(lapse.textContent).toBe("Pause");
    expect(scrollTo.mock.calls.at(-1)?.[0]).toEqual({ top: 26, behavior: "smooth" });
    await fire(scroller, "wheel");
    expect(lapse.textContent).toBe("Zeitraffer");
    await click(lapse);
    await fire(scroller, "touchmove");
    expect(lapse.textContent).toBe("Zeitraffer");

    const restore = reduceMotion();
    try {
      await click(dots(container)[1]);
      expect(scrollTo.mock.calls.at(-1)?.[0]).toEqual({ top: 476, behavior: "auto" });
    } finally {
      restore();
    }
  });

  test("eine verborgene Reise folgt dem Scrollen nicht", async () => {
    const { container, scroller, place, show } = await scrolling(false, false);
    place([-300, -200, 100]);
    await fire(scroller, "scroll");
    expect(activeTitle(container)).toBe("Abschluss A");
    await show(true);
    await fire(scroller, "scroll");
    expect(activeTitle(container)).toBe("Beruf C");
    await show(false);
    place([200, 600, 900]);
    await fire(scroller, "scroll");
    expect(activeTitle(container)).toBe("Beruf C");
  });
});

describe("Profil in der Seite", () => {
  test("„Im Chat fragen“ öffnet den Chat mit einer editierbaren Frage und sendet nichts", async () => {
    const container = await renderApp();
    await click(buttonByText(element(container, "nav"), "Profil"));
    expect(element(visibleView(container), ".profile h1").textContent).toBe("Max Beispiel");
    // The profile has no input field of its own; the button brings the chat with its field.
    expect(container.querySelector(".cm")).toBeNull();
    await click(element(visibleView(container), ".profile-ask"));

    expect(visibleView(container).getAttribute("data-view")).toBe("chat");
    expect(buttonByText(element(container, "nav"), "Chat").getAttribute("aria-current")).toBe("page");
    const input = element<HTMLInputElement>(container, ".cm input");
    expect(input.value).toBe("Wer steckt hinter dieser Seite?");
    expect(document.activeElement === input).toBe(true);
    expect([input.selectionStart, input.selectionEnd]).toEqual([input.value.length, input.value.length]);
    await wait(30);
    expect(container.querySelector(".u, article.a")).toBeNull();
    expect(element(container, ".hero h1").textContent).toBe("Hallo, ich bin Max Beispiel.");

    // The question stays editable and is sent only on request, as edited.
    await typeInto(input, "Wer steckt hinter dieser Seite? Kurz bitte.");
    await click(element(container, ".send"));
    expect(element(container, ".u").textContent).toBe("Wer steckt hinter dieser Seite? Kurz bitte.");
    expect(input.value).toBe("");
  });

  test("„Frag mich dazu“ bereitet eine Frage zur aktiven Station vor, auch während eine Antwort lädt", async () => {
    const container = await renderApp(EXAMPLE_START_NAME, 60_000);
    await typeInto(element<HTMLInputElement>(container, ".cm input"), "Woran arbeitest du gerade?");
    await click(element(container, ".send"));
    await click(buttonByText(element(container, "nav"), "Profil"));
    const profile = visibleView(container);
    await click(dots(profile)[1]);
    await click(element(profile, ".station.on .station-ask"));
    expect(visibleView(container).getAttribute("data-view")).toBe("chat");
    expect(element<HTMLInputElement>(container, ".cm input").value).toBe("Erzähl mir mehr über deine Station „B. Sc. Informatik“.");
    expect(element<HTMLButtonElement>(container, ".send").disabled).toBe(true);
    expect(container.querySelectorAll(".u")).toHaveLength(1);
  });

  test("mit eigener Datei ohne freigegebene Profilfelder zeigt das Profil nur den Namen, ohne Pille, Fakten und Reise", async () => {
    const container = await renderApp({ kind: "neutral" });
    await click(buttonByText(element(container, "nav"), "Profil"));
    const profile = visibleView(container);
    expect(element(profile, "h1").textContent).toBe("Profil");
    expect(profile.querySelector(".pill, .facts, .proof, .journey, img")).toBeNull();
    expect(profile.textContent).not.toContain(EXAMPLE_NAME);
  });
});

describe("Stylesheet des Profils", () => {
  const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
  /** Body of the first rule with exactly this selector, optionally inside a block such as a container query. */
  function rule(selector: string, scope = css): string {
    const start = scope.indexOf(`${selector} {\n`);
    if (start === -1) throw new Error(`Regel fehlt: ${selector}`);
    return scope.slice(start + selector.length + 3, scope.indexOf("}", start)).trim();
  }
  function block(query: string): string {
    const start = css.indexOf(`${query} {\n`);
    if (start === -1) throw new Error(`Block fehlt: ${query}`);
    return css.slice(start, css.indexOf("\n}\n", start));
  }

  test("Inhaltsbreite 1040px, Kopf mit 40px Abstand, Name in Outfit 600 mit 56/62 px, auf dem Handy 36/42 px", () => {
    expect(rule('.scroll > .col:has(> .view[data-view="profil"]:not(.off))')).toBe("max-width: 1040px;");
    expect(rule(".profile")).toContain("padding: 40px 0 64px;");
    expect(rule(".profile h1")).toBe("margin: 0;\n  font-size: 56px;\n  font-weight: 600;\n  line-height: 62px;\n  letter-spacing: -0.035em;\n  overflow-wrap: anywhere;");
    expect(rule("  .profile h1", block("@container profile (max-width: 559px)"))).toBe("font-size: 36px;\n    line-height: 42px;");
    expect(rule(".profile-figure img")).toContain("mask-image: linear-gradient(#000 90%, transparent);");
    expect(rule("  .profile-figure img", block("@container profile (min-width: 560px)"))).toContain("height: 300px;");
    expect(rule("  .profile-head.with-figure", block("@container profile (min-width: 560px)"))).toContain("grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);");
  });

  test("die Reise hat Linie, Abstände, einen stehenden Block und Bilder, die in höchstens 400 ms überblenden, bei reduzierter Bewegung gar nicht", () => {
    expect(rule(".journey")).toBe("margin-top: 72px;\n  padding-top: 48px;\n  border-top: 1px solid var(--border);");
    const wide = block("@container profile (min-width: 900px)");
    expect(rule("  .journey-body", wide)).toBe("grid-template-columns: 440px minmax(0, 1fr);\n    align-items: start;\n    gap: 56px;");
    expect(rule("  .journey-visual", wide)).toBe("position: sticky;\n    top: 26px;");
    const narrow = block("@container profile (max-width: 899px)");
    expect(rule("  .journey-visual", narrow)).toContain("position: sticky;\n    top: 0;");
    expect(rule("  .journey-frame", narrow)).toContain("width: 180px;");
    expect(rule(".journey-frame")).toContain("aspect-ratio: 3 / 2;");
    expect(rule(".journey-frame img")).toContain("transition: opacity 400ms ease;");
    expect(css).toContain("@media (prefers-reduced-motion: reduce) {\n  .journey-frame img {\n    transition: none;\n  }\n}");
  });

  test("Stationen sind Text auf einer Linie; inaktive werden nur über die Farbe gedimmt, nie über die Deckkraft", () => {
    expect(rule(".station")).toBe("position: relative;\n  padding-left: 36px;\n  color: var(--mfg);");
    expect(rule(".station-track")).toContain("left: 7px;\n  width: 2px;\n  background: var(--border);");
    expect(rule(".station-dot")).toContain("width: 16px;\n  height: 16px;");
    expect(rule(".station-dot")).toContain("border: 2px solid var(--bs);");
    expect(rule(".station.on .station-dot")).toBe("border-color: var(--primary);\n  background: var(--primary);\n  box-shadow: 0 0 0 6px rgb(66 133 244 / 22%);");
    expect(rule(".stations-line")).toContain("gap: 56px;");
    expect(rule(".station:not(.on) .station-ask")).toBe("visibility: hidden;");
    const profileCss = css.slice(css.indexOf('/* "Profil"'), css.indexOf('/* States "Lädt"'));
    expect(profileCss).not.toMatch(/opacity: 0\.|border-radius: 18px|background: var\(--surface\)/);
  });
});
