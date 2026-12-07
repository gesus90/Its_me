import type { Page } from "@playwright/test";
import { DOCK_WIDTH, expect, expectNoHorizontalOverflow, expectTitleBreaksBeforeName, openStartPage, tabTo, test, titleLayout, visibleView } from "./fixtures";

// The key user journeys on the built and prerendered site, with one Playwright project per target size.

/** Areas of the navigation with the main heading of their view; the profile is headed by the name of the person. */
const SECTIONS = [
  { label: "Profil", view: "profil", heading: "Max Beispiel" },
  { label: "Projekte", view: "projekte", heading: "Woran ich gearbeitet habe" },
  { label: "Erfahrungen", view: "erfahrungen", heading: "Erfahrungen" },
  { label: "Kontakt", view: "kontakt", heading: "Schreib mir" },
];

function navigation(page: Page) {
  return page.getByRole("navigation", { name: "Hauptnavigation" });
}

/** Asks a question through the input field; the start page has no sample question cards. */
async function askQuestion(page: Page, question: string) {
  await page.getByRole("textbox", { name: "Frage stellen" }).fill(question);
  await page.getByRole("button", { name: "Frage senden" }).click();
}

function lastReply(page: Page) {
  return page.locator("article.a").last();
}

function viewportOf(page: Page) {
  const viewport = page.viewportSize();
  if (viewport === null) throw new Error("Die Ansichtsgröße fehlt.");
  return viewport;
}

