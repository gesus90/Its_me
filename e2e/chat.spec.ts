import type { Page } from "@playwright/test";
import { buildCaseUrl, HIDDEN, INTERNAL_NAME, REVOKED_QUESTION } from "./buildCases";
import { MODEL_OUTAGE } from "./chatServices";
import { DOCK_WIDTH, expect, expectNoHorizontalOverflow, openStartPage, test } from "./fixtures";

// The chat with the chat API in the browser: the build case `chat` is served by the real chat API, which searches the
// records of a fictional CV file imported with the real import and asks a simulated local answer model
// (e2e/buildCases.ts, e2e/chatServices.ts). Runs on all four target sizes.
test.use({ baseURL: buildCaseUrl("chat") });

const SCHOOL_DE = "Wann hast du dein Abitur an der Musterschule gemacht?";

async function ask(page: Page, question: string) {
  await page.getByRole("textbox", { name: /^(Frage stellen|Ask a question)$/ }).fill(question);
  await page.getByRole("button", { name: /^(Frage senden|Send question)$/ }).click();
}

/** The latest answer once it has left the loading state. */
async function settledReply(page: Page) {
  const reply = page.locator("article.a").last();
  await expect(reply).not.toHaveClass(/loading/);
  return reply;
}

test.describe("Chat mit der Chat-API", () => {
  test("eine belegte Frage liefert das Jahr mit anklickbarer Quellenkarte; das Panel zeigt den freigegebenen Beleg", async ({ page }) => {
    await openStartPage(page);
    await expect(page.getByRole("textbox", { name: "Frage stellen" })).toHaveAttribute("placeholder", "Stell eine Frage …");
    await expect(page.locator(".privacy")).toHaveText("Kein Tracking. Fragen gehen nur an diese Website und werden nicht gespeichert.");
    const requests: string[] = [];
    page.on("request", (request) => requests.push(`${request.method()} ${new URL(request.url()).pathname}`));

    await ask(page, SCHOOL_DE);
    const reply = await settledReply(page);
    await expect(reply).toHaveClass("a answer");
    await expect(reply.locator(".tag").first()).toHaveText("Antwort aus freigegebenen Quellen");
    await expect(reply.locator(".ab p").nth(1)).toHaveText("Mein Abitur habe ich 2013 an der Musterschule gemacht 1.");
    const card = reply.locator(".sc");
    await expect(card).toHaveCount(1);
    await expect(card).toContainText("Station");
    await expect(card).toContainText("Abitur");
    await expect(card).toContainText("2004-08 – 2013-06 · Musterschule, Musterstadt");
    await expect(card).toContainText("Freigegeben");
    // The only request after loading the page is the question to the chat API of the same site.
    expect(requests).toEqual(["POST /api/chat"]);
    await expect(page.locator(".sug")).toHaveCount(0);

    await card.click();
    const panel = page.locator("aside.pn");
    await expect(panel.getByRole("heading", { name: "Abitur" })).toBeVisible();
    await expect(panel.locator(".ok")).toHaveText("Freigegebene Quelle");
    await expect(panel).toContainText("Zeitraum: 2004-08 bis 2013-06");
    const box = await panel.boundingBox();
    const width = page.viewportSize()?.width ?? 0;
    // Docked on the right from 1024px, otherwise a bottom sheet over the full width.
    expect(box !== null && (width >= DOCK_WIDTH ? box.x > width / 2 : Math.round(box.x) === 0)).toBe(true);
    await expectNoHorizontalOverflow(page);
    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);
    await reply.getByRole("button", { name: "Quelle 1: Abitur" }).click();
    await expect(page.locator("aside.pn h2")).toHaveText("Abitur");
    await expect(page.locator("body")).not.toContainText(INTERNAL_NAME);
  });

  test("eine eindeutige FAQ-Frage kommt direkt aus dem freigegebenen Beleg", async ({ page }) => {
    await openStartPage(page);
    await ask(page, "Arbeitest du remote?");
    const reply = await settledReply(page);
    await expect(reply.locator(".tag").first()).toHaveText("Antwort aus den FAQ");
    await expect(reply.locator(".ab p").nth(1)).toHaveText("Fiktiv: ja, an bis zu drei Tagen pro Woche. 1");
    await expect(reply.locator(".sc")).toContainText("Arbeitest du remote?");
  });

  test("ohne passenden Beleg und nach entzogener Freigabe gibt es keine Antwort", async ({ page }) => {
    await openStartPage(page);
    await ask(page, "Magst du Fußball?");
    let reply = await settledReply(page);
    await expect(reply).toHaveClass("a no-source");
    await expect(reply).toContainText("Zu „Magst du Fußball?“ gibt es in den freigegebenen Quellen keine passende Quelle. Ohne Quelle gibt es keine Antwort.");
    await expect(reply.locator(".sc, button.cite")).toHaveCount(0);

    // The entry is still in the index, but its approval was withdrawn in the source file after the import.
    await ask(page, REVOKED_QUESTION);
    reply = await settledReply(page);
    await expect(reply).toHaveClass("a no-source");
    await expect(page.locator("body")).not.toContainText(HIDDEN);
    await expectNoHorizontalOverflow(page);
  });

  test.describe("bei einem Ausfall des Antwortmodells", () => {
    // The chat API answers with 503; Chromium reports the status of the failed request in the console.
    test.use({ allowedConsoleErrors: [/status of 503/] });

    test("zeigt der Chat den Fehler mit „Erneut versuchen“ statt einer unbelegten Antwort", async ({ page }) => {
      await openStartPage(page);
      await ask(page, `${MODEL_OUTAGE}: ${SCHOOL_DE}`);
      const reply = await settledReply(page);
      await expect(reply).toHaveClass("a error");
      await expect(reply).toContainText("Die Antwort konnte gerade nicht erstellt werden. Der Chatverlauf wird nicht gespeichert.");
      await expect(reply.locator(".sc")).toHaveCount(0);
      await reply.getByRole("button", { name: "Erneut versuchen" }).click();
      await expect(page.getByRole("textbox", { name: "Frage stellen" })).toBeFocused();
      await expect(await settledReply(page)).toHaveClass("a error");
    });
  });

  test.describe("auf Englisch", () => {
    test.use({ locale: "en-US" });

    test("dieselbe Frage auf Englisch wird auf Englisch beantwortet, mit derselben Quellenkarte", async ({ page }) => {
      await openStartPage(page);
      await expect(page.getByRole("textbox", { name: "Ask a question" })).toHaveAttribute("placeholder", "Ask a question …");
      await ask(page, "When did you get your Abitur at the Musterschule?");
      const reply = await settledReply(page);
      await expect(reply.locator(".tag").first()).toHaveText("Answer from approved sources");
      await expect(reply.locator(".ab p").nth(1)).toHaveText("I got my Abitur at the Musterschule in 2013 1.");
      await expect(reply.locator("[lang]")).toHaveAttribute("lang", "en");
      await expect(reply.locator(".sc")).toContainText("2004-08 – 2013-06 · Musterschule, Musterstadt");
      await expect(reply.locator(".sc .ok")).toHaveText("Approved");
      await reply.locator(".sc").click();
      await expect(page.locator("aside.pn .ok")).toHaveText("Approved source");
      // On smartphone and tablet the panel is a bottom sheet over the input field.
      await page.keyboard.press("Escape");

      await ask(page, "Do you like football?");
      await expect(await settledReply(page)).toContainText("There is no matching source for “Do you like football?” in the approved sources.");
    });
  });
});
