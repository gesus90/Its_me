import type { Locator, Page } from "@playwright/test";
import { DOCK_WIDTH, expect, expectNoHorizontalOverflow, expectTitleBreaksBeforeName, openStartPage, tabTo, test, titleLayout } from "./fixtures";

// Language selection on the built and prerendered site, with one Playwright project per target size. The expected texts
// are written out here instead of being imported, so that the tests check the delivered page independently of the code.

type Language = "de" | "en";

const STORAGE_KEY = "its-me.language";

const TEXTS = {
  de: {
    name: "Deutsch",
    group: "Sprache",
    title: "Its me! – Max Beispiel: Chat, Profil, Projekte und Erfahrungen (Testvorschau)",
    description: "Persönliche Website von Max Beispiel: Chat als Startseite, dazu Profil, Projekte, Erfahrungen und Kontakt auf einer Seite – als Testvorschau mit Beispieldaten.",
    heading: "Hallo, ich bin Max Beispiel.",
    navigation: "Hauptnavigation",
    nav: ["Chat", "Profil", "Projekte", "Erfahrungen", "Kontakt"],
    pills: ["Antworten nur aus freigegebenen Quellen", "Beispieldaten"],
    lead: "Frag mich nach meiner Erfahrung, meinen Projekten und meinen Fähigkeiten.",
    privacy: "Kein Tracking. Der Chatverlauf wird nicht gespeichert.",
    legal: ["Impressum", "Datenschutz"],
    field: "Frage stellen",
    announcement: "Sprache: Deutsch",
  },
  en: {
    name: "English",
    group: "Language",
    title: "Its me! – Max Beispiel: chat, profile, projects and experience (test preview)",
    description: "Personal website of Max Beispiel: a chat as its start page, plus profile, projects, experience and contact on one page – as a test preview with sample data.",
    heading: "Hi, I am Max Beispiel.",
    navigation: "Main navigation",
    nav: ["Chat", "Profile", "Projects", "Experience", "Contact"],
    pills: ["Answers only from approved sources", "Sample data"],
    lead: "Ask me about my experience, my projects and my skills.",
    privacy: "No tracking. The chat history is not saved.",
    legal: ["Legal notice", "Privacy"],
    field: "Ask a question",
    announcement: "Language: English",
  },
} as const;

/** From this app width on, the switch sits at the top right of the header; below it, in the footer (DESIGN.md, section 10). */
const HEADER_WIDTH = 700;

function other(language: Language): Language {
  return language === "de" ? "en" : "de";
}

/** The switch shown at the current width. Hidden instances are not in the accessibility tree, so roles find only this one. */
function visibleSwitch(page: Page): Locator {
  return page.locator(".lang").filter({ visible: true });
}

/** Asks a question through the input field; the start page has no sample question cards. */
async function askQuestion(page: Page, question: string) {
  await page.getByRole("textbox", { name: TEXTS.de.field }).fill(question);
  await page.getByRole("button", { name: "Frage senden" }).click();
}

function languageButton(page: Page, language: Language): Locator {
  return page.getByRole("button", { name: TEXTS[language].name, exact: true });
}

/** Checks that every visible text of the start view, the document language, title and description match the language. */
async function expectLanguage(page: Page, language: Language) {
  const texts = TEXTS[language];
  await expect(page.locator("html")).toHaveAttribute("lang", language);
  await expect(page).toHaveTitle(texts.title);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", texts.description);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(texts.heading);
  await expect(page.getByRole("navigation", { name: texts.navigation }).getByRole("button")).toHaveText([...texts.nav]);
  await expect(page.locator(".hero .pill")).toHaveText([...texts.pills]);
  await expect(page.locator(".hero h1 .spec")).toHaveText("Max Beispiel");
  await expect(page.locator(".hero .lead")).toHaveText(texts.lead);
  await expect(page.locator(".chip")).toHaveCount(0);
  await expect(page.locator(".privacy")).toHaveText(texts.privacy);
  await expect(page.locator(".legal a")).toHaveText([...texts.legal]);
  await expect(page.getByRole("textbox", { name: texts.field })).toBeVisible();
  // Screen readers find the group, the language names in their own language and the pressed state.
  await expect(visibleSwitch(page)).toHaveAttribute("role", "group");
  await expect(visibleSwitch(page)).toHaveAttribute("aria-label", texts.group);
  await expect(languageButton(page, language)).toHaveAttribute("aria-pressed", "true");
  await expect(languageButton(page, language)).toHaveAttribute("lang", language);
  await expect(languageButton(page, other(language))).toHaveAttribute("aria-pressed", "false");
  await expect(languageButton(page, other(language))).toHaveAttribute("lang", other(language));
  await expect(visibleSwitch(page).getByRole("button")).toHaveText(["DE", "EN"]);
}

