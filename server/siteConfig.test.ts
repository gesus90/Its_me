import { describe, expect, test } from "bun:test";
import { join, resolve } from "node:path";
import { WORKING_TREE } from "./ragConfig";
import { defaultSiteDataDir, isInside, readSiteConfig, resolvePath } from "./siteConfig";
import { startingWith } from "./siteFixtures.test";

// Configuration of the release tool with fictional paths; nothing is created.
const HOME = "/srv/konto";

describe("Konfiguration des Release-Werkzeugs", () => {
  test("ohne Variablen gilt der Datenbestand unter ~/.local/share/its-me/site und kein Hosting-Verzeichnis", () => {
    expect(defaultSiteDataDir(HOME)).toBe(join(HOME, ".local", "share", "its-me", "site"));
    expect(readSiteConfig({}, WORKING_TREE, HOME)).toEqual({ ok: true, config: { dataDir: defaultSiteDataDir(HOME), siteDir: null } });
    expect(readSiteConfig({ SITE_DATA_DIR: " ", SITE_DIR: " " }, WORKING_TREE, HOME)).toEqual({ ok: true, config: { dataDir: defaultSiteDataDir(HOME), siteDir: null } });
    expect(readSiteConfig({ HOME })).toEqual({ ok: true, config: { dataDir: defaultSiteDataDir(HOME), siteDir: null } });
  });

  test("Pfade dürfen absolut, relativ oder mit ~/ angegeben werden", () => {
    expect(resolvePath("~", HOME)).toBe(HOME);
    expect(resolvePath("~/daten", HOME)).toBe(join(HOME, "daten"));
    expect(resolvePath("relativ", HOME)).toBe(resolve("relativ"));
    expect(readSiteConfig({ SITE_DATA_DIR: "~/bestand", SITE_DIR: "/srv/web" }, WORKING_TREE, HOME)).toEqual({ ok: true, config: { dataDir: join(HOME, "bestand"), siteDir: "/srv/web" } });
  });

  test("Datenbestand und Hosting-Verzeichnis im Git-Arbeitsbaum werden abgelehnt, ohne den Pfad zu nennen", () => {
    const data = readSiteConfig({ SITE_DATA_DIR: join(WORKING_TREE, "data", "site") }, WORKING_TREE, HOME);
    expect(data).toEqual({ ok: false, message: startingWith("SITE_DATA_DIR liegt im Git-Arbeitsbaum.") });
    const site = readSiteConfig({ SITE_DATA_DIR: "/srv/bestand", SITE_DIR: WORKING_TREE }, WORKING_TREE, HOME);
    expect(site).toEqual({ ok: false, message: startingWith("SITE_DIR liegt im Git-Arbeitsbaum.") });
    expect(JSON.stringify([data, site])).not.toContain(WORKING_TREE);
  });

  test("der Datenbestand liegt weder in Releases und Web-Root noch umgekehrt", () => {
    for (const [data, site] of [
      ["/srv/web/daten", "/srv/web"],
      ["/srv/bestand", "/srv/bestand/web"],
      ["/srv/gleich", "/srv/gleich"],
    ]) {
      expect(readSiteConfig({ SITE_DATA_DIR: data, SITE_DIR: site }, WORKING_TREE, HOME)).toEqual({ ok: false, message: startingWith("SITE_DATA_DIR und SITE_DIR dürfen nicht ineinander liegen.") });
    }
  });

  test("isInside erkennt den Ordner selbst und Unterordner, aber keine Geschwister mit gleichem Anfang", () => {
    expect(isInside("/srv/a", "/srv/a")).toBe(true);
    expect(isInside("/srv/a", "/srv/a/b")).toBe(true);
    expect(isInside("/srv/a", "/srv/ab")).toBe(false);
    expect(isInside("/srv/a", "/srv")).toBe(false);
  });
});
