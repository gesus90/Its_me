import type { Browser, Page, TestInfo } from "@playwright/test";
import { buildCaseUrl } from "./buildCases";
import { expect, openStartPage, test } from "./fixtures";
import { HAND_COLOR, HANDS } from "./portraitImage";

// The portrait between subtitle and input field, on the builds with the fictional placeholder portrait
// (e2e/buildCases.ts), with one Playwright project per target size. Without a portrait the start view stays as it was;
// e2e/nutzerwege.spec.ts checks that on the default build, here the build with the approved name and no portrait serves
// as the comparison.

interface Box {
  top: number;
  bottom: number;
  left: number;
  right: number;
  width: number;
  height: number;
}

/** Positions of everything around the portrait, the free height of its block and how the image is shown. */
function measure(page: Page) {
  return page.evaluate(() => {
    const box = (selector: string): Box | null => {
      const element = document.querySelector(selector);
      if (element === null) return null;
      const { top, bottom, left, right, width, height } = element.getBoundingClientRect();
      return { top, bottom, left, right, width, height };
    };
    const must = (selector: string): Box => {
      const found = box(selector);
      if (found === null) throw new Error(`${selector} fehlt.`);
      return found;
    };
    const block = document.querySelector<HTMLElement>(".portrait");
    const image = document.querySelector<HTMLImageElement>(".portrait img");
    const style = block === null ? null : getComputedStyle(block);
    return {
      pills: Array.from(document.querySelectorAll(".hero .pill"), (pill) => pill.getBoundingClientRect().toJSON() as Box),
      title: must(".hero h1"),
      lead: must(".hero .lead"),
      column: must(".scroll .col"),
      scroll: must(".scroll"),
      field: must(".cm"),
      dock: must(".dock"),
      image: box(".portrait img"),
      shown: image !== null && getComputedStyle(image).display !== "none",
      // The free height for the image: the content box of the block.
      free: block === null || style === null ? 0 : block.getBoundingClientRect().height - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom),
      gaps: style === null ? null : { above: parseFloat(style.paddingTop), below: parseFloat(style.paddingBottom) + parseFloat(getComputedStyle(document.querySelector(".dock") as Element).paddingTop) },
      scrollHeight: (document.querySelector(".scroll") as HTMLElement).scrollHeight,
    };
  });
}

/** Opens the start page with the image loaded and the fonts ready. */
async function openWithImage(page: Page, search = "") {
  await openStartPage(page, search);
  await page.evaluate(() => document.fonts.ready);
  await expect.poll(() => page.evaluate(() => document.querySelector<HTMLImageElement>(".portrait img")?.complete === true)).toBe(true);
}

/** The positions of title block and input field, which must not change because of the image. */
function frame(layout: Awaited<ReturnType<typeof measure>>) {
  return { pills: layout.pills, title: layout.title, lead: layout.lead, field: layout.field, dock: layout.dock };
}

/** Removes the image block, which turns the page into the page without a portrait. */
async function removePortrait(page: Page) {
  await page.evaluate(() => document.querySelector(".portrait")?.remove());
}

function isPhone(page: Page) {
  return (page.viewportSize()?.width ?? 0) < 560;
}

/** Bounding box of the hand pixels in a screenshot of the image, in CSS pixels relative to the viewport. */
async function handBox(page: Page, image: Box) {
  const shot = await page.screenshot({ clip: { x: image.left, y: image.top, width: image.width, height: image.height }, animations: "disabled", caret: "hide" });
  const found = await page.evaluate(
    async ([data, color, from]) => {
      const picture = new Image();
      picture.src = `data:image/png;base64,${data}`;
      await picture.decode();
      const context = new OffscreenCanvas(picture.width, picture.height).getContext("2d");
      if (context === null) throw new Error("Kein 2D-Kontext");
      context.drawImage(picture, 0, 0);
      const pixels = context.getImageData(0, 0, picture.width, picture.height).data;
      let [top, bottom, left, right] = [Infinity, -Infinity, Infinity, -Infinity];
      // Only the lower part of the image: the face has the same colour as the hands.
      for (let y = Math.floor(picture.height * from); y < picture.height; y += 1) {
        for (let x = 0; x < picture.width; x += 1) {
          const index = (y * picture.width + x) * 4;
          if (Math.max(...[0, 1, 2].map((channel) => Math.abs(pixels[index + channel] - color[channel]))) > 28) continue;
          top = Math.min(top, y);
          bottom = Math.max(bottom, y + 1);
          left = Math.min(left, x);
          right = Math.max(right, x + 1);
        }
      }
      return { top, bottom, left, right, width: picture.width };
    },
    [shot.toString("base64"), [...HAND_COLOR], 0.6] as const,
  );
  // Screenshots have device pixels: twice as many as CSS pixels on smartphone and tablets.
  const scale = found.width / image.width;
  return { top: image.top + found.top / scale, bottom: image.top + found.bottom / scale, left: image.left + found.left / scale, right: image.left + found.right / scale };
}

