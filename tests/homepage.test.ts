import { afterEach, beforeEach, expect, test } from "bun:test";
import { act } from "react";
import { registerDom, unregisterDom } from "./dom";

beforeEach(() => registerDom());
afterEach(() => unregisterDom());

test("der Einstieg rendert die Chat-Startseite in das HTML-Dokument", async () => {
  const html = await Bun.file(new URL("../index.html", import.meta.url)).text();
  const page = new DOMParser().parseFromString(html, "text/html");
  document.body.innerHTML = page.body.innerHTML;

  const { mountHomePage } = await act(async () => import("../src/main"));

  const app = document.querySelector("#root > .app");
  expect(app?.querySelector("nav")?.getAttribute("aria-label")).toBe("Hauptnavigation");
  expect(app?.querySelector("h1")?.textContent).toContain("was du wissen möchtest");

  document.querySelector("#root")?.remove();
  expect(mountHomePage).toThrow("Der Startpunkt der Startseite fehlt.");
});

test("das HTML-Dokument ist deutsch, nicht indexierbar und lädt nichts von fremden Servern", async () => {
  const html = await Bun.file(new URL("../index.html", import.meta.url)).text();

  expect(html).toContain('<html lang="de">');
  expect(html).toContain('<meta name="robots" content="noindex, nofollow">');
  expect(html).toContain('<meta name="color-scheme" content="dark">');
  expect(html).not.toMatch(/https?:\/\//);
});
