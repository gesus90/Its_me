import type { Language } from "./language";
import { captionsAddress, dashboardPoster, mapAnimation, mapAnimationStill, mapImage, SAMPLE_VIDEO } from "./sampleMedia";
import type { StartName } from "./startName";

/** Kinds of media a project can carry. Their number and order are free; the list shows only images, GIFs and videos. */
export const MEDIA_KINDS = ["image", "gif", "video", "code", "embed"] as const;
export type MediaKind = (typeof MEDIA_KINDS)[number];

interface MediumBase {
  /** Stable ID of the medium within its project. */
  id: string;
  /** Caption below the medium in the detail panel; without one the line is omitted. */
  caption?: string;
}

/** An image or screenshot. The alternative text is required for its approval. */
export interface ImageMedium extends MediumBase {
  kind: "image";
  src: string;
  alt: string;
}

/** A GIF: it runs only in the detail panel; the list and reduced motion show its first frame (`still`). */
export interface GifMedium extends MediumBase {
  kind: "gif";
  src: string;
  still: string;
  alt: string;
}

/** A video: in the list its poster with a play button, in the panel it starts only on a click, muted, with controls. */
export interface VideoMedium extends MediumBase {
  kind: "video";
  src: string;
  /** MIME type of the source, for example `video/webm`. */
  type: string;
  poster: string;
  alt: string;
  /** Length in seconds, shown as "0:24". */
  duration: number;
  /** Caption track, if there is one. */
  captions?: { src: string; language: Language; label: string };
}

/** Code, shown only in the detail panel as text with a language label and a copy button. */
export interface CodeMedium extends MediumBase {
  kind: "code";
  /** Name of the language for the label, for example "TypeScript". */
  language: string;
  code: string;
}

/**
 * An embedded page, shown only in the detail panel. It loads nothing until the visitor presses "Laden"; the host on the
 * surface is derived from the https address, so the display and the target always match.
 */
export interface EmbedMedium extends MediumBase {
  kind: "embed";
  url: string;
  /** Accessible name of the embedded page. */
  title: string;
}

export type ProjectMedium = ImageMedium | GifMedium | VideoMedium | CodeMedium | EmbedMedium;
/** Media that can stand in the title place of the list: the first approved image, GIF or video (as its poster). */
export type CoverMedium = ImageMedium | GifMedium | VideoMedium;

/** A link of a project: a label and an https address. It opens in a new tab. */
export interface ProjectLink {
  label: string;
  url: string;
}

/**
 * A project as the "Projekte" view, the detail panel, work samples of the profile and source cards of the chat show it.
 * Only approved projects reach the site, and each of their media only with an approval of its own; whatever is missing is
 * omitted without a gap. The ID is stable, so every place opens the same detail view.
 */
export interface Project {
  id: string;
  title: string;
  summary: string;
  /** Own role, for the label in the list and "Meine Rolle" in the panel. */
  role?: string;
  /** A year is never required; the order of the projects follows the data, not the year. */
  year?: number;
  skills: string[];
  contribution?: string;
  result?: string;
  links: ProjectLink[];
  media: ProjectMedium[];
  /** `true` only if the project is approved for the public chat; only then the panel offers "Im Chat fragen". */
  chat: boolean;
}

/** Content of the "Projekte" view. */
export interface ProjectsContent {
  /** `true` for the fictional sample projects, which carry the "Beispieldaten" pill. */
  sample: boolean;
  projects: Project[];
}

const PLACEHOLDER: Record<Language, string> = { de: "Platzhalter", en: "Placeholder" };

const ATLAS_CODE: Record<Language, string> = {
  de: [
    "// Legende aus den sichtbaren Kartenebenen erzeugen",
    "export function legende(ebenen: Ebene[]): Eintrag[] {",
    "  return ebenen",
    "    .filter((ebene) => ebene.sichtbar)",
    "    .map((ebene) => ({ name: ebene.name, farbe: ebene.farbe }));",
    "}",
  ].join("\n"),
  en: [
    "// Build the legend from the visible map layers",
    "export function legend(layers: Layer[]): Entry[] {",
    "  return layers",
    "    .filter((layer) => layer.visible)",
    "    .map((layer) => ({ name: layer.name, colour: layer.colour }));",
    "}",
  ].join("\n"),
};

