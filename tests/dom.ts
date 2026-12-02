import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { act } from "react";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

/** Adresse der lokalen Vorschau; die Startseite ist die einzige Seiten-URL. */
export const START_URL = "http://127.0.0.1:4173/";

/** Stellt für einen Test ein frisches Happy-DOM-Dokument unter der Adresse der Startseite bereit. */
export function registerDom() {
  // Stylesheet und Skript aus index.html lädt Happy DOM nicht; das gilt als geladen statt als Fehler in der Ausgabe.
  GlobalRegistrator.register({ url: START_URL, settings: { handleDisabledFileLoadingAsSuccess: true } });
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
}

export async function unregisterDom() {
  globalThis.IS_REACT_ACT_ENVIRONMENT = false;
  await GlobalRegistrator.unregister();
}

export function element<T extends Element = HTMLElement>(scope: ParentNode, selector: string): T {
  const found = scope.querySelector<T>(selector);
  if (found === null) throw new Error(`Element nicht gefunden: ${selector}`);
  return found;
}

/** Die aktuell gewählte Ansicht; alle übrigen stehen ausgeblendet im selben Dokument. */
export function visibleView(scope: ParentNode): HTMLElement {
  const views = Array.from(scope.querySelectorAll<HTMLElement>(".view")).filter((view) => !view.classList.contains("off"));
  if (views.length !== 1) throw new Error(`Erwartet genau eine sichtbare Ansicht, gefunden: ${views.length}`);
  return views[0];
}

export function buttonByText(scope: ParentNode, text: string): HTMLButtonElement {
  const found = Array.from(scope.querySelectorAll("button")).find((button) => button.textContent?.trim() === text);
  if (found === undefined) throw new Error(`Schaltfläche nicht gefunden: ${text}`);
  return found;
}

export async function click(target: HTMLElement) {
  await act(async () => target.click());
}

/** Lässt simulierte Antwortzeiten verstreichen und wendet die React-Updates an. */
export async function wait(ms = 20) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

export async function typeInto(input: HTMLInputElement, value: string) {
  await act(async () => {
    // React erkennt Änderungen nur über den nativen Setter, nicht über eine direkte Zuweisung.
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