/** Waits after a reload until React has hydrated the page again. */
async function waitUntilReady(page: Page) {
  await expect(page.locator(".cm input")).toBeEnabled();
}

async function storedEntries(page: Page) {
  return page.evaluate(() => Object.fromEntries(Object.entries(localStorage)));
}

/** Plain rectangle from `getBoundingClientRect` that can be transferred out of the page. */
interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
}

async function boxOf(locator: Locator): Promise<Box> {
  return locator.evaluate((element) => {
    const { left, right, top, bottom, width, height } = element.getBoundingClientRect();
    return { left, right, top, bottom, width, height };
  });
}

function overlaps(a: Box, b: Box) {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

test.describe("Sprache beim ersten Besuch", () => {
  const CASES: { name: string; locale: string; expected: Language; languages?: string[] }[] = [
    { name: "Region DE", locale: "de-DE", expected: "de" },
    { name: "Region AT", locale: "de-AT", expected: "de" },
    { name: "Region CH", locale: "de-CH", expected: "de" },
    { name: "andere Region", locale: "en-US", expected: "en" },
    { name: "andere Region mit anderer Sprache", locale: "fr-FR", expected: "en" },
    { name: "Sprache ohne Region", locale: "de", expected: "en" },
    // The browser reports no locale at all or an unknown value; the context locale is deliberately German.
    { name: "fehlende Locale", locale: "de-DE", expected: "en", languages: [] },
    { name: "unbekannte Locale", locale: "de-DE", expected: "en", languages: ["unbekannt"] },
  ];

  for (const { name, locale, expected, languages } of CASES) {
    test.describe(name, () => {
      test.use({ locale });

      test(`zeigt ${expected === "de" ? "Deutsch" : "Englisch"} und speichert nichts`, async ({ page }) => {
        if (languages !== undefined) {
          await page.addInitScript((list) => {
            Object.defineProperty(navigator, "languages", { get: () => list });
            Object.defineProperty(navigator, "language", { get: () => list[0] ?? "" });
          }, languages);
        }
        await openStartPage(page);
        await expectLanguage(page, expected);
        // Only a manual choice is remembered; the automatic one leaves the browser storage empty.
        expect(await storedEntries(page)).toEqual({});
        expect(await page.context().cookies()).toEqual([]);
        await expectNoHorizontalOverflow(page);
      });
    });
  }
});

test.describe("Sprachwechsel", () => {
  test("tauscht alle Texte ohne Neuladen, behält den Fokus und bevorzugt die Wahl nach dem Neuladen", async ({ page }) => {
    await openStartPage(page);
    await expectLanguage(page, "de");
    await expect(page.getByRole("status")).toHaveText("");

    // A marker in the window survives only if the page is not reloaded.
    await page.evaluate(() => Object.assign(window, { ohneNeuladen: true }));
    const requests: string[] = [];
    page.on("request", (request) => requests.push(request.url()));

    const english = languageButton(page, "en");
    await english.click();
    await expectLanguage(page, "en");
    await expect(english).toBeFocused();
    await expect(page.getByRole("status")).toHaveText(TEXTS.en.announcement);
    expect(await page.evaluate(() => "ohneNeuladen" in window)).toBe(true);
    // The choice lies only in localStorage: no cookie and no request.
    expect(await storedEntries(page)).toEqual({ [STORAGE_KEY]: "en" });
    expect(await page.context().cookies()).toEqual([]);
    expect(requests).toEqual([]);
    await expectNoHorizontalOverflow(page);

    // After a reload the manual choice wins over the German browser locale.
    await page.reload();
    await waitUntilReady(page);
    await expectLanguage(page, "en");
    await expect(page.getByRole("status")).toHaveText("");

    await languageButton(page, "de").click();
    await expectLanguage(page, "de");
    await expect(languageButton(page, "de")).toBeFocused();
    await expect(page.getByRole("status")).toHaveText(TEXTS.de.announcement);
    await page.reload();
    await waitUntilReady(page);
    await expectLanguage(page, "de");
    expect(await storedEntries(page)).toEqual({ [STORAGE_KEY]: "de" });
    expect(await page.context().cookies()).toEqual([]);
  });

  test.describe("bei englischer Locale", () => {
    test.use({ locale: "en-GB" });

    test("wechselt auch von Englisch nach Deutsch und merkt die Wahl", async ({ page }) => {
      await openStartPage(page);
      await expectLanguage(page, "en");
      await languageButton(page, "de").click();
      await expectLanguage(page, "de");
      await page.reload();
      await waitUntilReady(page);
      await expectLanguage(page, "de");
    });
  });

  test("lässt sich mit der Tastatur bedienen, mit sichtbarem Fokusring in der Primärfarbe", async ({ page }) => {
    await openStartPage(page);
    const english = languageButton(page, "en");
    await tabTo(page, () => document.activeElement?.getAttribute("lang") === "en" && document.activeElement.tagName === "BUTTON");
    await expect(english).toBeFocused();
    expect(await english.evaluate((button) => getComputedStyle(button).outline)).toBe("2px solid rgb(66, 133, 244)");
    await expect(english).toHaveCSS("outline-offset", "2px");

    await page.keyboard.press("Enter");
    await expectLanguage(page, "en");
    await expect(english).toBeFocused();

    await page.keyboard.press("Shift+Tab");
    const german = languageButton(page, "de");
    await expect(german).toBeFocused();
    await page.keyboard.press(" ");
    await expectLanguage(page, "de");
    await expect(german).toBeFocused();
  });

  test("übersetzt auch Chatverlauf, Bereiche und Lebenslauf und lässt die Adresse unverändert", async ({ page, baseURL }) => {
    await openStartPage(page);
    const historyLength = await page.evaluate(() => history.length);
    await askQuestion(page, "Wer steckt hinter dieser Seite?");
    const reply = page.locator("article.a").last();
    await expect(reply).toHaveClass(/\banswer\b/);

    await languageButton(page, "en").click();
    await expect(reply.locator(".tag").first()).toHaveText("Demo answer");
    await expect(reply.getByRole("button", { name: "Source 1: Its me!" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "More questions" })).toBeVisible();
    // The question stays as it was asked.
    await expect(page.locator(".u")).toHaveText("Wer steckt hinter dieser Seite?");

    const nav = page.getByRole("navigation", { name: "Main navigation" });
    await nav.getByRole("button", { name: "Experience", exact: true }).click();
    const view = page.locator(".view:not(.off)");
    await expect(view.getByRole("heading", { level: 2 })).toHaveText(["Career path", "Skills", "Work samples"]);
    await expect(view.locator(".blk .tag")).toHaveText(["Implemented and verified", "Implemented and verified", "Not implemented yet", "Planned", "Implemented and verified"]);
    await nav.getByRole("button", { name: "Contact", exact: true }).click();
    await expect(view.getByRole("heading", { level: 1, name: "Write to me" })).toBeVisible();
    await expectNoHorizontalOverflow(page);

    expect(page.url()).toBe(`${baseURL}/`);
    expect(await page.evaluate(() => history.length)).toBe(historyLength);
  });
});

test.describe("Darstellung des Umschalters", () => {
  test("steht ab 700 px oben rechts auf Höhe der Navigation, darunter in der Fußzeile, und überlappt die Navigation nie", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "Die Breiten werden im Desktop-Projekt eingestellt.");
    for (const width of [560, 699, 700, 820, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const language of ["de", "en"] as const) {
        await openStartPage(page);
        if ((await page.locator("html").getAttribute("lang")) !== language) await languageButton(page, language).click();
        await expect(page.locator("html")).toHaveAttribute("lang", language);
        const pill = visibleSwitch(page);
        await expect(pill).toHaveCount(1);
        const nav = await boxOf(page.locator(".nav ul"));
        const box = await boxOf(pill);
        expect(overlaps(box, nav), `Überlappung bei ${width} px (${language})`).toBe(false);
        await expect(pill).toBeInViewport({ ratio: 1 });

        if (width >= HEADER_WIDTH) {
          await expect(pill).toHaveClass("lang lang-top");
          expect(box.height).toBe(44);
          expect(Math.round(width - box.right)).toBe(24);
          // Vertically centered on the navigation capsule: top edge 17px next to the 46px capsule at 16px.
          expect(Math.abs((box.top + box.bottom) / 2 - (nav.top + nav.bottom) / 2)).toBeLessThanOrEqual(0.5);
          expect(box.top).toBeCloseTo(17, 1);
          expect(box.left).toBeGreaterThanOrEqual(nav.right);
          // The capsule stays centered.
          expect(Math.abs((nav.left + nav.right) / 2 - width / 2)).toBeLessThanOrEqual(0.5);
        } else {
          await expect(pill).toHaveClass("lang lang-foot");
          expect(box.height).toBe(32);
          const link = await boxOf(page.locator(".legal a").last());
          expect(box.left - link.right).toBeCloseTo(12, 0);
          expect(Math.abs((box.top + box.bottom) / 2 - (link.top + link.bottom) / 2)).toBeLessThanOrEqual(0.5);
        }
      }
    }
  });

  test("hat die Maße und Zustände aus dem Entwurf", async ({ page }) => {
    await openStartPage(page);
    const pill = visibleSwitch(page);
    const header = (await pill.getAttribute("class")) === "lang lang-top";
    expect(header).toBe((page.viewportSize()?.width ?? 0) >= HEADER_WIDTH);
    const look = await pill.evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        height: element.getBoundingClientRect().height,
        border: [style.borderTopWidth, style.borderTopStyle, style.borderTopColor],
        radius: style.borderTopLeftRadius,
        background: style.backgroundColor,
        blur: style.backdropFilter,
        buttons: Array.from(element.querySelectorAll("button"), (button) => {
          const box = button.getBoundingClientRect();
          const buttonStyle = getComputedStyle(button);
          return {
            width: box.width,
            height: box.height,
            padding: [buttonStyle.paddingLeft, buttonStyle.paddingRight],
            font: [buttonStyle.fontFamily.split(",")[0], buttonStyle.fontWeight, buttonStyle.fontSize, buttonStyle.letterSpacing],
            transform: buttonStyle.textTransform,
          };
        }),
      };
    });
    expect(look.height).toBe(header ? 44 : 32);
    expect(look.border).toEqual(["1px", "solid", "rgb(43, 45, 52)"]);
    expect(look.radius).toBe("999px");
    // var(--surface) at 72 % with a backdrop blur.
    expect(look.background).toMatch(/^(rgba\(23, 24, 29, 0\.72\)|color\(srgb 0\.0901\d* 0\.0941\d* 0\.1137\d* \/ 0\.72\))$/);
    expect(look.blur).toBe("blur(12px)");
    for (const button of look.buttons) {
      expect(button.height).toBe(header ? 36 : 26);
      expect(button.width).toBeGreaterThanOrEqual(header ? 44 : 34);
      // Hit area of at least 24 × 24 px (WCAG 2.2, target size).
      expect(Math.min(button.width, button.height)).toBeGreaterThanOrEqual(24);
      expect(button.padding).toEqual(header ? ["10px", "10px"] : ["8px", "8px"]);
      expect(button.font).toEqual(['"Geist Mono"', "600", header ? "13px" : "11.5px", header ? "0.52px" : "0.46px"]);
      expect(button.transform).toBe("uppercase");
    }

    const active = languageButton(page, "de");
    const inactive = languageButton(page, "en");
    await expect(active).toHaveCSS("background-color", "rgb(35, 37, 43)");
    await expect(active).toHaveCSS("color", "rgb(232, 234, 237)");
    await expect(inactive).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await expect(inactive).toHaveCSS("color", "rgb(154, 160, 166)");
    if (!test.info().project.use.hasTouch) {
      await inactive.hover();
      await expect(inactive).toHaveCSS("background-color", "rgb(29, 31, 37)");
      await expect(inactive).toHaveCSS("color", "rgb(232, 234, 237)");
    }
  });

  test("steht bei geöffneter Quellenansicht über dem Chat, nicht über dem Panel", async ({ page }) => {
    await openStartPage(page);
    await askQuestion(page, "Wer steckt hinter dieser Seite?");
    await page.locator("article.a").last().getByRole("button", { name: "Quelle 1: Its me!" }).click();
    const panel = page.locator("aside.pn");
    await expect(panel).toBeVisible();
    const width = page.viewportSize()?.width ?? 0;
    test.skip(width < DOCK_WIDTH, "Unter 1024 px öffnet sich die Quellenansicht als Bottom Sheet über einer Abdunklung.");

    const pill = visibleSwitch(page);
    const box = await boxOf(pill);
    const panelBox = await boxOf(panel);
    const chat = await boxOf(page.locator(".chat"));
    expect(box.right).toBeLessThanOrEqual(panelBox.left);
    expect(Math.round(chat.right - box.right)).toBe(24);
    expect(overlaps(box, await boxOf(page.locator(".nav ul")))).toBe(false);

    await languageButton(page, "en").click();
    await expect(panel.getByRole("heading", { name: "Its me!" })).toBeVisible();
    await expect(panel.locator(".ph p")).toHaveText("Source 1 of 3");
    await expect(panel.getByRole("button", { name: "Next source" })).toBeVisible();
  });
});

