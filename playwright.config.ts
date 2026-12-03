import { defineConfig } from "@playwright/test";
import { BUILD_CASES, buildCaseUrl, type BuildCase } from "./e2e/buildCases";

/** Address of the build in the default state of the template: example name, no portrait. */
const BASE_URL = buildCaseUrl("example");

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
  // Rebuilds before every run so the tests always check the current prerendered state. Every build runs with the build
  // command from package.json into a temporary directory and reads neither CV_FILE nor the local assets/: the default
  // state at BASE_URL, builds with fictional CV files and builds with a fictional portrait (e2e/buildCases.ts).
  webServer: (Object.keys(BUILD_CASES) as BuildCase[]).map((buildCase) => ({
    command: `bun e2e/serve-build-case.ts ${buildCase}`,
    url: `${buildCaseUrl(buildCase)}/`,
    reuseExistingServer: false,
    // SIGTERM lets the script remove its temporary build directory before it ends.
    gracefulShutdown: { signal: "SIGTERM" as const, timeout: 2000 },
  })),
});
