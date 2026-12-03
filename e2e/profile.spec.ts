import type { Page, TestInfo } from "@playwright/test";
import { buildCaseUrl, HIDDEN, INTERNAL_NAME } from "./buildCases";
import { expect, expectNoHorizontalOverflow, openStartPage, tabTo, test, visibleView } from "./fixtures";

// The "Profil" view on the built site: the main profile at the top and the journey "Von der Schule bis heute" below it,
// on every target size.

/** Widths from which the profile shows two columns in the head and its journey next to the stations (DESIGN.md, section 12). */
const HEAD_COLUMNS = 560;
const JOURNEY_COLUMNS = 900;

async function openProfile(page: Page) {
  await openStartPage(page);
  await page.getByRole("navigation", { name: "Hauptnavigation" }).getByRole("button", { name: "Profil" }).click();
  await expect(visibleView(page)).toHaveAttribute("data-view", "profil");
}

/** Width of the profile itself, which its container queries follow. */
function profileWidth(page: Page) {
  return page.evaluate(() => document.querySelector(".view:not(.off) .profile")?.getBoundingClientRect().width ?? 0);
}

function activeStation(page: Page) {
  return visibleView(page).locator(".station.on h3");
}

function year(page: Page) {
  return visibleView(page).locator(".journey-year");
}

/** Scrolls the shared scroll area by hand to a position relative to the top of the journey. */
async function scrollJourney(page: Page, offset: number) {
  await page.evaluate((by) => {
    const scroller = document.querySelector<HTMLElement>(".scroll");
    const journey = document.querySelector<HTMLElement>(".view:not(.off) .journey");
    if (scroller === null || journey === null) throw new Error("Die Reise fehlt.");
    scroller.scrollTop = journey.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop + by;
  }, offset);
}

