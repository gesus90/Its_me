import { EXAMPLE_NAME } from "./demoData";
import type { DocumentText, Language } from "./language";
import { UI_TEXTS } from "./texts";

/**
 * Name of the person presenting themselves in the title of the start page. The build takes it from the backend
 * (`server/startPage.ts`) and writes it into the delivered HTML; the CV file itself stays on the server.
 * - `example`: no file of your own; the fictional name from the template, marked with the sample data pill
 * - `approved`: the display name your own file explicitly approves for publication
 * - `neutral`: your own file without an approved name; the title names nobody, not even the fictional name
 */
export type StartName = { kind: "example"; displayName: string } | { kind: "approved"; displayName: string } | { kind: "neutral" };

/** Name without prerendered HTML, i.e. on the development server, which reads no server configuration. */
export const EXAMPLE_START_NAME: StartName = { kind: "example", displayName: EXAMPLE_NAME };

/** Attributes of the root element that carry the name from the prerendered HTML to React, so that hydration matches. */
export const START_NAME_ATTRIBUTES = { kind: "data-start-name", displayName: "data-display-name" } as const;

/**
 * The name the build has written into the root element. Missing or unknown values yield the neutral title, so that a
 * page whose name cannot be read never appears with the fictional name.
 */
export function readStartName(root: Element): StartName {
  const kind = root.getAttribute(START_NAME_ATTRIBUTES.kind);
  const displayName = root.getAttribute(START_NAME_ATTRIBUTES.displayName) ?? "";
  if ((kind === "example" || kind === "approved") && displayName.trim() !== "") return { kind, displayName };
  return { kind: "neutral" };
}

/** The name shown in the title, or `null` for the neutral title. */
export function shownName(name: StartName): string | null {
  return name.kind === "neutral" ? null : name.displayName;
}

/** Document title and description in a language; they name the person as the title of the start page does. */
export function documentText(language: Language, name: StartName): DocumentText {
  return UI_TEXTS[language].document(shownName(name));
}
