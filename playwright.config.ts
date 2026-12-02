import { defineConfig } from "@playwright/test";

/** Adresse des statischen Builds aus `bun run preview`. */
const BASE_URL = "http://127.0.0.1:4174";

/** Die vier Zielgrößen aus DESIGN.md, Abschnitt 4. Smartphone und Tablets werden mit Touch und mobilem Viewport emuliert. */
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
  // Baut vor jedem Lauf neu, damit die Tests immer den aktuellen, vorgerenderten Stand prüfen.
  webServer: {
    command: "bun run build && bun run preview",
    url: `${BASE_URL}/`,
    reuseExistingServer: false,
  },
});