const NOTES_CODE: Record<Language, string> = {
  de: [
    "// Notizen nach Schlagwort gruppieren",
    "export function gruppiere(notizen: Notiz[]) {",
    "  const map = new Map<string, Notiz[]>();",
    "  for (const n of notizen) {",
    "    for (const tag of n.tags) {",
    "      map.set(tag, [...(map.get(tag) ?? []), n]);",
    "    }",
    "  }",
    "  return map;",
    "}",
  ].join("\n"),
  en: [
    "// Group notes by tag",
    "export function group(notes: Note[]) {",
    "  const map = new Map<string, Note[]>();",
    "  for (const n of notes) {",
    "    for (const tag of n.tags) {",
    "      map.set(tag, [...(map.get(tag) ?? []), n]);",
    "    }",
    "  }",
    "  return map;",
    "}",
  ].join("\n"),
};

// Fictional sample projects. They appear only without a CV file of your own, marked with the "Beispieldaten" pill. Both
// languages have the same projects and media with the same IDs in the same order; only the texts differ. The three
// projects show the cases of the design: an image with several media, a project with only code and an embed (no image,
// no year), and a video without role, year or links.
const SAMPLE: Record<Language, Project[]> = {
  de: [
    {
      id: "atlas",
      title: "Atlas – Kartenwerkzeug",
      summary: "Erzeugt aus offenen Kartendaten druckfertige Stadtpläne. Läuft ohne Server auf dem eigenen Rechner.",
      role: "Entwicklung",
      year: 2024,
      skills: ["Python", "TypeScript"],
      contribution: "Karte, Legende und Export als A3-Plan umgesetzt.",
      result: "Ein Plan entsteht in unter einer Minute.",
      links: [
        { label: "Live-Demo", url: "https://example.org/atlas" },
        { label: "Quellcode", url: "https://example.org/atlas/code" },
      ],
      media: [
        { id: "karte", kind: "image", src: mapImage(PLACEHOLDER.de), alt: "Bildschirmfoto von Atlas: Stadtplan mit zwei Markierungen und der Gebietsauswahl", caption: "Karte mit Stadtplan und Legende, links die Gebietsauswahl." },
        { id: "export", kind: "gif", src: mapAnimation(PLACEHOLDER.de), still: mapAnimationStill(PLACEHOLDER.de), alt: "Animation: Eine Markierung wandert über die Karte, darunter füllt sich der Export", caption: "Der Export als A3-Plan läuft ohne Server." },
        { id: "legende", kind: "code", language: "TypeScript", code: ATLAS_CODE.de, caption: "Die Legende entsteht aus den sichtbaren Kartenebenen." },
        { id: "demo", kind: "embed", url: "https://example.org/atlas", title: "Live-Demo von Atlas", caption: "Die Live-Demo lädt erst nach einem Klick." },
      ],
      chat: true,
    },
    {
      id: "notizfluss",
      title: "Notizfluss",
      summary: "Ein Kommandozeilen-Programm, das Notizen liest, gruppiert und wieder auffindbar macht.",
      role: "Product Owner",
      skills: ["Scrum", "Python"],
      contribution: "Anforderungen mit dem Team geschnitten und die Gruppierung nach Schlagworten priorisiert.",
      result: "Im Team täglich genutzt, keine Notiz geht mehr verloren.",
      links: [
        { label: "Quellcode", url: "https://example.net/notizfluss/code" },
        { label: "Artikel dazu", url: "https://example.net/notizfluss" },
      ],
      media: [
        { id: "gruppieren", kind: "code", language: "TypeScript", code: NOTES_CODE.de, caption: "Notizen nach Schlagwort gruppieren." },
        { id: "artikel", kind: "embed", url: "https://example.net/notizfluss", title: "Artikel über Notizfluss" },
      ],
      chat: true,
    },
    {
      id: "auswertung",
      title: "Auswertung in Echtzeit",
      summary: "Ein Dashboard, das Kennzahlen aus mehreren Quellen zusammenführt, damit das Team früher reagiert.",
      skills: ["Teamführung", "Datenanalyse"],
      result: "Abweichungen fallen am selben Tag auf statt am Monatsende.",
      links: [],
      media: [
        {
          id: "dashboard",
          kind: "video",
          src: SAMPLE_VIDEO,
          type: "video/webm",
          poster: dashboardPoster(PLACEHOLDER.de),
          alt: "Video: Balken mit Kennzahlen steigen und fallen",
          duration: 4,
          captions: { src: captionsAddress(["Kennzahlen aus drei Quellen", "Die Balken folgen den neuen Werten"]), language: "de", label: "Deutsch" },
          caption: "Die Balken zeigen Kennzahlen aus drei Quellen.",
        },
      ],
      chat: true,
    },
  ],
  en: [
    {
      id: "atlas",
      title: "Atlas – map tool",
      summary: "Creates print-ready city maps from open map data. Runs without a server on your own computer.",
      role: "Development",
      year: 2024,
      skills: ["Python", "TypeScript"],
      contribution: "Built the map, the legend and the export as an A3 plan.",
      result: "A plan is ready in under a minute.",
      links: [
        { label: "Live demo", url: "https://example.org/atlas" },
        { label: "Source code", url: "https://example.org/atlas/code" },
      ],
      media: [
        { id: "karte", kind: "image", src: mapImage(PLACEHOLDER.en), alt: "Screenshot of Atlas: city map with two markers and the area selection", caption: "Map with city plan and legend, the area selection on the left." },
        { id: "export", kind: "gif", src: mapAnimation(PLACEHOLDER.en), still: mapAnimationStill(PLACEHOLDER.en), alt: "Animation: a marker moves across the map while the export fills up below", caption: "The export as an A3 plan runs without a server." },
        { id: "legende", kind: "code", language: "TypeScript", code: ATLAS_CODE.en, caption: "The legend is built from the visible map layers." },
        { id: "demo", kind: "embed", url: "https://example.org/atlas", title: "Live demo of Atlas", caption: "The live demo loads only after a click." },
      ],
      chat: true,
    },
    {
      id: "notizfluss",
      title: "Notizfluss",
      summary: "A command line program that reads notes, groups them and makes them easy to find again.",
      role: "Product owner",
      skills: ["Scrum", "Python"],
      contribution: "Split the requirements with the team and prioritised grouping by tags.",
      result: "Used daily by the team, no note gets lost any more.",
      links: [
        { label: "Source code", url: "https://example.net/notizfluss/code" },
        { label: "Article about it", url: "https://example.net/notizfluss" },
      ],
      media: [
        { id: "gruppieren", kind: "code", language: "TypeScript", code: NOTES_CODE.en, caption: "Group notes by tag." },
        { id: "artikel", kind: "embed", url: "https://example.net/notizfluss", title: "Article about Notizfluss" },
      ],
      chat: true,
    },
    {
      id: "auswertung",
      title: "Real-time analytics",
      summary: "A dashboard that brings together key figures from several sources, so the team can react earlier.",
      skills: ["Team leadership", "Data analysis"],
      result: "Deviations show up on the same day instead of at the end of the month.",
      links: [],
      media: [
        {
          id: "dashboard",
          kind: "video",
          src: SAMPLE_VIDEO,
          type: "video/webm",
          poster: dashboardPoster(PLACEHOLDER.en),
          alt: "Video: bars with key figures rise and fall",
          duration: 4,
          captions: { src: captionsAddress(["Key figures from three sources", "The bars follow the new values"]), language: "en", label: "English" },
          caption: "The bars show key figures from three sources.",
        },
      ],
      chat: true,
    },
  ],
};

