import { expect, expectNoHorizontalOverflow, openStartPage, tabTo, test, visibleView } from "./fixtures";

const EMAIL = "visitor@example.org";
const MESSAGE = "Fiktiver Text\nFictional message";

const LOCALES = [
  {
    locale: "de-DE", tab: "Kontakt", title: "Schreib mir", email: "E-Mail-Adresse", message: "Nachricht",
    emailError: "Bitte gib eine gültige E-Mail-Adresse ein.", messageError: "Bitte schreib eine Nachricht.",
    send: "Nachricht senden", sending: "Wird gesendet …", again: "Erneut senden", failed: "Nicht gesendet",
    transportError: "Dein Text bleibt erhalten.", limited: "Bitte versuch es in ein paar Minuten noch einmal.",
    sent: "Gesendet", replyTo: `Ich antworte dir an ${EMAIL}.`, another: "Weitere Nachricht schreiben", privacy: "Datenschutz",
  },
  {
    locale: "en-GB", tab: "Contact", title: "Write to me", email: "Email address", message: "Message",
    emailError: "Please enter a valid email address.", messageError: "Please write a message.",
    send: "Send message", sending: "Sending …", again: "Send again", failed: "Not sent",
    transportError: "Your text is still here.", limited: "Please try again in a few minutes.",
    sent: "Sent", replyTo: `I will reply to ${EMAIL}.`, another: "Write another message", privacy: "Privacy",
  },
] as const;

for (const texts of LOCALES) {
  test.describe(texts.locale, () => {
    test.use({ locale: texts.locale, allowedConsoleErrors: [/the server responded with a status of (503|429)/] });

    test("Kontaktformular mit Tastatur, Validierung, Versand und Wiederholung", async ({ page }) => {
      const requestBodies: unknown[] = [];
      const firstReply = Promise.withResolvers<void>();
      let nextStatus = 503;
      await page.route("**/api/contact", async (route) => {
        expect(route.request().method()).toBe("POST");
        requestBodies.push(route.request().postDataJSON());
        const status = nextStatus;
        if (requestBodies.length === 1) await firstReply.promise;
        await route.fulfill({ status });
      });

      await openStartPage(page);
      const tab = page.getByRole("navigation").getByRole("button", { name: texts.tab, exact: true });
      await tab.focus();
      await page.keyboard.press("Enter");
      const view = visibleView(page);
      await expect(view.getByRole("heading", { name: texts.title })).toBeVisible();
      await expect(view.locator(".cards, .ask, .pill")).toHaveCount(0);
      await expectNoHorizontalOverflow(page);
      const email = view.getByRole("textbox", { name: texts.email });
      const message = view.getByRole("textbox", { name: texts.message });
      const send = view.getByRole("button", { name: texts.send, exact: true });
      const alert = view.getByRole("alert");
      const narrow = (page.viewportSize()?.width ?? 0) < 560;
      await expect(email).toHaveCSS("height", "52px");
      await expect(message).toHaveCSS("height", "168px");
      await expect(email).toHaveCSS("font-size", "16px");
      await expect(send).toHaveCSS("height", "48px");
      if (narrow) {
        expect((await send.boundingBox())?.width).toBe((await email.boundingBox())?.width);
        await expect(send).toBeInViewport({ ratio: 1 });
      }

      await tabTo(page, () => document.activeElement?.id === "contact-email");
      await expect(email).toBeFocused();
      await email.fill("invalid");
      await email.press("Enter");
      await expect(message).toBeFocused();
      await expect(alert).toHaveCount(0);
      expect(requestBodies).toHaveLength(0);

      await send.click();
      await expect(email).toBeFocused();
      await expect(email).toHaveAttribute("aria-invalid", "true");
      await expect(alert).toHaveText(texts.emailError);
      await email.fill(EMAIL);
      await send.click();
      await expect(message).toBeFocused();
      await expect(message).toHaveAttribute("aria-invalid", "true");
      await expect(alert).toHaveText(texts.messageError);
      await expect(view.locator("#contact-count")).toHaveCount(0);
      await message.fill(MESSAGE);
      await expect(view.locator("#contact-count")).toHaveText(`${MESSAGE.length} / 2000`);

      try {
        await send.click();
        await expect(view.getByRole("button", { name: texts.sending })).toBeDisabled();
        await expect(email).toHaveAttribute("readonly", "");
        await expect(message).toHaveAttribute("readonly", "");
      } finally {
        firstReply.resolve();
      }
      await expect(alert).toContainText(texts.failed);
      await expect(alert).toContainText(texts.transportError);
      await expect(email).toHaveValue(EMAIL);
      await expect(message).toHaveValue(MESSAGE);
      const again = view.getByRole("button", { name: texts.again });
      if (narrow) {
        await expect(alert).toBeInViewport({ ratio: 1 });
        await expect(again).toBeInViewport({ ratio: 1 });
      }
      nextStatus = 429;
      await again.click();
      await expect(alert).toContainText(texts.limited);
      await expect(message).toHaveValue(MESSAGE);
      nextStatus = 202;
      await again.click();
      const confirmation = view.getByRole("heading", { name: texts.sent });
      await expect(confirmation).toBeFocused();
      await expect(view.getByText(texts.replyTo)).toBeVisible();
      expect(requestBodies).toEqual(Array(3).fill({ email: EMAIL, message: MESSAGE }));
      await view.getByRole("button", { name: texts.another }).click();
      await expect(email).toHaveValue("");
      await expect(message).toHaveValue("");
      const privacy = view.locator("summary");
      await expect(privacy).toHaveText(texts.privacy);
      await privacy.press("Enter");
      await expect(view.locator("details")).toHaveAttribute("open", "");
    });
  });
}

test("Entwurf bleibt beim Wechsel von Ansicht und Sprache erhalten und verschwindet beim Neuladen", async ({ page }) => {
  await openStartPage(page);
  const nav = page.getByRole("navigation");
  await nav.getByRole("button", { name: "Kontakt", exact: true }).click();
  const view = visibleView(page);
  await view.getByRole("textbox", { name: "E-Mail-Adresse" }).fill(EMAIL);
  await view.getByRole("textbox", { name: "Nachricht" }).fill(MESSAGE);
  await nav.getByRole("button", { name: "Profil", exact: true }).click();
  await page.getByRole("button", { name: "English", exact: true }).click();
  await nav.getByRole("button", { name: "Contact", exact: true }).click();
  await expect(view.getByRole("textbox", { name: "Email address" })).toHaveValue(EMAIL);
  await expect(view.getByRole("textbox", { name: "Message" })).toHaveValue(MESSAGE);

  const viewport = page.viewportSize();
  if (viewport !== null && viewport.width < 560) {
    // A reduced viewport models the space left above a software keyboard.
    await page.setViewportSize({ width: viewport.width, height: 480 });
    const message = view.getByRole("textbox", { name: "Message" });
    await message.focus();
    await expect(message).toBeInViewport({ ratio: 1 });
    const send = view.getByRole("button", { name: "Send message" });
    await send.scrollIntoViewIfNeeded();
    await expect(send).toBeInViewport({ ratio: 1 });
    expect((await send.boundingBox())?.y ?? Infinity).toBeLessThan((await page.locator(".dock").boundingBox())?.y ?? 0);
    await page.setViewportSize(viewport);
  }

  await page.reload();
  await nav.getByRole("button", { name: "Contact", exact: true }).click();
  await expect(view.getByRole("textbox", { name: "Email address" })).toHaveValue("");
  await expect(view.getByRole("textbox", { name: "Message" })).toHaveValue("");
});