/** Elements that Tab reaches from the top of a freshly loaded page up to the input field, as tag and text. */
async function tabStops(page: Page) {
  const stops: string[] = [];
  for (let step = 0; step < 40; step += 1) {
    await page.keyboard.press("Tab");
    const stop = await page.evaluate(() => {
      const active = document.activeElement;
      return { label: active?.closest(".portrait") ? "BILD" : `${active?.tagName}:${active?.getAttribute("aria-label") ?? active?.textContent ?? ""}`, field: active?.matches(".cm input") ?? false };
    });
    stops.push(stop.label);
    if (stop.field) return stops;
  }
  throw new Error("Das Eingabefeld ist nach 40 Tab-Schritten nicht erreicht.");
}

/** A second page of a build without isolation by the fixture, with the same target size and preferences as the project. */
async function pageOf(browser: Browser, testInfo: TestInfo, url: string, viewport = testInfo.project.use.viewport) {
  const { isMobile, hasTouch, deviceScaleFactor } = testInfo.project.use;
  const context = await browser.newContext({ viewport, isMobile, hasTouch, deviceScaleFactor, locale: "de-DE", colorScheme: "dark", reducedMotion: "reduce" });
  const other = await context.newPage();
  const foreign: string[] = [];
  await other.route("**/*", (route) => {
    if (route.request().url().startsWith(`${url}/`)) return route.continue();
    foreign.push(route.request().url());
    return route.abort();
  });
  await other.goto(`${url}/`);
  await expect(other.getByRole("textbox", { name: "Frage stellen" })).toBeEnabled();
  await other.evaluate(() => document.fonts.ready);
  return { page: other, foreign, close: () => context.close() };
}

