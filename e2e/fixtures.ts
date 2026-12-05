import { expect, test as base, type Page } from "@playwright/test";

/**
 * Every browser test runs in isolation: requests to any address other than the local build are aborted and fail the
 * test, as do errors in the browser console, such as a mismatch while hydrating the prerendered HTML. A test that
 * provokes an expected error, such as the status `503` of the chat API during an outage of the model, names it in
 * `allowedConsoleErrors`.
 */
export const test = base.extend<{ isolation: void; allowedConsoleErrors: RegExp[] }>({
  allowedConsoleErrors: [[], { option: true }],
  isolation: [
    async ({ page, baseURL, allowedConsoleErrors }, use) => {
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
      expect(
        errors.filter((error) => !allowedConsoleErrors.some((pattern) => pattern.test(error))),
        "Fehler in der Browser-Konsole",
      ).toEqual([]);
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

/**
 * Layout of the start page title around the name: line height, top edge and width of the title, position of the unit
 * of name and full stop (`.name`), its number of boxes, the width the unit and the whole title would need on one line,
 * and whether the title overflows its box. `null` for the neutral title without a name. With `name`, the name in the
 * title is replaced first.
 */
export function titleLayout(page: Page, name?: string) {
  return page.evaluate((replacement) => {
    const title = document.querySelector<HTMLElement>(".hero h1");
    if (title === null) throw new Error("Der Titel fehlt.");
    const unit = title.querySelector<HTMLElement>(".name");
    if (unit === null) return null;
    const spec = unit.querySelector(".spec");
    if (replacement !== undefined && spec !== null) spec.textContent = replacement;
    const style = getComputedStyle(title);
    const box = title.getBoundingClientRect();
    // Widths on a single line: inline content wider than its line is start-aligned, so scrollWidth covers all of it.
    unit.style.whiteSpace = "nowrap";
    const natural = unit.scrollWidth;
    unit.style.whiteSpace = "";
    title.style.whiteSpace = "nowrap";
    const full = title.scrollWidth;
    title.style.whiteSpace = "";
    const { left, right, top, bottom } = unit.getBoundingClientRect();
    return {
      lineHeight: parseFloat(style.lineHeight),
      title: { left: box.left, right: box.right, top: box.top, bottom: box.bottom, width: box.width },
      name: { left, right, top, bottom, height: bottom - top },
      boxes: unit.getClientRects().length,
      // Below 560px app width the name always starts a line of its own (DESIGN.md, section 4, start view).
      ownLine: getComputedStyle(unit).display === "block",
      natural,
      full,
      clipped: title.scrollWidth > title.clientWidth + 0.5,
      ellipsis: getComputedStyle(unit).textOverflow === "ellipsis" || style.textOverflow === "ellipsis",
    };
  }, name);
}

/**
 * Checks the line breaking of the title: name and full stop never break apart; a title too long for one line, and on the
 * smartphone every title, breaks before the name; only a name wider than the column runs over several lines. Nothing is
 * clipped or shortened.
 */
export function expectTitleBreaksBeforeName(layout: Awaited<ReturnType<typeof titleLayout>>) {
  if (layout === null) throw new Error("Der Titel nennt keinen Namen.");
  const { lineHeight, title, name, natural, full } = layout;
  expect(layout.boxes).toBe(1);
  expect(layout.clipped).toBe(false);
  expect(layout.ellipsis).toBe(false);
  expect(name.left).toBeGreaterThanOrEqual(title.left - 0.5);
  expect(name.right).toBeLessThanOrEqual(title.right + 0.5);
  if (natural <= title.width + 0.5) expect(name.height).toBeCloseTo(lineHeight, 0);
  else expect(name.height).toBeGreaterThanOrEqual(2 * lineHeight - 1);
  if (layout.ownLine || full > title.width + 0.5) expect(name.top).toBeGreaterThanOrEqual(title.top + lineHeight - 1);
  else expect(name.top).toBeCloseTo(title.top, 0);
}
