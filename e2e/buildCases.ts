/**
 * Builds for the browser tests, each served at a port of its own. Every build runs with the build command from
 * `package.json` into a temporary directory and reads neither `CV_FILE` from the environment nor the local `assets/`,
 * so the tests see the same pages on every machine:
 * - `example`: no CV file of its own (example name) and no portrait, the default state of the template
 * - `approved` and `neutral`: a fictional CV file that approves its display name or not
 * - `portrait` and `portrait-example`: the fictional placeholder portrait from `e2e/portraitImage.ts`, with the approved
 *   name or with the example name
 * - `profile`: a fictional CV file with approved and unapproved profile content (`PROFILE_RECORDS`)
 *
 * `playwright.config.ts` starts them with `e2e/serve-build-case.ts`.
 */
export const BUILD_CASES = {
  example: { port: 4174, cv: null, portrait: false },
  approved: { port: 4175, cv: { displayName: "Anna Muster", publish: true, profile: false }, portrait: false },
  neutral: { port: 4176, cv: { displayName: "Anna Muster", publish: false, profile: false }, portrait: false },
  portrait: { port: 4177, cv: { displayName: "Anna Muster", publish: true, profile: false }, portrait: true },
  "portrait-example": { port: 4178, cv: null, portrait: true },
  profile: { port: 4179, cv: { displayName: "Anna Muster", publish: true, profile: true }, portrait: false },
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

/** Value in the fictional CV file of the build case `profile` that is not approved for the profile; it must never appear. */
export const HIDDEN = "INTERN-NICHT-FREIGEGEBEN";

/**
 * Profile fields and records of the build case `profile`. Approved for the profile: target role, location, short
 * profile, availability and way of working, three strengths and two work samples. Not approved: the languages, one
 * strength and one project, both only approved for the chat. Evidence and work samples approved for the chat offer a
 * prepared question, the others do not.
 */
export const PROFILE_FIELDS = {
  targetRole: "Projektleitung Software",
  location: "Musterstadt",
  summary: "Fiktiv: zehn Jahre Leitung von Softwareprojekten, nur für die Browsertests.",
  availability: "ab 01.04.2027",
  workMode: "Remote",
  languages: HIDDEN,
  strengths: ["teams", "intern", "planung", "pruefung"],
  workSamples: ["intern-projekt", "umzug", "werkzeug"],
  publish: { targetRole: true, location: true, summary: true, availability: true, workMode: true },
};

export const PROFILE_RECORDS = [
  { type: "station", id: "station-musterwerk", title: HIDDEN, organization: "Musterwerk AG", from: "2020-02", description: HIDDEN, publish: { profile: true, chat: true } },
  { type: "skill", id: "teams", name: "Teams führen", summary: "Acht Personen, klare Ziele.", evidence: ["station-musterwerk"], publish: { profile: true } },
  { type: "skill", id: "intern", name: HIDDEN, summary: HIDDEN, publish: { chat: true } },
  { type: "skill", id: "planung", name: "Planung", evidence: ["intern-projekt", "umzug"], publish: { profile: true } },
  { type: "skill", id: "pruefung", name: "Prüfung", summary: "Jede Änderung geprüft.", evidence: ["werkzeug"], publish: { profile: true } },
  {
    type: "project",
    id: "umzug",
    title: "Umzug des Rechenzentrums",
    summary: "Rechenzentrum",
    role: "Projektleitung",
    year: 2023,
    contribution: "Fiktiv: Plan, Team und Probeläufe aufgestellt.",
    result: "Fiktiv: Umzug ohne eine Minute Ausfall.",
    sourceUrl: "https://example.org/umzug",
    publish: { profile: true, chat: true },
  },
  { type: "project", id: "intern-projekt", title: HIDDEN, summary: HIDDEN, contribution: HIDDEN, publish: { chat: true } },
  { type: "project", id: "werkzeug", title: "Planungswerkzeug", summary: "Werkzeug", result: "Fiktiv: Pläne in Minuten statt Tagen.", publish: { profile: true } },
];
