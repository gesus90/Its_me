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
  items: { title: string; text: string }[];
  question: string;
}

/**
 * Questions, answers and sources come from the sample data in this file. The landing view shows this as the
 * "Demo · Beispieldaten" pill; set this to `false` with real data and the pill disappears.
 */
export const USES_DEMO_DATA = true;

/**
 * Fictional example name from the CV data template (`server/examples/cv.example.jsonl`). The page always mentions it
 * together with the note that it is an example. It shows a real name only once that name is approved.
 */
export const EXAMPLE_NAME = "Alex Beispiel";

export const NAV_ITEMS: NavItem[] = [
  { id: "chat", label: "Chat" },
  { id: "profil", label: "Profil" },
  { id: "projekte", label: "Projekte" },
  { id: "erfahrungen", label: "Erfahrungen" },
  { id: "kontakt", label: "Kontakt" },
];

const SITE: DemoSource = {
  id: "its-me",
  category: "Projekt",
  title: "Its me!",
  excerpt: "Persönliche Website mit einem Chat als Startseite.",
  body: [
    "Die Startseite ist als Chat aufgebaut: Besucherinnen und Besucher stellen Fragen und erhalten Antworten mit Quellenangaben.",
    "In der ersten Ausbaustufe ist die Oberfläche ein klickbarer Prototyp. Fragen, Antworten und Quellen sind Beispieldaten.",
  ],
};

const PROTOTYPE: DemoSource = {
  id: "prototyp",
  category: "Notiz",
  title: "Prototyp mit Beispieldaten",
  excerpt: "Fragen, Antworten und Quellen sind vorbereitet und bleiben im Browser.",
  body: [
    "Der Prototyp stellt keine Anfragen an ein Sprachmodell. Alle Antworten stammen aus vorbereiteten Beispieldaten.",
    "So lassen sich Ablauf, Gestaltung und Quellenanzeige auf Handy, Tablet und Desktop prüfen, bevor echte Daten angebunden werden.",
  ],
};

const PRIVACY: DemoSource = {
  id: "datenschutz",
  category: "Richtlinie",
  title: "Datenschutz im Prototyp",
  excerpt: "Kein Tracking und kein gespeicherter Chatverlauf.",
  body: [
    "Die Demo verzichtet auf Tracking und speichert den Chatverlauf nicht. Nach dem Neuladen der Seite ist der Verlauf leer.",
    "Bevor echte Quellen angebunden werden, werden Datenflüsse, externe Dienste, Protokollierung und Aufbewahrung geprüft.",
  ],
};

const PROFILE: DemoSource = {
  id: "kurzprofil",
  category: "Profil",
  title: "Kurzprofil (Beispiel)",
  excerpt: "Platzhalter für Werdegang und aktuelle Themen.",
  body: [
    "Dieser Eintrag ist ein Platzhalter. Das endgültige Profil wird erst mit freigegebenen Quellen ergänzt.",
    "Vorgesehen sind Werdegang, fachliche Schwerpunkte und aktuelle Themen.",
  ],
};

const FOCUS: DemoSource = {
  id: "schwerpunkte",
  category: "Profil",
  title: "Schwerpunkte (Beispiel)",
  excerpt: "Platzhalter für fachliche Schwerpunkte und Interessen.",
  body: [
    "Hier stehen später die fachlichen Schwerpunkte. Im Prototyp zeigt der Eintrag nur, wie eine Profilquelle aussieht.",
  ],
};

const PROJECT_WEB: DemoSource = {
  id: "beispielprojekt-web",
  category: "Projekt",
  title: "Beispielprojekt Web",
  excerpt: "Platzhalter für ein Webprojekt mit Kurzbeschreibung.",
  body: [
    "Ein Beispielprojekt, das zeigt, wie Projekte mit Kurzbeschreibung, Rolle und Ergebnis erscheinen.",
  ],
};

const PROJECT_AUTOMATION: DemoSource = {
  id: "beispielprojekt-automatisierung",
  category: "Projekt",
  title: "Beispielprojekt Automatisierung",
  excerpt: "Platzhalter für ein Projekt rund um Abläufe und Werkzeuge.",
  body: [
    "Ein zweites Beispielprojekt. Die echten Projektbeschreibungen folgen mit den freigegebenen Quellen.",
  ],
};

const CONTACT: DemoSource = {
  id: "kontaktseite",
  category: "Kontakt",
  title: "Kontaktbereich (Beispiel)",
  excerpt: "Kontaktwege erscheinen im Bereich Kontakt dieser Seite.",
  body: [
    "Im Prototyp gibt es noch keine Kontaktdaten. Vorgesehen sind die bevorzugten Kontaktwege im Bereich Kontakt dieser Seite.",
    "Über den Chat werden keine Nachrichten verschickt.",
  ],
};

/** All demo answers; the first three appear as sample questions on the start page. */
export const DEMO_ANSWERS: DemoAnswer[] = [
  {
    id: "profil",
    label: "Profil",
    question: "Wer steckt hinter dieser Seite?",
    keywords: ["wer steckt", "wer bist", "über dich", "profil", "werdegang"],
    paragraphs: [
      "Hinter dieser Seite steht eine persönliche Website mit Profil, Projekten und Kontakt [1]. Im Prototyp ist das Profil noch ein Platzhalter mit Beispieltext [2].",
      "Die fachlichen Schwerpunkte werden ergänzt, sobald die Quellen freigegeben sind [3].",
    ],
    sources: [SITE, PROFILE, FOCUS],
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
    sources: [SITE, PROJECT_WEB, PROJECT_AUTOMATION],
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
    sources: [CONTACT, PRIVACY],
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
    sources: [SITE, PROTOTYPE, PRIVACY],
  },
];

export const SECTIONS: Record<SectionId, SectionContent> = {
  profil: {
    id: "profil",
    eyebrow: "Profil · Beispieldaten",
    title: "Profil",
    text: `${EXAMPLE_NAME} ist ein fiktiver Beispielname. Hier erscheint später das Profil. Im Prototyp zeigt dieser Bereich nur Beispieltext.`,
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
};
