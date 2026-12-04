import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import type { JourneyStation } from "../src/profile";
import { ignoreQuestion, PREVIEW_FRAMES, previewFrame, renderTimelinePreview, type PreviewItem } from "../src/timelinePreview";
import { registerDom, unregisterDom } from "./dom";

// The preview page of the image tool with fictional stations and variants.
beforeEach(() => registerDom());
afterEach(async () => unregisterDom());

const STATION: JourneyStation = { id: "schule", kind: "school", title: "Abitur <Muster>", place: "Musterschule", from: "2004-08", to: "2013-06", text: "Fiktiv.", skills: ["Neugier"], chat: true };
const ITEMS: PreviewItem[] = [
  {
    record: "schule",
    station: STATION,
    variants: [
      { id: "v-000000000001", status: "approved", problems: [], model: "platzhalter-silhouette-1", prompt: "Prompt mit <Zeichen> & \"Anführung\"", image: "./v-000000000001.png" },
      { id: "v-000000000002", status: "draft", problems: ["Über dem Kopf fehlt Luft."], model: "bildmodell-1", prompt: "Prompt", image: "./v-000000000002.png" },
      { id: "v-000000000003", status: "draft", problems: ["Die Datei fehlt oder weicht von der Prüfsumme im Manifest ab."], model: "bildmodell-1", prompt: "Prompt", image: null },
    ],
  },
  { record: "heute", station: { ...STATION, id: "heute", kind: "job", title: "Projektleitung", from: "2018-04", to: undefined }, variants: [] },
];

function parse(html: string): Document {
  return new DOMParser().parseFromString(html, "text/html");
}

describe("Vorschau der Bilder der Reise", () => {
  test("jede Station mit Art, Jahren und ihren Varianten samt Status, Prüfung, Modell und Prompt", () => {
    const page = parse(renderTimelinePreview(ITEMS));
    expect(page.documentElement.lang).toBe("de");
    expect(page.querySelector('meta[name="robots"]')?.getAttribute("content")).toBe("noindex, nofollow");
    expect(Array.from(page.querySelectorAll("h2"), (heading) => heading.textContent)).toEqual(["Station schule · Schule · Abschluss · 2004–2013", "Station heute · Beruf · 2018–heute"]);
    expect(Array.from(page.querySelectorAll("h3"), (heading) => heading.textContent)).toEqual([
      "Variante v-000000000001 · freigegeben · Prüfung bestanden",
      "Variante v-000000000002 · Entwurf · Prüfung nicht bestanden",
      "Variante v-000000000003 · Entwurf · Prüfung nicht bestanden",
    ]);
    expect(Array.from(page.querySelectorAll(".problems li"), (item) => item.textContent)).toEqual(["Über dem Kopf fehlt Luft.", "Die Datei fehlt oder weicht von der Prüfsumme im Manifest ab."]);
    expect(page.querySelector('[data-variant="v-000000000001"] details')?.textContent).toBe('Modell und PromptModell „platzhalter-silhouette-1“Prompt mit <Zeichen> & "Anführung"');
    expect(page.querySelector('[data-station="heute"]')?.textContent).toContain("Noch keine Variante. Die Station erscheint auf der Seite als Text ohne Bild.");
    // The page loads nothing from other servers.
    expect(renderTimelinePreview(ITEMS)).not.toMatch(/https?:\/\//);
  });

  test("je Variante mit Bild zwei Rahmen bei 390 und 1440 px mit der Zeitleiste der Seite; ohne Datei keiner", () => {
    const page = parse(renderTimelinePreview(ITEMS, "stil.css"));
    const frames = Array.from(page.querySelectorAll<HTMLIFrameElement>("iframe"));
    expect(frames.map((frame) => [frame.closest("article")?.getAttribute("data-variant"), frame.getAttribute("data-width"), frame.getAttribute("width"), frame.getAttribute("height")])).toEqual([
      ["v-000000000001", "390", "390", "760"],
      ["v-000000000001", "1440", "1440", "720"],
      ["v-000000000002", "390", "390", "760"],
      ["v-000000000002", "1440", "1440", "720"],
    ]);
    expect(PREVIEW_FRAMES.map((frame) => frame.width)).toEqual([390, 1440]);
    const inner = parse(frames[0].getAttribute("srcdoc") ?? "");
    expect(inner.querySelector('link[rel="stylesheet"]')?.getAttribute("href")).toBe("stil.css");
    // The same containers as on the site, so the container queries of the journey apply.
    expect(inner.querySelector(".app > .frame > .chat > .main > .scroll > .col > .view[data-view='profil'] > section.profile > section.journey")).not.toBeNull();
    expect(inner.querySelector(".journey-frame img.on")?.getAttribute("src")).toBe("./v-000000000001.png");
    expect(inner.querySelector(".ai-tag")?.textContent).toBe("KI-Bild");
    expect(inner.querySelector(".station h3")?.textContent).toBe("Abitur <Muster>");
    expect(page.querySelector('[data-variant="v-000000000003"] iframe')).toBeNull();
  });

  test("ohne Station mit Art sagt die Seite das; der Rahmen nimmt standardmäßig styles.css", () => {
    expect(parse(renderTimelinePreview([])).querySelector("main")?.textContent).toContain("Keine Station mit Art (kind) in den Lebenslaufdaten.");
    expect(parse(renderTimelinePreview(ITEMS)).querySelector("iframe")?.getAttribute("srcdoc")).toContain('<link rel="stylesheet" href="styles.css">');
    expect(previewFrame({ ...STATION, image: "./v-1.png" }, 'a"b.css')).toContain('href="a&quot;b.css"');
    // There is no chat in the preview: preparing a question changes nothing.
    expect(ignoreQuestion()).toBeUndefined();
  });
});