test.describe("Profil", () => {
  test("oben steht das Hauptprofil, darunter „Von der Schule bis heute“, ohne Karten, Rahmen oder Hintergrundflächen", async ({ page }) => {
    await openProfile(page);
    const view = visibleView(page);
    await expect(view.getByRole("heading", { level: 1, name: "Max Beispiel" })).toBeVisible();
    await expect(view.locator(".pill")).toHaveText("Beispieldaten");
    await expect(view.locator(".profile-role")).toHaveText("Projektleitung Software · Beispielstadt");
    await expect(view.getByRole("heading", { level: 2, name: "Von der Schule bis heute" })).toBeAttached();
    await expectNoHorizontalOverflow(page);

    const layout = await page.evaluate(() => {
      const box = (selector: string) => {
        const found = document.querySelector(`.view:not(.off) ${selector}`);
        if (found === null) throw new Error(`Fehlt: ${selector}`);
        return found.getBoundingClientRect().toJSON() as { top: number; bottom: number; left: number; right: number; width: number };
      };
      const style = (selector: string) => getComputedStyle(document.querySelector(`.view:not(.off) ${selector}`) as Element);
      const journey = document.querySelectorAll<HTMLElement>(".view:not(.off) .journey, .view:not(.off) .journey *");
      return {
        profile: box(".profile"),
        title: box(".profile h1"),
        head: box(".profile-head"),
        facts: box(".facts"),
        proof: box(".proof"),
        journey: box(".journey"),
        visual: box(".journey-visual"),
        list: box(".stations-line"),
        name: { size: style(".profile h1").fontSize, line: style(".profile h1").lineHeight, tracking: style(".profile h1").letterSpacing },
        journeyLine: [style(".journey").borderTopWidth, style(".journey").marginTop, style(".journey").paddingTop],
        // Everything in the journey except the dots and the label of an image: no frame, no surface, no shadow, no corners.
        surfaces: Array.from(journey)
          .filter((element) => !element.matches(".station-dot, .ai-tag, .journey-visual, .lapse"))
          .map((element) => {
            const computed = getComputedStyle(element);
            return [computed.backgroundColor, computed.borderTopWidth, computed.borderLeftWidth, computed.boxShadow, computed.borderRadius].join(" ");
          })
          .filter((value) => value !== "rgba(0, 0, 0, 0) 0px 0px none 0px"),
      };
    });
    // The main profile comes first, the journey below it, and the content is at most 1040px wide with 24px margins.
    expect(layout.head.bottom).toBeLessThanOrEqual(layout.facts.top);
    expect(layout.facts.bottom).toBeLessThanOrEqual(layout.proof.top);
    expect(layout.proof.bottom + 72).toBeLessThanOrEqual(layout.journey.top + 0.5);
    expect(layout.profile.width).toBeLessThanOrEqual(1040);
    expect(layout.title.left).toBeGreaterThanOrEqual(24);
    expect(layout.journeyLine).toEqual(["1px", "72px", "48px"]);
    // Only the line in the journey and its segments remain: the border line on top and the 2px track per station.
    expect(new Set(layout.surfaces)).toEqual(new Set(["rgba(0, 0, 0, 0) 1px 0px none 0px", "rgb(43, 45, 52) 0px 0px none 0px"]));

    const width = await profileWidth(page);
    if (width >= HEAD_COLUMNS) expect(layout.name).toEqual({ size: "56px", line: "62px", tracking: "-1.96px" });
    else expect(layout.name).toEqual({ size: "36px", line: "42px", tracking: "-1.26px" });
    if (width >= JOURNEY_COLUMNS) {
      // Side by side: the block is 440px wide, 56px left of the stations.
      expect(layout.visual.width).toBeCloseTo(440, 0);
      expect(layout.list.left - layout.visual.right).toBeCloseTo(56, 0);
    } else {
      // Stacked: the block stands above the stations, across the whole width of the scroll area.
      expect(layout.visual.bottom).toBeLessThanOrEqual(layout.list.top + 0.5);
    }
  });

  test("die Fakten stehen in vier Spalten, auf dem Handy in zwei, mit Linie und 18px Innenabstand", async ({ page }) => {
    await openProfile(page);
    const facts = await page.evaluate(() => {
      const list = document.querySelector(".view:not(.off) .facts") as HTMLElement;
      const items = Array.from(list.querySelectorAll(".fact"), (fact) => fact.getBoundingClientRect().top);
      const style = getComputedStyle(list);
      return { rows: new Set(items).size, count: items.length, border: style.borderTopWidth, padding: style.paddingTop, margin: style.marginTop };
    });
    expect(facts).toMatchObject({ count: 4, border: "1px", padding: "18px", margin: "36px" });
    expect(facts.rows).toBe((await profileWidth(page)) >= HEAD_COLUMNS ? 1 : 2);
  });

  test("der Block links bleibt beim Scrollen stehen und wechselt mit der Station im Blickfeld; auf dem Handy verdeckt er keinen Text", async ({ page }) => {
    await openProfile(page);
    await expect(activeStation(page)).toHaveText("Abitur");
    await expect(year(page)).toHaveText("2004");

    // At the end of the scroll area the start of the journey lies far above, but the block still stands at the top: the
    // scroll area starts below the navigation, and the block stands 96px (narrow screens 64px) below the top of the window.
    await page.evaluate(() => {
      const scroller = document.querySelector<HTMLElement>(".scroll");
      if (scroller !== null) scroller.scrollTop = scroller.scrollHeight;
    });
    await expect(activeStation(page)).toHaveText("Projektleitung");
    await expect(year(page)).toHaveText("2022");
    const stuck = await page.evaluate(() => {
      const top = (selector: string) => document.querySelector(selector)?.getBoundingClientRect().top ?? Number.NaN;
      return { scroll: top(".scroll"), body: top(".view:not(.off) .journey-body"), visual: top(".view:not(.off) .journey-visual") };
    });
    const wide = (await profileWidth(page)) >= JOURNEY_COLUMNS;
    expect(stuck.visual).toBeCloseTo(wide ? stuck.scroll + 26 : stuck.scroll, 0);
    expect(stuck.body).toBeLessThan(stuck.visual - 20);

    // A dot scrolls its station into view below the block: the block never stands on top of the text of the station.
    await visibleView(page).getByRole("button", { name: "Station 2 von 4: B. Sc. Informatik" }).click();
    await expect(activeStation(page)).toHaveText("B. Sc. Informatik");
    await expect(year(page)).toHaveText("2013");
    await expect
      .poll(async () => {
        const [block, station] = await Promise.all([visibleView(page).locator(".journey-visual").boundingBox(), visibleView(page).locator(".station.on").boundingBox()]);
        return wide ? true : (station?.y ?? 0) >= (block?.y ?? 0) + (block?.height ?? 0);
      })
      .toBe(true);
    await expectNoHorizontalOverflow(page);
  });

  test("Tab erreicht die Punkte mit dem Namen der Station, Pfeiltasten wechseln die Station und den Fokus", async ({ page }) => {
    await openProfile(page);
    const dots = visibleView(page).locator(".station-dot");
    await expect(dots).toHaveCount(4);
    const names = await dots.evaluateAll((elements) => elements.map((element) => element.getAttribute("aria-label")));
    expect(names).toEqual(["Station 1 von 4: Abitur", "Station 2 von 4: B. Sc. Informatik", "Station 3 von 4: Softwareentwicklung", "Station 4 von 4: Projektleitung"]);

    await page.getByRole("button", { name: "Zeitraffer" }).focus();
    await tabTo(page, () => document.activeElement?.getAttribute("aria-label") === "Station 1 von 4: Abitur");
    await page.keyboard.press("ArrowRight");
    await expect(activeStation(page)).toHaveText("B. Sc. Informatik");
    await expect(dots.nth(1)).toBeFocused();
    await expect(dots.nth(1)).toHaveAttribute("aria-current", "step");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowLeft");
    await expect(activeStation(page)).toHaveText("B. Sc. Informatik");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Frag mich dazu" })).toBeFocused();
    expect(new URL(page.url()).pathname + new URL(page.url()).hash).toBe("/");
  });

  test("der Zeitraffer springt etwa alle drei Sekunden weiter, zeigt „Pause“ und hält bei Bedienung von Hand an", async ({ page }) => {
    await openProfile(page);
    const lapse = visibleView(page).locator(".lapse");
    await visibleView(page).getByRole("button", { name: "Station 3 von 4: Softwareentwicklung" }).click();
    await lapse.click();
    await expect(lapse).toHaveText("Pause");
    await expect(activeStation(page)).toHaveText("Abitur");
    const start = Date.now();
    await expect(activeStation(page)).toHaveText("B. Sc. Informatik", { timeout: 5000 });
    expect(Date.now() - start).toBeGreaterThan(2000);

    // Scrolling by hand stops it, once the jump of the time-lapse itself has settled.
    await page.waitForTimeout(1100);
    await scrollJourney(page, 120);
    await expect(lapse).toHaveText("Zeitraffer");
    const stopped = await activeStation(page).textContent();
    await page.waitForTimeout(3500);
    await expect(activeStation(page)).toHaveText(stopped ?? "");
  });

  test("Wischen über den Block wechselt die Station", async ({ page }) => {
    await openProfile(page);
    const visual = visibleView(page).locator(".journey-visual");
    await expect(visual).toHaveCSS("touch-action", "pan-y");
    await scrollJourney(page, 0);
    const box = await visual.boundingBox();
    if (box === null) throw new Error("Der Block fehlt.");
    const y = box.y + box.height / 2;
    await visual.dispatchEvent("pointerdown", { clientX: box.x + 200, clientY: y, pointerType: "touch", isPrimary: true });
    await visual.dispatchEvent("pointerup", { clientX: box.x + 80, clientY: y + 10, pointerType: "touch", isPrimary: true });
    await expect(activeStation(page)).toHaveText("B. Sc. Informatik");
    await visual.dispatchEvent("pointerdown", { clientX: box.x + 80, clientY: y, pointerType: "touch", isPrimary: true });
    await visual.dispatchEvent("pointerup", { clientX: box.x + 200, clientY: y, pointerType: "touch", isPrimary: true });
    await expect(activeStation(page)).toHaveText("Abitur");
  });

  test.describe("bei reduzierter Bewegung", () => {
    test.use({ reducedMotion: "reduce" });

    test("gibt es nur Schritte: der Zeitraffer-Knopf springt eine Station weiter und spielt nicht ab", async ({ page }) => {
      await openProfile(page);
      const lapse = visibleView(page).locator(".lapse");
      await lapse.click();
      await expect(activeStation(page)).toHaveText("B. Sc. Informatik");
      await expect(lapse).toHaveText("Zeitraffer");
      await page.waitForTimeout(3500);
      await expect(activeStation(page)).toHaveText("B. Sc. Informatik");
      // Images would appear at once: the stylesheet switches off their cross-fade.
      expect(await page.evaluate(() => Array.from(document.styleSheets).some((sheet) => Array.from(sheet.cssRules).some((rule) => rule.cssText.includes("prefers-reduced-motion: reduce") && rule.cssText.includes(".journey-frame img") && rule.cssText.includes("transition: none"))))).toBe(true);
    });

    test("inaktive Stationen bleiben lesbar: Kontrast mindestens 4,5 : 1 ohne verminderte Deckkraft", async ({ page }) => {
      await openProfile(page);
      await scrollJourney(page, 150);
      await page.waitForTimeout(200);
      const boxes = await page.evaluate(() =>
        Array.from(document.querySelectorAll<HTMLElement>(".view:not(.off) .station:not(.on) :is(h3, .station-place, .station-text, .station-skills)"))
          .filter((element) => {
            // Only texts in view: below the block that stands above the stations on narrow screens and above the input field.
            const box = element.getBoundingClientRect();
            const block = document.querySelector(".view:not(.off) .journey-visual")?.getBoundingClientRect();
            const list = document.querySelector(".view:not(.off) .stations-line")?.getBoundingClientRect();
            const free = block !== undefined && list !== undefined && block.right > list.left ? block.bottom : 0;
            return box.top >= free && box.bottom <= innerHeight - 160 && box.height > 0;
          })
          .map((element) => {
            let opacity = 1;
            for (let node: HTMLElement | null = element; node !== null; node = node.parentElement) opacity = Math.min(opacity, Number(getComputedStyle(node).opacity));
            const { x, y, width, height } = element.getBoundingClientRect();
            return { name: element.className || element.tagName, color: getComputedStyle(element).color, opacity, x, y, width, height };
          }),
      );
      expect(boxes.length).toBeGreaterThan(0);
      for (const box of boxes) {
        expect(box.opacity, box.name).toBe(1);
        expect(box.color, box.name).toBe("rgb(154, 160, 166)");
      }
      // The background behind the texts, with the glows standing on their start frame.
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
            return { name: box.name, ratio: (text + 0.05) / (brightest + 0.05) };
          });
        },
        [shot.toString("base64"), boxes] as const,
      );
      for (const { name, ratio } of ratios) expect(ratio, name).toBeGreaterThanOrEqual(4.5);
    });
  });

  test("„Im Chat fragen“ und „Frag mich dazu“ füllen eine editierbare Frage vor und senden nichts", async ({ page, baseURL }) => {
    await openProfile(page);
    const entries = await page.evaluate(() => history.length);
    const input = page.getByRole("textbox", { name: "Frage stellen" });

    await visibleView(page).getByRole("button", { name: "Im Chat fragen" }).click();
    await expect(visibleView(page)).toHaveAttribute("data-view", "chat");
    await expect(input).toHaveValue("Wer steckt hinter dieser Seite?");
    await expect(input).toBeFocused();
    await page.waitForTimeout(1500);
    await expect(page.locator(".u, article.a")).toHaveCount(0);

    await page.getByRole("navigation", { name: "Hauptnavigation" }).getByRole("button", { name: "Profil" }).click();
    await visibleView(page).getByRole("button", { name: "Station 4 von 4: Projektleitung" }).click();
    await visibleView(page).getByRole("button", { name: "Frag mich dazu" }).click();
    await expect(input).toHaveValue("Erzähl mir mehr über deine Station „Projektleitung“.");
    await expect(input).toBeFocused();
    await page.keyboard.type(" Seit wann?");
    await expect(input).toHaveValue("Erzähl mir mehr über deine Station „Projektleitung“. Seit wann?");
    await expect(page.locator(".u")).toHaveCount(0);
    await page.keyboard.press("Enter");
    await expect(page.locator(".u")).toHaveText("Erzähl mir mehr über deine Station „Projektleitung“. Seit wann?");

    expect(page.url()).toBe(`${baseURL}/`);
    expect(await page.evaluate(() => history.length)).toBe(entries);
  });

  test("Name, Zielrolle und Stationen stehen im ersten HTML in beiden Sprachen", async ({ page }) => {
    const response = await page.request.get("/");
    const html = await response.text();
    for (const text of ["Max Beispiel", "Software project lead · Sample City", "From school to today", "B. Sc. Computer Science", "Projektleitung Software · Beispielstadt", "Von der Schule bis heute", "B. Sc. Informatik"]) {
      expect(html).toContain(text);
    }
    await openProfile(page);
    await page.getByRole("button", { name: "English" }).click();
    await expect(visibleView(page).getByRole("heading", { level: 2, name: "From school to today" })).toBeAttached();
    await expect(visibleView(page).locator(".lapse")).toHaveText("Time-lapse");
    await expect(activeStation(page)).toHaveText("A levels (Abitur)");
  });
});

