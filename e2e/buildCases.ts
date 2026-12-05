/**
 * Builds for the browser tests, each served at a port of its own. Every build runs with the build command from
 * `package.json` into a temporary directory and reads neither `CV_FILE` from the environment nor the local `assets/`,
 * so the tests see the same pages on every machine:
 * - `example`: no CV file of its own (example name) and no portrait, the default state of the template
 * - `approved` and `neutral`: a fictional CV file that approves its display name or not
 * - `portrait` and `portrait-example`: the fictional placeholder portrait from `e2e/portraitImage.ts`, with the approved
 *   name or with the example name
 * - `profile`: a fictional CV file with approved and unapproved profile content (`PROFILE_RECORDS`)
 * - `timeline`: a fictional CV file with four stations approved for the profile (`TIMELINE_STATIONS`) and AI images from
 *   the real image tool with its local placeholder: approved for school and work, discarded for the apprenticeship and a
 *   draft for studies (`TIMELINE_DECISIONS`)
 * - `timeline-preview`: the preview page of the image tool for the same stations and variants instead of the site
 * - `chat`: a fictional CV file whose records approved for the chat run through the real import into a simulated Qdrant;
 *   the site is built with `CHAT_MODE=api` and served by the real chat API (`server/chat.ts`) with simulated embedding
 *   and answer models (`e2e/chatServices.ts`). One FAQ entry was approved at the import and withdrawn afterwards
 *   (`REVOKED_QUESTION`)
 *
 * `playwright.config.ts` starts them with `e2e/serve-build-case.ts`.
 */
export const BUILD_CASES = {
  example: { port: 4174, cv: null, portrait: false, timeline: null, chat: false },
  approved: { port: 4175, cv: { displayName: "Anna Muster", publish: true, profile: false }, portrait: false, timeline: null, chat: false },
  neutral: { port: 4176, cv: { displayName: "Anna Muster", publish: false, profile: false }, portrait: false, timeline: null, chat: false },
  portrait: { port: 4177, cv: { displayName: "Anna Muster", publish: true, profile: false }, portrait: true, timeline: null, chat: false },
  "portrait-example": { port: 4178, cv: null, portrait: true, timeline: null, chat: false },
  profile: { port: 4179, cv: { displayName: "Anna Muster", publish: true, profile: true }, portrait: false, timeline: null, chat: false },
  timeline: { port: 4180, cv: { displayName: "Anna Muster", publish: true, profile: false }, portrait: false, timeline: "site", chat: false },
  "timeline-preview": { port: 4181, cv: { displayName: "Anna Muster", publish: true, profile: false }, portrait: false, timeline: "preview", chat: false },
  chat: { port: 4183, cv: { displayName: "Anna Muster", publish: true, profile: false }, portrait: false, timeline: null, chat: true },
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

/**
 * Stations of the build cases `timeline` and `timeline-preview`, each with a kind and approved for the profile. Their
 * record IDs must never appear on the site.
 */
export const TIMELINE_STATIONS = [
  { type: "station", id: "schule-intern", kind: "school", title: "Abitur", organization: "Musterschule", from: "2004-08", to: "2013-06", description: "Fiktiv: Schulzeit für die Browsertests.", publish: { profile: true } },
  { type: "station", id: "studium-intern", kind: "study", title: "B. Sc. Informatik", organization: "Beispiel-Hochschule", from: "2013-10", to: "2018-03", description: "Fiktiv: Studium für die Browsertests.", publish: { profile: true } },
  { type: "station", id: "ausbildung-intern", kind: "apprenticeship", title: "Ausbildung", organization: "Musterwerk", from: "2018-04", to: "2019-03", description: "Fiktiv: Ausbildung für die Browsertests.", publish: { profile: true } },
  { type: "station", id: "beruf-intern", kind: "job", title: "Projektleitung", organization: "Beispiel GmbH", from: "2019-04", description: "Fiktiv: Leitung für die Browsertests.", publish: { profile: true } },
];

/** What the person decides per station after the run: approve its variant, discard it, or leave it a draft. */
export const TIMELINE_DECISIONS: Record<string, "approve" | "discard" | "draft"> = {
  "schule-intern": "approve",
  "studium-intern": "draft",
  "ausbildung-intern": "discard",
  "beruf-intern": "approve",
};

/** Question of the FAQ entry in the build case `chat` that was approved at the import and withdrawn afterwards. */
export const REVOKED_QUESTION = "Wie hoch ist dein Gehaltswunsch?";

/**
 * Records of the build case `chat`, as imported: the school station, an FAQ entry and the FAQ entry of
 * `REVOKED_QUESTION`, whose answer must never appear. After the import its approval is withdrawn in the file, without a
 * new import, so the entry is still in the index but no longer approved.
 */
export const CHAT_RECORDS = [
  { type: "station", id: "schule-intern", kind: "school", title: "Abitur", organization: "Musterschule", location: "Musterstadt", from: "2004-08", to: "2013-06", description: "Fiktiv: Schulabschluss mit Abitur an der Musterschule.", publish: { profile: true, chat: true } },
  { type: "faq", id: "faq-remote", question: "Arbeitest du remote?", answer: "Fiktiv: ja, an bis zu drei Tagen pro Woche.", publish: { chat: true } },
  { type: "faq", id: "faq-gehalt", question: REVOKED_QUESTION, answer: HIDDEN, publish: { chat: true } },
];
