import type { Page } from "@playwright/test";
import { DOCK_WIDTH, expect, expectNoHorizontalOverflow, openHomePage, tabTo, test, visibleView } from "./fixtures";

// Die wichtigsten Nutzerwege im gebauten und vorgerenderten Stand, je Zielgröße als eigenes Playwright-Projekt.

const SECTIONS = [
  { label: "Profil", view: "profil" },
  { label: "Projekte", view: "projekte" },
  { label: "Erfahrungen", view: "erfahrungen" },
  { label: "Kontakt", view: "kontakt" },
];

function navigation(page: Page) {
  return page.getByRole("navigation", { name: "Hauptnavigation" });
}

function exampleQuestion(page: Page, question: string) {
  return page.locator(".chip", { hasText: question });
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
    await openHomePage(page);
    const nav = navigation(page);
    for (const label of ["Chat", ...SECTIONS.map((section) => section.label)]) {
      // Alle fünf Punkte stehen ohne Wischen vollständig in der Ansicht, auch auf dem Smartphone.
      await expect(nav.getByRole("button", { name: label, exact: true })).toBeInViewport({ ratio: 1 });
    }
    await expect(nav.getByRole("button", { name: "Chat" })).toHaveAttribute("aria-current", "page");
    const historyLength = await page.evaluate(() => history.length);

    for (const { label, view } of SECTIONS) {
      await nav.getByRole("button", { name: label, exact: true }).click();
      await expect(visibleView(page)).toHaveAttribute("data-view", view);
      await expect(visibleView(page).getByRole("heading", { level: 1, name: label })).toBeVisible();
      await expect(nav.getByRole("button", { name: label, exact: true })).toHaveAttribute("aria-current", "page");
      await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
      await expectNoHorizontalOverflow(page);
    }

    await nav.getByRole("button", { name: "Chat" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Frag mich, was du wissen möchtest." })).toBeVisible();
    expect(page.url()).toBe(`${baseURL}/`);
    expect(await page.evaluate(() => history.length)).toBe(historyLength);
  });

  test("„Im Chat fragen“ führt aus einem Bereich mit der passenden Frage in den Chat", async ({ page }) => {
    await openHomePage(page);
    await navigation(page).getByRole("button", { name: "Projekte" }).click();
    await visibleView(page).getByRole("button", { name: "Im Chat fragen: Welche Projekte kann ich mir ansehen?" }).click();

    await expect(visibleView(page)).toHaveAttribute("data-view", "chat");
    await expect(navigation(page).getByRole("button", { name: "Chat" })).toHaveAttribute("aria-current", "page");
    await expect(page.locator(".u").last()).toHaveText("Welche Projekte kann ich mir ansehen?");
    await expect(lastReply(page)).toHaveClass(/\banswer\b/);
  });
});