test.describe("Textlängen", () => {
  for (const language of ["de", "en"] as const) {
    test(`${language === "de" ? "Deutsch" : "Englisch"}: Navigation, Pillen, Titelblock, Umschalter und Fußzeile brechen nicht falsch um und werden nicht abgeschnitten`, async ({ page }) => {
      await openStartPage(page);
      if (language === "en") await languageButton(page, "en").click();
      await expectLanguage(page, language);
      await page.evaluate(() => document.fonts.ready);

      const result = await page.evaluate(() => {
        const lineCount = (element: Element) => {
          const range = document.createRange();
          range.selectNodeContents(element);
          const middles: number[] = [];
          for (const rect of Array.from(range.getClientRects())) {
            if (rect.width === 0) continue;
            const middle = (rect.top + rect.bottom) / 2;
            if (!middles.some((known) => Math.abs(known - middle) < 2)) middles.push(middle);
          }
          return middles.length;
        };
        // Elements inside a hidden switch or view have no boxes and are skipped.
        // The name in the title stays in one piece; title and subtitle themselves may wrap.
        const selectors = [".nav button", ".hero .pill", ".hero h1 .name", ".privacy", ".legal a", ".lang button"];
        const wrapped: string[] = [];
        const clipped: string[] = [];
        for (const selector of selectors) {
          for (const element of Array.from(document.querySelectorAll<HTMLElement>(selector))) {
            if (element.getClientRects().length === 0) continue;
            if (lineCount(element) !== 1) wrapped.push(`${selector}: ${element.textContent}`);
          }
        }
        for (const element of Array.from(document.querySelectorAll<HTMLElement>(".nav ul, .hero .pill, .hero h1, .hero .lead, .legal, .lang button"))) {
          if (element.getClientRects().length === 0) continue;
          if (element.scrollWidth > element.clientWidth + 0.5) clipped.push(element.className || element.tagName);
        }
        // The footer line holds links and, below 700px, the switch in a single row.
        const row = Array.from(document.querySelectorAll(".legal > *"))
          .filter((element) => element.getClientRects().length > 0)
          .map((element) => {
            const box = element.getBoundingClientRect();
            return Math.round((box.top + box.bottom) / 2);
          });
        return { wrapped, clipped, rows: new Set(row).size };
      });
      expect(result.wrapped).toEqual([]);
      expect(result.clipped).toEqual([]);
      expect(result.rows).toBe(1);
      for (const label of TEXTS[language].nav) {
        await expect(page.getByRole("navigation").getByRole("button", { name: label, exact: true })).toBeInViewport({ ratio: 1 });
      }
      // The title breaks only before the name, never inside it.
      expectTitleBreaksBeforeName(await titleLayout(page));
      await expectNoHorizontalOverflow(page);
    });
  }
});