test.describe("Navigation", () => {
  test("wechselt alle Bereiche unter derselben Adresse ohne Verlaufseinträge", async ({ page, baseURL }) => {
    await openStartPage(page);
    const nav = navigation(page);
    for (const label of ["Chat", ...SECTIONS.map((section) => section.label)]) {
      // All five items are fully in view without swiping, on the smartphone as well.
      await expect(nav.getByRole("button", { name: label, exact: true })).toBeInViewport({ ratio: 1 });
    }
    await expect(nav.getByRole("button", { name: "Chat" })).toHaveAttribute("aria-current", "page");
    const historyLength = await page.evaluate(() => history.length);

    for (const { label, view, heading } of SECTIONS) {
      await nav.getByRole("button", { name: label, exact: true }).click();
      await expect(visibleView(page)).toHaveAttribute("data-view", view);
      await expect(visibleView(page).getByRole("heading", { level: 1, name: heading })).toBeVisible();
      await expect(nav.getByRole("button", { name: label, exact: true })).toHaveAttribute("aria-current", "page");
      await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
      await expectNoHorizontalOverflow(page);
    }

    await nav.getByRole("button", { name: "Chat" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Hallo, ich bin Max Beispiel." })).toBeVisible();
    expect(page.url()).toBe(`${baseURL}/`);
    expect(await page.evaluate(() => history.length)).toBe(historyLength);
  });

  test("die Eingabe steht nur im Chat; in jedem Bereich bleiben Impressum, Datenschutz und der Sprachumschalter erreichbar, Entwurf und Verlauf bleiben", async ({ page }) => {
    await openStartPage(page);
    const nav = navigation(page);
    const field = page.getByRole("textbox", { name: "Frage stellen" });
    const send = page.getByRole("button", { name: "Frage senden" });
    await askQuestion(page, "Wer steckt hinter dieser Seite?");
    await expect(lastReply(page)).toHaveClass(/\banswer\b/);
    await field.fill("Woran arbeitest du gerade?");
    // From 700px app width the language switch sits in the header, below that next to the footer links.
    const narrow = viewportOf(page).width < 700;
    const visibleSwitch = page.locator(narrow ? ".lang-foot" : ".lang-top");

    for (const { label, view } of SECTIONS) {
      await nav.getByRole("button", { name: label, exact: true }).click();
      await expect(visibleView(page)).toHaveAttribute("data-view", view);
      // Neither field nor send button nor the privacy sentence about the questions are in the page, so they take no
      // room and are no tab stops.
      await expect(field).toHaveCount(0);
      await expect(send).toHaveCount(0);
      await expect(page.locator(".cm, .privacy")).toHaveCount(0);
      for (const name of ["Impressum", "Datenschutz"]) await expect(page.getByRole("link", { name })).toBeInViewport({ ratio: 1 });
      await expect(visibleSwitch).toBeInViewport({ ratio: 1 });
      // The input dock keeps only the line with the links: its padding and the one line, nothing more.
      const dock = await page.evaluate(() => {
        const element = (selector: string) => {
          const found = document.querySelector<HTMLElement>(selector);
          if (found === null) throw new Error(`${selector} fehlt.`);
          return found;
        };
        const style = getComputedStyle(element(".dock"));
        const items = Array.from(document.querySelectorAll(".legal > *"))
          .filter((item) => item.getClientRects().length > 0)
          .map((item) => item.getBoundingClientRect());
        return {
          rest: element(".dock").getBoundingClientRect().height - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom) - element(".legal").getBoundingClientRect().height,
          rows: new Set(items.map((item) => Math.round((item.top + item.bottom) / 2))).size,
          bottom: element(".dock").getBoundingClientRect().bottom,
        };
      });
      expect(Math.abs(dock.rest)).toBeLessThanOrEqual(0.5);
      expect(dock.rows).toBe(1);
      expect(dock.bottom).toBeLessThanOrEqual(viewportOf(page).height + 0.5);
      await expectNoHorizontalOverflow(page);
    }

    // By keyboard: in the experience area, Tab leads from the navigation to the switch and to both links.
    const targets = ["Impressum", "Datenschutz", "Deutsch"];
    const experience = nav.getByRole("button", { name: "Erfahrungen", exact: true });
    await experience.click();
    await experience.focus();
    const stops: string[] = [];
    for (let step = 0; step < 40 && !targets.every((target) => stops.includes(target)); step += 1) {
      await page.keyboard.press("Tab");
      stops.push(
        await page.evaluate(() => {
          const active = document.activeElement;
          if (active === null) return "";
          if (active.tagName === "INPUT") return "INPUT";
          return active.matches(".legal a, .lang button") ? (active.getAttribute("aria-label") ?? active.textContent ?? "").trim() : "";
        }),
      );
    }
    expect(stops).not.toContain("INPUT");
    expect(stops.filter((stop) => targets.includes(stop))).toEqual(narrow ? ["Impressum", "Datenschutz", "Deutsch"] : ["Deutsch", "Impressum", "Datenschutz"]);

    // The visible switch changes the language in the contact area and keeps the area.
    await nav.getByRole("button", { name: "Kontakt", exact: true }).click();
    await visibleSwitch.getByRole("button", { name: "English" }).click();
    await expect(visibleView(page)).toHaveAttribute("data-view", "kontakt");
    await expect(visibleView(page).getByRole("heading", { level: 1, name: "Write to me" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Legal notice" })).toBeInViewport({ ratio: 1 });
    await expect(page.locator(".cm")).toHaveCount(0);
    await visibleSwitch.getByRole("button", { name: "Deutsch" }).click();

    // Back in the chat the field holds the unsent draft and the history is unchanged.
    await nav.getByRole("button", { name: "Chat" }).click();
    await expect(field).toHaveValue("Woran arbeitest du gerade?");
    await expect(field).toBeEnabled();
    await expect(page.locator(".u")).toHaveText(["Wer steckt hinter dieser Seite?"]);
    await expect(lastReply(page)).toHaveClass(/\banswer\b/);
    await expect(page.locator(".privacy")).toBeVisible();
    await send.click();
    await expect(page.locator(".u")).toHaveText(["Wer steckt hinter dieser Seite?", "Woran arbeitest du gerade?"]);
    await expect(field).toHaveValue("");
  });

  test("Dokumenttitel und erste Arbeitsprobe tragen den Namen „Its me!“, Profil und Projekte die gekennzeichneten Beispieldaten", async ({ page }) => {
    await openStartPage(page);
    await expect(page).toHaveTitle("Its me! – Max Beispiel: Chat, Profil, Projekte und Erfahrungen (Testvorschau)");
    const nav = navigation(page);

    // The site uses the fictional example data; the example name from the template only appears with a label.
    await nav.getByRole("button", { name: "Profil" }).click();
    await expect(visibleView(page).locator(".pill")).toHaveText("Beispieldaten");
    await expect(visibleView(page).locator(".profile-summary")).toContainText("Fiktives Profil:");

    await nav.getByRole("button", { name: "Projekte" }).click();
    await expect(visibleView(page).locator(".pill")).toHaveText("Beispieldaten");
    await expect(visibleView(page).locator(".project h2").first()).toHaveText("Atlas – Kartenwerkzeug");
    await nav.getByRole("button", { name: "Erfahrungen" }).click();
    await expect(visibleView(page).getByRole("heading", { level: 3, name: "Its me!", exact: true })).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });

  test("„Im Chat fragen“ führt aus einem Bereich mit der passenden Frage in den Chat", async ({ page }) => {
    await openStartPage(page);
    await navigation(page).getByRole("button", { name: "Erfahrungen" }).click();
    await visibleView(page).getByRole("button", { name: "Im Chat fragen: Woran arbeitest du gerade?" }).click();

    await expect(visibleView(page)).toHaveAttribute("data-view", "chat");
    await expect(navigation(page).getByRole("button", { name: "Chat" })).toHaveAttribute("aria-current", "page");
    await expect(page.locator(".u").last()).toHaveText("Woran arbeitest du gerade?");
    await expect(lastReply(page)).toHaveClass(/\banswer\b/);
  });
});

/** A rectangle from `getBoundingClientRect` as a plain object that can be transferred out of the page. */
interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

function center(box: Box) {
  return (box.left + box.right) / 2;
}

/** Groups rectangles with the same top edge into rows, such as two pills side by side. */
function rowsOf(boxes: Box[]) {
  const rows: Box[] = [];
  for (const box of boxes) {
    const row = rows.find((candidate) => Math.abs(candidate.top - box.top) < 1);
    if (row === undefined) {
      rows.push({ ...box });
    } else {
      row.left = Math.min(row.left, box.left);
      row.right = Math.max(row.right, box.right);
      row.bottom = Math.max(row.bottom, box.bottom);
    }
  }
  return rows;
}

/**
 * Measures the landing view in the browser. For title and subtitle each text line counts separately, because with
 * left-aligned text every shorter line would hang to the left, even if the element itself fills the whole column.
 */
function measureStartView() {
  const element = (selector: string) => {
    const found = document.querySelector(selector);
    if (found === null) throw new Error(`${selector} fehlt.`);
    return found;
  };
  const box = (target: Element): Box => {
    const { left, right, top, bottom } = target.getBoundingClientRect();
    return { left, right, top, bottom };
  };
  const lines = (target: Element) => {
    const range = document.createRange();
    range.selectNodeContents(target);
    const rows: Box[] = [];
    for (const rect of Array.from(range.getClientRects())) {
      if (rect.width === 0) continue;
      const middle = (rect.top + rect.bottom) / 2;
      const row = rows.find((candidate) => middle > candidate.top && middle < candidate.bottom);
      if (row === undefined) {
        rows.push({ left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom });
      } else {
        row.left = Math.min(row.left, rect.left);
        row.right = Math.max(row.right, rect.right);
      }
    }
    return rows;
  };
  const scroll = element(".scroll");
  const lead = element(".hero .lead");
  return {
    viewHeight: window.innerHeight,
    appWidth: element(".app").clientWidth,
    scrollCenter: scroll.getBoundingClientRect().left + scroll.clientLeft + scroll.clientWidth / 2,
    column: box(element(".scroll .col")),
    hero: box(element(".hero")),
    pills: Array.from(document.querySelectorAll(".hero .pill"), box),
    title: box(element(".hero h1")),
    titleLines: lines(element(".hero h1")),
    lead: box(lead),
    leadLines: lines(lead),
    leadFontSize: parseFloat(getComputedStyle(lead).fontSize),
    // Visible elements of the start view that begin below the subtitle; the area down to the input field stays free.
    below: Array.from(document.querySelectorAll(".view:not(.off) *"))
      .filter((target) => target.getClientRects().length > 0 && target.getBoundingClientRect().top >= lead.getBoundingClientRect().bottom - 0.5)
      .map((target) => target.className || target.tagName),
    dock: box(element(".dock")),
    dockPadding: parseFloat(getComputedStyle(element(".dock")).paddingTop),
    field: box(element(".cm")),
  };
}

test.describe("Startansicht", () => {
  test("Pillen, Titel und Untertitel stehen mittig mit den Abständen aus dem Entwurf, darunter bleibt die Fläche frei", async ({ page }) => {
    await openStartPage(page);
    await page.evaluate(() => document.fonts.ready);
    const start = await page.evaluate(measureStartView);
    const middle = center(start.column);
    const phone = start.appWidth < 560;

    // The column is at most 760px wide and centered, with a 16px side margin on the smartphone.
    expect(start.column.right - start.column.left).toBeLessThanOrEqual(760);
    expect(Math.abs(middle - start.scrollCenter)).toBeLessThanOrEqual(0.5);
    if (phone) expect(start.column.left).toBeCloseTo(16, 0);

    for (const row of rowsOf(start.pills)) expect(Math.abs(center(row) - middle)).toBeLessThanOrEqual(0.5);
    expect(start.titleLines.length).toBeGreaterThan(0);
    expect(start.leadLines.length).toBeGreaterThan(0);
    for (const line of [...start.titleLines, ...start.leadLines]) expect(Math.abs(center(line) - middle)).toBeLessThanOrEqual(1);
    expect(Math.abs(center(start.lead) - middle)).toBeLessThanOrEqual(0.5);
    expect(start.lead.right - start.lead.left).toBeLessThanOrEqual(34 * start.leadFontSize + 0.5);
    await expect(page.locator(".hero h1")).toHaveCSS("font-size", phone ? "32px" : "46px");
    await expect(page.locator(".hero h1")).toHaveCSS("line-height", phone ? "40px" : "56px");
    await expect(page.locator(".hero .lead")).toHaveCSS("line-height", phone ? "24px" : "26px");
    await expect(page.locator(".hero .lead")).toHaveCSS("color", "rgb(154, 160, 166)");

    // Top spacing clamp(40px, 13vh, 130px), pill to title 20px, title to subtitle 16px.
    const lastPillRow = rowsOf(start.pills).at(-1);
    if (lastPillRow === undefined) throw new Error("Die Pillen fehlen.");
    expect(start.pills[0].top - start.hero.top).toBeCloseTo(Math.min(130, Math.max(40, 0.13 * start.viewHeight)), 0);
    expect(start.title.top - lastPillRow.bottom).toBeCloseTo(20, 0);
    expect(start.lead.top - start.title.bottom).toBeCloseTo(16, 0);

    // There are no sample question cards: nothing follows the subtitle down to the input field.
    expect(start.below).toEqual([]);
    await expect(page.locator(".chip, .sug")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Beispielfragen" })).toHaveCount(0);
    expect(start.field.top).toBeGreaterThan(start.lead.bottom);

    // The title names the example name in the gradient. On desktop and tablet it fits on one line; on the smartphone it
    // breaks before the name, which starts the second line and stays in one piece.
    await expect(page.locator(".hero h1")).toHaveText("Hallo, ich bin Max Beispiel.");
    await expect(page.locator(".hero h1 .spec")).toHaveText("Max Beispiel");
    const layout = await titleLayout(page);
    expectTitleBreaksBeforeName(layout);
    expect(start.title.bottom - start.title.top).toBeCloseTo(phone ? 80 : 56, 0);
    if (phone) expect(layout?.name.top).toBeCloseTo(start.title.top + 40, 0);

    // The sources notice is a pill above the title; there is no longer a line above the input field.
    await expect(page.locator(".hero .pill").first()).toHaveText("Antworten nur aus freigegebenen Quellen");
    await expect(page.locator(".dock")).not.toContainText("freigegebenen Quellen");
    expect(start.field.top - start.dock.top).toBeCloseTo(start.dockPadding, 0);
    await expectNoHorizontalOverflow(page);
  });

  test("ein zu langer Titel bricht vor dem Namen um, ein sehr langer Name läuft ohne Kürzung auf eigenen Zeilen", async ({ page }) => {
    await openStartPage(page);
    await page.evaluate(() => document.fonts.ready);
    for (const name of ["Max Beispiel", "Maximiliane von Musterhausen", "Maximiliane Alexandra von Musterhausen-Beispielfeld", "Maximilianebeispielhausenmusterfeldname"]) {
      const layout = await titleLayout(page, name);
      expectTitleBreaksBeforeName(layout);
      await expectNoHorizontalOverflow(page);
    }
  });

  test("die Pille „Beispieldaten“ ist bis auf den gelben Punkt gleich gestaltet und entfällt, ohne die Startansicht zu verschieben", async ({ page }) => {
    await openStartPage(page);
    await page.evaluate(() => document.fonts.ready);
    const pills = page.locator(".hero .pill");
    await expect(pills).toHaveText(["Antworten nur aus freigegebenen Quellen", "Beispieldaten"]);
    const looks = await pills.evaluateAll((elements) =>
      elements.map((pill) => {
        const style = getComputedStyle(pill);
        const dot = pill.querySelector(".dot");
        const text = Array.from(pill.childNodes).find((node) => node.nodeType === Node.TEXT_NODE && (node.textContent ?? "").trim() !== "");
        if (dot === null || text === undefined) throw new Error("Punkt oder Text der Pille fehlt.");
        const range = document.createRange();
        range.selectNodeContents(text);
        const dotBox = dot.getBoundingClientRect();
        return {
          height: pill.getBoundingClientRect().height,
          paddingInline: [style.paddingLeft, style.paddingRight],
          border: [style.borderTopWidth, style.borderTopStyle, style.borderTopColor],
          radius: style.borderTopLeftRadius,
          background: style.backgroundColor,
          color: style.color,
          font: [style.fontFamily.split(",")[0], style.fontWeight, style.fontSize, style.lineHeight],
          textTransform: style.textTransform,
          dot: [dotBox.width, dotBox.height, getComputedStyle(dot).backgroundColor],
          dotGap: Math.round((range.getBoundingClientRect().left - dotBox.right) * 10) / 10,
        };
      }),
    );
    expect(looks[1]).toEqual({ ...looks[0], dot: [6, 6, "rgb(251, 191, 36)"] });
    expect(looks[0]).toEqual({
      height: 28,
      paddingInline: ["12px", "12px"],
      border: ["1px", "solid", "rgb(43, 45, 52)"],
      radius: "999px",
      background: "rgb(23, 24, 29)",
      color: "rgb(154, 160, 166)",
      font: ['"Geist Mono"', "500", "12px", "16px"],
      textTransform: "none",
      dot: [6, 6, "rgb(52, 211, 153)"],
      dotGap: 8,
    });

    // If both pills fit side by side, they sit on one row with an 8px gap, otherwise stacked with an 8px gap.
    const before = await page.evaluate(measureStartView);
    const [first, second] = before.pills;
    const sameRow = Math.abs(first.top - second.top) < 1;
    const fits = first.right - first.left + 8 + (second.right - second.left) <= before.column.right - before.column.left;
    expect(sameRow).toBe(fits);
    expect(sameRow ? second.left - first.right : second.top - first.bottom).toBeCloseTo(8, 0);

    // With a CV file of your own the sample data pill disappears. The remaining pill stays centered, 20px above the title.
    // On a single row the title block stays in place; when stacked it moves up by the removed pill row and its gap.
    await pills.nth(1).evaluate((pill) => pill.remove());
    const after = await page.evaluate(measureStartView);
    expect(after.pills).toHaveLength(1);
    expect(Math.abs(center(after.pills[0]) - center(after.column))).toBeLessThanOrEqual(0.5);
    expect(after.pills[0].top).toBeCloseTo(first.top, 0);
    expect(after.title.top - after.pills[0].bottom).toBeCloseTo(20, 0);
    const shift = sameRow ? 0 : second.bottom - first.bottom;
    for (const key of ["title", "lead"] as const) expect(before[key].top - after[key].top).toBeCloseTo(shift, 0);
    expect(after.field).toEqual(before.field);
    await expectNoHorizontalOverflow(page);
  });

  test("der Senden-Knopf ist ein heller Kreis mit dunklem Pfeil, der Textcursor ein Farbverlauf an der Einfügemarke", async ({ page }) => {
    await openStartPage(page);
    await page.evaluate(() => document.fonts.ready);
    const field = page.getByRole("textbox", { name: "Frage stellen" });
    const send = page.getByRole("button", { name: "Frage senden" });
    const sendLook = () =>
      send.evaluate((button) => {
        const style = getComputedStyle(button);
        const arrow = button.querySelector("svg");
        const { width, height } = button.getBoundingClientRect();
        return { width, height, radius: style.borderTopLeftRadius, background: style.backgroundColor, arrow: arrow === null ? null : getComputedStyle(arrow).color, opacity: style.opacity };
      });
    const circle = { width: 44, height: 44, radius: "999px", background: "rgb(232, 234, 237)", arrow: "rgb(14, 15, 19)", opacity: "1" };
    // Even while disabled because the field is empty, the button stays a light circle.
    await expect(send).toBeDisabled();
    expect(await sendLook()).toEqual(circle);

    await field.focus();
    await page.keyboard.type("Wer steckt hinter dieser Seite?");
    await expect(send).toBeEnabled();
    expect(await sendLook()).toEqual(circle);

    const caret = page.locator(".caret");
    await expect(caret).toHaveCSS("background-image", "linear-gradient(rgb(66, 133, 244), rgb(52, 168, 83) 35%, rgb(251, 188, 4) 65%, rgb(234, 67, 53))");
    await expect(caret).toHaveCSS("border-radius", "1px");
    await expect(field).toHaveCSS("caret-color", "rgba(0, 0, 0, 0)");
    // Caret position relative to the insertion point: text width up to the insertion point minus the horizontal scroll.
    const caretPlace = () =>
      page.evaluate(() => {
        const input = document.querySelector<HTMLInputElement>(".cm input");
        const mark = document.querySelector(".caret");
        const context = document.createElement("canvas").getContext("2d");
        if (input === null || mark === null || context === null) throw new Error("Eingabefeld oder Textcursor fehlt.");
        context.font = getComputedStyle(input).font;
        const fieldBox = input.getBoundingClientRect();
        const markBox = mark.getBoundingClientRect();
        const target = fieldBox.left + context.measureText(input.value.slice(0, input.selectionStart ?? 0)).width - input.scrollLeft;
        return {
          size: [markBox.width, markBox.height],
          offset: Math.abs(markBox.left - target) <= 0.5,
          middle: Math.abs((markBox.top + markBox.bottom) / 2 - (fieldBox.top + fieldBox.bottom) / 2) <= 0.5,
        };
      });
    const placed = { size: [2, 22], offset: true, middle: true };
    expect(await caretPlace()).toEqual(placed);
    for (let step = 0; step < 7; step += 1) await page.keyboard.press("ArrowLeft");
    await expect.poll(caretPlace).toEqual(placed);
  });

  test("unter dem Eingabefeld stehen der Datenschutzsatz mit Schloss und getrennt die Links, unterstrichen nur bei Hover und Fokus", async ({ page }) => {
    await openStartPage(page);
    await page.evaluate(() => document.fonts.ready);
    const foot = await page.evaluate(() => {
      const element = (selector: string) => {
        const found = document.querySelector(selector);
        if (found === null) throw new Error(`${selector} fehlt.`);
        return found;
      };
      const privacy = element(".privacy");
      const text = Array.from(privacy.childNodes).find((node) => node.nodeType === Node.TEXT_NODE && (node.textContent ?? "").trim() !== "");
      if (text === undefined) throw new Error("Der Datenschutzsatz fehlt.");
      const range = document.createRange();
      range.selectNodeContents(text);
      const textBox = range.getBoundingClientRect();
      const lockBox = element(".privacy svg").getBoundingClientRect();
      const privacyBox = privacy.getBoundingClientRect();
      const column = element(".dock .col").getBoundingClientRect();
      const legal = element(".legal").getBoundingClientRect();
      const links = Array.from(document.querySelectorAll(".legal a"), (link) => link.getBoundingClientRect());
      // Below 700px app width the language switch follows the links in the same line (DESIGN.md, section 10).
      const items = Array.from(document.querySelectorAll(".legal > *"))
        .filter((item) => item.getClientRects().length > 0)
        .map((item) => item.getBoundingClientRect());
      const style = getComputedStyle(privacy);
      return {
        middle: (column.left + column.right) / 2,
        line: (lockBox.left + textBox.right) / 2,
        gapToField: privacyBox.top - element(".cm").getBoundingClientRect().bottom,
        font: [style.fontFamily.split(",")[0], style.fontWeight, style.fontSize, style.lineHeight],
        lock: [lockBox.width, lockBox.height],
        lockGap: textBox.left - lockBox.right,
        gapToLinks: legal.top - privacyBox.bottom,
        linkOffsets: links.map((link) => Math.round(((link.top + link.bottom) / 2 - (legal.top + legal.bottom) / 2) * 10) / 10),
        linkHeights: links.map((link) => link.height),
        linkGap: links[1].left - links[0].right,
        row: (items[0].left + items[items.length - 1].right) / 2,
        rows: new Set(items.map((item) => Math.round((item.top + item.bottom) / 2))).size,
        switchGap: items.length > 2 ? items[2].left - links[1].right : null,
        lineHeight: legal.height,
      };
    });
    const narrow = (page.viewportSize()?.width ?? 0) < 700;
    expect(foot.gapToField).toBeCloseTo(10, 0);
    expect(foot.font).toEqual(["Outfit", "400", "12px", "18px"]);
    expect(Math.abs(foot.line - foot.middle)).toBeLessThanOrEqual(1);
    expect(foot.lock).toEqual([13, 13]);
    expect(foot.lockGap).toBeCloseTo(6, 0);
    expect(foot.gapToLinks).toBeCloseTo(6, 0);
    expect(foot.linkHeights).toEqual([24, 24]);
    expect(foot.linkOffsets).toEqual([0, 0]);
    expect(foot.linkGap).toBeCloseTo(16, 0);
    // Links and, below 700px, the language switch 12px next to them sit centered in one line.
    expect(foot.rows).toBe(1);
    expect(Math.abs(foot.row - foot.middle)).toBeLessThanOrEqual(1);
    expect(foot.lineHeight).toBe(narrow ? 32 : 24);
    if (narrow) expect(foot.switchGap).toBeCloseTo(12, 0);
    else expect(foot.switchGap).toBeNull();

    const impressum = page.getByRole("link", { name: "Impressum" });
    const privacyLink = page.getByRole("link", { name: "Datenschutz" });
    for (const link of [impressum, privacyLink]) {
      await expect(link).toHaveCSS("font-family", /^"Geist Mono",/);
      await expect(link).toHaveCSS("font-size", "11.5px");
      await expect(link).toHaveCSS("line-height", "16px");
      await expect(link).toHaveCSS("text-decoration-line", "none");
    }

    // Hover underlines only the link under the mouse pointer.
    await impressum.hover();
    await expect(impressum).toHaveCSS("text-decoration-line", "underline");
    await expect(privacyLink).toHaveCSS("text-decoration-line", "none");
    await page.mouse.move(0, 0);
    await expect(impressum).toHaveCSS("text-decoration-line", "none");

    // Reachable by keyboard, with a focus ring and additionally underlined.
    await tabTo(page, () => document.activeElement?.textContent === "Impressum");
    await expect(impressum).toBeFocused();
    await expect(impressum).toHaveCSS("text-decoration-line", "underline");
    await expect(impressum).not.toHaveCSS("outline-style", "none");
    await page.keyboard.press("Tab");
    await expect(privacyLink).toBeFocused();
    await expect(privacyLink).toHaveCSS("text-decoration-line", "underline");
    await expect(privacyLink).not.toHaveCSS("outline-style", "none");
    await expect(impressum).toHaveCSS("text-decoration-line", "none");
  });
});

test.describe("Chat", () => {
  test("eine Frage zeigt erst „Lädt“ und dann eine Demo-Antwort mit Quellenkarten", async ({ page }) => {
    await openStartPage(page);
    await askQuestion(page, "Wer steckt hinter dieser Seite?");

    const reply = lastReply(page);
    await expect(reply).toHaveClass(/\bloading\b/);
    await expect(reply.locator(".tag").first()).toHaveText("Lädt");
    await expect(page.getByRole("button", { name: "Frage senden" })).toBeDisabled();

    await expect(reply).toHaveClass(/\banswer\b/);
    await expect(reply.locator(".tag").first()).toHaveText("Demo-Antwort");
    await expect(reply.locator(".sc")).toHaveCount(3);
    await expect(reply.getByRole("button", { name: "Quelle 1: Its me!" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Weitere Fragen" })).toBeVisible();
    await expect(page.locator(".u").last()).toBeInViewport();
    await expectNoHorizontalOverflow(page);
  });

  test("freie Eingaben werden beantwortet oder ohne passende Quelle abgelehnt", async ({ page }) => {
    await openStartPage(page);
    const input = page.getByRole("textbox", { name: "Frage stellen" });

    await input.fill("Wie kann ich Kontakt aufnehmen?");
    await page.getByRole("button", { name: "Frage senden" }).click();
    await expect(lastReply(page)).toHaveClass(/\banswer\b/);
    await expect(input).toHaveValue("");

    await input.fill("Wie wird das Wetter morgen?");
    await input.press("Enter");
    const reply = lastReply(page);
    await expect(reply).toHaveClass("a direct");
    await expect(reply.locator(".ab")).toHaveText("Dafür fehlen mir aktuelle Daten oder die passenden Werkzeuge.");
    await expect(reply.locator(".cite, .sc")).toHaveCount(0);
    await expect(page.locator("article.a")).toHaveCount(2);
    await expectNoHorizontalOverflow(page);
  });
});

test.describe("Quellenansicht", () => {
  test("Zitate und Quellenkarten öffnen das Quellenpanel passend zur Zielgröße", async ({ page }) => {
    await openStartPage(page);
    await askQuestion(page, "Wer steckt hinter dieser Seite?");
    const reply = lastReply(page);
    const cite = reply.getByRole("button", { name: "Quelle 1: Its me!" });
    await cite.click();

    const panel = page.locator("aside.pn");
    await expect(panel.getByRole("heading", { name: "Its me!" })).toBeVisible();
    await expect(panel.locator(".ph p")).toHaveText("Quelle 1 von 3");
    await expect(page.getByRole("button", { name: "Quellenpanel schließen" })).toBeFocused();
    await expect(cite).toHaveClass(/\bon\b/);

    const viewport = viewportOf(page);
    const box = await panel.boundingBox();
    if (box === null) throw new Error("Das Quellenpanel ist nicht sichtbar.");
    if (viewport.width >= DOCK_WIDTH) {
      // Docked on the right at full height; the chat next to it stays usable.
      await expect(page.locator(".scrim")).toBeHidden();
      expect(Math.round(box.x + box.width)).toBe(viewport.width);
      expect(Math.round(box.y)).toBe(0);
      expect(Math.round(box.height)).toBe(viewport.height);
      expect(Math.round(box.width)).toBe(viewport.width >= 1280 ? 400 : 360);
      // The chat column keeps its full width even with the docked panel (DESIGN.md, section 6.5).
      expect(await page.locator(".scroll > .col").evaluate((column) => column.getBoundingClientRect().width)).toBe(760);
    } else {
      // Bottom sheet over a dimmed background: flush with the bottom, full width.
      await expect(page.locator(".scrim")).toBeVisible();
      expect(Math.round(box.y + box.height)).toBe(viewport.height);
      expect(Math.round(box.width)).toBe(viewport.width);
      expect(box.height / viewport.height).toBeCloseTo(viewport.width < 560 ? 0.62 : 0.38, 2);
    }

    await panel.getByRole("button", { name: "Nächste Quelle" }).click();
    await expect(panel.locator(".ph p")).toHaveText("Quelle 2 von 3");
    await expect(panel.getByRole("heading", { name: "Kurzprofil (Beispiel)" })).toBeVisible();
    await panel.getByRole("button", { name: "Vorherige" }).click();
    await panel.getByRole("button", { name: "Vorherige" }).click();
    await expect(panel.getByRole("heading", { name: "Schwerpunkte (Beispiel)" })).toBeVisible();
    await expect(reply.locator(".sc.on")).toContainText("Schwerpunkte (Beispiel)");

    await page.getByRole("button", { name: "Quellenpanel schließen" }).click();
    await expect(panel).toHaveCount(0);
    await expect(cite).toBeFocused();

    await reply.locator(".sc").nth(1).click();
    await expect(panel.getByRole("heading", { name: "Kurzprofil (Beispiel)" })).toBeVisible();
    await expect(reply.locator(".sc").nth(1)).toHaveAttribute("aria-expanded", "true");
    if (viewport.width >= DOCK_WIDTH) {
      await page.keyboard.press("Escape");
    } else {
      // A tap on the dimmed area above the sheet closes it.
      await page.locator(".scrim").click({ position: { x: 12, y: 12 } });
    }
    await expect(panel).toHaveCount(0);
    await expectNoHorizontalOverflow(page);
  });

  test("ein Wechsel des Bereichs schließt das Quellenpanel", async ({ page }) => {
    await openStartPage(page);
    await askQuestion(page, "Welche Projekte kann ich mir ansehen?");
    await lastReply(page).locator(".sc").first().click();
    await expect(page.locator("aside.pn")).toBeVisible();

    if (viewportOf(page).width < DOCK_WIDTH) await page.locator(".scrim").click({ position: { x: 12, y: 12 } });
    await navigation(page).getByRole("button", { name: "Kontakt" }).click();
    await expect(page.locator("aside.pn")).toHaveCount(0);
    await expect(visibleView(page)).toHaveAttribute("data-view", "kontakt");
  });
});

test.describe("Tastaturbedienung", () => {
  test("Navigation, Eingabe und Quellenpanel lassen sich vollständig mit der Tastatur bedienen", async ({ page }) => {
    await openStartPage(page);
    const nav = navigation(page);

    await page.keyboard.press("Tab");
    const chat = nav.getByRole("button", { name: "Chat" });
    await expect(chat).toBeFocused();
    expect(await chat.evaluate((element) => getComputedStyle(element).outlineStyle)).not.toBe("none");

    await page.keyboard.press("Tab");
    await expect(nav.getByRole("button", { name: "Profil" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(visibleView(page)).toHaveAttribute("data-view", "profil");
    await expect(nav.getByRole("button", { name: "Profil" })).toBeFocused();

    await page.keyboard.press("Tab");
    await page.keyboard.press(" ");
    await expect(visibleView(page)).toHaveAttribute("data-view", "projekte");
    await expect(nav.getByRole("button", { name: "Projekte" })).toBeFocused();

    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Shift+Tab");
    await expect(chat).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(visibleView(page)).toHaveAttribute("data-view", "chat");

    await tabTo(page, () => document.activeElement?.getAttribute("placeholder") === "Stell eine Frage zur Demo …");
    await page.keyboard.type("Wie kann ich Kontakt aufnehmen?");
    await page.keyboard.press("Enter");
    await expect(lastReply(page)).toHaveClass(/\banswer\b/);
    await expect(page.getByRole("textbox", { name: "Frage stellen" })).toBeFocused();

    // Backwards from the input field through the further prompts and source cards to the last citation number.
    await tabTo(page, () => document.activeElement?.classList.contains("cite") ?? false, "Shift+Tab");
    const label = await page.evaluate(() => document.activeElement?.getAttribute("aria-label") ?? "");
    expect(label).toMatch(/^Quelle \d: /);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: "Quellenpanel schließen" })).toBeFocused();
    await page.keyboard.press("Tab");
    // When the source text is taller than a low bottom sheet, Chrome first puts the scrollable panel body into the tab
    // order so that keyboard users can scroll it (expected browser behaviour, docs/Acceptance.md, section 3).
    if (await page.evaluate(() => document.activeElement?.classList.contains("pb") === true)) {
      expect(await page.locator("aside.pn .pb").evaluate((body) => body.scrollHeight > body.clientHeight)).toBe(true);
      await page.keyboard.press("Tab");
    }
    await expect(page.locator("aside.pn").getByRole("button", { name: "Vorherige" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.locator("aside.pn")).toHaveCount(0);
    await expect(page.getByRole("button", { name: label })).toBeFocused();
  });
});

test.describe("Erfahrungen", () => {
  const BLOCKS = ["Chat-Oberfläche", "Aufbau der Single-Page-Anwendung", "Backend und Qdrant", "RAG-Funktionen", "Prüfung"];
  const STATES = ["Umgesetzt und geprüft", "Umgesetzt und geprüft", "Noch nicht umgesetzt", "Geplant", "Umgesetzt und geprüft"];

  test("ist per Tastatur aus dem Hauptmenü erreichbar und zeigt Werdegang, Fähigkeiten und Arbeitsproben unter „/“", async ({ page, baseURL }) => {
    await openStartPage(page);
    const nav = navigation(page);
    const menuItem = nav.getByRole("button", { name: "Erfahrungen", exact: true });
    await expect(menuItem).toBeInViewport({ ratio: 1 });
    const historyLength = await page.evaluate(() => history.length);

    // From the top of the page, Tab through Chat, Profil and Projekte to the menu item, then select it with Enter.
    await tabTo(page, () => document.activeElement?.closest("nav") !== null && document.activeElement?.textContent === "Erfahrungen");
    await expect(menuItem).toBeFocused();
    expect(await menuItem.evaluate((element) => getComputedStyle(element).outlineStyle)).not.toBe("none");
    await page.keyboard.press("Enter");

    const view = visibleView(page);
    await expect(view).toHaveAttribute("data-view", "erfahrungen");
    await expect(menuItem).toHaveAttribute("aria-current", "page");
    await expect(menuItem).toBeFocused();
    await expect(view.getByRole("heading", { level: 1, name: "Erfahrungen" })).toBeInViewport();
    await expect(view.getByRole("heading", { level: 2 })).toHaveText(["Werdegang", "Fähigkeiten", "Arbeitsproben"]);
    await expect(view.locator(".stations .sc b")).toHaveText(["Stationen folgen"]);

    // The website is the first work sample; backend and Qdrant are shown as not implemented, search and model answers as planned.
    const sample = view.getByRole("article", { name: "Its me!" });
    await expect(sample.locator(".cat").first()).toHaveText("Arbeitsprobe 1 · Diese Website");
    await expect(sample.getByRole("heading", { level: 4 })).toHaveText(BLOCKS);
    await expect(sample.locator(".blk .tag")).toHaveText(STATES);
    const backend = sample.locator(".blk.offen");
    await expect(backend).toContainText("Stand: Vorbereitet sind die Infrastruktur und das Einlesen der Lebenslaufdaten.");
    await expect(backend).toContainText("Aufgaben des Backends:");
    await expect(backend).toContainText("Zweck von Qdrant: Qdrant ist eine Vektordatenbank.");
    await expect(sample.locator(".blk.geplant")).toContainText("Suche und Modellantworten sind noch nicht verfügbar");
    await expectNoHorizontalOverflow(page);

    // Select a skill by keyboard and deselect it with a second press.
    const skill = view.getByRole("button", { name: "Tests und CI", exact: true });
    await tabTo(page, () => document.activeElement?.classList.contains("skill") === true && document.activeElement.textContent === "Tests und CI");
    await expect(skill).toBeInViewport();
    await page.keyboard.press(" ");
    await expect(skill).toHaveAttribute("aria-pressed", "true");
    await expect(sample.getByRole("heading", { level: 4 })).toHaveText(["Prüfung"]);
    await expect(view.locator(".skill-hint")).toHaveText("„Tests und CI“ zeigt sich in 1 Abschnitt der Arbeitsproben.");
    await page.keyboard.press("Enter");
    await expect(skill).toHaveAttribute("aria-pressed", "false");
    await expect(view.getByRole("button", { name: "Alle", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(sample.getByRole("heading", { level: 4 })).toHaveText(BLOCKS);
    await expectNoHorizontalOverflow(page);

    expect(page.url()).toBe(`${baseURL}/`);
    expect(await page.evaluate(() => history.length)).toBe(historyLength);
  });
});

test.describe("Fehlerzustände", () => {
  test("„fehler“ zeigt einen Fehler, „Erneut versuchen“ liefert die Antwort und setzt den Fokus ins Eingabefeld", async ({ page, baseURL }) => {
    await openStartPage(page, "?zustand=fehler");
    await expect(page.locator(".foot .mode")).toHaveText("Demo-Zustand: Fehler");
    await askQuestion(page, "Wer steckt hinter dieser Seite?");

    const reply = lastReply(page);
    await expect(reply).toHaveClass(/\berror\b/);
    await expect(reply.locator(".tag")).toHaveText("Fehler");
    await expect(reply).toContainText("Die Demo-Antwort konnte nicht geladen werden. Es wurden keine Daten gesendet oder gespeichert.");
    await expect(page.getByRole("heading", { name: "Weitere Fragen" })).toBeVisible();
    await expectNoHorizontalOverflow(page);

    await reply.getByRole("button", { name: "Erneut versuchen" }).click();
    await expect(page.getByRole("textbox", { name: "Frage stellen" })).toBeFocused();
    await expect(reply).toHaveClass(/\banswer\b/);
    await expect(reply.getByRole("button", { name: "Quelle 1: Its me!" })).toBeVisible();
    expect(page.url()).toBe(`${baseURL}/?zustand=fehler`);
  });

  test("„keine-quelle“ beantwortet auch Demo-Fragen ohne Quelle und bietet weitere Fragen an", async ({ page }) => {
    await openStartPage(page, "?zustand=keine-quelle");
    await expect(page.locator(".foot .mode")).toHaveText("Demo-Zustand: Keine passende Quelle");
    await askQuestion(page, "Wer steckt hinter dieser Seite?");

    const reply = lastReply(page);
    await expect(reply).toHaveClass(/\bno-source\b/);
    await expect(reply).toContainText("Probiere eine der Beispielfragen.");
    await expect(reply.locator(".cite, .sc, button")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Weitere Fragen" })).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });

  test("„laden“ hält die Ladeansicht offen und sperrt weitere Fragen", async ({ page }) => {
    await openStartPage(page, "?zustand=laden");
    await askQuestion(page, "Wer steckt hinter dieser Seite?");

    const reply = lastReply(page);
    await expect(reply).toHaveClass(/\bloading\b/);
    await expect(reply).toContainText("Durchsuche die freigegebenen Demo-Quellen …");
    await page.waitForTimeout(1500);
    await expect(reply).toHaveClass(/\bloading\b/);

    await page.getByRole("textbox", { name: "Frage stellen" }).fill("Woran arbeitest du gerade?");
    await expect(page.getByRole("button", { name: "Frage senden" })).toBeDisabled();
    // The send button is faded only while a reply is loading.
    await expect(page.getByRole("button", { name: "Frage senden" })).toHaveCSS("opacity", "0.5");
    await expect(page.getByRole("heading", { name: "Weitere Fragen" })).toHaveCount(0);
    await navigation(page).getByRole("button", { name: "Erfahrungen" }).click();
    await expect(visibleView(page).getByRole("button", { name: /^Im Chat fragen/ })).toBeDisabled();
    await expectNoHorizontalOverflow(page);
  });
});

/** Test title with tall umlauts, ß and descenders, also in the gradient word. */
const GLYPH_TITLE = 'Hallo, ich bin <span class="name"><span class="spec">Jägy Öüß</span>.</span> Größe, Typ, Übung, Äpfel.';

/** First and last pixel row of an image region that differs from the background image (−1 if none). */
async function inkExtent(page: Page, background: Buffer, shot: Buffer) {
  return page.evaluate(
    async ([backgroundData, shotData]) => {
      const pixels = async (data: string) => {
        const image = new Image();
        image.src = `data:image/png;base64,${data}`;
        await image.decode();
        const context = new OffscreenCanvas(image.width, image.height).getContext("2d");
        if (context === null) throw new Error("Kein 2D-Kontext");
        context.drawImage(image, 0, 0);
        return context.getImageData(0, 0, image.width, image.height);
      };
      const [base, ink] = await Promise.all([pixels(backgroundData), pixels(shotData)]);
      const rows: number[] = [];
      for (let y = 0; y < ink.height; y += 1) {
        for (let x = 0; x < ink.width; x += 1) {
          const index = (y * ink.width + x) * 4;
          const difference = Math.max(...[0, 1, 2].map((channel) => Math.abs(ink.data[index + channel] - base.data[index + channel])));
          if (difference >= 16) {
            rows.push(y);
            break;
          }
        }
      }
      return { first: rows.length === 0 ? -1 : rows[0], last: rows.length === 0 ? -1 : rows[rows.length - 1] };
    },
    [background.toString("base64"), shot.toString("base64")],
  );
}

test.describe("Schriften", () => {
  // Static color glows, so that the background does not change between screenshots.
  test.use({ reducedMotion: "reduce" });

  test("nur Outfit und Geist Mono kommen aus dem eigenen Build und zeichnen Titel, Text und Etiketten", async ({ page, baseURL }) => {
    const fonts: string[] = [];
    page.on("request", (request) => {
      if (request.resourceType() === "font") fonts.push(request.url());
    });
    await openStartPage(page);
    await page.evaluate(() => document.fonts.ready);

    expect(fonts.every((url) => url.startsWith(`${baseURL}/`))).toBe(true);
    expect(fonts.map((url) => new URL(url).pathname.replace(/-[a-z0-9]+\.woff2$/, ".woff2")).sort()).toEqual(["/GeistMono.woff2", "/Outfit.woff2"]);
    // The fallback font adjusted to Outfit comes only from the device via local() and is not downloaded.
    const webfonts = await page.evaluate(() =>
      Array.from(document.fonts)
        .filter((face) => face.status === "loaded" && face.family !== "Outfit Fallback")
        .map((face) => `${face.family} ${face.weight}`),
    );
    expect(webfonts.sort()).toEqual(["Geist Mono 400 600", "Outfit 400 700"]);

    // Fonts actually rendered per element, not just the computed font stack.
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("DOM.enable");
    await cdp.send("CSS.enable");
    const { root } = await cdp.send("DOM.getDocument", { depth: -1 });
    const rendered = async (selector: string) => {
      const { nodeId } = await cdp.send("DOM.querySelector", { nodeId: root.nodeId, selector });
      const { fonts: used } = await cdp.send("CSS.getPlatformFontsForNode", { nodeId });
      return used.map((font) => (font.isCustomFont ? font.familyName : `${font.familyName} (Systemschrift)`));
    };
    for (const selector of [".hero h1", ".hero h1 .spec", ".hero .lead", ".nav button", ".privacy"]) {
      expect(await rendered(selector), selector).toEqual(["Outfit"]);
    }
    for (const selector of [".pill", ".foot a"]) {
      expect(await rendered(selector), selector).toEqual(["Geist Mono"]);
    }
    await expect(page.locator(".hero h1")).toHaveCSS("font-weight", "600");

    // The further questions below an answer: questions in Outfit, categories in Geist Mono and upper case.
    await askQuestion(page, "Wer steckt hinter dieser Seite?");
    await expect(page.locator(".sug .chip").first()).toBeVisible();
    const after = await cdp.send("DOM.getDocument", { depth: -1 });
    const renderedNow = async (selector: string) => {
      const { nodeId } = await cdp.send("DOM.querySelector", { nodeId: after.root.nodeId, selector });
      const { fonts: used } = await cdp.send("CSS.getPlatformFontsForNode", { nodeId });
      return used.map((font) => (font.isCustomFont ? font.familyName : `${font.familyName} (Systemschrift)`));
    };
    expect(await renderedNow(".chip .q")).toEqual(["Outfit"]);
    expect(await renderedNow(".chip .cat")).toEqual(["Geist Mono"]);
    for (const label of await page.locator(".chip .cat").all()) await expect(label).toHaveCSS("text-transform", "uppercase");
  });

  test("der Titel zeigt Umlaute, ß und Unterlängen vollständig, auch im Namen mit Verlauf", async ({ page }) => {
    await openStartPage(page);
    await page.evaluate(() => document.fonts.ready);
    const title = page.locator(".hero h1");
    await title.evaluate((element, markup) => {
      element.innerHTML = markup;
    }, GLYPH_TITLE);
    await title.scrollIntoViewIfNeeded();
    const box = await title.boundingBox();
    if (box === null) throw new Error("Der Titel ist nicht sichtbar.");
    // Some margin around the title so that ink outside its box is also captured.
    const clip = { x: box.x, y: box.y - 16, width: box.width, height: box.height + 32 };
    const mode = await page.addStyleTag({ content: "/* Styles for the screenshots */" });
    const shot = async (css: string) => {
      await mode.evaluate((style, text) => {
        style.textContent = text;
      }, css);
      return page.screenshot({ clip, animations: "disabled", caret: "hide" });
    };

    // Only the gradient word is visible: once with the gradient, once in a solid color. If the gradient lacks ink at the
    // top or bottom that the solid word has, the gradient area clips umlaut dots or descenders.
    const hidden = ".hero h1 { color: transparent; }";
    const background = await shot(`${hidden} .hero h1 .spec { background: none; }`);
    const gradient = await shot(hidden);
    const solid = await shot(`${hidden} .hero h1 .spec { background: none; -webkit-text-fill-color: #fff; }`);
    const reference = await inkExtent(page, background, solid);
    const drawn = await inkExtent(page, background, gradient);
    expect(reference.first).toBeGreaterThan(0);
    expect(Math.abs(drawn.first - reference.first)).toBeLessThanOrEqual(1);
    expect(Math.abs(drawn.last - reference.last)).toBeLessThanOrEqual(1);

    // The whole title lies within the screenshot with a margin; nothing is clipped at the top or bottom.
    const whole = await inkExtent(page, background, await shot(".hero h1, .hero h1 .spec { background: none; color: #fff; -webkit-text-fill-color: #fff; }"));
    const scale = await page.evaluate(() => window.devicePixelRatio);
    expect(whole.first).toBeGreaterThan(0);
    expect(whole.last).toBeLessThan(Math.round(clip.height * scale) - 1);
  });

  test("beim Eintreffen der Schriften springt die Startansicht nicht", async ({ page }) => {
    // The font files are held back until the landing view has been measured with the fallback font.
    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("**/*.woff2", async (route) => {
      await held;
      await route.continue();
    });
    // The load event waits for the preloaded fonts, so only wait until DOMContentLoaded.
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("textbox", { name: "Frage stellen" })).toBeEnabled();
    // The landing view uses Outfit 400 and 600 only; weight 500 appears only in the further questions below an answer.
    const weights = ["400", "600"];
    await page.waitForFunction(
      (used) => Array.from(document.fonts).filter((face) => face.family === "Outfit Fallback" && used.includes(face.weight)).every((face) => face.status === "loaded" || face.status === "error"),
      weights,
    );
    const fallback = await page.evaluate((used) => {
      const faces = Array.from(document.fonts);
      return {
        outfitPending: faces.some((face) => face.family === "Outfit" && face.status !== "loaded"),
        local: faces.filter((face) => face.family === "Outfit Fallback" && used.includes(face.weight)).every((face) => face.status === "loaded"),
      };
    }, weights);
    expect(fallback.outfitPending).toBe(true);
    // Without Arial or a metric-compatible font on the device, the rest of the stack applies without adjustment (DESIGN.md, section 3.1).
    test.skip(!fallback.local, "Keine lokale Ersatzschrift für Outfit installiert");

    // Vertical position and height of the landing view; the capsule may change in width, it stays centered.
    const layout = () =>
      page.evaluate(() =>
        Array.from(document.querySelectorAll<HTMLElement>(".top, .pills, .hero h1, .hero h1 .name, .hero .lead, .cm, .privacy, .legal"), (element) => {
          const rect = element.getBoundingClientRect();
          return `${element.className || element.tagName}: ${Math.round(rect.top)} / ${Math.round(rect.height)}`;
        }),
      );
    const before = await layout();
    release();
    await page.waitForFunction(() => Array.from(document.fonts).filter((face) => face.family !== "Outfit Fallback").every((face) => face.status === "loaded"));
    expect(await layout()).toEqual(before);
  });
});

/** Pauses the three background animations at a time in milliseconds or at the turning point of their loop. */
async function seekGlows(page: Page, time: number | "turn") {
  await page.evaluate((target) => {
    for (const animation of document.getAnimations()) {
      if (!(animation instanceof CSSAnimation) || !animation.animationName.startsWith("drift-")) continue;
      animation.pause();
      animation.currentTime = target === "turn" ? Number(animation.effect?.getTiming().duration) : target;
    }
  }, time);
}

/** Center of each background blob in percent of the window, in the order blue, violet, coral. */
function glowCenters(page: Page) {
  return page.evaluate(() =>
    Array.from(document.querySelectorAll(".bg .glow"), (glow) => {
      const rect = glow.getBoundingClientRect();
      return [Math.round(((rect.left + rect.width / 2) / innerWidth) * 100), Math.round(((rect.top + rect.height / 2) / innerHeight) * 100)];
    }),
  );
}

/** Start frame of the blobs: blue at the top left, violet at the top right, coral at the bottom left (DESIGN.md, section 7.3). */
const GLOW_START = [
  [5, 5],
  [95, 5],
  [10, 95],
];

/** Checks that the page scrolls neither horizontally nor vertically. */
async function expectNoScrolling(page: Page) {
  await expectNoHorizontalOverflow(page);
  const root = await page.evaluate(() => ({ height: document.documentElement.scrollHeight - document.documentElement.clientHeight, width: document.documentElement.scrollWidth - document.documentElement.clientWidth }));
  expect(root).toEqual({ height: 0, width: 0 });
}

test.describe("Bewegung", () => {
  test.describe("bei reduzierter Bewegung", () => {
    test.use({ reducedMotion: "reduce" });

    test("stehen Farbflächen, Ladepunkte und Textcursor still", async ({ page }) => {
      await openStartPage(page, "?zustand=laden");
      const glows = page.locator(".bg .glow");
      await expect(glows).toHaveCount(3);
      for (const glow of await glows.all()) await expect(glow).toHaveCSS("animation-name", "none");
      // The background stands still on the start frame of the base rule.
      expect(await glowCenters(page)).toEqual(GLOW_START);

      await askQuestion(page, "Wer steckt hinter dieser Seite?");
      const dots = lastReply(page).locator(".dots i");
      await expect(dots).toHaveCount(3);
      for (const dot of await dots.all()) {
        await expect(dot).toHaveCSS("animation-name", "none");
        await expect(dot).toHaveCSS("opacity", "0.8");
      }

      await page.getByRole("textbox", { name: "Frage stellen" }).focus();
      await expect(page.locator(".caret")).toHaveCSS("animation-name", "none");
    });
  });

  test.describe("ohne Einschränkung", () => {
    test.use({ reducedMotion: "no-preference" });

    test("bewegen sich Farbflächen, Ladepunkte und Textcursor", async ({ page }) => {
      await openStartPage(page, "?zustand=laden");
      const names = await page.locator(".bg .glow").evaluateAll((elements) => elements.map((element) => getComputedStyle(element).animationName));
      expect(names).toEqual(["drift-blue", "drift-violet", "drift-coral"]);

      await askQuestion(page, "Wer steckt hinter dieser Seite?");
      await expect(lastReply(page).locator(".dots i").first()).toHaveCSS("animation-name", "pulse");
      await page.getByRole("textbox", { name: "Frage stellen" }).focus();
      await expect(page.locator(".caret")).toHaveCSS("animation-name", "caret-blink");
    });

    test("ziehen die Farbflächen auf jeder Zielgröße gleich weit durch den ganzen Bildschirm, nur mit transform", async ({ page }) => {
      await openStartPage(page);
      const animations = await page.evaluate(() =>
        document.getAnimations().flatMap((animation) => {
          if (!(animation instanceof CSSAnimation) || !animation.animationName.startsWith("drift-") || !(animation.effect instanceof KeyframeEffect)) return [];
          const properties = animation.effect.getKeyframes().flatMap((frame) => Object.keys(frame).filter((key) => !["offset", "computedOffset", "easing", "composite"].includes(key)));
          return [{ name: animation.animationName, duration: animation.effect.getTiming().duration, properties: [...new Set(properties)] }];
        }),
      );
      expect(animations.map(({ name, duration, properties }) => [name, duration, properties])).toEqual([
        ["drift-blue", 28000, ["transform"]],
        ["drift-violet", 34000, ["transform"]],
        ["drift-coral", 40000, ["transform"]],
      ]);
      for (const glow of await page.locator(".bg .glow").all()) await expect(glow).toHaveCSS("will-change", "transform");

      // Center of each blob in percent of the window at the start and at the turning point of its loop: the same on
      // every target size, because the paths are in vw and vh and the centers rest at points relative to the window.
      await seekGlows(page, 0);
      expect(await glowCenters(page)).toEqual(GLOW_START);
      await expectNoScrolling(page);
      await seekGlows(page, "turn");
      expect(await glowCenters(page)).toEqual([
        [90, 80],
        [15, 80],
        [100, 40],
      ]);
      await expectNoScrolling(page);
    });

    test("kleine graue Texte behalten bei 0, 14 und 28 s mindestens 4,5 : 1 zum hellsten Hintergrundpunkt", async ({ page }) => {
      await openStartPage(page);
      await page.evaluate(() => document.fonts.ready);
      const texts = page.locator(".hero .lead, .privacy, .legal a");
      await expect(texts).toHaveCount(4);
      for (const seconds of [0, 14, 28]) {
        await seekGlows(page, seconds * 1000);
        const boxes = await texts.evaluateAll((elements) =>
          elements.map((element) => {
            const rect = element.getBoundingClientRect();
            return { name: element.className || element.textContent, x: rect.left, y: rect.top, width: rect.width, height: rect.height, color: getComputedStyle(element).color };
          }),
        );
        // Only the background: the brightest pixel behind each text box at this point of the loop.
        const hidden = await page.addStyleTag({ content: ".frame { visibility: hidden; }" });
        const shot = await page.screenshot();
        await hidden.evaluate((style) => style.parentNode?.removeChild(style));
        const ratios = await page.evaluate(
          async ([data, list]) => {
            const image = new Image();
            image.src = `data:image/png;base64,${data}`;
            await image.decode();
            const context = new OffscreenCanvas(image.width, image.height).getContext("2d");
            if (context === null) throw new Error("Kein 2D-Kontext");
            context.drawImage(image, 0, 0);
            const pixels = context.getImageData(0, 0, image.width, image.height).data;
            const scale = image.width / innerWidth;
            const channel = (value: number) => ((value /= 255) <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
            const luminance = (rgb: number[]) => 0.2126 * channel(rgb[0]) + 0.7152 * channel(rgb[1]) + 0.0722 * channel(rgb[2]);
            return list.map((box) => {
              let brightest = 0;
              for (let y = Math.floor(box.y * scale); y < Math.ceil((box.y + box.height) * scale); y += 1) {
                for (let x = Math.floor(box.x * scale); x < Math.ceil((box.x + box.width) * scale); x += 1) {
                  const index = (y * image.width + x) * 4;
                  brightest = Math.max(brightest, luminance([pixels[index], pixels[index + 1], pixels[index + 2]]));
                }
              }
              const text = luminance((box.color.match(/\d+/g) ?? []).slice(0, 3).map(Number));
              return `${box.name}: ${((text + 0.05) / (brightest + 0.05)).toFixed(2)}`;
            });
          },
          [shot.toString("base64"), boxes] as const,
        );
        for (const ratio of ratios) expect(Number(ratio.split(": ")[1]), `${ratio} bei ${seconds} s`).toBeGreaterThanOrEqual(4.5);
      }
    });
  });
});

test.describe("ohne JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("stehen alle Bereiche lesbar untereinander und der Chat entfällt mit Hinweis", async ({ page }) => {
    await page.goto("/");
    // Without a script the browser locale cannot be read, so the page stays in the default language English.
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator(".view")).toHaveCount(5);
    for (const view of await page.locator(".view").all()) await expect(view).toBeVisible();
    await expect(page.getByText("The chat needs JavaScript.")).toBeVisible();
    const experience = page.locator('[data-view="erfahrungen"]');
    await expect(experience.getByRole("heading", { level: 2, name: "Career path" })).toBeVisible();
    await expect(experience.getByText("Purpose of Qdrant: Qdrant is a vector database.")).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Main navigation" })).toBeHidden();
    await expect(page.getByRole("textbox", { name: "Ask a question" })).toBeHidden();
    const contact = page.locator('[data-view="kontakt"]');
    await expect(contact.getByRole("heading", { name: "Write to me" })).toBeVisible();
    await expect(contact.getByText("The form needs JavaScript.")).toBeVisible();
    await expect(contact.locator("form")).toBeHidden();
    // The language switch needs JavaScript and is omitted like the other controls.
    await expect(page.locator(".lang")).toHaveCount(2);
    for (const languageSwitch of await page.locator(".lang").all()) await expect(languageSwitch).toBeHidden();
    await expectNoHorizontalOverflow(page);
  });
});