test.describe("Chat", () => {
  test("eine Beispielfrage zeigt erst „Lädt“ und dann eine Demo-Antwort mit Quellenkarten", async ({ page }) => {
    await openHomePage(page);
    await exampleQuestion(page, "Wer steckt hinter dieser Seite?").click();

    const reply = lastReply(page);
    await expect(reply).toHaveClass(/\bloading\b/);
    await expect(reply.locator(".tag").first()).toHaveText("Lädt");
    await expect(page.getByRole("button", { name: "Frage senden" })).toBeDisabled();

    await expect(reply).toHaveClass(/\banswer\b/);
    await expect(reply.locator(".tag").first()).toHaveText("Demo-Antwort");
    await expect(reply.locator(".sc")).toHaveCount(3);
    await expect(reply.getByRole("button", { name: "Quelle 1: HomePage" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Weitere Fragen" })).toBeVisible();
    await expect(page.locator(".u").last()).toBeInViewport();
    await expectNoHorizontalOverflow(page);
  });

  test("freie Eingaben werden beantwortet oder ohne passende Quelle abgelehnt", async ({ page }) => {
    await openHomePage(page);
    const input = page.getByRole("textbox", { name: "Frage stellen" });

    await input.fill("Wie kann ich Kontakt aufnehmen?");
    await page.getByRole("button", { name: "Frage senden" }).click();
    await expect(lastReply(page)).toHaveClass(/\banswer\b/);
    await expect(input).toHaveValue("");

    await input.fill("Wie wird das Wetter morgen?");
    await input.press("Enter");
    const reply = lastReply(page);
    await expect(reply).toHaveClass(/\bno-source\b/);
    await expect(reply.locator(".tag")).toHaveText("Keine passende Quelle");
    await expect(reply).toContainText("Zu „Wie wird das Wetter morgen?“ gibt es in den freigegebenen Demo-Quellen keine passende Quelle.");
    await expect(reply.locator(".cite, .sc")).toHaveCount(0);
    await expect(page.locator("article.a")).toHaveCount(2);
    await expectNoHorizontalOverflow(page);
  });
});

test.describe("Quellenansicht", () => {
  test("Zitate und Quellenkarten öffnen das Quellenpanel passend zur Zielgröße", async ({ page }) => {
    await openHomePage(page);
    await exampleQuestion(page, "Wer steckt hinter dieser Seite?").click();
    const reply = lastReply(page);
    const cite = reply.getByRole("button", { name: "Quelle 1: HomePage" });
    await cite.click();

    const panel = page.locator("aside.pn");
    await expect(panel.getByRole("heading", { name: "HomePage" })).toBeVisible();
    await expect(panel.locator(".ph p")).toHaveText("Quelle 1 von 3");
    await expect(page.getByRole("button", { name: "Quellenpanel schließen" })).toBeFocused();
    await expect(cite).toHaveClass(/\bon\b/);

    const viewport = viewportOf(page);
    const box = await panel.boundingBox();
    if (box === null) throw new Error("Das Quellenpanel ist nicht sichtbar.");
    if (viewport.width >= DOCK_WIDTH) {
      // Angedockt rechts über die volle Höhe, der Chat bleibt daneben bedienbar.
      await expect(page.locator(".scrim")).toBeHidden();
      expect(Math.round(box.x + box.width)).toBe(viewport.width);
      expect(Math.round(box.y)).toBe(0);
      expect(Math.round(box.height)).toBe(viewport.height);
      expect(Math.round(box.width)).toBe(viewport.width >= 1280 ? 400 : 360);
      // Die Chat-Spalte behält auch mit angedocktem Panel ihre volle Breite (DESIGN.md, Abschnitt 6.5).
      expect(await page.locator(".scroll > .col").evaluate((column) => column.getBoundingClientRect().width)).toBe(760);
    } else {
      // Bottom Sheet über abgedunkeltem Hintergrund: unten bündig, volle Breite.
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
      // Ein Tipp auf den abgedunkelten Bereich oberhalb des Sheets schließt es.
      await page.locator(".scrim").click({ position: { x: 12, y: 12 } });
    }
    await expect(panel).toHaveCount(0);
    await expectNoHorizontalOverflow(page);
  });

  test("ein Wechsel des Bereichs schließt das Quellenpanel", async ({ page }) => {
    await openHomePage(page);
    await exampleQuestion(page, "Welche Projekte kann ich mir ansehen?").click();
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
    await openHomePage(page);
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

    // Rückwärts vom Eingabefeld über die weiteren Fragen und Quellenkarten bis zur letzten Zitatnummer.
    await tabTo(page, () => document.activeElement?.classList.contains("cite") ?? false, "Shift+Tab");
    const label = await page.evaluate(() => document.activeElement?.getAttribute("aria-label") ?? "");
    expect(label).toMatch(/^Quelle \d: /);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: "Quellenpanel schließen" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.locator("aside.pn").getByRole("button", { name: "Vorherige" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.locator("aside.pn")).toHaveCount(0);
    await expect(page.getByRole("button", { name: label })).toBeFocused();
  });
});

test.describe("Fehlerzustände", () => {
  test("„fehler“ zeigt einen Fehler, „Erneut versuchen“ liefert die Antwort und setzt den Fokus ins Eingabefeld", async ({ page, baseURL }) => {
    await openHomePage(page, "?zustand=fehler");
    await expect(page.locator(".foot .mode")).toHaveText("Demo-Zustand: Fehler");
    await exampleQuestion(page, "Wer steckt hinter dieser Seite?").click();

    const reply = lastReply(page);
    await expect(reply).toHaveClass(/\berror\b/);
    await expect(reply.locator(".tag")).toHaveText("Fehler");
    await expect(reply).toContainText("Die Demo-Antwort konnte nicht geladen werden. Es wurden keine Daten gesendet oder gespeichert.");
    await expect(page.getByRole("heading", { name: "Weitere Fragen" })).toBeVisible();
    await expectNoHorizontalOverflow(page);

    await reply.getByRole("button", { name: "Erneut versuchen" }).click();
    await expect(page.getByRole("textbox", { name: "Frage stellen" })).toBeFocused();
    await expect(reply).toHaveClass(/\banswer\b/);
    await expect(reply.getByRole("button", { name: "Quelle 1: HomePage" })).toBeVisible();
    expect(page.url()).toBe(`${baseURL}/?zustand=fehler`);
  });

  test("„keine-quelle“ beantwortet auch Beispielfragen ohne Quelle und bietet weitere Fragen an", async ({ page }) => {
    await openHomePage(page, "?zustand=keine-quelle");
    await expect(page.locator(".foot .mode")).toHaveText("Demo-Zustand: Keine passende Quelle");
    await exampleQuestion(page, "Wer steckt hinter dieser Seite?").click();

    const reply = lastReply(page);
    await expect(reply).toHaveClass(/\bno-source\b/);
    await expect(reply).toContainText("Probiere eine der Beispielfragen.");
    await expect(reply.locator(".cite, .sc, button")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Weitere Fragen" })).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });

  test("„laden“ hält die Ladeansicht offen und sperrt weitere Fragen", async ({ page }) => {
    await openHomePage(page, "?zustand=laden");
    await exampleQuestion(page, "Wer steckt hinter dieser Seite?").click();

    const reply = lastReply(page);
    await expect(reply).toHaveClass(/\bloading\b/);
    await expect(reply).toContainText("Durchsuche die freigegebenen Demo-Quellen …");
    await page.waitForTimeout(1500);
    await expect(reply).toHaveClass(/\bloading\b/);

    await page.getByRole("textbox", { name: "Frage stellen" }).fill("Woran arbeitest du gerade?");
    await expect(page.getByRole("button", { name: "Frage senden" })).toBeDisabled();
    await expect(page.getByRole("heading", { name: "Weitere Fragen" })).toHaveCount(0);
    await navigation(page).getByRole("button", { name: "Profil" }).click();
    await expect(visibleView(page).getByRole("button", { name: /^Im Chat fragen/ })).toBeDisabled();
    await expectNoHorizontalOverflow(page);
  });
});

test.describe("Bewegung", () => {
  test.describe("bei reduzierter Bewegung", () => {
    test.use({ reducedMotion: "reduce" });

    test("stehen Farbflächen, Ladepunkte und Textcursor still", async ({ page }) => {
      await openHomePage(page, "?zustand=laden");
      const glows = page.locator(".bg .glow");
      await expect(glows).toHaveCount(3);
      for (const glow of await glows.all()) await expect(glow).toHaveCSS("animation-name", "none");

      await exampleQuestion(page, "Wer steckt hinter dieser Seite?").click();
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
      await openHomePage(page, "?zustand=laden");
      const names = await page.locator(".bg .glow").evaluateAll((elements) => elements.map((element) => getComputedStyle(element).animationName));
      expect(names).toEqual(["drift-blue", "drift-violet", "drift-coral"]);

      await exampleQuestion(page, "Wer steckt hinter dieser Seite?").click();
      await expect(lastReply(page).locator(".dots i").first()).toHaveCSS("animation-name", "pulse");
      await page.getByRole("textbox", { name: "Frage stellen" }).focus();
      await expect(page.locator(".caret")).toHaveCSS("animation-name", "caret-blink");
    });
  });
});

test.describe("ohne JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("stehen alle Bereiche lesbar untereinander und der Chat entfällt mit Hinweis", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".view")).toHaveCount(5);
    for (const view of await page.locator(".view").all()) await expect(view).toBeVisible();
    await expect(page.getByText("Der Chat braucht JavaScript.")).toBeVisible();
    await expect(navigation(page)).toBeHidden();
    await expect(page.getByRole("textbox", { name: "Frage stellen" })).toBeHidden();
    await expectNoHorizontalOverflow(page);
  });
});
