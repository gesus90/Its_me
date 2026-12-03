import { expect, test as base, type Page } from "@playwright/test";

/**
 * Every browser test runs in isolation: requests to any address other than the local build are aborted and fail the
 * test, as do errors in the browser console, such as a mismatch while hydrating the prerendered HTML.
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

/** From this width on the source panel docks on the right; below it, it opens as a bottom sheet (DESIGN.md, section 4). */
export const DOCK_WIDTH = 1024;

/** Opens the start page and waits until React has hydrated the prerendered HTML and the input field is ready, in either language. */
export async function openStartPage(page: Page, search = "") {
  await page.goto(`/${search}`);
  await expect(page.getByRole("textbox", { name: /^(Frage stellen|Ask a question)$/ })).toBeEnabled();
}

/** The currently visible view; all others are hidden in the same document. */
export function visibleView(page: Page) {
  return page.locator(".view:not(.off)");
}

/** Checks that neither the page nor the scroll area extends horizontally beyond the viewport width. */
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

/** Presses Tab (or Shift+Tab) until the wanted element has focus, and fails after `limit` steps. */
export async function tabTo(page: Page, isTarget: () => boolean, key: "Tab" | "Shift+Tab" = "Tab", limit = 40) {
  for (let step = 0; step < limit; step += 1) {
    await page.keyboard.press(key);
    if (await page.evaluate(isTarget)) return;
  }
  throw new Error(`Ziel nach ${limit} Tab-Schritten nicht erreicht.`);
}
