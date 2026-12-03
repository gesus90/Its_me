import type { CvLoad } from "./cvFile";

/** Fiktiver Name aus der Vorlage. Er erscheint, solange kein Anzeigename ausdrücklich zur Veröffentlichung freigegeben ist. */
export const EXAMPLE_DISPLAY_NAME = "Alex Beispiel";

/** Name für den Titel der Startseite und ob es der Beispielname ist. Weitere Felder des Lebenslaufs enthält er nicht. */
export interface StartPageName {
  displayName: string;
  example: boolean;
}

/**
 * Einzige öffentliche Angabe aus den Lebenslaufdaten: der Anzeigename für den Titel der Startseite. Aus der eigenen
 * Datei kommt er nur mit `publish.displayName: true` und einem Anzeigenamen; sonst und mit der Vorlage gilt der
 * Beispielname. Name, Stationen, Fähigkeiten, Projekte und FAQ bleiben intern.
 */
export function startPageName(load: Extract<CvLoad, { ok: true }>): StartPageName {
  const { displayName, publish } = load.cv.profile;
  if (load.source.kind === "local" && publish.displayName && displayName !== null) return { displayName, example: false };
  return { displayName: EXAMPLE_DISPLAY_NAME, example: true };
}
