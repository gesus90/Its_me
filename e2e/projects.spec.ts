import type { Page } from "@playwright/test";
import { buildCaseUrl } from "./buildCases";
import { DOCK_WIDTH, expect, expectNoHorizontalOverflow, openStartPage, tabTo, test, visibleView } from "./fixtures";

// The "Projekte" view on the built site with the fictional sample projects: the list without cards, the media, the
// detail panel and its ways in from the profile and the chat, on every target size.

/** From this width of the view text and title picture stand side by side (DESIGN.md, section 13.3). */
const TWO_COLUMNS = 640;
/** Below this width of the view, titles and row padding shrink. */
const NARROW = 560;

function navigation(page: Page) {
  return page.getByRole("navigation", { name: "Hauptnavigation" });
}

async function openProjects(page: Page) {
  await openStartPage(page);
  await navigation(page).getByRole("button", { name: "Projekte" }).click();
  await expect(visibleView(page)).toHaveAttribute("data-view", "projekte");
}

function row(page: Page, title: string) {
  return visibleView(page).locator(".project").filter({ has: page.getByRole("heading", { level: 2, name: title, exact: true }) });
}

function panel(page: Page) {
  return page.locator("aside.project-panel");
}

function viewportOf(page: Page) {
  const viewport = page.viewportSize();
  if (viewport === null) throw new Error("Die Ansichtsgröße fehlt.");
  return viewport;
}

/** Width of the view itself, which its container queries follow. */
function viewWidth(page: Page) {
  return page.evaluate(() => document.querySelector(".view:not(.off) .projects")?.getBoundingClientRect().width ?? 0);
}

async function closePanel(page: Page) {
  await page.keyboard.press("Escape");
  await expect(panel(page)).toHaveCount(0);
}

