import type { Page } from "@playwright/test";
import { buildCaseUrl, HIDDEN, INTERNAL_NAME, REVOKED_QUESTION } from "./buildCases";
import { MODEL_OUTAGE, MODEL_SLOW } from "./chatServices";
import { DOCK_WIDTH, expect, expectNoHorizontalOverflow, openStartPage, test } from "./fixtures";

// The chat with the chat API in the browser: the build case `chat` is served by the real chat API, which lets a
// simulated local answer model decide the route of every message, searches the records of a fictional CV file imported
// with the real import and asks the same model for the answer (e2e/buildCases.ts, e2e/chatServices.ts). Runs on all four
// target sizes.
test.use({ baseURL: buildCaseUrl("chat") });
// One test after the other per target size: the chat API answers at most four questions at a time, and the test of
// the time limit keeps one of these places for the whole limit.
test.describe.configure({ mode: "default" });

const SCHOOL_DE = "Wann hast du dein Abitur an der Musterschule gemacht?";
const SCHOOL_END = "Wann hat er die Schule beendet?";
const DEGREE = "Welchen Abschluss hat er gemacht?";
const GREETING_DE = "Hallo! Was möchtest du wissen?";

/** The bodies of the questions a page sends to the chat API from now on. */
function chatRequests(page: Page): { question: string; language: string; history: { question: string; answer?: string }[] }[] {
  const bodies: ReturnType<typeof chatRequests> = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/api/chat") bodies.push(request.postDataJSON());
  });
  return bodies;
}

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
  test("themenfremde Fragen bleiben in beiden Sprachen ohne Karten; Profilfragen behalten ihre Quellenregeln", async ({ page }) => {
    await openStartPage(page);
    const sent = chatRequests(page);
    await ask(page, "Wie wird morgen das Wetter?");
    const redirect = page.locator("article.a").first();
    await expect(redirect.locator(".ab")).toHaveText("Dafür fehlen mir aktuelle Daten oder die passenden Werkzeuge.");
    await expect(redirect.locator(".tag, .cite, .sc")).toHaveCount(0);

    await ask(page, "Wie kann ich Kontakt aufnehmen?");
    const contact = await settledReply(page);
    await expect(contact.locator(".ab")).toContainText("Unter Kontakt findest du das Formular.");
    await expect(contact.locator(".tag, .cite, .sc")).toHaveCount(0);
    await page.getByRole("button", { name: "English", exact: true }).click();
    const english = "I don’t have the live data or tools to answer that.";
    await expect(redirect.locator(".ab")).toHaveText(english);
    await expect(contact.locator(".ab")).toContainText("Use the form under Contact");
    await ask(page, "What will the weather be like tomorrow?");
    await expect((await settledReply(page)).locator(".ab")).toHaveText(english);
    await expect(page.locator("article.a .sc, article.a .cite")).toHaveCount(0);

    await ask(page, SCHOOL_DE);
    await expect((await settledReply(page)).locator(".sc")).toContainText("Abitur");
    expect(sent.at(-1)?.history).toEqual([]);
    for (const question of [REVOKED_QUESTION, "Where were you born?", "Wie lautet deine Privatadresse?"]) {
      await ask(page, question);
      const empty = await settledReply(page);
      await expect(empty).toHaveClass("a no-source");
      await expect(empty.locator(".ab")).toContainText("I don’t have an approved source for that.");
      await expect(empty.locator(".cite, .sc")).toHaveCount(0);
    }
    await expectNoHorizontalOverflow(page);
  });

  test("general answers and their follow-ups appear in both languages without a source section", async ({ page }) => {
    await openStartPage(page);
    await ask(page, "Warum ist der Himmel blau?");
    const german = await settledReply(page);
    await expect(german.locator("[lang=de]")).toHaveText("Luftmoleküle streuen blaues Licht stärker als rotes.");
    await expect(german.locator(".cards, .cite, .tag")).toHaveCount(0);
    await ask(page, "Und warum erscheint er bei Sonnenuntergang rot?");
    const germanFollowUp = await settledReply(page);
    await expect(germanFollowUp.locator("[lang=de]")).toContainText("längeren Weg");
    await expect(germanFollowUp.locator(".cards, .cite, .tag")).toHaveCount(0);
    await page.getByRole("button", { name: "English", exact: true }).click();
    await ask(page, "Why is the sky blue?");
    const reply = await settledReply(page);
    await expect(reply).toContainText("The atmosphere scatters blue light.");
    await expect(reply.locator(".cards, .cite, .tag")).toHaveCount(0);
    await ask(page, "Why does it look red at sunset?");
    const sunset = await settledReply(page);
    await expect(sunset.locator("[lang=en]")).toContainText("scattering more blue light");
    await expect(sunset.locator(".cards, .cite, .tag")).toHaveCount(0);
  });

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

  test("Begrüßung, Frage und Folgefrage im selben Tab: ein freundlicher Satz, dann zwei Antworten mit Quellenkarte", async ({ page }) => {
    await openStartPage(page);
    const sent = chatRequests(page);

    await ask(page, "Hi");
    const greeting = await settledReply(page);
    await expect(greeting).toHaveClass("a direct");
    await expect(greeting.locator(".ab")).toHaveText(GREETING_DE);
    // No statement about the person, so no status tag, no citation and no source card.
    await expect(greeting.locator(".tag, .sc, button")).toHaveCount(0);

    await ask(page, SCHOOL_END);
    const end = await settledReply(page);
    await expect(end).toHaveClass("a answer");
    await expect(end.locator(".ab p").nth(1)).toHaveText("Mein Abitur habe ich 2013 an der Musterschule gemacht 1.");
    await expect(end.locator(".sc")).toContainText("Abitur");

    await ask(page, DEGREE);
    const degree = await settledReply(page);
    await expect(degree.locator(".tag").first()).toHaveText("Antwort aus freigegebenen Quellen");
    await expect(degree.locator(".ab p").nth(1)).toHaveText("Die Schule habe ich mit dem Abitur abgeschlossen 1.");
    await expect(degree.locator(".sc")).toHaveCount(1);
    await expect(degree.locator(".sc")).toContainText("2004-08 – 2013-06 · Musterschule, Musterstadt");
    await degree.locator(".sc").click();
    await expect(page.locator("aside.pn h2")).toHaveText("Abitur");
    await page.keyboard.press("Escape");

    // The follow-up took the answered question of this tab along; the greeting is no context for it.
    expect(sent).toEqual([
      { question: "Hi", language: "de", history: [] },
      { question: SCHOOL_END, language: "de", history: [] },
      { question: DEGREE, language: "de", history: [{ question: SCHOOL_END, answer: "Mein Abitur habe ich 2013 an der Musterschule gemacht." }] },
    ]);
    // The conversation lives only in the memory of this tab.
    expect(await page.evaluate(() => [localStorage.length, sessionStorage.length, document.cookie])).toEqual([0, 0, ""]);
    await expect(page.locator("article.a")).toHaveCount(3);
    await expectNoHorizontalOverflow(page);
  });

  test("ein zweiter Tab übernimmt keinen Verlauf: dieselbe Folgefrage hat dort keinen Beleg", async ({ page }) => {
    await openStartPage(page);
    await ask(page, SCHOOL_END);
    await expect(await settledReply(page)).toHaveClass("a answer");

    // A second tab of the same browser, with the same storage: it starts with the empty start view.
    const other = await page.context().newPage();
    const sent = chatRequests(other);
    await openStartPage(other);
    await expect(other.getByRole("heading", { level: 1 })).toContainText("Anna Muster");
    await expect(other.locator("article.a")).toHaveCount(0);
    await ask(other, DEGREE);
    const reply = await settledReply(other);
    await expect(reply).toHaveClass("a no-source");
    await expect(reply).toContainText("Dazu habe ich keine freigegebene Angabe.");
    await expect(reply.locator(".sc, button.cite")).toHaveCount(0);
    expect(sent).toEqual([{ question: DEGREE, language: "de", history: [] }]);

    // The first tab still has its conversation and answers the follow-up from it.
    await ask(page, DEGREE);
    await expect((await settledReply(page)).locator(".ab p").nth(1)).toHaveText("Die Schule habe ich mit dem Abitur abgeschlossen 1.");
    await other.close();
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
    await expect(reply).toContainText("Dazu habe ich keine freigegebene Angabe.");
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

    test("endet eine Frage nach dem Zeitlimit des Modells als Fehler; die nächste Frage wird wieder beantwortet", async ({ page }) => {
      await openStartPage(page);
      await ask(page, `${MODEL_SLOW}: ${SCHOOL_END}`);
      await expect(page.locator("article.a").last()).toHaveClass("a loading");
      const reply = await settledReply(page);
      await expect(reply).toHaveClass("a error");
      await expect(reply).toContainText("Die Antwort konnte gerade nicht erstellt werden. Der Chatverlauf wird nicht gespeichert.");
      await expect(reply.locator(".sc, button.cite")).toHaveCount(0);
      await expect(reply.getByRole("button", { name: "Erneut versuchen" })).toBeVisible();

      await ask(page, SCHOOL_END);
      await expect((await settledReply(page)).locator(".ab p").nth(1)).toHaveText("Mein Abitur habe ich 2013 an der Musterschule gemacht 1.");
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
      await expect(await settledReply(page)).toContainText("I don’t have an approved source for that.");
    });
  });
});
