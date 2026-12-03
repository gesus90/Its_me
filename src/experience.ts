import type { Language } from "./language";

/** Skill demonstrated by one or more work samples. */
export interface Skill {
  id: string;
  label: string;
}

/**
 * Status of a work sample section. The distinction records what is actually implemented and verified and what is only
 * intended, so that planned features do not appear to be available.
 */
export type WorkStatus = "umgesetzt" | "offen" | "geplant";

/** Work sample section with the skills it demonstrates. */
export interface WorkBlock {
  id: string;
  title: string;
  status: WorkStatus;
  paragraphs: string[];
  /** IDs from `SKILLS`. */
  skills: string[];
}

/** Work sample in the CV. */
export interface WorkSample {
  id: string;
  eyebrow: string;
  title: string;
  summary: string;
  blocks: WorkBlock[];
}

/** Station in the CV; placeholders stay marked until real details are approved. */
export interface Station {
  id: string;
  period: string;
  title: string;
  text: string;
}

/** Fixed texts of the "Erfahrungen" view. */
export interface ExperienceTexts {
  eyebrow: string;
  title: string;
  lead: string;
  career: string;
  skills: string;
  samples: string;
  filter: string;
  all: string;
  /** Text line with all skills, shown instead of the selection without JavaScript. */
  skillList: (labels: string[]) => string;
  hint: string;
  /** Live announcement for a selected skill and the number of sections that demonstrate it. */
  selected: (label: string, count: number) => string;
  /** Screen reader prefix for the skill marks of a section. */
  usesPrefix: string;
  more: string;
  /** Demo question for "Im Chat fragen"; it has to be one of the demo answers. */
  question: string;
}

export const EXPERIENCE_TEXTS: Record<Language, ExperienceTexts> = {
  de: {
    eyebrow: "Erfahrungen · Lebenslauf",
    title: "Erfahrungen",
    lead: "Lebenslauf mit Werdegang, Fähigkeiten und Arbeitsproben. Fähigkeiten stehen hier nicht als bloße Liste, sondern an den Arbeitsproben, an denen sie sich zeigen.",
    career: "Werdegang",
    skills: "Fähigkeiten",
    samples: "Arbeitsproben",
    filter: "Arbeitsproben nach Fähigkeit filtern",
    all: "Alle",
    skillList: (labels) => `Gezeigt an den Arbeitsproben: ${labels.join(", ")}.`,
    hint: "Wähle eine Fähigkeit, um nur die Abschnitte der Arbeitsproben zu sehen, die sie belegen.",
    selected: (label, count) => `„${label}“ zeigt sich in ${count} ${count === 1 ? "Abschnitt" : "Abschnitten"} der Arbeitsproben.`,
    usesPrefix: "Fähigkeiten: ",
    more: "Weitere Arbeitsproben folgen, sobald sie freigegeben sind.",
    question: "Woran arbeitest du gerade?",
  },
  en: {
    eyebrow: "Experience · CV",
    title: "Experience",
    lead: "CV with career path, skills and work samples. Skills do not appear here as a bare list but at the work samples that demonstrate them.",
    career: "Career path",
    skills: "Skills",
    samples: "Work samples",
    filter: "Filter work samples by skill",
    all: "All",
    skillList: (labels) => `Demonstrated in the work samples: ${labels.join(", ")}.`,
    hint: "Choose a skill to see only the sections of the work samples that demonstrate it.",
    selected: (label, count) => `“${label}” shows in ${count} ${count === 1 ? "section" : "sections"} of the work samples.`,
    usesPrefix: "Skills: ",
    more: "More work samples will follow as soon as they are approved.",
    question: "What are you working on right now?",
  },
};

export const WORK_STATUS_LABELS: Record<Language, Record<WorkStatus, string>> = {
  de: {
    umgesetzt: "Umgesetzt und geprüft",
    offen: "Noch nicht umgesetzt",
    geplant: "Geplant",
  },
  en: {
    umgesetzt: "Implemented and verified",
    offen: "Not implemented yet",
    geplant: "Planned",
  },
};

