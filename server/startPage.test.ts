import { describe, expect, test } from "bun:test";
import type { Cv, Profile } from "./cv";
import type { CvLoad, CvSource } from "./cvFile";
import { EXAMPLE_DISPLAY_NAME, startPageName } from "./startPage";

// Fiktiver Bestand. Werte mit „GEHEIM“ dürfen nie in der öffentlichen Angabe stehen.
const PROFILE: Profile = {
  id: "profil",
  name: "Kim Muster GEHEIM-NAME",
  displayName: "Kim Muster",
  publish: { displayName: true },
  title: "GEHEIM-TITEL",
  location: "GEHEIM-ORT",
  summary: "GEHEIM-TEXT",
};

function loaded(profile: Partial<Profile>, source: CvSource = { kind: "local" }): Extract<CvLoad, { ok: true }> {
  const cv: Cv = {
    profile: { ...PROFILE, ...profile },
    stations: [{ id: "s", title: "GEHEIM", organization: "GEHEIM", location: null, from: "2020-01", to: null, description: "GEHEIM" }],
    skills: [{ id: "k", name: "GEHEIM", category: null }],
    projects: [],
    faq: [{ id: "f", question: "GEHEIM", answer: "GEHEIM" }],
  };
  return { ok: true, cv, source };
}

describe("Name für den Titel der Startseite", () => {
  test("aus einer eigenen Datei nur den ausdrücklich freigegebenen Anzeigenamen", () => {
    const name = startPageName(loaded({}));
    expect(name).toEqual({ displayName: "Kim Muster", example: false });
    expect(JSON.stringify(name)).not.toContain("GEHEIM");
  });

  test("ein lokal geänderter, freigegebener Name erscheint geändert", () => {
    expect(startPageName(loaded({ displayName: "Robin Probe" }))).toEqual({ displayName: "Robin Probe", example: false });
  });

  test("ohne Freigabe oder ohne Anzeigenamen erscheint der Beispielname", () => {
    expect(startPageName(loaded({ publish: { displayName: false } }))).toEqual({ displayName: EXAMPLE_DISPLAY_NAME, example: true });
    expect(startPageName(loaded({ displayName: null }))).toEqual({ displayName: EXAMPLE_DISPLAY_NAME, example: true });
  });

  test("mit der Vorlage erscheint immer der Beispielname", () => {
    for (const reason of ["nicht-gesetzt", "datei-fehlt"] as const) {
      expect(startPageName(loaded({}, { kind: "template", reason }))).toEqual({ displayName: EXAMPLE_DISPLAY_NAME, example: true });
    }
    expect(EXAMPLE_DISPLAY_NAME).toBe("Alex Beispiel");
  });
});
