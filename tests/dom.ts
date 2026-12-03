import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { act } from "react";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

/** URL of the local preview; the start page is the only page URL. */
export const START_URL = "http://127.0.0.1:4173/";

/** Provides a fresh Happy DOM document at the start page URL for a test. */
export function registerDom() {
  // Happy DOM does not load the stylesheet and script from index.html; treat them as loaded instead of logging errors.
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

/** The currently selected view; all others are hidden in the same document. */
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

/** Lets simulated reply delays elapse and applies the React updates. */
export async function wait(ms = 20) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

export async function typeInto(input: HTMLInputElement, value: string) {
  await act(async () => {
    // React only detects changes through the native setter, not through a direct assignment.
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

/** Makes the browser deny access to localStorage, as with blocked cookies; returns a function that undoes it. */
export function blockStorage(target: object): () => void {
  const own = Object.getOwnPropertyDescriptor(target, "localStorage");
  Object.defineProperty(target, "localStorage", {
    configurable: true,
    get: () => {
      throw new DOMException("Zugriff verweigert", "SecurityError");
    },
  });
  return () => {
    if (own === undefined) Reflect.deleteProperty(target, "localStorage");
    else Object.defineProperty(target, "localStorage", own);
  };
}