export const SKILLS: Record<Language, Skill[]> = {
  de: [
    { id: "architektur", label: "Architektur" },
    { id: "frontend", label: "React und TypeScript" },
    { id: "responsive", label: "Responsive Gestaltung" },
    { id: "barrierefreiheit", label: "Barrierefreiheit" },
    { id: "tests", label: "Tests und CI" },
    { id: "datenschutz", label: "Datenschutz" },
  ],
  en: [
    { id: "architektur", label: "Architecture" },
    { id: "frontend", label: "React and TypeScript" },
    { id: "responsive", label: "Responsive design" },
    { id: "barrierefreiheit", label: "Accessibility" },
    { id: "tests", label: "Tests and CI" },
    { id: "datenschutz", label: "Privacy" },
  ],
};

// Both languages list the same samples and sections with the same IDs, states and skills; only the texts differ.
export const WORK_SAMPLES: Record<Language, WorkSample[]> = {
  de: [
    {
      id: "its-me",
      eyebrow: "Arbeitsprobe 1 · Diese Website",
      title: "Its me!",
      summary:
        "Meine erste Arbeitsprobe ist diese Website mit einem Chat als Startseite. Hier steht kurz, was ich umgesetzt habe, wie die Single-Page-Anwendung aufgebaut ist, welche Aufgaben das Backend übernehmen soll, wofür Qdrant gedacht ist und wie ich alles prüfe.",
      blocks: [
        {
          id: "oberflaeche",
          title: "Chat-Oberfläche",
          status: "umgesetzt",
          paragraphs: [
            "Chat-Startseite als klickbarer Prototyp mit dem Namen im Titel, Demo-Antworten, Quellenkarten, Quellenpanel und weiteren Fragen nach jeder Antwort.",
            "Die Zustände „Lädt“, „Keine passende Quelle“ und „Fehler“ mit festgelegten Maßen für Smartphone, Tablet und Desktop, eine Hintergrundanimation in reinem CSS, die bei reduzierter Bewegung stillsteht, und dieser Lebenslauf.",
          ],
          skills: ["frontend", "responsive", "barrierefreiheit"],
        },
        {
          id: "spa",
          title: "Aufbau der Single-Page-Anwendung",
          status: "umgesetzt",
          paragraphs: [
            "Alles liegt auf einer einzigen Seite unter der Adresse „/“. Chat, Profil, Projekte, Erfahrungen und Kontakt wechseln innerhalb der Seite, die Adresse bleibt dabei gleich und der Browserverlauf bekommt keinen neuen Eintrag.",
            "Bun bündelt React und TypeScript. Beim Build wird die Oberfläche einmal vorgerendert, sodass die ausgelieferte index.html Profil, Projekte, Erfahrungen und Kontakt schon ohne JavaScript enthält. Im Browser übernimmt React dieses HTML und macht den Chat interaktiv.",
            "Schriften kommen vom eigenen Server. Es gibt kein Tracking, keine Anfragen an Dritte und keine Speicherung des Chatverlaufs.",
          ],
          skills: ["architektur", "frontend", "datenschutz"],
        },
        {
          id: "backend",
          title: "Backend und Qdrant",
          status: "offen",
          paragraphs: [
            "Stand: Vorbereitet sind die Infrastruktur und das Einlesen der Lebenslaufdaten. Qdrant läuft als interner Dienst ohne öffentlichen Port, und das Backend prüft beim Start über seine Konfiguration, ob der Dienst erreichbar ist. Ein Integrationstest mit einer leeren Qdrant-Instanz sichert das ab, auch für den Ausfall des Dienstes. Beim Start liest das Backend außerdem die Lebenslaufdaten aus einer eigenen JSONL-Datei außerhalb des Repositorys oder aus einer fiktiven Vorlage und prüft jede Zeile, eine fehlerhafte Datei übernimmt es gar nicht. Die Wissensbasis ist leer, das Backend nimmt noch keine Fragen entgegen. Die Seite wird rein statisch ausgeliefert, der Chat antwortet ausschließlich aus Demo-Daten im Browser.",
            "Aufgaben des Backends: Es soll die Fragen aus dem Chat entgegennehmen, in Qdrant die passenden Abschnitte aus den freigegebenen Quellen suchen und die Antwort mit ihren Quellen an den Browser zurückgeben. Die Adresse von Qdrant und alle Zugangsdaten stehen nur in der Konfiguration des Servers. Der Browser greift nie direkt auf Qdrant zu.",
            "Zweck von Qdrant: Qdrant ist eine Vektordatenbank. Sie soll die freigegebenen Quellen als Vektoren ablegen, damit das Backend zu einer Frage die inhaltlich passenden Abschnitte findet, auch wenn die Frage andere Wörter verwendet. Der Dienst soll nur intern für das Backend erreichbar sein, seine Wissensbasis bleibt zu Beginn leer. Die Seite bleibt auch ohne laufenden Qdrant-Dienst baubar und nutzbar.",
          ],
          skills: ["architektur", "datenschutz"],
        },
        {
          id: "rag",
          title: "RAG-Funktionen",
          status: "geplant",
          paragraphs: [
            "Später soll der Chat nur aus freigegebenen Quellen antworten: Ein Sprachmodell formuliert die Antwort dann ausschließlich aus den Abschnitten, die das Backend in Qdrant gefunden hat, und belegt jede Aussage mit Quellen. Suche und Modellantworten sind noch nicht verfügbar, eine Wissensbasis gibt es noch nicht.",
            "Vorher werden die Datenquellen ausgewählt und Datenflüsse, Speicherdauer und Hosting geprüft.",
          ],
          skills: ["architektur", "datenschutz"],
        },
        {
          id: "pruefung",
          title: "Prüfung",
          status: "umgesetzt",
          paragraphs: [
            "Jede Änderung durchläuft ESLint, die strenge TypeScript-Prüfung, Unit- und Komponententests in Happy DOM und den statischen Build. Die Tests decken den Anwendungscode zu 100 % ab, gemessen an Anweisungen, Verzweigungen, Funktionen und Zeilen.",
            "Browsertests mit Playwright in Chromium prüfen den gebauten Stand auf Smartphone, Tablet hoch und quer sowie Desktop: Navigation per Maus und Tastatur, Chat, Quellenpanel, Fehlerzustände, Sprachwahl, reduzierte Bewegung und die Seite ohne JavaScript. Jede Anfrage an einen fremden Server lässt sie scheitern.",
            "Alle Prüfungen laufen lokal und stehen als CI-Workflow für GitHub Actions bereit, der bei jedem Push startet.",
            "Build, Tests und Seite brauchen kein Backend. Tests stellen sicher, dass der Anwendungscode keine Netzwerkanfragen stellt und weder Build noch Seite Umgebungsvariablen oder Dienstadressen erwarten.",
          ],
          skills: ["tests", "barrierefreiheit", "responsive"],
        },
      ],
    },
  ],
  en: [
    {
      id: "its-me",
      eyebrow: "Work sample 1 · This website",
      title: "Its me!",
      summary:
        "My first work sample is this website with a chat as its start page. Here I briefly describe what I have implemented, how the single-page application is built, which tasks the backend is meant to take on, what Qdrant is intended for and how I check everything.",
      blocks: [
        {
          id: "oberflaeche",
          title: "Chat interface",
          status: "umgesetzt",
          paragraphs: [
            "Chat start page as a clickable prototype with the name in the title, demo answers, source cards, source panel and further questions after every answer.",
            "The states “Loading”, “No matching source” and “Error” with defined dimensions for smartphone, tablet and desktop, a background animation in pure CSS that stands still with reduced motion, and this CV.",
          ],
          skills: ["frontend", "responsive", "barrierefreiheit"],
        },
        {
          id: "spa",
          title: "Structure of the single-page application",
          status: "umgesetzt",
          paragraphs: [
            "Everything lives on a single page at the address “/”. Chat, profile, projects, experience and contact switch within the page; the address stays the same and the browser history gets no new entry.",
            "Bun bundles React and TypeScript. The build prerenders the interface once, so the delivered index.html already contains profile, projects, experience and contact without JavaScript. In the browser, React takes over this HTML and makes the chat interactive.",
            "Fonts come from the site's own server. There is no tracking, no request to third parties and no storage of the chat history.",
          ],
          skills: ["architektur", "frontend", "datenschutz"],
        },
        {
          id: "backend",
          title: "Backend and Qdrant",
          status: "offen",
          paragraphs: [
            "Status: The infrastructure and the reading of the CV data are prepared. Qdrant runs as an internal service without a public port, and at startup the backend uses its configuration to check whether the service is reachable. An integration test with an empty Qdrant instance covers this, including an outage of the service. At startup the backend also reads the CV data from a personal JSONL file outside the repository or from a fictional template and checks every line; it does not take over a faulty file at all. The knowledge base is empty, and the backend does not accept questions yet. The page is delivered purely statically, and the chat answers exclusively from demo data in the browser.",
            "Tasks of the backend: It is meant to accept the questions from the chat, search Qdrant for the matching sections of the approved sources and return the answer with its sources to the browser. The address of Qdrant and all credentials are only in the server configuration. The browser never accesses Qdrant directly.",
            "Purpose of Qdrant: Qdrant is a vector database. It is meant to store the approved sources as vectors so that the backend finds the sections that match a question in content, even if the question uses different words. The service is meant to be reachable only internally for the backend, and its knowledge base stays empty at first. The page remains buildable and usable even without a running Qdrant service.",
          ],
          skills: ["architektur", "datenschutz"],
        },
        {
          id: "rag",
          title: "RAG features",
          status: "geplant",
          paragraphs: [
            "Later, the chat is meant to answer only from approved sources: a language model then phrases the answer exclusively from the sections the backend found in Qdrant and backs every statement with sources. Search and model answers are not available yet, and there is no knowledge base yet.",
            "Before that, the data sources are selected and data flows, retention and hosting are reviewed.",
          ],
          skills: ["architektur", "datenschutz"],
        },
        {
          id: "pruefung",
          title: "Checks",
          status: "umgesetzt",
          paragraphs: [
            "Every change goes through ESLint, the strict TypeScript check, unit and component tests in Happy DOM and the static build. The tests cover 100 % of the application code, measured by statements, branches, functions and lines.",
            "Browser tests with Playwright in Chromium check the built state on smartphone, tablet portrait and landscape and desktop: navigation by mouse and keyboard, chat, source panel, error states, language selection, reduced motion and the page without JavaScript. Any request to a third-party server makes them fail.",
            "All checks run locally and are ready as a CI workflow for GitHub Actions that starts on every push.",
            "Build, tests and page need no backend. Tests ensure that the application code makes no network requests and that neither build nor page expect environment variables or service addresses.",
          ],
          skills: ["tests", "barrierefreiheit", "responsive"],
        },
      ],
    },
  ],
};

export const STATIONS: Record<Language, Station[]> = {
  de: [
    {
      id: "platzhalter",
      period: "Platzhalter",
      title: "Stationen folgen",
      text: "Berufliche Stationen erscheinen hier, sobald sie freigegeben sind. Bis dahin stehen keine persönlichen Angaben auf dieser Seite.",
    },
  ],
  en: [
    {
      id: "platzhalter",
      period: "Placeholder",
      title: "Stations to follow",
      text: "Professional stations appear here as soon as they are approved. Until then, this page contains no personal details.",
    },
  ],
};

/** Returns the sections of a work sample that demonstrate a skill; all of them without a selection. */
export function blocksForSkill(sample: WorkSample, skill: string | null): WorkBlock[] {
  return skill === null ? sample.blocks : sample.blocks.filter((block) => block.skills.includes(skill));
}

/** Finds the label of a skill in a language. */
export function skillLabel(language: Language, id: string): string {
  const skill = SKILLS[language].find((entry) => entry.id === id);
  if (skill === undefined) throw new Error(`Unbekannte Fähigkeit: ${id}`);
  return skill.label;
}
