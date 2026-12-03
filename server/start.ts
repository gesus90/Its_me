import { readQdrantConfig, type Environment } from "./config";
import { formatProblem } from "./cv";
import { loadCv, type CvLoad } from "./cvFile";
import { checkQdrant, type QdrantStatus } from "./qdrant";
import { startPageName } from "./startPage";

/** Ausgabe des Backends, im Betrieb `console`. */
export interface Log {
  log(message: string): void;
  error(message: string): void;
}

/**
 * Exit-Codes des Starts: Qdrant erreichbar, Qdrant ausgefallen oder abgewiesen, Konfiguration unvollständig,
 * Lebenslaufdaten ungültig oder nicht lesbar.
 */
export const EXIT = { ok: 0, qdrant: 1, config: 2, cv: 3 } as const;

const CV_FILE_LABELS = { local: "Die Datei aus CV_FILE", template: "Die mitgelieferte Vorlage" } as const;

/**
 * Start des Backends: liest die Serverkonfiguration, lädt und prüft die Lebenslaufdaten, prüft die Verbindung zu Qdrant
 * und meldet das Ergebnis. Die Wissensbasis bleibt unberührt. Einen HTTP-Server für den Chat gibt es noch nicht.
 */
export async function startBackend(env: Environment, log: Log): Promise<number> {
  const config = readQdrantConfig(env);
  if (!config.ok) {
    log.error(`Backend: Konfiguration unvollständig. ${config.message}`);
    return EXIT.config;
  }

  // Ungültige Daten beenden den Start, bevor Qdrant angefragt wird; übernommen wird nichts aus der Datei.
  const cv = await loadCv(env);
  if (!cv.ok) {
    log.error(`Backend: Lebenslaufdaten ungültig. ${CV_FILE_LABELS[cv.file]} wurde nicht übernommen, ${cv.total} Fehler:`);
    for (const problem of cv.problems) log.error(`- ${formatProblem(problem)}`);
    if (cv.total > cv.problems.length) log.error(`- … und ${cv.total - cv.problems.length} weitere.`);
    return EXIT.cv;
  }
  log.log(`Backend: ${describeCv(cv)}`);

  const status = await checkQdrant(config.config);
  if (!status.ok) {
    log.error(`Backend: Qdrant-Prüfung fehlgeschlagen (${status.reason}). ${status.message}`);
    return EXIT.qdrant;
  }
  log.log(`Backend: ${describeReachable(status)}`);
  return EXIT.ok;
}

/**
 * Herkunft, Zahl der Datensätze je Typ und der Name für den Titel der Startseite. Aus einer eigenen Datei nennt die
 * Meldung nur den freigegebenen Anzeigenamen und sonst keinen Wert.
 */
function describeCv(load: Extract<CvLoad, { ok: true }>): string {
  const source =
    load.source.kind === "local"
      ? "Lebenslaufdaten aus der Datei in CV_FILE geladen"
      : `Lebenslaufdaten aus der fiktiven Vorlage geladen, weil ${load.source.reason === "nicht-gesetzt" ? "CV_FILE nicht gesetzt ist" : "die Datei aus CV_FILE fehlt"}`;
  const { cv } = load;
  const counts = [
    "1 Profil",
    count(cv.stations.length, "Station", "Stationen"),
    count(cv.skills.length, "Fähigkeit", "Fähigkeiten"),
    count(cv.projects.length, "Projekt", "Projekte"),
    `${cv.faq.length} FAQ`,
  ].join(", ");
  const name = startPageName(load);
  let title: string;
  if (!name.example) title = `freigegebener Anzeigename „${name.displayName}“`;
  else if (load.source.kind === "local") title = `Beispielname „${name.displayName}“, weil kein Anzeigename zur Veröffentlichung freigegeben ist`;
  else title = `Beispielname „${name.displayName}“`;
  return `${source}: ${counts}. Titel der Startseite: ${title}.`;
}

function count(value: number, one: string, many: string): string {
  return `${value} ${value === 1 ? one : many}`;
}

function describeReachable(status: Extract<QdrantStatus, { ok: true }>): string {
  return `Qdrant ${status.version} unter ${status.url} ist erreichbar, ${count(status.collections, "Collection", "Collections")}.`;
}
