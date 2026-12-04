import type { Environment } from "./config";
import { cvFailureLines, loadCv, type CvLoad } from "./cvFile";
import { journeyStations, publicProfile, type PublicProfile } from "./profilePage";
import { approvedJourneyImages, type JourneyImage } from "./timelineBuild";

/** Fictional name from the template. The start page shows it, marked as sample data, as long as there is no file of your own. */
export const EXAMPLE_DISPLAY_NAME = "Max Beispiel";

/**
 * Name for the title of the start page. It contains no other CV fields.
 * - `example`: no file of your own (template); the fictional name, which the site marks as sample data
 * - `approved`: the display name your own file explicitly approves with `publish.displayName: true`
 * - `neutral`: your own file without an approved display name; the title names nobody, not even the fictional name
 */
export type StartPageName = { kind: "example"; displayName: string } | { kind: "approved"; displayName: string } | { kind: "neutral" };

/**
 * Result for the build: the name for the title, the public profile of your own file (`null` for the template, whose
 * fictional sample profile the site shows instead) with the approved AI images of its stations and the number of
 * approved images whose station is not on the journey, or the message why your own file or an image was not taken over.
 */
export type StartPageResult =
  | { ok: true; name: StartPageName; profile: PublicProfile | null; images: JourneyImage[]; outsideImages: number }
  | { ok: false; message: string };

/**
 * The name for the title of the start page. From your own file it comes only with `publish.displayName: true` and a
 * display name; otherwise the title stays neutral, so that a real page never appears with the fictional name. The full
 * name stays internal.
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
 * The profile for the "Profil" view: only the fields and records of your own file approved for the profile
 * (`publicProfile`). The template yields `null`, because the site then shows its marked fictional sample profile.
 */
export function startPageProfile(load: Extract<CvLoad, { ok: true }>): PublicProfile | null {
  return load.source.kind === "template" ? null : publicProfile(load.cv);
}

/**
 * Name and profile for the delivered HTML. The build (`scripts/prerender.mjs`) calls this on the server and writes only
 * the result into `dist/index.html`; the CV file itself never reaches the build. `CV_FILE` comes from the server
 * configuration as for the backend start. Without it the example name and the sample profile apply without reading the
 * template, so the static build does not need the template, which deployments do not receive (`.vercelignore`). An
 * invalid file of your own stops the build with the same messages as the backend start instead of delivering a page
 * with wrong data. With a file of your own and `TIMELINE_DIR`, the approved AI images of the stations on the journey
 * come along (`approvedJourneyImages`); an approved image that was changed or no longer meets the requirements stops
 * the build as well.
 */
export async function loadStartPage(env: Environment = process.env, templatePath?: string): Promise<StartPageResult> {
  const none = { images: [], outsideImages: 0 };
  if ((env.CV_FILE?.trim() ?? "") === "") return { ok: true, name: { kind: "example", displayName: EXAMPLE_DISPLAY_NAME }, profile: null, ...none };
  const load = await loadCv(env, templatePath);
  if (!load.ok) return { ok: false, message: cvFailureLines(load).join("\n") };
  const name = startPageName(load);
  if (load.source.kind === "template") return { ok: true, name, profile: null, ...none };
  const images = await approvedJourneyImages(env, journeyStations(load.cv));
  if (!images.ok) return { ok: false, message: `Bilder der Reise: ${images.message}` };
  return { ok: true, name, profile: publicProfile(load.cv), images: images.images, outsideImages: images.outside };
}
