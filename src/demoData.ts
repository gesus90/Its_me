import type { Language } from "./language";

/** An approved demo source that a demo answer is based on. */
export interface DemoSource {
  id: string;
  category: string;
  title: string;
  excerpt: string;
  body: string[];
  /**
   * Stable ID of the project this source describes. If the project is shown on the site, its source card opens the same
   * detail panel as the project list and shows its title picture; otherwise it stays a text source.
   */
  project?: string;
}

/**
 * A prepared demo answer. Citation markers such as `[1]` in the paragraphs
 * refer to the source at the same position in `sources`.
 */
export interface DemoAnswer {
  id: string;
  label: string;
  question: string;
  keywords: string[];
  paragraphs: string[];
  sources: DemoSource[];
}

export type SectionId = "kontakt";
/** Views of the start page. All of them live on the same page at `/`; the navigation only switches the visible view. */
export type ViewId = "chat" | "profil" | "projekte" | "erfahrungen" | SectionId;

export interface NavItem {
  id: ViewId;
  label: string;
}

/** Content of a navigation section next to the chat. */
export interface SectionContent {
  id: SectionId;
  eyebrow: string;
  title: string;
  text: string;
  items: { title: string; text: string }[];
  question: string;
}

/**
 * Fictional example name from the CV data template (`server/examples/cv.example.jsonl`). The start page and the sample
 * profile in the "Profil" view show it only without a CV file of your own, marked with the "Beispieldaten" pill.
 */
export const EXAMPLE_NAME = "Max Beispiel";

// Every language has the same views, answers, sources and areas with the same IDs in the same order. Only the texts
// differ, so a switch of language keeps the chat history and the open source and shows them in the new language.

export const NAV_ITEMS: Record<Language, NavItem[]> = {
  de: [
    { id: "chat", label: "Chat" },
    { id: "profil", label: "Profil" },
    { id: "projekte", label: "Projekte" },
    { id: "erfahrungen", label: "Erfahrungen" },
    { id: "kontakt", label: "Kontakt" },
  ],
  en: [
    { id: "chat", label: "Chat" },
    { id: "profil", label: "Profile" },
    { id: "projekte", label: "Projects" },
    { id: "erfahrungen", label: "Experience" },
    { id: "kontakt", label: "Contact" },
  ],
};

type SourceId = "site" | "prototype" | "privacy" | "profile" | "focus" | "atlas" | "notes" | "contact";