test.describe("Bild zwischen Untertitel und Eingabefeld", () => {
  test.use({ baseURL: buildCaseUrl("portrait") });

  test("steht zentriert im Format 3:2 zwischen Untertitel und Eingabefeld, höchstens 380 px hoch, ohne Rahmen und Filter", async ({ page }) => {
    await openWithImage(page);
    const layout = await measure(page);
    const image = layout.image;
    if (image === null || layout.gaps === null) throw new Error("Das Bild fehlt.");
    const phone = isPhone(page);

    // 24px (smartphone 20px) below the subtitle at least, 12px (smartphone 8px) above the input field.
    expect(layout.gaps).toEqual(phone ? { above: 20, below: 8 } : { above: 24, below: 12 });
    expect(image.top - layout.lead.bottom).toBeGreaterThanOrEqual(layout.gaps.above - 0.5);
    expect(layout.field.top - image.bottom).toBeCloseTo(layout.gaps.below, 0);
    // Centred in the column, 3:2, at most 380px high and at most as wide as the column; it fills the free height up to that.
    expect(Math.abs((image.left + image.right) / 2 - (layout.column.left + layout.column.right) / 2)).toBeLessThanOrEqual(0.5);
    expect(image.width / image.height).toBeCloseTo(1.5, 2);
    expect(image.height).toBeLessThanOrEqual(380.5);
    expect(image.height).toBeCloseTo(Math.min(380, layout.free, layout.column.width / 1.5), 1);
    if (phone) {
      expect(image.width).toBeCloseTo(358, 0);
      expect(image.height).toBeCloseTo(238.67, 0);
    }
    // The whole image lies in the visible scroll area, and the page does not scroll because of it.
    expect(image.top).toBeGreaterThanOrEqual(layout.scroll.top);
    expect(image.bottom).toBeLessThanOrEqual(layout.scroll.bottom);
    expect(layout.scrollHeight).toBeLessThanOrEqual(layout.scroll.height + 1);

    // A block without frame or card; the image in colour without a filter, unchanged in its proportions.
    const looks = await page.evaluate(() => {
      const block = getComputedStyle(document.querySelector(".portrait") as Element);
      const image = document.querySelector(".portrait img") as HTMLImageElement;
      const style = getComputedStyle(image);
      return {
        block: [block.borderTopWidth, block.backgroundColor, block.boxShadow, block.borderTopLeftRadius],
        image: [style.borderTopWidth, style.backgroundColor, style.boxShadow, style.filter, style.objectFit],
        mask: style.maskImage,
        natural: [image.naturalWidth, image.naturalHeight],
      };
    });
    expect(looks.block).toEqual(["0px", "rgba(0, 0, 0, 0)", "none", "0px"]);
    expect(looks.image).toEqual(["0px", "rgba(0, 0, 0, 0)", "none", "none", "contain"]);
    expect(looks.mask).toBe("linear-gradient(rgb(0, 0, 0) 92%, rgba(0, 0, 0, 0))");
    expect(looks.natural).toEqual([1800, 1200]);
  });

  test("die Hände zeigen auf das Eingabefeld, liegen innerhalb des Bildes und werden nicht beschnitten", async ({ page }) => {
    await openWithImage(page);
    const layout = await measure(page);
    if (layout.image === null) throw new Error("Das Bild fehlt.");
    const hands = await handBox(page, layout.image);
    const { image, field } = layout;

    // The hands end about 45px (smartphone 30px) above the input field: 9 % of the image height plus the gap.
    const above = field.top - hands.bottom;
    expect(above).toBeCloseTo((1 - HANDS.bottom) * image.height + (isPhone(page) ? 8 : 12), -0.5);
    if (isPhone(page)) expect(above).toBeCloseTo(30, -1);
    if (page.viewportSize()?.width === 1440) expect(above).toBeCloseTo(45, -1);
    expect(hands.top - image.top).toBeCloseTo(HANDS.top * image.height, -0.5);
    // The span is at most 80 % of the image width (smartphone at most 286px), with at least 10 % margin on both sides.
    const span = hands.right - hands.left;
    expect(span).toBeLessThanOrEqual(0.8 * image.width);
    if (isPhone(page)) expect(span).toBeLessThanOrEqual(286);
    expect(hands.left - image.left).toBeGreaterThanOrEqual(0.1 * image.width - 1);
    expect(image.right - hands.right).toBeGreaterThanOrEqual(0.1 * image.width - 1);
  });

  test("der Titelblock springt beim Laden des Bildes nicht, Pillen, Titel und Eingabefeld stehen wie ohne Bild", async ({ page }) => {
    // The image is held back until the page has been taken over by React and the fonts are ready.
    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("**/portrait-*.png", async (route) => {
      await held;
      await route.continue();
    });
    // The load event waits for the image, so only the document itself is awaited here.
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("textbox", { name: "Frage stellen" })).toBeEnabled();
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.querySelector<HTMLImageElement>(".portrait img")?.naturalWidth)).toBe(0);
    const before = await measure(page);
    release();
    await expect.poll(() => page.evaluate(() => document.querySelector<HTMLImageElement>(".portrait img")?.naturalWidth)).toBe(1800);
    const after = await measure(page);
    // The space is reserved before the file arrives: neither the image box nor anything around it moves.
    expect(after.image).toEqual(before.image);
    expect(frame(after)).toEqual(frame(before));

    // Without the image block the page is the page without a portrait: pills, title, subtitle and input field stay put.
    await removePortrait(page);
    expect(frame(await measure(page))).toEqual(frame(after));
  });

  test("das Bild nimmt keine Klicks an, überdeckt das Eingabefeld nicht und lässt Tastaturfokus und Eingabe unberührt", async ({ page }) => {
    await openWithImage(page);
    const layout = await measure(page);
    if (layout.image === null) throw new Error("Das Bild fehlt.");
    const middle = { x: (layout.image.left + layout.image.right) / 2, y: (layout.image.top + layout.image.bottom) / 2 };
    await expect(page.locator(".portrait")).toHaveCSS("pointer-events", "none");
    await expect(page.locator(".portrait img")).toHaveCSS("pointer-events", "none");
    // A click or tap on the image reaches the title block behind it; nothing gets focus, nothing changes.
    expect(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest(".portrait") ?? null, middle)).toBeNull();
    const url = page.url();
    await page.mouse.click(middle.x, middle.y);
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
    expect(page.url()).toBe(url);
    // The image ends above the input field, which stays on top of the background and the image.
    expect(layout.image.bottom).toBeLessThan(layout.field.top);
    const field = { x: (layout.field.left + layout.field.right) / 2, y: (layout.field.top + layout.field.bottom) / 2 };
    expect(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest(".cm") !== null, field)).toBe(true);

    // The image is no tab stop: Tab leads from the navigation to the input field as without an image.
    await openWithImage(page);
    const withImage = await tabStops(page);
    expect(withImage).not.toContain("BILD");
    await openWithImage(page);
    await removePortrait(page);
    expect(await tabStops(page)).toEqual(withImage);

    // Typing works as usual in the focused input field.
    await page.keyboard.type("Woran arbeitest du gerade?");
    await expect(page.getByRole("textbox", { name: "Frage stellen" })).toHaveValue("Woran arbeitest du gerade?");
  });

  test("nach der ersten Frage verschwindet das Bild mit dem Titelblock, die Chat-Ansicht bleibt unverändert", async ({ page }) => {
    await openWithImage(page);
    await page.getByRole("textbox", { name: "Frage stellen" }).fill("Woran arbeitest du gerade?");
    await page.getByRole("button", { name: "Frage senden" }).click();
    await expect(page.locator("article.a").last()).toContainText("Demo-Antwort");
    await expect(page.locator(".hero, .portrait, .portrait img")).toHaveCount(0);
    // Without the image the scroll area is a normal block again, as in the chat without a portrait.
    await expect(page.locator(".scroll")).toHaveCSS("display", "block");
    await expect(page.locator(".view:not(.off)")).toHaveCSS("display", "block");
  });

  test("der Alternativtext nennt den freigegebenen Namen auf Deutsch und auf Englisch", async ({ page }) => {
    await openWithImage(page);
    await expect(page.getByRole("img", { name: "Porträt von Anna Muster mit offenen Händen" })).toBeVisible();
    await page.getByRole("button", { name: "English", exact: true }).click();
    await expect(page.getByRole("img", { name: "Portrait of Anna Muster with open hands" })).toBeVisible();
    await expect(page.locator(".portrait img")).toHaveAttribute("alt", "Portrait of Anna Muster with open hands");
  });

  test.describe("bei reduzierter Bewegung", () => {
    test.use({ reducedMotion: "reduce" });

    test("erscheint das Bild ohne Einblendung", async ({ page }) => {
      await openWithImage(page);
      await expect(page.locator(".portrait img")).toHaveCSS("animation-name", "none");
      await expect(page.locator(".portrait img")).toHaveCSS("opacity", "1");
    });
  });

  test.describe("ohne Einschränkung", () => {
    test.use({ reducedMotion: "no-preference" });

    test("blendet das Bild in 200 ms über die Deckkraft ein, ohne es zu bewegen", async ({ page }) => {
      await openWithImage(page);
      const image = page.locator(".portrait img");
      await expect(image).toHaveCSS("animation-name", "portrait-in");
      await expect(image).toHaveCSS("animation-duration", "0.2s");
      await expect(image).toHaveCSS("transform", "none");
    });
  });

  test.describe("bei wenig Höhe", () => {
    test.use({ reducedMotion: "reduce" });

    test("entfällt das Bild unter 160 px freier Höhe, ohne dass Titelblock oder Eingabefeld verrutschen", async ({ page }) => {
      const viewport = page.viewportSize();
      if (viewport === null) throw new Error("Die Ansichtsgröße fehlt.");
      await openWithImage(page);
      // From the full height down to half of it: shown with the size from the free height, hidden below 160px.
      let hidden = false;
      for (let height = viewport.height; height >= viewport.height / 2; height -= 10) {
        await page.setViewportSize({ width: viewport.width, height });
        const layout = await measure(page);
        const label = `${viewport.width} × ${height}: ${layout.free.toFixed(1)} px frei`;
        expect(layout.shown, label).toBe(layout.free >= 160);
        if (layout.shown && layout.image !== null) expect(layout.image.height, label).toBeCloseTo(Math.min(380, layout.free, layout.column.width / 1.5), 1);
        hidden ||= !layout.shown;
      }
      expect(hidden).toBe(true);
    });

    test("bei 200 % Zoom und auf dem Handy quer bleibt die Seite pixelgleich zur Seite ohne Bild", async ({ page, browser }, testInfo) => {
      const viewport = page.viewportSize();
      if (viewport === null) throw new Error("Die Ansichtsgröße fehlt.");
      // 200 % zoom halves the CSS viewport; the smartphone is also checked in landscape.
      const sizes = [{ width: Math.round(viewport.width / 2), height: Math.round(viewport.height / 2) }];
      if (isPhone(page)) sizes.push({ width: viewport.height, height: viewport.width });
      for (const size of sizes) {
        await page.setViewportSize(size);
        await openWithImage(page);
        const layout = await measure(page);
        expect(layout.shown).toBe(false);
        expect(layout.free).toBeLessThan(160);
        const withImage = await page.screenshot({ animations: "disabled", caret: "hide" });
        const positions = frame(layout);

        // The same page without the image block, and the build without a portrait, look exactly the same.
        await removePortrait(page);
        expect(frame(await measure(page))).toEqual(positions);
        expect(await page.screenshot({ animations: "disabled", caret: "hide" })).toEqual(withImage);
        const plain = await pageOf(browser, testInfo, buildCaseUrl("approved"), size);
        expect(await plain.page.screenshot({ animations: "disabled", caret: "hide" })).toEqual(withImage);
        expect(plain.foreign).toEqual([]);
        await plain.close();
      }
    });
  });

  test.describe("ohne JavaScript", () => {
    test.use({ javaScriptEnabled: false });

    test("entfällt das Bild mit dem Eingabefeld, das es präsentiert", async ({ page }) => {
      await page.goto("/");
      await expect(page.locator(".portrait")).toHaveCount(1);
      await expect(page.locator(".portrait img")).toBeHidden();
      await expect(page.getByText("The chat needs JavaScript.")).toBeVisible();
    });
  });
});