/** The fictional sample projects in a language. */
export function sampleProjects(language: Language): Project[] {
  return SAMPLE[language];
}

/**
 * Projects for the "Projekte" view. Without a CV file of your own the marked sample projects appear. With a file of
 * your own only its approved projects appear; until the build provides them there are none, and the view shows a
 * neutral sentence with a way to the chat instead of an empty list.
 */
export function projectsFor(language: Language, startName: StartName, data: Project[] | null = null): ProjectsContent {
  if (startName.kind === "example") return { sample: true, projects: sampleProjects(language) };
  return { sample: false, projects: data ?? [] };
}

/** The project with this stable ID, or `undefined` if it is not among the shown projects. */
export function findProject(projects: readonly Project[], id: string): Project | undefined {
  return projects.find((project) => project.id === id);
}

/**
 * Host of an https address, for the surface of an embed ("von example.org"). It comes from the same address the frame
 * loads, so display and target always match. Any other scheme, such as `javascript:` or `http:`, gives an empty string
 * and never becomes a link or an embed.
 */
export function embedHost(address: string): string {
  const url = URL.parse(address);
  return url?.protocol === "https:" ? url.host : "";
}

/** Links with an https address; anything else is dropped. */
export function projectLinks(project: Project): ProjectLink[] {
  return project.links.filter((link) => embedHost(link.url) !== "");
}