const SOURCES: Record<Language, Record<SourceId, DemoSource>> = {
  de: {
    site: {
      id: "its-me",
      category: "Projekt",
      title: "Its me!",
      excerpt: "Persönliche Website mit einem Chat als Startseite.",
      body: [
        "Die Startseite ist als Chat aufgebaut: Besucherinnen und Besucher stellen Fragen und erhalten Antworten mit Quellenangaben.",
        "In der ersten Ausbaustufe ist die Oberfläche ein klickbarer Prototyp. Fragen, Antworten und Quellen sind Beispieldaten.",
      ],
    },
    prototype: {
      id: "prototyp",
      category: "Notiz",
      title: "Prototyp mit Beispieldaten",
      excerpt: "Fragen, Antworten und Quellen sind vorbereitet und bleiben im Browser.",
      body: [
        "Der Prototyp stellt keine Anfragen an ein Sprachmodell. Alle Antworten stammen aus vorbereiteten Beispieldaten.",
        "So lassen sich Ablauf, Gestaltung und Quellenanzeige auf Handy, Tablet und Desktop prüfen, bevor echte Daten angebunden werden.",
      ],
    },
    privacy: {
      id: "datenschutz",
      category: "Richtlinie",
      title: "Datenschutz im Prototyp",
      excerpt: "Kein Tracking und kein gespeicherter Chatverlauf.",
      body: [
        "Die Demo verzichtet auf Tracking und speichert den Chatverlauf nicht. Nach dem Neuladen der Seite ist der Verlauf leer.",
        "Die Sprachwahl bleibt auf deinem Gerät.",
        "Bevor echte Quellen angebunden werden, werden Datenflüsse, externe Dienste, Protokollierung und Aufbewahrung geprüft.",
      ],
    },
    profile: {
      id: "kurzprofil",
      category: "Profil",
      title: "Kurzprofil (Beispiel)",
      excerpt: "Platzhalter für Werdegang und aktuelle Themen.",
      body: [
        "Dieser Eintrag ist ein Platzhalter. Das endgültige Profil wird erst mit freigegebenen Quellen ergänzt.",
        "Vorgesehen sind Werdegang, fachliche Schwerpunkte und aktuelle Themen.",
      ],
    },
    focus: {
      id: "schwerpunkte",
      category: "Profil",
      title: "Schwerpunkte (Beispiel)",
      excerpt: "Platzhalter für fachliche Schwerpunkte und Interessen.",
      body: ["Hier stehen später die fachlichen Schwerpunkte. Im Prototyp zeigt der Eintrag nur, wie eine Profilquelle aussieht."],
    },
    atlas: {
      id: "atlas",
      category: "Projekt",
      title: "Atlas – Kartenwerkzeug",
      excerpt: "Fiktives Beispielprojekt: druckfertige Stadtpläne aus offenen Kartendaten.",
      body: ["Ein fiktives Beispielprojekt mit Bild, GIF, Code und einer Einbettung.", "Seine Quellenkarte öffnet dieselbe Detailansicht wie die Projektliste."],
      project: "atlas",
    },
    notes: {
      id: "notizfluss",
      category: "Projekt",
      title: "Notizfluss",
      excerpt: "Fiktives Beispielprojekt: Notizen gruppieren und wiederfinden.",
      body: ["Ein fiktives Beispielprojekt nur mit Code und einer Einbettung, daher ohne Titelbild."],
      project: "notizfluss",
    },
    contact: {
      id: "kontaktseite",
      category: "Kontakt",
      title: "Kontaktbereich (Beispiel)",
      excerpt: "Kontaktwege erscheinen im Bereich Kontakt dieser Seite.",
      body: [
        "Im Prototyp gibt es noch keine Kontaktdaten. Vorgesehen sind die bevorzugten Kontaktwege im Bereich Kontakt dieser Seite.",
        "Über den Chat werden keine Nachrichten verschickt.",
      ],
    },
  },
  en: {
    site: {
      id: "its-me",
      category: "Project",
      title: "Its me!",
      excerpt: "Personal website with a chat as its start page.",
      body: [
        "The start page is built as a chat: visitors ask questions and get answers with sources.",
        "In the first stage, the interface is a clickable prototype. Questions, answers and sources are sample data.",
      ],
    },
    prototype: {
      id: "prototyp",
      category: "Note",
      title: "Prototype with sample data",
      excerpt: "Questions, answers and sources are prepared and stay in the browser.",
      body: [
        "The prototype sends no requests to a language model. All answers come from prepared sample data.",
        "This way, flow, design and source display can be checked on phone, tablet and desktop before real data is connected.",
      ],
    },
    privacy: {
      id: "datenschutz",
      category: "Policy",
      title: "Privacy in the prototype",
      excerpt: "No tracking and no saved chat history.",
      body: [
        "The demo does without tracking and does not save the chat history. After reloading the page, the history is empty.",
        "Your language choice stays on your device.",
        "Before real sources are connected, data flows, external services, logging and retention are reviewed.",
      ],
    },
    profile: {
      id: "kurzprofil",
      category: "Profile",
      title: "Short profile (example)",
      excerpt: "Placeholder for career path and current topics.",
      body: [
        "This entry is a placeholder. The final profile is added only with approved sources.",
        "Planned are career path, professional focus areas and current topics.",
      ],
    },
    focus: {
      id: "schwerpunkte",
      category: "Profile",
      title: "Focus areas (example)",
      excerpt: "Placeholder for professional focus areas and interests.",
      body: ["The professional focus areas will appear here later. In the prototype, the entry only shows what a profile source looks like."],
    },
    atlas: {
      id: "atlas",
      category: "Project",
      title: "Atlas – map tool",
      excerpt: "Fictional sample project: print-ready city maps from open map data.",
      body: ["A fictional sample project with an image, a GIF, code and an embed.", "Its source card opens the same detail view as the project list."],
      project: "atlas",
    },
    notes: {
      id: "notizfluss",
      category: "Project",
      title: "Notizfluss",
      excerpt: "Fictional sample project: grouping notes and finding them again.",
      body: ["A fictional sample project with only code and an embed, so without a title picture."],
      project: "notizfluss",
    },
    contact: {
      id: "kontaktseite",
      category: "Contact",
      title: "Contact area (example)",
      excerpt: "Ways to get in touch appear in the Contact area of this page.",
      body: [
        "The prototype has no contact details yet. The preferred ways to get in touch are planned for the Contact area of this page.",
        "The chat does not send any messages.",
      ],
    },
  },
};

const DE = SOURCES.de;
const EN = SOURCES.en;