test.describe("Profil mit eigener Datei", () => {
  for (const [buildCase, heading] of [
    ["approved", "Anna Muster"],
    ["neutral", "Profil"],
  ] as const) {
    test.describe(buildCase, () => {
      test.use({ baseURL: buildCaseUrl(buildCase) });

      test(`zeigt nur ${heading} ohne Pille, Faktenzeile und Reise, ohne Lücke`, async ({ page }) => {
        await openProfile(page);
        const view = visibleView(page);
        await expect(view.getByRole("heading", { level: 1, name: heading, exact: true })).toBeVisible();
        await expect(view.locator(".pill, .facts, .proof, .journey")).toHaveCount(0);
        await expect(view).not.toContainText("Max Beispiel");
        await expect(view.getByRole("button", { name: "Im Chat fragen" })).toBeVisible();
        await expectNoHorizontalOverflow(page);
      });
    });
  }
});

/** Taps on touch devices (smartphone and tablets) and clicks with the mouse on the desktop. */
async function press(target: ReturnType<Page["locator"]>, testInfo: TestInfo) {
  if (testInfo.project.use.hasTouch === true) await target.tap();
  else await target.click();
}

test.describe("Profil mit eigener Datei und Freigaben", () => {
  test.use({ baseURL: buildCaseUrl("profile") });

  test("zeigt auf Anhieb die Zielrolle, darunter die belegten Stärken und Arbeitsproben; Nicht-Freigegebenes fehlt in Ansicht und HTML", async ({ page }) => {
    await openProfile(page);
    const view = visibleView(page);
    await expect(view.getByRole("heading", { level: 1, name: "Anna Muster", exact: true })).toBeVisible();
    await expect(view.locator(".profile-role")).toHaveText("Projektleitung Software · Musterstadt");
    await expect(view.locator(".profile-role")).toBeInViewport();
    await expect(view.locator(".fact dt")).toHaveText(["Zielrolle", "Verfügbar", "Arbeitsweise"]);
    await expect(view.locator(".proof-label")).toHaveText(["Drei Stärken, belegt", "Zwei Arbeitsproben"]);
    await expect(view.locator(".strength h3")).toHaveText(["Teams führen", "Planung", "Prüfung"]);
    await expect(view.locator(".work b")).toHaveText(["Umzug des Rechenzentrums", "Planungswerkzeug"]);
    await expect(view.locator(".work-sub")).toHaveText(["Rechenzentrum · 2023", "Werkzeug"]);
    // Without a journey and without the sample data pill; the details stay closed until opened.
    await expect(view.locator(".pill, .journey")).toHaveCount(0);
    await expect(view.locator(".work-details").first()).toBeHidden();
    await expectNoHorizontalOverflow(page);

    // Neither the view nor the delivered HTML with its public data contains unapproved values or the internal name.
    expect(await page.content()).not.toContain(HIDDEN);
    const html = await (await page.request.get("/")).text();
    for (const hidden of [HIDDEN, INTERNAL_NAME, "Max Beispiel", "intern-projekt"]) expect({ hidden, found: html.includes(hidden) }).toEqual({ hidden, found: false });
    expect(html).toContain("data-profile=");
    expect(html).toContain("Umzug des Rechenzentrums");
  });

  test("Details und Chat-Einstieg sind per Tastatur erreichbar; die Frage landet editierbar im Chat und wird nicht gesendet", async ({ page, baseURL }) => {
    await openProfile(page);
    const entries = await page.evaluate(() => history.length);
    const view = visibleView(page);
    const move = view.locator(".work").first();

    await page.getByRole("button", { name: "Im Chat fragen" }).focus();
    await tabTo(page, () => document.activeElement?.matches(".view:not(.off) .work summary") === true);
    await expect(move.locator("summary")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(move.locator("details")).toHaveAttribute("open", "");
    await expect(move.locator(".work-details dt")).toHaveText(["Meine Rolle", "Mein Beitrag", "Ergebnis"]);
    await expect(move.locator(".work-details dd")).toHaveText(["Projektleitung", "Fiktiv: Plan, Team und Probeläufe aufgestellt.", "Fiktiv: Umzug ohne eine Minute Ausfall."]);
    await expect(move.locator(".work-source")).toHaveAttribute("href", "https://example.org/umzug");
    await expect(move.locator(".work-source")).toHaveAttribute("target", "_blank");
    await page.keyboard.press("Tab");
    await expect(move.locator(".work-source")).toBeFocused();
    await page.keyboard.press("Tab");
    const ask = move.getByRole("button", { name: "Wie wurde dieses Projekt umgesetzt? – Umzug des Rechenzentrums" });
    await expect(ask).toBeFocused();
    await page.keyboard.press("Enter");

    const input = page.getByRole("textbox", { name: "Frage stellen" });
    await expect(visibleView(page)).toHaveAttribute("data-view", "chat");
    await expect(input).toHaveValue("Wie wurde das Projekt „Umzug des Rechenzentrums“ umgesetzt?");
    await expect(input).toBeFocused();
    await page.waitForTimeout(1500);
    await expect(page.locator(".u, article.a")).toHaveCount(0);
    await page.keyboard.type(" Wer war beteiligt?");
    await expect(input).toHaveValue("Wie wurde das Projekt „Umzug des Rechenzentrums“ umgesetzt? Wer war beteiligt?");
    await expect(page.locator(".u")).toHaveCount(0);
    expect(page.url()).toBe(`${baseURL}/`);
    expect(await page.evaluate(() => history.length)).toBe(entries);
  });

  test("nur für den Chat freigegebene Belege und Arbeitsproben bieten eine Frage an; ein Tipp oder Klick wechselt in den Chat", async ({ page }, testInfo) => {
    await openProfile(page);
    const view = visibleView(page);
    const [lead, plan, check] = await view.locator(".strength").all();
    await expect(lead.locator(".evidence")).toBeVisible();
    await expect(plan.locator(".evidence")).toHaveText("Beleg: Umzug des Rechenzentrums → – Frage im Chat vorbereiten");
    // The evidence of "Prüfung" is not approved for the chat: it names the work sample as text, without a question.
    await expect(check.locator(".evidence")).toHaveCount(0);
    await expect(check.locator(".evidence-text")).toHaveText("Beleg: Planungswerkzeug");
    await expect(check.locator(".evidence-text")).toBeVisible();

    const tool = view.locator(".work").nth(1);
    await press(tool.locator("summary"), testInfo);
    await expect(tool.locator(".work-details dd")).toHaveText(["Fiktiv: Pläne in Minuten statt Tagen."]);
    await expect(tool.locator(".work-ask, .work-source")).toHaveCount(0);

    await press(lead.locator(".evidence"), testInfo);
    await expect(visibleView(page)).toHaveAttribute("data-view", "chat");
    await expect(page.getByRole("textbox", { name: "Frage stellen" })).toHaveValue("Wie zeigt sich „Teams führen“ bei Musterwerk AG?");
    await expect(page.locator(".u")).toHaveCount(0);
  });

  test.describe("ohne JavaScript", () => {
    test.use({ javaScriptEnabled: false });

    test("bleiben Profil und Details lesbar und aufklappbar, nur die Fragen entfallen", async ({ page }) => {
      await page.goto("/");
      const profile = page.locator('[data-view="profil"]');
      await expect(profile.locator(".profile-role")).toHaveText("Projektleitung Software · Musterstadt");
      const move = profile.locator(".work").first();
      await move.locator("summary").click();
      await expect(move.locator(".work-details dd").first()).toBeVisible();
      await expect(move.locator(".work-ask")).toBeHidden();
      // Without JavaScript the page stays in the default language English.
      await expect(profile.locator(".evidence-text").first()).toHaveText("Evidence: Musterwerk AG");
      await expect(profile.locator(".evidence-text").first()).toBeVisible();
      await expectNoHorizontalOverflow(page);
    });
  });
});

test.describe("Profil ohne JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("alle Stationen sind lesbar, Punkte, Block und Knöpfe entfallen", async ({ page }) => {
    await page.goto("/");
    const profile = page.locator('[data-view="profil"]');
    await expect(profile.getByRole("heading", { level: 2, name: "From school to today" })).toBeVisible();
    await expect(profile.locator(".station h3")).toHaveText(["A levels (Abitur)", "B. Sc. Computer Science", "Software development", "Project lead"]);
    for (const selector of [".journey-visual", ".lapse", ".profile-ask", ".station-ask", ".evidence", ".work-ask", ".station-dot"]) {
      for (const element of await profile.locator(selector).all()) await expect(element).toBeHidden();
    }
    await expect(profile.locator(".evidence-text").first()).toHaveText("Evidence: Beispiel GmbH");
    await expect(profile.locator(".station h3").nth(2)).toHaveCSS("color", "rgb(232, 234, 237)");
    await expectNoHorizontalOverflow(page);
  });
});
