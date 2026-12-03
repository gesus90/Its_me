/**
 * Builds for the browser tests, each served at a port of its own. Every build runs with the build command from
 * `package.json` into a temporary directory and reads neither `CV_FILE` from the environment nor the local `assets/`,
 * so the tests see the same pages on every machine:
 * - `example`: no CV file of its own (example name) and no portrait, the default state of the template
 * - `approved` and `neutral`: a fictional CV file that approves its display name or not
 * - `portrait` and `portrait-example`: the fictional placeholder portrait from `e2e/portraitImage.ts`, with the approved
 *   name or with the example name
 *
 * `playwright.config.ts` starts them with `e2e/serve-build-case.ts`.
 */
export const BUILD_CASES = {
  example: { port: 4174, cv: null, portrait: false },
  approved: { port: 4175, cv: { displayName: "Anna Muster", publish: true }, portrait: false },
  neutral: { port: 4176, cv: { displayName: "Anna Muster", publish: false }, portrait: false },
  portrait: { port: 4177, cv: { displayName: "Anna Muster", publish: true }, portrait: true },
  "portrait-example": { port: 4178, cv: null, portrait: true },
} as const;

export type BuildCase = keyof typeof BUILD_CASES;

export function isBuildCase(name: string | undefined): name is BuildCase {
  return name !== undefined && Object.hasOwn(BUILD_CASES, name);
}

export function buildCaseUrl(buildCase: BuildCase): string {
  return `http://127.0.0.1:${BUILD_CASES[buildCase].port}`;
}

/** Full name in the fictional CV files. It stays internal and must never appear on the page. */
export const INTERNAL_NAME = "Kim Muster INTERN";
