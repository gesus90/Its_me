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
    id: "homepage",
    eyebrow: "Arbeitsprobe 1 · Diese Website",
    title: "HomePage",
    summary:
      "Meine erste Arbeitsprobe ist diese Website mit einem Chat als Startseite. Hier steht kurz, was ich umgesetzt habe, wie die Single-Page-Anwendung und die serverseitige Anbindung aufgebaut sind und wie ich alles prüfe.",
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
          "Alles liegt auf einer einzigen Seite unter der Adresse „/“. Chat, Profil, Projekte, Erfahrungen und Kontakt wechseln innerhalb der Seite, die Adresse bleibt dabei gleich.",
          "Bun bündelt React und TypeScript. Beim Build wird die Oberfläche einmal vorgerendert, sodass die ausgelieferte index.html Profil, Projekte und Erfahrungen schon ohne JavaScript enthält. Im Browser übernimmt React dieses HTML und macht den Chat interaktiv.",
          "Schriften kommen vom eigenen Server. Es gibt kein Tracking, keine Anfragen an Dritte und keine Speicherung des Chatverlaufs.",
        ],
        skills: ["architektur", "frontend", "datenschutz"],
      },
      {
        id: "backend",
        title: "Serverseitige Anbindung",
        status: "offen",
        paragraphs: [
          "Stand: Es gibt noch kein Backend und keine Verbindung zu Qdrant. Die Seite wird rein statisch ausgeliefert, der Chat antwortet ausschließlich aus Demo-Daten im Browser.",
          "Vorgesehen: Ein eigenes Backend verbindet sich über eine serverseitig konfigurierte Adresse mit Qdrant als interner Vektordatenbank. Der Browser greift nie direkt auf Qdrant zu. Die Seite bleibt auch ohne laufenden Qdrant-Dienst baubar und nutzbar.",
        ],
        skills: ["architektur", "datenschutz"],
      },
      {
        id: "rag",
        title: "RAG-Funktionen",
        status: "geplant",
        paragraphs: [
          "Später soll der Chat nur aus freigegebenen Quellen antworten und jede Aussage mit Quellen belegen. Suche und Modellantworten sind noch nicht verfügbar, eine Wissensbasis gibt es noch nicht.",
          "Vorher werden die Datenquellen ausgewählt und Datenflüsse, Speicherdauer und Hosting geprüft.",
        ],
        skills: ["architektur", "datenschutz"],
      },
      {
        id: "pruefung",
        title: "Prüfung",
        status: "umgesetzt",
        paragraphs: [
          "Jede Änderung durchläuft ESLint, die strenge TypeScript-Prüfung, Frontend-Tests in Happy DOM mit vollständiger Zeilen- und Funktionsabdeckung und den statischen Build, lokal und im CI-Workflow auf GitHub Actions.",
          "Die Oberfläche wird auf Smartphone, Tablet und Desktop mit Maus und Tastatur sowie mit und ohne JavaScript abgenommen.",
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
