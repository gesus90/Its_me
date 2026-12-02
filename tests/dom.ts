import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { act } from "react";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

/** Stellt für einen Test ein frisches Happy-DOM-Dokument bereit. */
export function registerDom() {
  GlobalRegistrator.register();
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