test.describe("Projekte", () => {
  test("stehen zwischen „Profil“ und „Erfahrungen“, als Liste ohne Karten und Rahmen um den Text, in der Reihenfolge der Daten", async ({ page }) => {
    await openProjects(page);
    await expect(navigation(page).getByRole("button")).toHaveText(["Chat", "Profil", "Projekte", "Erfahrungen", "Kontakt"]);
    const view = visibleView(page);
    await expect(view.locator(".pill")).toHaveText("Beispieldaten");
    await expect(view.getByRole("heading", { level: 1 })).toHaveText("Woran ich gearbeitet habe");
    await expect(view.getByRole("heading", { level: 2 })).toHaveText(["Atlas – Kartenwerkzeug", "Notizfluss", "Auswertung in Echtzeit"]);
    await expectNoHorizontalOverflow(page);

    const width = await viewWidth(page);
    const layout = await page.evaluate(() => {
      const rows = Array.from(document.querySelectorAll<HTMLElement>(".view:not(.off) .project"));
      const box = (element: Element | null) => {
        if (element === null) throw new Error("Element fehlt.");
        const { top, bottom, left, right, width, height } = element.getBoundingClientRect();
        return { top, bottom, left, right, width, height };
      };
      const style = getComputedStyle(document.querySelector(".view:not(.off) .projects h1") as Element);
      return {
        view: box(document.querySelector(".view:not(.off) .projects")),
        title: [style.fontSize, style.lineHeight, style.letterSpacing],
        rows: rows.map((entry) => ({
          row: box(entry),
          padding: getComputedStyle(entry).paddingTop,
          line: getComputedStyle(entry).borderTopWidth,
          text: box(entry.querySelector(".project-text")),
          media: entry.querySelector(".project-media") === null ? null : box(entry.querySelector(".project-media")),
          // Text, label, links and fields carry no surface, no frame, no shadow and no corners.
          surfaces: Array.from(entry.querySelectorAll(".project-text, .project-text *"))
            .map((element) => {
              const computed = getComputedStyle(element);
              return [computed.backgroundColor, computed.borderTopWidth, computed.borderLeftWidth, computed.boxShadow, computed.borderRadius].join(" ");
            })
            .filter((value) => value !== "rgba(0, 0, 0, 0) 0px 0px none 0px"),
        })),
      };
    });
    expect(layout.view.width).toBeLessThanOrEqual(1040);
    expect(layout.title).toEqual(width < NARROW ? ["34px", "40px", "-1.19px"] : ["48px", "54px", "-1.68px"]);
    for (const entry of layout.rows) {
      expect(entry.surfaces).toEqual([]);
      expect(entry.line).toBe("1px");
      expect(entry.padding).toBe(width < NARROW ? "32px" : "48px");
    }
    const [atlas, notes, video] = layout.rows;
    if (width >= TWO_COLUMNS) {
      // Text on the left, title picture on the right, 1 : 1.2 with 56px between them, vertically centred.
      expect(atlas.media?.left ?? 0).toBeCloseTo(atlas.text.right + 56, 0);
      expect((atlas.media?.width ?? 0) / atlas.text.width).toBeCloseTo(1.2, 1);
      expect((atlas.text.top + atlas.text.bottom) / 2).toBeCloseTo(((atlas.media?.top ?? 0) + (atlas.media?.bottom ?? 0)) / 2, 0);
    } else {
      // One column on the smartphone, the picture first.
      expect(atlas.media?.bottom ?? 0).toBeLessThanOrEqual(atlas.text.top);
      expect(atlas.media?.width ?? 0).toBeCloseTo(atlas.text.width, 0);
    }
    // A project with only code and an embed: no right column and no gap, the text takes the full width.
    expect(notes.media).toBeNull();
    expect(notes.text.width).toBeCloseTo(notes.row.width, 0);
    expect(video.media).not.toBeNull();
    // The title picture keeps 16 : 10.
    expect((atlas.media?.width ?? 0) / (atlas.media?.height ?? 1)).toBeCloseTo(1.6, 1);
  });

  test("Rolle und Jahr erscheinen nur, wenn vorhanden; ohne beides entfällt das Etikett ohne Lücke, ohne Links bleibt nur „Details“", async ({ page }) => {
    await openProjects(page);
    await expect(row(page, "Atlas – Kartenwerkzeug").locator(".project-label")).toHaveText("Entwicklung · 2024");
    await expect(row(page, "Notizfluss").locator(".project-label")).toHaveText("Product Owner");
    const video = row(page, "Auswertung in Echtzeit");
    await expect(video.locator(".project-label")).toHaveCount(0);
    const gap = await video.evaluate((entry) => {
      const text = entry.querySelector(".project-text")?.getBoundingClientRect();
      const title = entry.querySelector("h2")?.getBoundingClientRect();
      return (title?.top ?? 0) - (text?.top ?? 0);
    });
    expect(gap).toBeCloseTo(0, 0);
    await expect(video.locator(".project-links > *")).toHaveCount(1);
    await expect(video.locator(".project-links")).toHaveText("DetailsDetails zu Auswertung in Echtzeit");
    // A project with only code and an embed names the kinds of its media in the link row.
    await expect(row(page, "Notizfluss").locator(".project-kinds")).toHaveText("Code, Einbettung");
    await expect(row(page, "Notizfluss").locator("img")).toHaveCount(0);
    // Links open in a new tab and never change the address of the page.
    for (const link of await row(page, "Atlas – Kartenwerkzeug").locator(".project-link").all()) {
      await expect(link).toHaveAttribute("target", "_blank");
      await expect(link).toHaveAttribute("rel", "noopener noreferrer");
      await expect(link).toHaveAttribute("href", /^https:\/\/example\.org\//);
    }
  });

  test("der Filter zeigt nur Fähigkeiten freigegebener Projekte und filtert die Liste", async ({ page }) => {
    await openProjects(page);
    const filter = visibleView(page).getByRole("group", { name: "Projekte nach Fähigkeit filtern" });
    await expect(filter.getByRole("button")).toHaveText(["Alle", "Python", "TypeScript", "Scrum", "Teamführung", "Datenanalyse"]);
    await filter.getByRole("button", { name: "Python" }).click();
    await expect(visibleView(page).getByRole("heading", { level: 2 })).toHaveText(["Atlas – Kartenwerkzeug", "Notizfluss"]);
    await expect(filter.getByRole("button", { name: "Python" })).toHaveAttribute("aria-pressed", "true");
    await filter.getByRole("button", { name: "Python" }).click();
    await expect(visibleView(page).getByRole("heading", { level: 2 })).toHaveCount(3);
    await expectNoHorizontalOverflow(page);
  });

  test("„Details“ öffnet das Detailpanel an der Stelle des Quellenpanels; Esc schließt es und der Fokus kehrt zurück", async ({ page }) => {
    await openProjects(page);
    const details = row(page, "Atlas – Kartenwerkzeug").getByRole("button", { name: "Details zu Atlas – Kartenwerkzeug" });
    await details.click();
    const aside = panel(page);
    await expect(aside).toBeVisible();
    await expect(aside.getByRole("button", { name: "Projektdetails schließen" })).toBeFocused();
    await expect(aside.locator(".ph p")).toHaveText("Projekt · Atlas – Kartenwerkzeug");
    await expect(aside.getByRole("heading", { level: 2 })).toHaveText("Atlas – Kartenwerkzeug");
    await expect(aside.locator(".pm-count")).toHaveText("1 / 4 · Bild");
    await expect(aside.locator(".pm-fields dt")).toHaveText(["Meine Rolle", "Mein Beitrag", "Ergebnis"]);
    await expect(aside.getByRole("button", { name: "Im Chat fragen" })).toBeVisible();

    const viewport = viewportOf(page);
    const box = await aside.boundingBox();
    if (box === null) throw new Error("Das Panel fehlt.");
    if (viewport.width >= DOCK_WIDTH) {
      // Docked on the right: 400px from 1280px app width, 360px below.
      expect(box.width).toBe(viewport.width >= 1280 ? 400 : 360);
      expect(box.x + box.width).toBe(viewport.width);
      expect(box.height).toBe(viewport.height);
    } else {
      // A sheet from below: 62 % of the height on the smartphone, 38 % on tablet portrait.
      expect(box.width).toBe(viewport.width);
      expect(box.y + box.height).toBeCloseTo(viewport.height, 0);
      expect(box.height / viewport.height).toBeCloseTo(viewport.width < 560 ? 0.62 : 0.38, 2);
      await expect(page.locator(".scrim")).toBeVisible();
    }
    const head = await aside.locator(".ph").boundingBox();
    expect(Math.round(head?.height ?? 0)).toBeGreaterThanOrEqual(56);
    await expectNoHorizontalOverflow(page);

    await closePanel(page);
    await expect(details).toBeFocused();
  });

  test("jede Art von Medium erscheint im Panel mit Zähler und Vorschauleiste; die Liste zeigt nie Code oder Einbettungen", async ({ page }) => {
    await openProjects(page);
    // In the list only the first image and the poster of the video stand as title pictures.
    await expect(visibleView(page).locator(".project-cover img")).toHaveCount(2);
    await expect(visibleView(page).locator(".projects pre, .projects iframe, .projects video, .projects .pm-embed")).toHaveCount(0);
    await expect(row(page, "Atlas – Kartenwerkzeug").locator(".project-count")).toHaveText("4 Medien");
    await expect(row(page, "Auswertung in Echtzeit").locator(".project-count")).toHaveText("Video · 0:04");

    await row(page, "Atlas – Kartenwerkzeug").locator(".project-details").click();
    const aside = panel(page);
    const thumbs = aside.locator(".pm-thumb");
    await expect(thumbs).toHaveCount(4);
    const strip = await thumbs.first().boundingBox();
    expect(Math.round(strip?.height ?? 0)).toBe(74);
    const stages: [string, string][] = [
      ["1 / 4 · Bild", ".pm-stage > img"],
      ["2 / 4 · GIF", ".pm-stage picture img"],
      ["3 / 4 · Code", ".pm-stage pre"],
      ["4 / 4 · Einbettung", ".pm-stage .pm-embed"],
    ];
    for (const [index, [counter, selector]] of stages.entries()) {
      await thumbs.nth(index).click();
      await expect(aside.locator(".pm-count")).toHaveText(counter);
      await expect(aside.locator(selector)).toBeVisible();
      await expect(thumbs.nth(index)).toHaveAttribute("aria-current", "true");
      const stage = await aside.locator(".pm-stage").boundingBox();
      expect((stage?.width ?? 0) / (stage?.height ?? 1)).toBeCloseTo(1.6, 1);
    }
    // The code block does not wrap; its long lines scroll sideways.
    await thumbs.nth(2).click();
    // Six lines of code stay six lines at every width: the boxes of the inline code element sit on six distinct tops.
    const code = await aside.locator(".pm-code pre").evaluate((pre) => ({
      wrap: getComputedStyle(pre).whiteSpace,
      scroll: getComputedStyle(pre).overflowX,
      font: getComputedStyle(pre).fontSize,
      lines: new Set(Array.from(pre.querySelector("code")?.getClientRects() ?? [], (box) => Math.round(box.top))).size,
    }));
    expect(code).toEqual({ wrap: "pre", scroll: "auto", font: "12.5px", lines: 6 });
    await closePanel(page);

    // The video is the only medium of its project: no counter, no arrows, no strip.
    await row(page, "Auswertung in Echtzeit").getByRole("button", { name: "Video ansehen: Auswertung in Echtzeit" }).click();
    await expect(aside.locator(".pm-stage video")).toBeVisible();
    await expect(aside.locator(".pm-bar, .pm-thumbs")).toHaveCount(0);
  });

  test("eine Einbettung lädt nichts vom fremden Server, bis man „Laden“ klickt", async ({ page }) => {
    const requests: string[] = [];
    // Registered after the isolation of the fixture, so this route answers the embedded page instead of aborting it.
    await page.route("https://example.org/**", (route) => {
      requests.push(route.request().url());
      return route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Fiktive Live-Demo</title><p>Fiktive Live-Demo</p>" });
    });
    await openProjects(page);
    await row(page, "Atlas – Kartenwerkzeug").locator(".project-details").click();
    const aside = panel(page);
    await aside.getByRole("button", { name: "Medium 4 von 4: Einbettung" }).click();
    await expect(aside.locator(".pm-embed-host")).toHaveText("von example.org");
    await expect(aside.locator(".pm-open")).toHaveAttribute("href", "https://example.org/atlas");
    await page.waitForTimeout(500);
    expect(requests).toEqual([]);
    await expect(aside.locator("iframe")).toHaveCount(0);

    await aside.getByRole("button", { name: "Laden – Live-Demo von Atlas" }).click();
    const frame = aside.locator("iframe");
    await expect(frame).toHaveAttribute("sandbox", "allow-scripts");
    await expect(page.frameLocator("aside.project-panel iframe").getByText("Fiktive Live-Demo")).toBeVisible();
    expect(requests).toEqual(["https://example.org/atlas"]);
  });

  test.describe("ohne Wunsch nach reduzierter Bewegung", () => {
    test.use({ reducedMotion: "no-preference" });

    test("ein Video startet nie von allein; erst auf Abspielen läuft es, stumm beginnend; das GIF läuft im Panel", async ({ page }) => {
      await openProjects(page);
      await row(page, "Auswertung in Echtzeit").locator(".project-play").click();
      const video = panel(page).locator("video");
      await page.waitForTimeout(800);
      expect(await video.evaluate((element: HTMLVideoElement) => ({ paused: element.paused, time: element.currentTime, muted: element.muted, autoplay: element.autoplay, controls: element.controls, tracks: element.textTracks.length }))).toEqual({
        paused: true,
        time: 0,
        muted: true,
        autoplay: false,
        controls: true,
        tracks: 1,
      });
      await video.evaluate((element: HTMLVideoElement) => element.play());
      await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.currentTime)).toBeGreaterThan(0);
      expect(await video.evaluate((element: HTMLVideoElement) => element.muted)).toBe(true);
      await closePanel(page);

      await row(page, "Atlas – Kartenwerkzeug").locator(".project-details").click();
      await panel(page).getByRole("button", { name: "Medium 2 von 4: GIF" }).click();
      const gif = panel(page).locator(".pm-stage picture img");
      await expect.poll(() => gif.evaluate((image: HTMLImageElement) => decodeURIComponent(image.currentSrc).includes("<animate"))).toBe(true);
    });
  });

  test.describe("mit reduzierter Bewegung", () => {
    test.use({ reducedMotion: "reduce" });

    test("das GIF steht im Panel still auf seinem ersten Bild", async ({ page }) => {
      await openProjects(page);
      await row(page, "Atlas – Kartenwerkzeug").locator(".project-details").click();
      await panel(page).getByRole("button", { name: "Medium 2 von 4: GIF" }).click();
      const gif = panel(page).locator(".pm-stage picture img");
      await expect.poll(() => gif.evaluate((image: HTMLImageElement) => image.currentSrc.startsWith("data:image/svg+xml"))).toBe(true);
      expect(await gif.evaluate((image: HTMLImageElement) => decodeURIComponent(image.currentSrc).includes("<animate"))).toBe(false);
    });
  });

  test("Profil, Projektliste und Chat-Quellenkarte öffnen dieselbe Detailansicht des Projekts", async ({ page }) => {
    await openStartPage(page);
    await navigation(page).getByRole("button", { name: "Profil" }).click();
    const work = visibleView(page).locator(".work-open").filter({ hasText: "Atlas" });
    await work.click();
    await expect(panel(page).getByRole("heading", { level: 2 })).toHaveText("Atlas – Kartenwerkzeug");
    await closePanel(page);
    await expect(work).toBeFocused();

    await navigation(page).getByRole("button", { name: "Chat" }).click();
    await page.getByRole("textbox", { name: "Frage stellen" }).fill("Welche Projekte kann ich mir ansehen?");
    await page.getByRole("button", { name: "Frage senden" }).click();
    const cards = page.locator("article.a.answer .sc");
    await expect(cards.locator("b")).toHaveText(["Its me!", "Atlas – Kartenwerkzeug", "Notizfluss"]);
    // Only the project approved for the site with an image shows a title picture; "Its me!" stays a text source.
    await expect(cards.nth(0).locator(".sc-cover")).toHaveCount(0);
    await expect(cards.nth(1).locator(".sc-cover")).toBeVisible();
    await expect(cards.nth(2).locator(".sc-cover")).toHaveCount(0);
    await cards.nth(1).click();
    await expect(panel(page).getByRole("heading", { level: 2 })).toHaveText("Atlas – Kartenwerkzeug");
    await closePanel(page);
    await cards.nth(0).click();
    await expect(page.locator("aside.pn:not(.project-panel) h2")).toHaveText("Its me!");
    await expectNoHorizontalOverflow(page);
  });

  test("„Im Chat fragen“ im Panel legt eine editierbare Frage in das Eingabefeld und sendet nichts", async ({ page }) => {
    await openProjects(page);
    await row(page, "Notizfluss").locator(".project-details").click();
    await panel(page).getByRole("button", { name: "Im Chat fragen" }).click();
    await expect(panel(page)).toHaveCount(0);
    await expect(visibleView(page)).toHaveAttribute("data-view", "chat");
    const input = page.getByRole("textbox", { name: "Frage stellen" });
    await expect(input).toHaveValue("Wie wurde das Projekt „Notizfluss“ umgesetzt?");
    await expect(input).toBeFocused();
    await expect(page.locator(".u")).toHaveCount(0);
  });

  test("alles ist per Tastatur bedienbar: „Details“, Pfeiltasten, Vorschauleiste und Esc", async ({ page }) => {
    await openProjects(page);
    await tabTo(page, () => document.activeElement?.classList.contains("project-details") === true);
    await expect(row(page, "Atlas – Kartenwerkzeug").locator(".project-details")).toBeFocused();
    await page.keyboard.press("Enter");
    const aside = panel(page);
    await expect(aside.getByRole("button", { name: "Projektdetails schließen" })).toBeFocused();
    await tabTo(page, () => document.activeElement?.classList.contains("pm-thumb") === true);
    await expect(aside.getByRole("button", { name: "Medium 1 von 4: Bild" })).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(aside.locator(".pm-count")).toHaveText("2 / 4 · GIF");
    await expect(aside.getByRole("button", { name: "Medium 2 von 4: GIF" })).toBeFocused();
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await expect(aside.locator(".pm-count")).toHaveText("4 / 4 · Einbettung");
    await expect(aside.getByRole("button", { name: "Laden – Live-Demo von Atlas" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(aside).toHaveCount(0);
    await expect(row(page, "Atlas – Kartenwerkzeug").locator(".project-details")).toBeFocused();
  });

  test.describe("ohne JavaScript", () => {
    test.use({ javaScriptEnabled: false });

    test("bleiben Projekte mit Titelbild, Fähigkeiten, Links und Feldern lesbar; Filter und „Details“ entfallen", async ({ page }) => {
      await page.goto("/");
      const view = page.locator('.view[data-view="projekte"]');
      await expect(view.getByRole("heading", { level: 2, name: "Atlas – map tool" })).toBeVisible();
      await expect(view.locator(".project-cover img").first()).toBeVisible();
      await expect(view.locator(".project-facts").first()).toBeVisible();
      await expect(view.locator(".project-facts dt").first()).toHaveText("My role");
      for (const selector of [".project-filter", ".project-details", ".project-play"]) {
        for (const hidden of await view.locator(selector).all()) await expect(hidden).toBeHidden();
      }
      await expect(view.locator(".project-link").first()).toBeVisible();
    });
  });

  test.describe("mit eigener Datei ohne freigegebene Projekte", () => {
    test.use({ baseURL: buildCaseUrl("approved") });

    test("stehen Titel und ein neutraler Satz mit Weg zum Chat da, ohne Pille, Filter und Liste", async ({ page }) => {
      await openProjects(page);
      const view = visibleView(page);
      await expect(view.getByRole("heading", { level: 1 })).toHaveText("Woran ich gearbeitet habe");
      await expect(view.locator(".projects-lead")).toHaveText("Hier stehen noch keine freigegebenen Projekte. Frag im Chat nach meiner Arbeit.");
      await expect(view.locator(".pill, .project-filter, .project-list, .project")).toHaveCount(0);
      await expect(view).not.toContainText("Atlas");
      await expectNoHorizontalOverflow(page);
      await view.getByRole("button", { name: "Im Chat fragen" }).click();
      await expect(page.getByRole("textbox", { name: "Frage stellen" })).toHaveValue("Woran hast du gearbeitet?");
      await expect(page.locator(".u")).toHaveCount(0);
    });
  });
});
