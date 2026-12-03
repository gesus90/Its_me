/** Fähigkeit, die sich an einer oder mehreren Arbeitsproben zeigt. */
export interface Skill {
  id: string;
  label: string;
}

/**
 * Stand eines Abschnitts einer Arbeitsprobe. Die Unterscheidung hält fest, was tatsächlich umgesetzt und geprüft ist
 * und was erst vorgesehen ist, damit geplante Funktionen nicht als verfügbar erscheinen.
 */
export type WorkStatus = "umgesetzt" | "offen" | "geplant";

/** Abschnitt einer Arbeitsprobe mit den Fähigkeiten, die er belegt. */
export interface WorkBlock {
  id: string;
  title: string;
  status: WorkStatus;
  paragraphs: string[];
  /** IDs aus `SKILLS`. */
  skills: string[];
}

/** Arbeitsprobe im Lebenslauf. */
export interface WorkSample {
  id: string;
  eyebrow: string;
  title: string;
  summary: string;
  blocks: WorkBlock[];
}

/** Station im Lebenslauf; Platzhalter bleiben gekennzeichnet, bis echte Angaben freigegeben sind. */
export interface Station {
  id: string;
  period: string;
  title: string;
  text: string;
}

export const WORK_STATUS_LABELS: Record<WorkStatus, string> = {
  umgesetzt: "Umgesetzt und geprüft",
  offen: "Noch nicht umgesetzt",
  geplant: "Geplant",
};

export const SKILLS: Skill[] = [
  { id: "architektur", label: "Architektur" },
  { id: "frontend", label: "React und TypeScript" },
  { id: "responsive", label: "Responsive Gestaltung" },
  { id: "barrierefreiheit", label: "Barrierefreiheit" },
  { id: "tests", label: "Tests und CI" },
  { id: "datenschutz", label: "Datenschutz" },
];

export const WORK_SAMPLES: WorkSample[] = [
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
          "Chat-Startseite als klickbarer Prototyp mit Beispielfragen, Demo-Antworten, Quellenkarten und Quellenpanel.",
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
          "Browsertests mit Playwright in Chromium prüfen den gebauten Stand auf Smartphone, Tablet hoch und quer sowie Desktop: Navigation per Maus und Tastatur, Chat, Quellenpanel, Fehlerzustände, reduzierte Bewegung und die Seite ohne JavaScript. Jede Anfrage an einen fremden Server lässt sie scheitern.",
          "Alle Prüfungen laufen lokal und stehen als CI-Workflow für GitHub Actions bereit, der bei jedem Push startet.",
          "Build, Tests und Seite brauchen kein Backend. Tests stellen sicher, dass der Anwendungscode keine Netzwerkanfragen stellt und weder Build noch Seite Umgebungsvariablen oder Dienstadressen erwarten.",
        ],
        skills: ["tests", "barrierefreiheit", "responsive"],
      },
    ],
  },
];

export const STATIONS: Station[] = [
  {
    id: "platzhalter",
    period: "Platzhalter",
    title: "Stationen folgen",
    text: "Berufliche Stationen erscheinen hier, sobald sie freigegeben sind. Bis dahin stehen keine persönlichen Angaben auf dieser Seite.",
  },
];

/** Liefert die Abschnitte einer Arbeitsprobe, die eine Fähigkeit belegen; ohne Auswahl alle. */
export function blocksForSkill(sample: WorkSample, skill: string | null): WorkBlock[] {
  return skill === null ? sample.blocks : sample.blocks.filter((block) => block.skills.includes(skill));
}

/** Sucht die Fähigkeit zu einer ID. */
export function skillLabel(id: string): string {
  const skill = SKILLS.find((entry) => entry.id === id);
  if (skill === undefined) throw new Error(`Unbekannte Fähigkeit: ${id}`);
  return skill.label;
}
