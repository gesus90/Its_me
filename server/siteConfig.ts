import { isAbsolute, join, relative, resolve } from "node:path";
import type { Environment } from "./config";
import { homeOf, WORKING_TREE } from "./ragConfig";

/**
 * Configuration of the release tool (`bun server/site.ts`). The production data store with the approved content and the
 * private originals, and the hosting directory with the releases, come only from the server configuration. Both lie
 * outside the Git working tree, and neither lies inside the other, so that a release or the web root can never contain
 * the data store and the data store never contains a release.
 */
export interface SiteConfig {
  /** Production data store from `SITE_DATA_DIR`. */
  dataDir: string;
  /** Hosting directory from `SITE_DIR` with `releases/` and the link `current`, or `null` if it is not set. */
  siteDir: string | null;
}

export type SiteConfigResult = { ok: true; config: SiteConfig } | { ok: false; message: string };

/** Default data store if `SITE_DATA_DIR` is not set, next to the folders of the RAG import and the image tool. */
export function defaultSiteDataDir(home: string): string {
  return join(home, ".local", "share", "its-me", "site");
}

/** A path from the configuration: absolute, relative to the working directory or starting with `~/`. */
export function resolvePath(raw: string, home: string): string {
  return resolve(raw === "~" || raw.startsWith("~/") ? join(home, raw.slice(1)) : raw);
}

/** Whether `child` is `parent` itself or lies below it. */
export function isInside(parent: string, child: string): boolean {
  const inside = relative(parent, child);
  return inside === "" || (!inside.startsWith("..") && !isAbsolute(inside));
}

/**
 * Reads `SITE_DATA_DIR` (default `~/.local/share/its-me/site`) and `SITE_DIR`. Messages name the variable and the
 * rule, never the path, so that the output does not spell out the account or the machine.
 */
export function readSiteConfig(env: Environment, workingTree: string = WORKING_TREE, home: string = homeOf(env)): SiteConfigResult {
  const rawData = env.SITE_DATA_DIR?.trim() ?? "";
  const dataDir = rawData === "" ? defaultSiteDataDir(home) : resolvePath(rawData, home);
  if (isInside(workingTree, dataDir)) {
    return { ok: false, message: "SITE_DATA_DIR liegt im Git-Arbeitsbaum. Der Datenbestand gehört an einen Ort außerhalb jedes Repositorys, zum Beispiel ~/.local/share/its-me/site." };
  }
  const rawSite = env.SITE_DIR?.trim() ?? "";
  if (rawSite === "") return { ok: true, config: { dataDir, siteDir: null } };
  const siteDir = resolvePath(rawSite, home);
  if (isInside(workingTree, siteDir)) return { ok: false, message: "SITE_DIR liegt im Git-Arbeitsbaum. Releases und Web-Root gehören an einen Ort außerhalb des Repositorys." };
  if (isInside(siteDir, dataDir) || isInside(dataDir, siteDir)) {
    return { ok: false, message: "SITE_DATA_DIR und SITE_DIR dürfen nicht ineinander liegen. Der Datenbestand bleibt außerhalb von Releases und Web-Root." };
  }
  return { ok: true, config: { dataDir, siteDir } };
}
