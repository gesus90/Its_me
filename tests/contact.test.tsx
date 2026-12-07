import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import { act } from "react";
import type { Root } from "react-dom/client";
import {
  CONTACT_PATH as SERVER_PATH,
  CONTACT_EMAIL_LIMIT as SERVER_EMAIL_LIMIT,
  CONTACT_MESSAGE_LIMIT as SERVER_MESSAGE_LIMIT,
  isContactEmail,
  isContactMessage,
} from "../server/contactFields";
import { ContactView } from "../src/components/ContactView";
import { CONTACT_EMAIL_LIMIT, CONTACT_MESSAGE_LIMIT, CONTACT_PATH, sendContact } from "../src/contact";
import { LanguageContext } from "../src/texts";
import { click, element, registerDom, typeInto, unregisterDom } from "./dom";

let root: Root;
let container: HTMLDivElement;

beforeEach(async () => {
  registerDom();
  const { createRoot } = await import("react-dom/client");
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  await unregisterDom();
});

async function render(ready = true) {
  await act(async () => root.render(<LanguageContext.Provider value="de"><ContactView ready={ready} visible /></LanguageContext.Provider>));
  return {
    form: element<HTMLFormElement>(container, "form"),
    email: element<HTMLInputElement>(container, "#contact-email"),
    message: element<HTMLTextAreaElement>(container, "#contact-message"),
    send: element<HTMLButtonElement>(container, "button[type='submit']"),
  };
}

async function typeMessage(field: HTMLTextAreaElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

function submit(form: HTMLFormElement) {
  form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
}

test("Kontaktfelder teilen die Begrenzung und erlauben Klartext mit Zeilenumbrüchen", () => {
  expect([CONTACT_PATH, CONTACT_EMAIL_LIMIT, CONTACT_MESSAGE_LIMIT]).toEqual([SERVER_PATH, SERVER_EMAIL_LIMIT, SERVER_MESSAGE_LIMIT]);
  expect(isContactEmail("test+portfolio@example.org")).toBe(true);
  for (const invalid of [null, `${"a".repeat(250)}@example.org`, "test@example.org\n", "test@example", "Name <test@example.org>"]) {
    expect(isContactEmail(invalid)).toBe(false);
  }
  expect(isContactMessage("Grüße\nHallo")).toBe(true);
  expect(isContactMessage("a".repeat(2000))).toBe(true);
  for (const invalid of [null, "a".repeat(2001), " \n ", "a\0b"]) expect(isContactMessage(invalid)).toBe(false);
});

test("das vorgerenderte Formular ist bis zur Hydrierung deaktiviert", async () => {
  const { form } = await render(false);
  expect(element<HTMLFieldSetElement>(form, "fieldset").disabled).toBe(true);
  await act(async () => submit(form));
  expect(form.querySelector("[role='alert']")).toBeNull();
});

test("Fehler erscheinen beim Absenden und Enter im E-Mail-Feld wechselt zur Nachricht", async () => {
  const { form, email, message, send } = await render();
  expect(form.querySelector("[role='alert']")).toBeNull();

  await click(send);
  expect(email.getAttribute("aria-invalid")).toBe("true");
  expect(email.getAttribute("aria-describedby")).toBe("contact-email-error");
  expect(document.activeElement).toBe(email);
  expect(element(form, "[role='alert']").textContent).toBe("Bitte gib eine gültige E-Mail-Adresse ein.");
  await typeInto(email, "bad-address");
  await typeInto(email, "visitor@example.org");
  expect(email.getAttribute("aria-invalid")).toBe("false");
  await act(async () => {
    email.dispatchEvent(new KeyboardEvent("keydown", { key: "a", bubbles: true }));
    email.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", isComposing: true, bubbles: true }));
  });
  expect(document.activeElement).toBe(email);
  await act(async () => {
    email.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
  });
  expect(document.activeElement).toBe(message);
  expect(form.querySelector("[role='alert']")).toBeNull();

  await click(send);
  expect(message.getAttribute("aria-invalid")).toBe("true");
  expect(message.getAttribute("aria-describedby")).toBe("contact-message-error");
  expect(document.activeElement).toBe(message);
  expect(element(form, "[role='alert']").textContent).toBe("Bitte schreib eine Nachricht.");
  expect(form.querySelector("#contact-count")).toBeNull();
  await typeMessage(message, "Salut");
  expect(message.getAttribute("aria-invalid")).toBe("false");
  expect(element(form, "#contact-count").textContent).toBe("5 / 2000");
});

test("Versand sperrt das Formular, Fehler behalten den Entwurf und Erfolg setzt ihn zurück", async () => {
  const { form, email, message, send } = await render();
  const first = Promise.withResolvers<Response>();
  const pendingRequest = Object.assign(() => first.promise, { preconnect: fetch.preconnect });
  const request = spyOn(globalThis, "fetch")
    .mockImplementationOnce(pendingRequest)
    .mockResolvedValueOnce(new Response(null, { status: 429 }))
    .mockResolvedValueOnce(new Response(null, { status: 202 }));
  try {
    await typeInto(email, "visitor@example.org");
    await typeMessage(message, "Fiktiver Entwurf");
    await act(async () => { submit(form); submit(form); });
    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0][0]).toBe("/api/contact");
    expect(JSON.parse(String(request.mock.calls[0][1]?.body))).toEqual({ email: "visitor@example.org", message: "Fiktiver Entwurf" });
    expect(email.readOnly).toBe(true);
    expect(message.readOnly).toBe(true);
    expect(send.disabled).toBe(true);
    expect(send.textContent).toBe("Wird gesendet …");

    await act(async () => first.resolve(new Response(null, { status: 503 })));
    expect(element(form, "[role='alert']").textContent).toContain("Dein Text bleibt erhalten.");
    expect(email.value).toBe("visitor@example.org");
    expect(message.value).toBe("Fiktiver Entwurf");
    expect(send.textContent).toBe("Erneut senden");

    await click(send);
    expect(element(form, "[role='alert']").textContent).toContain("Gerade kommen zu viele Nachrichten an.");
    expect(message.value).toBe("Fiktiver Entwurf");
    await click(send);
    expect(container.querySelector("form")).toBeNull();
    expect(element(container, "h2").textContent).toBe("Gesendet");
    expect(document.activeElement).toBe(element(container, "h2"));
    expect(container.textContent).toContain("Ich antworte dir an visitor@example.org.");
    await act(async () => root.render(<LanguageContext.Provider value="en"><ContactView ready visible /></LanguageContext.Provider>));
    expect(container.textContent).toContain("I will reply to visitor@example.org.");
    await click(element(container, ".contact-result button"));
    expect(element<HTMLInputElement>(container, "#contact-email").value).toBe("");
    expect(element<HTMLTextAreaElement>(container, "#contact-message").value).toBe("");
  } finally {
    request.mockRestore();
  }
});

