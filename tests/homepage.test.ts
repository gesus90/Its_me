import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { afterEach, beforeEach, expect, test } from "bun:test";
import { act } from "react";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

beforeEach(() => {
  GlobalRegistrator.register();
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
});

afterEach(async () => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = false;
  await GlobalRegistrator.unregister();
});

test("der Einstieg rendert die statische Testvorschau in das HTML-Dokument", async () => {
  const html = await Bun.file(new URL("../index.html", import.meta.url)).text();
  const page = new DOMParser().parseFromString(html, "text/html");
  document.body.innerHTML = page.body.innerHTML;

  const { mountHomePage } = await act(async () => import("../src/main"));

  const main = document.querySelector("#root > main");
  expect(main?.querySelector("h1")?.textContent).toBe("HomePage");
  expect(main?.querySelector("p")?.textContent).toContain("Statische Demo");

  document.querySelector("#root")?.remove();
  expect(mountHomePage).toThrow("Der Startpunkt der Testvorschau fehlt.");
});
