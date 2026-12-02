import { expect, test as base, type Page } from "@playwright/test";

/**
 * Jeder Browsertest läuft isoliert: Anfragen an andere Adressen als den lokalen Build werden abgebrochen und lassen den
 * Test scheitern, ebenso Fehler in der Browser-Konsole, etwa eine Abweichung beim Übernehmen des vorgerenderten HTML.
 */
export const test = base.extend<{ isolation: void }>({
  isolation: [
    async ({ page, baseURL }, use) => {
      const external: string[] = [];
      const errors: string[] = [];
      await page.route("**/*", (route) => {
        const url = route.request().url();
        if (url.startsWith(`${baseURL}/`)) return route.continue();
        external.push(url);
        return route.abort();
      });
      page.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text());
      });
      page.on("pageerror", (error) => errors.push(error.message));

      await use();

      expect(external, "Anfragen an fremde Server").toEqual([]);
      expect(errors, "Fehler in der Browser-Konsole").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/** Ab dieser Breite dockt das Quellenpanel rechts an, darunter öffnet es als Bottom Sheet (DESIGN.md, Abschnitt 4). */
export const DOCK_WIDTH = 1024;

/** Öffnet die Startseite und wartet, bis React das vorgerenderte HTML übernommen hat und das Eingabefeld bereit ist. */
export async function openStartPage(page: Page, search = "") {
  await page.goto(`/${search}`);
  await expect(page.getByRole("textbox", { name: "Frage stellen" })).toBeEnabled();
}

/** Die gerade sichtbare Ansicht; alle übrigen stehen ausgeblendet im selben Dokument. */
export function visibleView(page: Page) {
  return page.locator(".view:not(.off)");
}

/** Prüft, dass weder die Seite noch der Scrollbereich waagerecht über die Ansichtsbreite hinausragt. */
export async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => {
    const scroller = document.querySelector<HTMLElement>(".scroll");
    return {
      page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      scroller: scroller === null ? 0 : scroller.scrollWidth - scroller.clientWidth,
    };
  });
  expect(overflow).toEqual({ page: 0, scroller: 0 });
}

/** Drückt Tab (oder Umschalt+Tab), bis das gesuchte Element den Fokus hat, und scheitert nach `limit` Schritten. */
export async function tabTo(page: Page, isTarget: () => boolean, key: "Tab" | "Shift+Tab" = "Tab", limit = 40) {
  for (let step = 0; step < limit; step += 1) {
    await page.keyboard.press(key);
    if (await page.evaluate(isTarget)) return;
  }
  throw new Error(`Ziel nach ${limit} Tab-Schritten nicht erreicht.`);
}