test.describe("Bild mit dem Beispielnamen", () => {
  test.use({ baseURL: buildCaseUrl("portrait-example") });

  test("bleibt ohne freigegebenen Namen dekorativ und hat dieselben Maße", async ({ page }) => {
    await openWithImage(page);
    const image = page.locator(".portrait img");
    await expect(image).toHaveAttribute("alt", "");
    await expect(page.getByRole("img")).toHaveCount(0);
    const layout = await measure(page);
    if (layout.image === null) throw new Error("Das Bild fehlt.");
    expect(layout.image.height).toBeCloseTo(Math.min(380, layout.free, layout.column.width / 1.5), 1);
    if (isPhone(page)) expect([layout.image.width, layout.image.height].map(Math.round)).toEqual([358, 239]);
  });
});

test.describe("ohne Bild", () => {
  test.use({ baseURL: buildCaseUrl("approved") });

  test("gibt es keinen Block, keinen Platzhalter und keinen zusätzlichen Abstand", async ({ page, request }) => {
    const html = await (await request.get("/")).text();
    for (const trace of ["data-portrait", 'class="portrait"', "<img"]) expect(html).not.toContain(trace);
    const requests: string[] = [];
    page.on("request", (sent) => requests.push(sent.url()));
    await openStartPage(page);
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator(".portrait, img")).toHaveCount(0);
    expect(requests.filter((url) => url.includes("portrait"))).toEqual([]);
    // The title block keeps its 32px bottom padding and stays a normal block, as before there was a portrait.
    const layout = await page.evaluate(() => {
      const hero = document.querySelector(".hero") as HTMLElement;
      const lead = (document.querySelector(".hero .lead") as HTMLElement).getBoundingClientRect();
      return {
        display: [".scroll", ".scroll .col", ".view:not(.off)", ".hero"].map((selector) => getComputedStyle(document.querySelector(selector) as Element).display),
        padding: getComputedStyle(hero).paddingBottom,
        below: hero.getBoundingClientRect().bottom - lead.bottom,
      };
    });
    expect(layout.display).toEqual(["block", "block", "block", "block"]);
    expect(layout.padding).toBe("32px");
    expect(layout.below).toBeCloseTo(32, 1);
  });
});