test.describe("200 % Zoom", () => {
  test("der Titelblock bleibt in beiden Sprachen lesbar und vollständig, nichts wird abgeschnitten", async ({ page }) => {
    const viewport = page.viewportSize();
    if (viewport === null) throw new Error("Die Ansichtsgröße fehlt.");
    await page.setViewportSize({ width: Math.round(viewport.width / 2), height: Math.round(viewport.height / 2) });
    await openStartPage(page);
    await page.evaluate(() => document.fonts.ready);

    for (const language of ["de", "en"] as const) {
      if (language === "en") await languageButton(page, "en").click();
      await expect(page.locator(".hero h1")).toHaveText(TEXTS[language].heading);
      expectTitleBreaksBeforeName(await titleLayout(page));
      const block = await page.evaluate(() => {
        const column = document.querySelector(".scroll .col")?.getBoundingClientRect();
        if (column === undefined) throw new Error("Die Spalte fehlt.");
        return Array.from(document.querySelectorAll<HTMLElement>(".hero .pill, .hero h1, .hero .lead"), (element) => {
          const box = element.getBoundingClientRect();
          return {
            element: element.className || element.tagName,
            inside: box.left >= column.left - 0.5 && box.right <= column.right + 0.5,
            clipped: element.scrollWidth > element.clientWidth + 0.5,
            hidden: getComputedStyle(element).visibility !== "visible" || box.height === 0,
          };
        });
      });
      for (const part of block) expect(part).toEqual({ element: part.element, inside: true, clipped: false, hidden: false });
      // The title block can be read completely by scrolling the view; the font size stays the same.
      for (const selector of [".hero .pill", ".hero h1", ".hero .lead"]) {
        const target = page.locator(selector).first();
        await target.scrollIntoViewIfNeeded();
        await expect(target).toBeInViewport();
      }
      await expectNoHorizontalOverflow(page);
    }
  });

  test("der Umschalter bleibt erreichbar und bedienbar, die Fußzeile darf umbrechen", async ({ page }) => {
    const viewport = page.viewportSize();
    if (viewport === null) throw new Error("Die Ansichtsgröße fehlt.");
    // Doubling the zoom halves the CSS width and height of the viewport.
    const zoomed = { width: Math.round(viewport.width / 2), height: Math.round(viewport.height / 2) };
    await page.setViewportSize(zoomed);
    await openStartPage(page);

    const pill = visibleSwitch(page);
    await expect(pill).toHaveClass(zoomed.width >= HEADER_WIDTH ? "lang lang-top" : "lang lang-foot");
    await pill.scrollIntoViewIfNeeded();
    await expect(pill).toBeInViewport({ ratio: 1 });
    expect(overlaps(await boxOf(pill), await boxOf(page.locator(".nav ul")))).toBe(false);
    for (const link of await page.locator(".legal a").all()) expect(overlaps(await boxOf(pill), await boxOf(link))).toBe(false);

    await languageButton(page, "en").click();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(languageButton(page, "en")).toBeFocused();
    await expect(page.locator(".legal a")).toHaveText([...TEXTS.en.legal]);
  });
});

test.describe("Erster Seitenaufbau", () => {
  for (const [locale, language] of [
    ["de-AT", "de"],
    ["en-US", "en"],
  ] as const) {
    test.describe(locale, () => {
      test.use({ locale });

      test(`zeigt schon vor React ${language === "de" ? "Deutsch" : "Englisch"}, React übernimmt das HTML ohne Abweichung`, async ({ page }) => {
        // The script bundle is held back: what the page shows until then comes from the static HTML and its inline script.
        let release = () => {};
        const held = new Promise<void>((resolve) => {
          release = resolve;
        });
        await page.route("**/*.js", async (route) => {
          await held;
          await route.continue();
        });
        await page.goto("/", { waitUntil: "commit" });
        await expect(page.locator("#root #hero-title")).toHaveText(TEXTS[language].heading);
        await expect(page.locator("html")).toHaveAttribute("lang", language);
        await expect(page).toHaveTitle(TEXTS[language].title);
        await expect(page.locator(".cm input")).toBeDisabled();
        await expect(page.locator("template")).toHaveCount(0);

        release();
        await waitUntilReady(page);
        await expectLanguage(page, language);
      });
    });
  }
});
