/**
 * Builds with a fictional CV file of their own for the browser tests of the start page title, next to the build without
 * one at port 4174: one approves its display name, one does not. `playwright.config.ts` starts them with
 * `e2e/serve-name-case.ts`; `e2e/start-name.spec.ts` checks them.
 */
export const NAME_CASES = {
  approved: { port: 4175, displayName: "Anna Muster", publish: true },
  neutral: { port: 4176, displayName: "Anna Muster", publish: false },
} as const;

export type NameCase = keyof typeof NAME_CASES;

export function nameCaseUrl(nameCase: NameCase): string {
  return `http://127.0.0.1:${NAME_CASES[nameCase].port}`;
}

/** Full name in the fictional file. It stays internal and must never appear on the page. */
export const INTERNAL_NAME = "Kim Muster INTERN";
