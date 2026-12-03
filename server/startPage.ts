import type { CvLoad } from "./cvFile";

/** Fictional name from the template. It appears as long as no display name is explicitly approved for publication. */
export const EXAMPLE_DISPLAY_NAME = "Alex Beispiel";

/** Name for the title of the start page and whether it is the example name. It contains no other CV fields. */
export interface StartPageName {
  displayName: string;
  example: boolean;
}

/**
 * The only public value from the CV data: the display name for the title of the start page. From your own file it
 * comes only with `publish.displayName: true` and a display name; otherwise, and with the template, the example name
 * applies. Name, stations, skills, projects and FAQ stay internal.
 */
export function startPageName(load: Extract<CvLoad, { ok: true }>): StartPageName {
  const { displayName, publish } = load.cv.profile;
  if (load.source.kind === "local" && publish.displayName && displayName !== null) return { displayName, example: false };
  return { displayName: EXAMPLE_DISPLAY_NAME, example: true };
}