test("der sichtbare Kontaktbereich passt sich beim Verkleinern der sichtbaren Fläche an", async () => {
  const viewport = Object.assign(new EventTarget(), { height: 480 });
  Object.defineProperty(window, "visualViewport", { configurable: true, value: viewport });
  const { email, message } = await render();
  const scrollEmail = spyOn(email, "scrollIntoView");
  const scrollMessage = spyOn(message, "scrollIntoView");
  email.focus();
  viewport.dispatchEvent(new Event("resize"));
  expect(scrollEmail).toHaveBeenLastCalledWith({ block: "nearest" });
  expect(scrollEmail).toHaveBeenCalledTimes(2);
  expect(scrollMessage).not.toHaveBeenCalled();
  message.focus();
  viewport.dispatchEvent(new Event("resize"));
  expect(scrollMessage).toHaveBeenCalledTimes(2);
  expect(document.documentElement.style.getPropertyValue("--contact-viewport-height")).toBe("480px");
  await act(async () => root.render(<LanguageContext.Provider value="de"><ContactView ready visible={false} /></LanguageContext.Provider>));
  expect(document.documentElement.style.getPropertyValue("--contact-viewport-height")).toBe("");
  viewport.dispatchEvent(new Event("resize"));
  expect(document.documentElement.style.getPropertyValue("--contact-viewport-height")).toBe("");
});

test("ein Netzfehler wird als Versandfehler angezeigt", async () => {
  const request = spyOn(globalThis, "fetch").mockRejectedValueOnce(new Error("network"));
  try {
    expect(await sendContact("visitor@example.org", "Fiktiver Text")).toBe("error");
  } finally {
    request.mockRestore();
  }
});
