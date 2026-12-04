import type { Page } from "@playwright/test";
import { expect, expectNoHorizontalOverflow, expectTitleBreaksBeforeName, openStartPage, test, titleLayout } from "./fixtures";
import { buildCaseUrl, INTERNAL_NAME } from "./buildCases";

/** Root attribute with the public profile of a file that approves nothing for the profile. */
const EMPTY_PROFILE_ATTRIBUTE = 'data-profile="{&quot;facts&quot;:{},&quot;strengths&quot;:[],&quot;samples&quot;:[],&quot;stations&quot;:[]}"';

// The start page title for a CV file of your own, on builds with fictional files (e2e/serve-build-case.ts), with one
// Playwright project per target size. The build without a file of your own (example name) is covered by
// e2e/nutzerwege.spec.ts and e2e/language.spec.ts.

/** Spacing of the title block from the design: pill to title 20px, title to subtitle 16px, centered in the column. */
async function expectTitleBlock(page: Page) {
  const block = await page.evaluate(() => {
    const box = (selector: string) => {
      const element = document.querySelector(selector);
      if (element === null) throw new Error(`${selector} fehlt.`);
      const { left, right, top, bottom } = element.getBoundingClientRect();
      return { left, right, top, bottom };
    };
    return { pill: box(".hero .pill"), title: box(".hero h1"), lead: box(".hero .lead"), column: box(".scroll .col"), field: box(".cm") };
  });
  expect(block.title.top - block.pill.bottom).toBeCloseTo(20, 0);
  expect(block.lead.top - block.title.bottom).toBeCloseTo(16, 0);
  const middle = (block.column.left + block.column.right) / 2;
  for (const part of [block.pill, block.lead]) expect(Math.abs((part.left + part.right) / 2 - middle)).toBeLessThanOrEqual(0.5);
  expect(block.field.top).toBeGreaterThan(block.lead.bottom);
}

test.describe("Eigene JSONL mit freigegebenem Namen", () => {
  test.use({ baseURL: buildCaseUrl("approved") });

  test("der Titel nennt den freigegebenen Namen im Verlauf, ohne Pille „Beispieldaten“, und bricht vor dem Namen um", async ({ page }) => {
    await openStartPage(page);
    await page.evaluate(() => document.fonts.ready);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Hallo, ich bin Anna Muster.");
    const name = page.locator(".hero h1 .spec");
    await expect(name).toHaveText("Anna Muster");
    await expect(name).toHaveCSS("background-clip", "text");
    await expect(name).toHaveCSS("background-image", /linear-gradient/);
    await expect(page.locator(".hero h1")).toHaveCSS("color", "rgb(232, 234, 237)");
    await expect(page.locator(".hero .pill")).toHaveText(["Antworten nur aus freigegebenen Quellen"]);
    await expect(page.locator(".dot-sample")).toHaveCount(0);
    await expect(page.locator(".chip")).toHaveCount(0);
    await expect(page).toHaveTitle("Its me! – Anna Muster: Chat, Profil, Projekte und Erfahrungen (Testvorschau)");
    await expect(page.locator("body")).not.toContainText("Max Beispiel");
    await expect(page.locator("body")).not.toContainText(INTERNAL_NAME);

    const layout = await titleLayout(page);
    expectTitleBreaksBeforeName(layout);
    // On the smartphone "Hallo, ich bin" and the name do not fit on one line: the name starts the second line.
    if ((page.viewportSize()?.width ?? 0) < 560) expect(layout?.name.top).toBeCloseTo((layout?.title.top ?? 0) + (layout?.lineHeight ?? 0), 0);
    await expectTitleBlock(page);
    await expectNoHorizontalOverflow(page);

    await page.getByRole("button", { name: "English", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Hi, I am Anna Muster.");
    await expect(page).toHaveTitle("Its me! – Anna Muster: chat, profile, projects and experience (test preview)");
    expectTitleBreaksBeforeName(await titleLayout(page));
    await expectNoHorizontalOverflow(page);
  });

  test("der Name steht schon im ausgelieferten HTML, der Titel springt beim Laden nicht", async ({ page, request }) => {
    const html = await (await request.get("/")).text();
    // The file approves nothing for the profile, so the public data of the "Profil" view is empty.
    expect(html).toContain(`<div id="root" data-start-name="approved" data-display-name="Anna Muster" ${EMPTY_PROFILE_ATTRIBUTE}>`);
    expect(html).toContain('<span class="name"><span class="spec">Anna Muster</span>.</span>');
    expect(html).toContain("<title>Its me! – Anna Muster: chat, profile, projects and experience (test preview)</title>");
    expect(html).not.toContain(INTERNAL_NAME);
    expect(html).not.toContain("Max Beispiel");

    // The script bundle is held back: until then the page shows only the delivered HTML.
    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("**/*.js", async (route) => {
      await held;
      await route.continue();
    });
    await page.goto("/", { waitUntil: "commit" });
    const title = page.locator("#root #hero-title");
    await expect(title).toHaveText("Hallo, ich bin Anna Muster.");
    await page.evaluate(() => document.fonts.ready);
    const before = await title.boundingBox();
    release();
    await expect(page.getByRole("textbox", { name: "Frage stellen" })).toBeEnabled();
    await expect(title).toHaveText("Hallo, ich bin Anna Muster.");
    expect(await title.boundingBox()).toEqual(before);
  });
});

test.describe("Eigene JSONL ohne freigegebenen Namen", () => {
  test.use({ baseURL: buildCaseUrl("neutral") });

  test("der neutrale Titel erscheint ohne Verlauf und ohne Lücke, nie der Beispielname", async ({ page, request }) => {
    const html = await (await request.get("/")).text();
    expect(html).toContain(`<div id="root" data-start-name="neutral" ${EMPTY_PROFILE_ATTRIBUTE}>`);
    for (const hidden of ["Max Beispiel", "Anna Muster", INTERNAL_NAME, "dot dot-sample"]) expect(html).not.toContain(hidden);

    await openStartPage(page);
    await page.evaluate(() => document.fonts.ready);
    const title = page.getByRole("heading", { level: 1 });
    await expect(title).toHaveText("Frag mich, was du wissen möchtest.");
    expect(await title.innerHTML()).toBe("Frag mich, was du wissen möchtest.");
    await expect(page.locator(".hero h1 .spec, .hero h1 .name")).toHaveCount(0);
    await expect(page.locator(".hero .pill")).toHaveText(["Antworten nur aus freigegebenen Quellen"]);
    await expect(page).toHaveTitle("Its me! – Chat, Profil, Projekte und Erfahrungen (Testvorschau)");
    await expect(page.locator("body")).not.toContainText("Max Beispiel");
    expect(await titleLayout(page)).toBeNull();
    await expectTitleBlock(page);
    await expectNoHorizontalOverflow(page);

    await page.getByRole("button", { name: "English", exact: true }).click();
    await expect(title).toHaveText("Ask me anything.");
    await expect(page).toHaveTitle("Its me! – Chat, profile, projects and experience (test preview)");
    await expect(page.locator("body")).not.toContainText("Max Beispiel");
  });
});
