import type { Locator, Page } from "@playwright/test";
import { buildCaseUrl, TIMELINE_STATIONS } from "./buildCases";
import { expect, expectNoHorizontalOverflow, openStartPage, test, visibleView } from "./fixtures";

// AI images of the journey on the built site and in the preview of the image tool. The images come from the real image
// tool with its local placeholder (e2e/serve-build-case.ts): approved for school and work, discarded for the
// apprenticeship and a draft for studies.

/** Skin colour of the placeholder figure in its first variant; below 60 % of the image height only the hands have it. */
const SKIN = [224, 172, 138] as const;
/** Page background `--background` behind a transparent image. */
const BACKGROUND = [14, 15, 19] as const;

async function openProfile(page: Page) {
  await openStartPage(page);
  await page.getByRole("navigation", { name: "Hauptnavigation" }).getByRole("button", { name: "Profil" }).click();
  await expect(visibleView(page)).toHaveAttribute("data-view", "profil");
}

/** Moves the journey to the next station with the arrow key on a dot, as a visitor would. */
async function nextStation(view: Locator, page: Page) {
  await view.locator(".station-dot[aria-current='step']").focus();
  await page.keyboard.press("ArrowRight");
}

function loaded(image: Locator) {
  return image.evaluate((element: HTMLImageElement) => (element.complete ? element.naturalWidth : 0));
}

test.describe("Bilder der Reise auf der Seite", () => {
  test.use({ baseURL: buildCaseUrl("timeline") });

  test("nur freigegebene Bilder erscheinen, jedes an seiner Station mit „KI-Bild“; ohne Bild bleibt die Station vollständig Text", async ({ page, baseURL }) => {
    const requested: string[] = [];
    page.on("request", (request) => {
      const path = new URL(request.url()).pathname;
      if (path.startsWith("/journey-")) requested.push(path);
    });
    const html = await (await page.request.get(`${baseURL}/`)).text();
    const addresses = [...new Set(html.match(/journey-[0-9a-f]{8}\.png/g) ?? [])];
    expect(addresses).toHaveLength(2);
    for (const station of TIMELINE_STATIONS) expect(html).not.toContain(station.id);

    await openProfile(page);
    const view = visibleView(page);
    const stations = view.locator(".station");
    await expect(stations).toHaveCount(4);
    // Every station shows its complete text, with and without an image.
    for (const [index, station] of TIMELINE_STATIONS.entries()) {
      const item = stations.nth(index);
      await expect(item.locator("h3")).toHaveText(station.title);
      await expect(item.locator(".station-text")).toHaveText(station.description);
      await expect(item.locator(".station-place")).toContainText(station.organization);
    }

    // School: the approved image with "KI-Bild" and the alternative text with the approved name, in 3:2.
    const image = view.locator(".journey-frame img.on");
    await expect(image).toHaveAttribute("alt", "Porträt von Anna Muster in der Station Abitur");
    await expect(view.locator(".journey-meta")).toHaveText("KI-BildSchule · Abschluss");
    await expect.poll(() => loaded(image)).toBe(1800);
    const box = await image.boundingBox();
    expect(Math.abs((box?.width ?? 0) / (box?.height ?? 1) - 1.5)).toBeLessThan(0.02);

    // Studies (only a draft) and the apprenticeship (discarded): no image, no label, no gap; year and kind remain.
    for (const [title, yearText, kind] of [
      ["B. Sc. Informatik", "2013", "Studium"],
      ["Ausbildung", "2018", "Ausbildung"],
    ]) {
      await nextStation(view, page);
      await expect(view.locator(".station.on h3")).toHaveText(title);
      await expect(view.locator(".journey-frame, .ai-tag")).toHaveCount(0);
      await expect(view.locator(".journey-year")).toHaveText(yearText);
      await expect(view.locator(".journey-meta")).toHaveText(kind);
    }

    // Work: the second approved image, at its own station.
    await nextStation(view, page);
    await expect(view.locator(".station.on h3")).toHaveText("Projektleitung");
    await expect(image).toHaveAttribute("alt", "Porträt von Anna Muster in der Station Projektleitung");
    await expect(view.locator(".journey-meta")).toHaveText("KI-BildBeruf · Heute");
    await expect.poll(() => loaded(image)).toBe(1800);
    expect(new Set(requested)).toEqual(new Set(addresses.map((address) => `/${address}`)));
    await expectNoHorizontalOverflow(page);
  });
});

