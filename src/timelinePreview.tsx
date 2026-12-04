import { renderToStaticMarkup } from "react-dom/server";
import { Journey } from "./components/Journey";
import { yearOf, type JourneyStation } from "./profile";
import { LanguageContext, UI_TEXTS } from "./texts";

/**
 * Preview page of the image tool for the journey. For every station and every variant it shows the journey with that
 * single station and the variant as its image, rendered with the real component and the real stylesheet of the site in
 * frames of 390 and 1440 px. The person judges head, hands and the cut-out there before approving a variant. The page is
 * a local tool in German, like the messages of the tool; it is written into the folder from `TIMELINE_DIR` and never
 * becomes part of the site.
 */

/** Widths of the frames: smartphone and desktop. */
export const PREVIEW_FRAMES = [
  { width: 390, height: 760 },
  { width: 1440, height: 720 },
] as const;

export interface PreviewItemVariant {
  id: string;
  status: "draft" | "approved";
  /** Messages of the checks; empty if the image meets every requirement. */
  problems: string[];
  model: string;
  prompt: string;
  /** Address of the image in the preview folder, or `null` if its file is missing. */
  image: string | null;
}

export interface PreviewItem {
  /** Record ID of the station, as the image tool names it. */
  record: string;
  station: JourneyStation;
  variants: PreviewItemVariant[];
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** In the preview the button "Frag mich dazu" has no chat to fill, so preparing a question does nothing there. */
export function ignoreQuestion(): void {}

/**
 * One frame: the journey inside the same structure of containers as on the site, so that the container queries, the
 * sticky block, the mask and the label "KI-Bild" apply exactly as there.
 */
export function previewFrame(station: JourneyStation, stylesheet: string): string {
  const body = renderToStaticMarkup(
    <LanguageContext.Provider value="de">
      <div className="app">
        <div className="frame">
          <div className="chat">
            <main className="main">
              <div className="scroll">
                <div className="col">
                  <div className="view" data-view="profil">
                    <section className="profile">
                      <Journey stations={[station]} approvedName={null} visible={false} onPrefill={ignoreQuestion} />
                    </section>
                  </div>
                </div>
              </div>
            </main>
          </div>
        </div>
      </div>
    </LanguageContext.Provider>,
  );
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><link rel="stylesheet" href="${escapeHtml(stylesheet)}"></head><body>${body}</body></html>`;
}

const PAGE_STYLE = [
  "body{margin:0;background:#0e0f13;color:#e8eaed;font:15px/24px system-ui,sans-serif}",
  "main{padding:24px}",
  "h1{font-size:28px;line-height:36px;margin:0 0 8px}",
  "h2{font-size:20px;line-height:28px;margin:40px 0 8px;padding-top:24px;border-top:1px solid #2b2d34}",
  "h3{font-size:16px;line-height:24px;margin:24px 0 8px}",
  "p,li{color:#9aa0a6}",
  ".frames{display:flex;gap:24px;align-items:flex-start;overflow-x:auto;padding-bottom:8px}",
  "figure{margin:0}",
  "figcaption{font-size:12px;color:#9aa0a6}",
  "iframe{display:block;border:1px solid #2b2d34;background:#0e0f13}",
  ".problems li{color:#f28b82}",
].join("");

function statusText(variant: PreviewItemVariant): string {
  const status = variant.status === "approved" ? "freigegeben" : "Entwurf";
  return `${status} · ${variant.problems.length === 0 ? "Prüfung bestanden" : "Prüfung nicht bestanden"}`;
}

function variantSection(item: PreviewItem, variant: PreviewItemVariant, stylesheet: string): string {
  const problems = variant.problems.length === 0 ? "" : `<ul class="problems">${variant.problems.map((problem) => `<li>${escapeHtml(problem)}</li>`).join("")}</ul>`;
  const { image } = variant;
  const frames =
    image === null
      ? ""
      : `<div class="frames">${PREVIEW_FRAMES.map(
          ({ width, height }) =>
            `<figure><figcaption>${width} px</figcaption><iframe title="Variante ${variant.id} bei ${width} px" data-width="${width}" width="${width}" height="${height}" srcdoc="${escapeHtml(previewFrame({ ...item.station, image }, stylesheet))}"></iframe></figure>`,
        ).join("")}</div>`;
  return [
    `<article class="variant" data-variant="${variant.id}" data-status="${variant.status}">`,
    `<h3>Variante ${variant.id} · ${statusText(variant)}</h3>`,
    problems,
    frames,
    `<details><summary>Modell und Prompt</summary><p>Modell „${escapeHtml(variant.model)}“</p><p>${escapeHtml(variant.prompt)}</p></details>`,
    "</article>",
  ].join("");
}

/** The whole preview page for the given stations; `stylesheet` is the address of the copied stylesheet of the site. */
export function renderTimelinePreview(items: readonly PreviewItem[], stylesheet = "styles.css"): string {
  const kinds = UI_TEXTS.de.journey.kinds;
  const stations = items
    .map((item) => {
      const end = item.station.to === undefined ? "heute" : yearOf(item.station.to);
      const heading = `<h2>Station ${escapeHtml(item.record)} · ${kinds[item.station.kind]} · ${yearOf(item.station.from)}–${end}</h2>`;
      const variants = item.variants.length === 0 ? "<p>Noch keine Variante. Die Station erscheint auf der Seite als Text ohne Bild.</p>" : item.variants.map((variant) => variantSection(item, variant, stylesheet)).join("");
      return `<section class="station" data-station="${escapeHtml(item.record)}">${heading}${variants}</section>`;
    })
    .join("");
  const intro =
    "Jede Variante mit den Styles der Zeitleiste bei 390 und 1440 px. Kopf und Hände müssen vollständig zu sehen sein, die Freistellung ohne Farbrand. Freigeben oder verwerfen jeweils einzeln über den Skill profile-timeline.";
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="robots" content="noindex, nofollow"><title>Vorschau der Bilder der Reise</title><style>${PAGE_STYLE}</style></head><body><main><h1>Vorschau der Bilder der Reise</h1><p>${intro}</p>${stations === "" ? "<p>Keine Station mit Art (kind) in den Lebenslaufdaten.</p>" : stations}</main></body></html>`;
}
