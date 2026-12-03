import type { Environment } from "./config";
import { cvFailureLines, loadCv, type CvLoad } from "./cvFile";

/** Fictional name from the template. The start page shows it, marked as sample data, as long as there is no file of your own. */
export const EXAMPLE_DISPLAY_NAME = "Max Beispiel";

/**
 * Name for the title of the start page. It contains no other CV fields.
 * - `example`: no file of your own (template); the fictional name, which the site marks as sample data
 * - `approved`: the display name your own file explicitly approves with `publish.displayName: true`
 * - `neutral`: your own file without an approved display name; the title names nobody, not even the fictional name
 */
export type StartPageName = { kind: "example"; displayName: string } | { kind: "approved"; displayName: string } | { kind: "neutral" };

/** Result for the build: the name, or the message why your own file was not taken over. */
export type StartPageNameResult = { ok: true; name: StartPageName } | { ok: false; message: string };

/**
 * The only public value from the CV data: the name for the title of the start page. From your own file it comes only
 * with `publish.displayName: true` and a display name; otherwise the title stays neutral, so that a real page never
 * appears with the fictional name. Name, stations, skills, projects and FAQ stay internal.
 */
export function startPageName(load: Extract<CvLoad, { ok: true }>): StartPageName {
  if (load.source.kind === "template") return { kind: "example", displayName: EXAMPLE_DISPLAY_NAME };
  const { displayName, publish } = load.cv.profile;
  return publish.displayName && displayName !== null ? { kind: "approved", displayName } : { kind: "neutral" };
}

/** Description of the name for messages of the backend and the build. Of your own data it names at most the approved display name. */
export function describeStartPageName(name: StartPageName): string {
  if (name.kind === "approved") return `freigegebener Anzeigename „${name.displayName}“`;
  if (name.kind === "example") return `Beispielname „${name.displayName}“`;
  return "neutraler Titel ohne Namen, weil kein Anzeigename zur Veröffentlichung freigegeben ist";
}

/**
 * Name for the delivered HTML. The build (`scripts/prerender.mjs`) calls this on the server and writes only the result
 * into `dist/index.html`; the CV file itself never reaches the build. `CV_FILE` comes from the server configuration as
 * for the backend start. Without it the example name applies without reading the template, so the static build does
 * not need the template, which deployments do not receive (`.vercelignore`). An invalid file of your own stops the
 * build with the same messages as the backend start instead of delivering a page with a wrong name.
 */
export async function loadStartPageName(env: Environment = process.env, templatePath?: string): Promise<StartPageNameResult> {
  if ((env.CV_FILE?.trim() ?? "") === "") return { ok: true, name: { kind: "example", displayName: EXAMPLE_DISPLAY_NAME } };
  const load = await loadCv(env, templatePath);
  return load.ok ? { ok: true, name: startPageName(load) } : { ok: false, message: cvFailureLines(load).join("\n") };
}
