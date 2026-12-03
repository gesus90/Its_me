import { defineConfig } from "@playwright/test";
import { NAME_CASES, nameCaseUrl, type NameCase } from "./e2e/nameCases";

/** Address of the static build served by `bun run preview`. */
const BASE_URL = "http://127.0.0.1:4174";

/** The four target sizes from DESIGN.md, section 4. Smartphone and tablets are emulated with touch and a mobile viewport. */
const TARGETS = [
  { name: "smartphone", width: 390, height: 844, mobile: true },
  { name: "tablet-hoch", width: 820, height: 1180, mobile: true },
  { name: "tablet-quer", width: 1180, height: 820, mobile: true },
  { name: "desktop", width: 1440, height: 900, mobile: false },
];

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: true,
  retries: 0,
  reporter: [["list"]],
  outputDir: "test-results/e2e",
  use: {
    baseURL: BASE_URL,
    browserName: "chromium",
    locale: "de-DE",
    timezoneId: "Europe/Berlin",
    colorScheme: "dark",
    serviceWorkers: "block",
    trace: "retain-on-failure",
  },
  projects: TARGETS.map(({ name, width, height, mobile }) => ({
    name,
    use: { viewport: { width, height }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1 },
  })),
  // Rebuilds before every run so the tests always check the current prerendered state: the build without a CV file of
  // its own (example name), and two builds with fictional files for an approved name and without one.
  webServer: [
    {
      command: "bun run build && bun run preview",
      url: `${BASE_URL}/`,
      reuseExistingServer: false,
    },
    ...(Object.keys(NAME_CASES) as NameCase[]).map((nameCase) => ({
      command: `bun e2e/serve-name-case.ts ${nameCase}`,
      url: `${nameCaseUrl(nameCase)}/`,
      reuseExistingServer: false,
      // SIGTERM lets the script remove its temporary build directory before it ends.
      gracefulShutdown: { signal: "SIGTERM" as const, timeout: 2000 },
    })),
  ],
});
