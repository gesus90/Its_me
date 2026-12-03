import type { Language } from "./language";

/** An approved demo source that a demo answer is based on. */
export interface DemoSource {
  id: string;
  category: string;
  title: string;
  excerpt: string;
  body: string[];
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

export type SectionId = "profil" | "projekte" | "kontakt";
/** Views of the start page. All of them live on the same page at `/`; the navigation only switches the visible view. */
export type ViewId = "chat" | SectionId | "erfahrungen";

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
  /**
   * Sentence before `text` that names the fictional example name as such. It appears only while the start page title
   * shows that name, so that a page with a file of your own never mentions the example name.
   */
  exampleNote?: string;
  items: { title: string; text: string }[];
  question: string;
}

/**
 * Fictional example name from the CV data template (`server/examples/cv.example.jsonl`). The start page shows it only
 * without a CV file of your own, marked with the "Beispieldaten" pill, and the "Profil" view names it as an example.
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

type SourceId = "site" | "prototype" | "privacy" | "profile" | "focus" | "projectWeb" | "projectAutomation" | "contact";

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
    projectWeb: {
      id: "beispielprojekt-web",
      category: "Projekt",
      title: "Beispielprojekt Web",
      excerpt: "Platzhalter für ein Webprojekt mit Kurzbeschreibung.",
      body: ["Ein Beispielprojekt, das zeigt, wie Projekte mit Kurzbeschreibung, Rolle und Ergebnis erscheinen."],
    },
    projectAutomation: {
      id: "beispielprojekt-automatisierung",
      category: "Projekt",
      title: "Beispielprojekt Automatisierung",
      excerpt: "Platzhalter für ein Projekt rund um Abläufe und Werkzeuge.",
      body: ["Ein zweites Beispielprojekt. Die echten Projektbeschreibungen folgen mit den freigegebenen Quellen."],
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
    projectWeb: {
      id: "beispielprojekt-web",
      category: "Project",
      title: "Web sample project",
      excerpt: "Placeholder for a web project with a short description.",
      body: ["A sample project that shows how projects appear with a short description, role and result."],
    },
    projectAutomation: {
      id: "beispielprojekt-automatisierung",
      category: "Project",
      title: "Automation sample project",
      excerpt: "Placeholder for a project around workflows and tools.",
      body: ["A second sample project. The real project descriptions follow with the approved sources."],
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
        "Im Prototyp sind drei Projekte hinterlegt. Das wichtigste ist diese Website selbst: eine Startseite als Chat mit Quellenangaben [1].",
        "Zwei weitere Einträge sind Beispielprojekte. Sie zeigen, wie Projekte später mit Kurzbeschreibung und Quelle erscheinen [2] [3].",
      ],
      sources: [DE.site, DE.projectWeb, DE.projectAutomation],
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
        "The prototype contains three projects. The most important one is this website itself: a start page as a chat with sources [1].",
        "Two more entries are sample projects. They show how projects will later appear with a short description and source [2] [3].",
      ],
      sources: [EN.site, EN.projectWeb, EN.projectAutomation],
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
    profil: {
      id: "profil",
      eyebrow: "Profil · Beispieldaten",
      title: "Profil",
      text: "Hier erscheint später das Profil. Im Prototyp zeigt dieser Bereich nur Beispieltext.",
      exampleNote: `${EXAMPLE_NAME} ist ein fiktiver Beispielname.`,
      items: [
        { title: "Werdegang", text: "Platzhalter für Stationen und Erfahrungen." },
        { title: "Schwerpunkte", text: "Platzhalter für fachliche Themen." },
        { title: "Aktuell", text: "Diese Website entsteht als Chat-Oberfläche." },
      ],
      question: "Wer steckt hinter dieser Seite?",
    },
    projekte: {
      id: "projekte",
      eyebrow: "Projekte · Beispieldaten",
      title: "Projekte",
      text: "Eine Auswahl von Projekten. Im Prototyp sind bis auf diese Website alle Einträge Beispiele.",
      items: [
        { title: "Its me!", text: "Persönliche Website mit einem Chat als Startseite." },
        { title: "Beispielprojekt Web", text: "Platzhalter für ein Webprojekt." },
        { title: "Beispielprojekt Automatisierung", text: "Platzhalter für ein Projekt rund um Abläufe." },
      ],
      question: "Welche Projekte kann ich mir ansehen?",
    },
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
    profil: {
      id: "profil",
      eyebrow: "Profile · Sample data",
      title: "Profile",
      text: "The profile will appear here later. In the prototype, this area only shows sample text.",
      exampleNote: `${EXAMPLE_NAME} is a fictional sample name.`,
      items: [
        { title: "Career path", text: "Placeholder for stations and experience." },
        { title: "Focus areas", text: "Placeholder for professional topics." },
        { title: "Current", text: "This website is being built as a chat interface." },
      ],
      question: "Who is behind this site?",
    },
    projekte: {
      id: "projekte",
      eyebrow: "Projects · Sample data",
      title: "Projects",
      text: "A selection of projects. In the prototype, all entries except this website are examples.",
      items: [
        { title: "Its me!", text: "Personal website with a chat as its start page." },
        { title: "Web sample project", text: "Placeholder for a web project." },
        { title: "Automation sample project", text: "Placeholder for a project around workflows." },
      ],
      question: "Which projects can I look at?",
    },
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