/** All demo answers per language; after an answer, the ones not yet answered appear as "Weitere Fragen". */
export const DEMO_ANSWERS: Record<Language, DemoAnswer[]> = {
  de: [
    {
      id: "profil",
      label: "Profil",
      question: "Wer steckt hinter dieser Seite?",
      keywords: ["wer steckt", "wer bist", "über dich", "profil", "werdegang"],
      paragraphs: [
        "Hinter dieser Seite steht eine persönliche Website mit Profil, Projekten und Kontakt [1]. Im Prototyp ist das Profil noch ein Platzhalter mit Beispieltext [2].",
        "Die fachlichen Schwerpunkte werden ergänzt, sobald die Quellen freigegeben sind [3].",
      ],
      sources: [DE.site, DE.profile, DE.focus],
    },
    {
      id: "projekte",
      label: "Projekte",
      question: "Welche Projekte kann ich mir ansehen?",
      keywords: ["projekt", "portfolio"],
      paragraphs: [
        "Das wichtigste Projekt ist diese Website selbst: eine Startseite als Chat mit Quellenangaben [1]. Sie ist nur als Quelle für den Chat freigegeben und steht deshalb ohne Bild hier.",
        "Unter „Projekte“ stehen fiktive Beispielprojekte mit Bildern, Video, Code und Einbettungen, etwa das Kartenwerkzeug Atlas [2] und Notizfluss [3].",
      ],
      sources: [DE.site, DE.atlas, DE.notes],
    },
    {
      id: "kontakt",
      label: "Kontakt",
      question: "Wie kann ich Kontakt aufnehmen?",
      keywords: ["kontakt", "erreich", "schreib", "mail", "nachricht"],
      paragraphs: [
        "Kontakt läuft nicht über den Chat. Vorgesehen sind die bevorzugten Kontaktwege im Bereich Kontakt dieser Seite [1].",
        "Der Chat speichert keine Eingaben und verschickt keine Nachrichten [2].",
      ],
      sources: [DE.contact, DE.privacy],
    },
    {
      id: "aktuell",
      label: "Aktuell",
      question: "Woran arbeitest du gerade?",
      keywords: ["arbeitest", "gerade", "aktuell", "prototyp"],
      paragraphs: [
        "Gerade entsteht diese Website als Chat-Oberfläche [1]. Der erste Schritt ist ein klickbarer Prototyp mit Beispieldaten, ganz ohne Modellanfragen [2].",
        "Echte Quellen werden erst angebunden, wenn Datenschutz und Hosting geklärt sind [3].",
      ],
      sources: [DE.site, DE.prototype, DE.privacy],
    },
  ],
  en: [
    {
      id: "profil",
      label: "Profile",
      question: "Who is behind this site?",
      keywords: ["who is behind", "who are you", "about you", "profile", "career"],
      paragraphs: [
        "Behind this site is a personal website with profile, projects and contact [1]. In the prototype, the profile is still a placeholder with sample text [2].",
        "The professional focus areas will be added as soon as the sources are approved [3].",
      ],
      sources: [EN.site, EN.profile, EN.focus],
    },
    {
      id: "projekte",
      label: "Projects",
      question: "Which projects can I look at?",
      keywords: ["project", "portfolio"],
      paragraphs: [
        "The most important project is this website itself: a start page as a chat with sources [1]. It is only approved as a source for the chat and therefore appears here without a picture.",
        "Under “Projects” there are fictional sample projects with pictures, video, code and embeds, such as the map tool Atlas [2] and Notizfluss [3].",
      ],
      sources: [EN.site, EN.atlas, EN.notes],
    },
    {
      id: "kontakt",
      label: "Contact",
      question: "How can I get in touch?",
      keywords: ["contact", "get in touch", "reach", "write", "mail", "message"],
      paragraphs: [
        "Contact does not go through the chat. The preferred ways to get in touch are planned for the Contact area of this page [1].",
        "The chat stores no input and sends no messages [2].",
      ],
      sources: [EN.contact, EN.privacy],
    },
    {
      id: "aktuell",
      label: "Current",
      question: "What are you working on right now?",
      keywords: ["working on", "right now", "currently", "prototype"],
      paragraphs: [
        "Right now this website is being built as a chat interface [1]. The first step is a clickable prototype with sample data, entirely without model requests [2].",
        "Real sources will only be connected once privacy and hosting are settled [3].",
      ],
      sources: [EN.site, EN.prototype, EN.privacy],
    },
  ],
};

export const SECTIONS: Record<Language, Record<SectionId, SectionContent>> = {
  de: {
    kontakt: {
      id: "kontakt",
      eyebrow: "Kontakt · Beispieldaten",
      title: "Kontakt",
      text: "Bevorzugte Kontaktwege erscheinen in diesem Bereich, sobald sie freigegeben sind. Im Prototyp werden keine Nachrichten verschickt.",
      items: [
        { title: "Kontaktwege", text: "Bevorzugte Kontaktwege erscheinen hier." },
        { title: "Kein Versand", text: "Der Chat verschickt keine Nachrichten." },
        { title: "Datenschutz", text: "Kein Tracking und kein gespeicherter Verlauf." },
      ],
      question: "Wie kann ich Kontakt aufnehmen?",
    },
  },
  en: {
    kontakt: {
      id: "kontakt",
      eyebrow: "Contact · Sample data",
      title: "Contact",
      text: "Preferred ways to get in touch appear in this area as soon as they are approved. The prototype does not send any messages.",
      items: [
        { title: "Ways to get in touch", text: "Preferred ways to get in touch appear here." },
        { title: "No sending", text: "The chat does not send any messages." },
        { title: "Privacy", text: "No tracking and no saved history." },
      ],
      question: "How can I get in touch?",
    },
  },
};