test.describe("Vorschau des Bild-Werkzeugs", () => {
  test.use({ baseURL: buildCaseUrl("timeline-preview") });

  test("zeigt je Variante Kopf, Hände und Freistellung bei 390 und 1440 px mit den Styles der Zeitleiste", async ({ page }, testInfo) => {
    // The frames have fixed widths of 390 and 1440 px, independent of the window; one target size checks both.
    test.skip(testInfo.project.name !== "desktop", "Die Rahmen der Vorschau haben feste Breiten.");
    await page.goto("/");
    await expect(page.locator("section.station")).toHaveCount(4);
    await expect(page.locator('section.station[data-station="ausbildung-intern"]')).toContainText("Noch keine Variante");
    const variants = page.locator("article.variant");
    await expect(variants).toHaveCount(3);
    await expect(variants.locator("h3")).toHaveText([/freigegeben · Prüfung bestanden$/, /Entwurf · Prüfung bestanden$/, /freigegeben · Prüfung bestanden$/]);

    for (const article of await variants.all()) {
      for (const { width, size } of [
        { width: 390, size: [180, 120] },
        { width: 1440, size: [440, 293.3] },
      ]) {
        const frame = article.frameLocator(`iframe[data-width="${width}"]`);
        const image = frame.locator(".journey-frame img.on");
        await expect.poll(() => loaded(image)).toBe(1800);
        await expect(frame.locator(".ai-tag")).toHaveText("KI-Bild");
        const box = await image.evaluate((element) => {
          const rect = element.getBoundingClientRect();
          return { width: rect.width, height: rect.height, left: rect.left, right: rect.right, viewport: document.documentElement.clientWidth };
        });
        expect([Math.round(box.width * 10) / 10, Math.round(box.height * 10) / 10]).toEqual(size);
        expect(box.left).toBeGreaterThanOrEqual(0);
        expect(box.right).toBeLessThanOrEqual(box.viewport);

        const shot = await image.screenshot({ animations: "disabled" });
        const found = await page.evaluate(
          async ([data, skin, background]) => {
            const picture = new Image();
            picture.src = `data:image/png;base64,${data}`;
            await picture.decode();
            const context = new OffscreenCanvas(picture.width, picture.height).getContext("2d");
            if (context === null) throw new Error("Kein 2D-Kontext");
            context.drawImage(picture, 0, 0);
            const pixels = context.getImageData(0, 0, picture.width, picture.height).data;
            const near = (index: number, colour: readonly number[], tolerance: number) => [0, 1, 2].every((channel) => Math.abs(pixels[index + channel] - colour[channel]) <= tolerance);
            let [top, left, right, lowestHand] = [Infinity, Infinity, -Infinity, -Infinity];
            const hands = { left: false, right: false };
            for (let y = 0; y < picture.height; y += 1) {
              for (let x = 0; x < picture.width; x += 1) {
                const index = (y * picture.width + x) * 4;
                if (near(index, background, 6)) continue;
                top = Math.min(top, y);
                left = Math.min(left, x);
                right = Math.max(right, x);
                // Only the lower part of the image: the face has the same colour as the hands.
                if (y >= picture.height * 0.6 && near(index, skin, 28)) {
                  hands[x < picture.width / 2 ? "left" : "right"] = true;
                  lowestHand = Math.max(lowestHand, y);
                }
              }
            }
            const corner = (x: number, y: number) => near((y * picture.width + x) * 4, background, 6);
            return { width: picture.width, height: picture.height, top, left, right, lowestHand, hands, corners: corner(0, 0) && corner(picture.width - 1, 0) && corner(0, picture.height - 1) };
          },
          [shot.toString("base64"), [...SKIN], [...BACKGROUND]] as const,
        );
        // Head: room above it. Hands: both visible, above the soft fade at the bottom, nothing cut at the sides.
        // Cut-out: the corners show the page background through the transparent image.
        expect(found.top / found.height).toBeGreaterThanOrEqual(0.08);
        expect(found.left).toBeGreaterThan(0);
        expect(found.right).toBeLessThan(found.width - 1);
        expect(found.hands).toEqual({ left: true, right: true });
        expect(found.lowestHand / found.height).toBeLessThan(0.9);
        expect(found.corners).toBe(true);
      }
    }
  });
});