/** Media that can be shown: an embed needs an https address, everything else is shown as it is. */
export function projectMedia(project: Project): ProjectMedium[] {
  return project.media.filter((medium) => medium.kind !== "embed" || embedHost(medium.url) !== "");
}

/** Whether a medium can stand in the title place of the list: an image, a GIF or a video. */
export function isCover(medium: ProjectMedium): medium is CoverMedium {
  return medium.kind === "image" || medium.kind === "gif" || medium.kind === "video";
}

/** The first image, GIF or video in `media`, or `undefined` if there is none (for example only code and an embed). */
export function coverOf(media: readonly ProjectMedium[]): CoverMedium | undefined {
  return media.find(isCover);
}

/** Address of the picture a cover medium shows in the list and in the preview strip: never the moving GIF or the video. */
export function stillOf(medium: CoverMedium): string {
  return medium.kind === "image" ? medium.src : medium.kind === "gif" ? medium.still : medium.poster;
}

/** The kinds of media in the order of their first appearance, for the note of a project without a picture. */
export function mediaKinds(media: readonly ProjectMedium[]): MediaKind[] {
  return [...new Set(media.map((medium) => medium.kind))];
}

/** Label of a project in the list: role and, if present, year ("Entwicklung · 2024"); empty without both. */
export function projectLabel(project: Project): string {
  return [project.role, project.year === undefined ? undefined : String(project.year)].filter((part) => part !== undefined).join(" · ");
}

/** Skills of the shown projects in the order of their first appearance. */
export function projectSkills(projects: readonly Project[]): string[] {
  return [...new Set(projects.flatMap((project) => project.skills))];
}

/** Projects that name this skill; all projects without a selection. */
export function projectsWithSkill(projects: readonly Project[], skill: string | null): Project[] {
  return skill === null ? [...projects] : projects.filter((project) => project.skills.includes(skill));
}

/** Whether the skill filter separates anything: at least one skill must show fewer projects than "Alle". */
export function filterSeparates(projects: readonly Project[]): boolean {
  return projectSkills(projects).some((skill) => projectsWithSkill(projects, skill).length < projects.length);
}

/** Length of a video as "0:24", "12:05" or "1:02:03". */
export function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = String(total % 60).padStart(2, "0");
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}` : `${minutes}:${rest}`;
}

/** Kinds of tokens the code block colours: keywords, function names, comments and everything else as plain text. */
export type CodeTokenKind = "keyword" | "function" | "comment" | "text";
export interface CodeToken {
  kind: CodeTokenKind;
  text: string;
}

const KEYWORDS = new Set([
  "as", "async", "await", "break", "case", "catch", "class", "const", "continue", "def", "default", "do", "elif", "else", "export", "extends", "false",
  "finally", "fn", "for", "from", "func", "function", "if", "import", "in", "interface", "let", "new", "null", "of", "pass", "return", "static",
  "switch", "this", "throw", "true", "try", "type", "undefined", "var", "while", "with", "yield",
]);

// One token at a time: a comment up to the end of the line (`//` or `#`), a string, a word or any other single character.
const TOKEN = /\/\/.*|#.*|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`|[A-Za-z_$][\w$]*|\s+|./g;

/**
 * Splits code into coloured tokens: keywords, names directly followed by an opening bracket (function names) and line
 * comments. It is a deliberately small highlighter for short samples, not a parser; the text stays exactly as written.
 */
export function highlightCode(code: string): CodeToken[] {
  const tokens: CodeToken[] = [];
  for (const match of code.matchAll(TOKEN)) {
    const text = match[0];
    const next = code.slice(match.index + text.length).trimStart();
    const kind: CodeTokenKind =
      text.startsWith("//") || text.startsWith("#") ? "comment" : KEYWORDS.has(text) ? "keyword" : /^[A-Za-z_$]/.test(text) && next.startsWith("(") ? "function" : "text";
    const last = tokens.at(-1);
    if (kind === "text" && last?.kind === "text") last.text += text;
    else tokens.push({ kind, text });
  }
  return tokens;
}
