import { describe, expect, test } from "bun:test";
import {
  findDemoAnswer,
  readDemoMode,
  remainingSuggestions,
  resolveReply,
  splitCitations,
  type AssistantMessage,
  type ChatMessage,
} from "../src/chat";
import { DEMO_ANSWERS, NAV_ITEMS, SECTIONS } from "../src/demoData";
import { SKILLS, STATIONS, WORK_SAMPLES, WORK_STATUS_LABELS, blocksForSkill, skillLabel } from "../src/experience";

function pendingReply(question: string, attempt = 1): AssistantMessage {
  return { id: "antwort-1", role: "assistant", question, status: "loading", attempt, answer: null };
}

describe("Demo-Zustand aus der URL", () => {
  test("erkennt die prüfbaren Zustände", () => {
    expect(readDemoMode("?zustand=laden")).toBe("laden");
    expect(readDemoMode("?zustand=keine-quelle")).toBe("keine-quelle");
    expect(readDemoMode("?zustand=fehler")).toBe("fehler");
  });

  test("fällt bei fehlendem oder unbekanntem Wert auf den Normalzustand zurück", () => {
    expect(readDemoMode("")).toBe("normal");
    expect(readDemoMode("?zustand=unbekannt")).toBe("normal");
    expect(readDemoMode("?anderes=fehler")).toBe("normal");
  });
});

describe("Demo-Antworten", () => {
  test("finden Antworten über den Fragetext und über Stichwörter", () => {
    expect(findDemoAnswer("  Wie kann ich Kontakt aufnehmen?  ")?.id).toBe("kontakt");
    expect(findDemoAnswer("Hast du ein Portfolio?")?.id).toBe("projekte");
    expect(findDemoAnswer("Was machst du aktuell?")?.id).toBe("aktuell");
    expect(findDemoAnswer("Wie wird das Wetter morgen?")).toBeNull();
  });

  test("schließen Anfragen je nach Demo-Zustand ab", () => {
    expect(resolveReply(pendingReply("Wer steckt hinter dieser Seite?"), "normal")).toMatchObject({ status: "answer", answer: { id: "profil" } });
    expect(resolveReply(pendingReply("Wie wird das Wetter?"), "normal")).toMatchObject({ status: "no-source", answer: null });
    expect(resolveReply(pendingReply("Wer steckt hinter dieser Seite?"), "keine-quelle")).toMatchObject({ status: "no-source", answer: null });
    expect(resolveReply(pendingReply("Wer steckt hinter dieser Seite?"), "fehler")).toMatchObject({ status: "error", answer: null });
    expect(resolveReply(pendingReply("Wer steckt hinter dieser Seite?", 2), "fehler")).toMatchObject({ status: "answer" });
  });

  test("zerlegen Absätze in Text und Zitatpositionen", () => {
    expect(splitCitations("Erst [1] dann [2] [3].")).toEqual([
      { kind: "text", text: "Erst " },
      { kind: "cite", index: 0 },
      { kind: "text", text: " dann " },
      { kind: "cite", index: 1 },
      { kind: "text", text: " " },
      { kind: "cite", index: 2 },
      { kind: "text", text: "." },
    ]);
  });

  test("schlagen nur noch nicht beantwortete Fragen vor", () => {
    const answered: ChatMessage[] = [
      { id: "frage-1", role: "user", text: "Projekte?" },
      { ...pendingReply("Projekte?"), status: "answer", answer: DEMO_ANSWERS[1] },
      { ...pendingReply("Wetter?"), id: "antwort-2", status: "no-source" },
    ];
    expect(remainingSuggestions(answered).map((answer) => answer.id)).toEqual(["profil", "kontakt", "aktuell"]);
  });
});

describe("Beispieldaten", () => {
  test("jedes Zitat verweist auf eine vorhandene Quelle und jede Quelle wird zitiert", () => {
    for (const answer of DEMO_ANSWERS) {
      expect(answer.sources.length).toBeGreaterThan(0);
      expect(answer.sources.length).toBeLessThanOrEqual(3);
      const cited = new Set(answer.paragraphs.flatMap((paragraph) => splitCitations(paragraph).flatMap((part) => (part.kind === "cite" ? [part.index] : []))));
      expect([...cited].sort()).toEqual(answer.sources.map((_, index) => index));
      expect(findDemoAnswer(answer.question)?.id).toBe(answer.id);
    }
  });

  test("die Navigation nennt Chat, Profil, Projekte, Erfahrungen und Kontakt; jeder Bereich fragt eine vorhandene Demo-Frage", () => {
    expect(NAV_ITEMS.map((item) => item.label)).toEqual(["Chat", "Profil", "Projekte", "Erfahrungen", "Kontakt"]);
    for (const section of Object.values(SECTIONS)) {
      expect(DEMO_ANSWERS.some((answer) => answer.question === section.question)).toBe(true);
    }
  });

  test("verweisen nicht auf eine eigene Kontaktseite, weil Kontakt ein Bereich derselben Seite ist", () => {
    expect(JSON.stringify({ DEMO_ANSWERS, SECTIONS })).not.toMatch(/eigene(n)? (Kontakt)?[Ss]eite/);
  });

  test("enthalten keine Planungsnummern", () => {
    const texts = JSON.stringify({ DEMO_ANSWERS, SECTIONS, NAV_ITEMS, SKILLS, STATIONS, WORK_SAMPLES });
    expect(texts).not.toMatch(/\b[A-Z]{2,}[-_ ]?\d+\b/);
  });
});

describe("Lebenslauf unter Erfahrungen", () => {
  const blocks = WORK_SAMPLES.flatMap((sample) => sample.blocks);

  test("jede Fähigkeit zeigt sich an mindestens einer Arbeitsprobe und jeder Abschnitt nennt nur bekannte Fähigkeiten", () => {
    for (const skill of SKILLS) {
      expect(blocks.some((block) => block.skills.includes(skill.id))).toBe(true);
    }
    for (const block of blocks) {
      expect(block.skills.length).toBeGreaterThan(0);
      for (const id of block.skills) expect(SKILLS.map((skill) => skill.id)).toContain(id);
    }
    expect(skillLabel("tests")).toBe("Tests und CI");
    expect(() => skillLabel("unbekannt")).toThrow("Unbekannte Fähigkeit: unbekannt");
  });

  test("filtert die Abschnitte einer Arbeitsprobe nach Fähigkeit", () => {
    const [site] = WORK_SAMPLES;
    expect(blocksForSkill(site, null)).toBe(site.blocks);
    expect(blocksForSkill(site, "tests").map((block) => block.id)).toEqual(["pruefung"]);
    expect(blocksForSkill(site, "datenschutz").map((block) => block.id)).toEqual(["spa", "backend", "rag"]);
  });

  test("die Website „Its me!“ ist die erste Arbeitsprobe und trennt den tatsächlichen Stand der Qdrant-Anbindung von geplanten RAG-Funktionen", () => {
    expect(WORK_SAMPLES[0].title).toBe("Its me!");
    // Die Zusammenfassung nennt, was umgesetzt ist, wie die SPA aufgebaut ist, was Backend und Qdrant leisten sollen und wie geprüft wird.
    expect(WORK_SAMPLES[0].summary).toContain("was ich umgesetzt habe");
    expect(WORK_SAMPLES[0].summary).toContain("wie die Single-Page-Anwendung aufgebaut ist");
    expect(WORK_SAMPLES[0].summary).toContain("welche Aufgaben das Backend übernehmen soll, wofür Qdrant gedacht ist");
    expect(WORK_SAMPLES[0].summary).toContain("wie ich alles prüfe");
    expect(Object.keys(WORK_STATUS_LABELS)).toEqual(["umgesetzt", "offen", "geplant"]);
    const done = blocks.filter((block) => block.status === "umgesetzt");
    expect(done.map((block) => block.id)).toEqual(["oberflaeche", "spa", "pruefung"]);
    // Was als umgesetzt gilt, darf weder Qdrant noch Suche oder Modellantworten als verfügbar darstellen.
    for (const block of done) expect(block.paragraphs.join(" ")).not.toMatch(/Qdrant|Vektor|RAG|Modellantwort|Sprachmodell/);
    const backend = blocks.find((block) => block.id === "backend");
    expect(backend?.title).toBe("Backend und Qdrant");
    expect(backend?.status).toBe("offen");
    // Zuerst der Stand, danach die vorgesehenen Aufgaben des Backends und der Zweck von Qdrant.
    expect(backend?.paragraphs).toHaveLength(3);
    expect(backend?.paragraphs[0]).toStartWith("Stand: Vorbereitet sind die Infrastruktur und das Einlesen der Lebenslaufdaten.");
    // Der Import liest eine eigene Datei außerhalb des Repositorys oder die fiktive Vorlage und übernimmt fehlerhafte Dateien nicht.
    expect(backend?.paragraphs[0]).toContain("aus einer eigenen JSONL-Datei außerhalb des Repositorys oder aus einer fiktiven Vorlage");
    expect(backend?.paragraphs[0]).toContain("eine fehlerhafte Datei übernimmt es gar nicht.");
    // Der Stand nennt die vorbereitete Verbindung zu einer leeren Instanz, aber weder Inhalte noch Antworten des Backends.
    expect(backend?.paragraphs[0]).toContain("Qdrant läuft als interner Dienst ohne öffentlichen Port");
    expect(backend?.paragraphs[0]).toContain("Ein Integrationstest mit einer leeren Qdrant-Instanz sichert das ab");
    expect(backend?.paragraphs[0]).toContain("Die Wissensbasis ist leer, das Backend nimmt noch keine Fragen entgegen.");
    expect(backend?.paragraphs[0]).toContain("der Chat antwortet ausschließlich aus Demo-Daten im Browser.");
    expect(backend?.paragraphs[1]).toStartWith("Aufgaben des Backends: Es soll die Fragen aus dem Chat entgegennehmen");
    expect(backend?.paragraphs[1]).toContain("Der Browser greift nie direkt auf Qdrant zu.");
    expect(backend?.paragraphs[2]).toStartWith("Zweck von Qdrant: Qdrant ist eine Vektordatenbank.");
    expect(backend?.paragraphs[2]).toContain("seine Wissensbasis bleibt zu Beginn leer");
    expect(backend?.paragraphs[2]).toContain("Die Seite bleibt auch ohne laufenden Qdrant-Dienst baubar und nutzbar.");
    const rag = blocks.find((block) => block.id === "rag");
    expect(rag?.status).toBe("geplant");
    expect(rag?.paragraphs.join(" ")).toContain("Suche und Modellantworten sind noch nicht verfügbar, eine Wissensbasis gibt es noch nicht.");
    // Wo Suche, Antworten oder Qdrant vorkommen, stehen sie als Vorhaben, nie als vorhandene Funktion.
    for (const block of blocks.filter((entry) => entry.status !== "umgesetzt")) {
      expect(block.paragraphs.join(" ")).not.toMatch(/\b(ist|sind) (jetzt |bereits )?(verfügbar|angebunden|verbunden)\b/);
    }
  });

  test("der Abschnitt „Prüfung“ nennt nur den Prüfstand, den Skripte, Schwellen und CI-Workflow tatsächlich einrichten", async () => {
    const root = new URL("..", import.meta.url).pathname;
    const checks = blocks.find((block) => block.id === "pruefung")?.paragraphs.join(" ") ?? "";
    for (const part of [
      "ESLint",
      "TypeScript-Prüfung",
      "Unit- und Komponententests in Happy DOM",
      "zu 100 % ab, gemessen an Anweisungen, Verzweigungen, Funktionen und Zeilen",
      "Playwright in Chromium",
      "Smartphone, Tablet hoch und quer sowie Desktop",
      "ohne JavaScript",
      "CI-Workflow für GitHub Actions",
      "bei jedem Push",
      "Build, Tests und Seite brauchen kein Backend.",
    ]) {
      expect(checks).toContain(part);
    }

    // Jede Aussage des Texts ist durch die Projektkonfiguration gedeckt; fällt eine Prüfung weg, scheitert dieser Test.
    // Als Text gelesen, denn ein Import zöge das Prüfwerkzeug in die Bun-eigene Abdeckung des Anwendungscodes.
    expect(await Bun.file(`${root}scripts/coverage-config.mjs`).text()).toContain(
      "export const THRESHOLDS = { statements: 100, branches: 100, functions: 100, lines: 100 };",
    );
    const manifest = (await Bun.file(`${root}package.json`).json()) as { scripts: Record<string, string> };
    expect(manifest.scripts.lint).toContain("eslint");
    expect(manifest.scripts.check).toBe("tsc --noEmit");
    expect(manifest.scripts["test:e2e"]).toBe("playwright test");
    expect(await Bun.file(`${root}tests/dom.ts`).text()).toContain('from "@happy-dom/global-registrator"');
    const playwright = await Bun.file(`${root}playwright.config.ts`).text();
    expect(playwright).toContain('browserName: "chromium"');
    for (const size of ["width: 390, height: 844", "width: 820, height: 1180", "width: 1180, height: 820", "width: 1440, height: 900"]) {
      expect(playwright).toContain(size);
    }
    const workflow = await Bun.file(`${root}.github/workflows/ci.yml`).text();
    expect(workflow).toContain("on: [push, pull_request]");
    for (const step of ["bun run lint", "bun run check", "bun run test:frontend", "bun run coverage", "bun run build", "bun run test:e2e"]) {
      expect(workflow).toContain(`- run: ${step}`);
    }
  });

  test("Stationen bleiben als Platzhalter gekennzeichnet, solange keine persönlichen Angaben freigegeben sind", () => {
    expect(STATIONS).toHaveLength(1);
    expect(STATIONS[0].period).toBe("Platzhalter");
    expect(JSON.stringify({ STATIONS, WORK_SAMPLES })).not.toMatch(/@|\+?\d[\d /-]{6,}/);
  });
});

describe("Auslieferung ohne Tracking und fremde Server", () => {
  const sourceFiles = Array.from(new Bun.Glob("src/**/*.{ts,tsx,css}").scanSync({ cwd: new URL("..", import.meta.url).pathname }));

  test("der Anwendungscode nutzt weder Netzwerk noch Browser-Speicher", async () => {
    expect(sourceFiles.length).toBeGreaterThan(0);
    for (const file of sourceFiles) {
      const content = await Bun.file(new URL(`../${file}`, import.meta.url)).text();
      expect(content).not.toMatch(/\b(fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|localStorage|sessionStorage|indexedDB|document\.cookie)\b/);
      expect(content).not.toMatch(/https?:\/\//);
    }
  });

  test("Build und Seite hängen weder von einem Backend noch von einem Qdrant-Dienst ab", async () => {
    const root = new URL("..", import.meta.url).pathname;
    const codeFiles = [
      ...Array.from(new Bun.Glob("src/**/*.{ts,tsx}").scanSync({ cwd: root })),
      ...Array.from(new Bun.Glob("scripts/*.mjs").scanSync({ cwd: root })),
    ];
    expect(codeFiles).toContain("scripts/prerender.mjs");
    // Ohne Umgebungsvariablen braucht der Build keine Dienstadresse und keine Zugangsdaten.
    for (const file of codeFiles) {
      expect(await Bun.file(`${root}${file}`).text()).not.toMatch(/\b(process\.env|Bun\.env|import\.meta\.env)\b/);
    }
    const manifest = (await Bun.file(`${root}package.json`).json()) as {
      dependencies: Record<string, string>;
      devDependencies: Record<string, string>;
      scripts: Record<string, string>;
    };
    const packages = [...Object.keys(manifest.dependencies), ...Object.keys(manifest.devDependencies)];
    expect(packages.filter((name) => /qdrant/i.test(name))).toEqual([]);
    expect(Object.values(manifest.scripts).join(" ")).not.toMatch(/qdrant|docker/i);
  });

  test("die Schriften liegen als WOFF2 im Repository und werden lokal eingebunden", async () => {
    const css = await Bun.file(new URL("../src/styles.css", import.meta.url)).text();
    for (const [family, file] of [
      ["Outfit", "Outfit.woff2"],
      ["Geist Mono", "GeistMono.woff2"],
    ]) {
      expect(css).toContain(`font-family: "${family}";`);
      expect(css).toContain(`url("../fonts/${file}")`);
      const bytes = new Uint8Array(await Bun.file(new URL(`../fonts/${file}`, import.meta.url)).arrayBuffer());
      expect(new TextDecoder().decode(bytes.subarray(0, 4))).toBe("wOF2");
    }
  });

  test("Chips, Quellenkarten, Chat-Zustände und Quellenpanel reagieren über Container Queries", async () => {
    const css = await Bun.file(new URL("../src/styles.css", import.meta.url)).text();
    expect(css).toContain("container: app / inline-size;");
    expect(css).toContain("container: ans / inline-size;");
    expect(css).toContain("container: reply / inline-size;");
    expect(css).toContain("@container app (min-width: 560px)");
    expect(css).toContain("@container ans (min-width: 560px)");
    expect(css).toContain("@container reply (max-width: 559px)");
    expect(css).toContain("@container reply (min-width: 560px)");
    expect(css).toContain("@container app (min-width: 1024px)");
    expect(css).toContain("@container app (max-width: 1023px)");
    expect(css).toContain("@container app (max-width: 559px)");
    expect(css).not.toMatch(/@media[^{]*(min|max)-width/);
  });

  test("alle Ansichten stehen im HTML; ohne JavaScript sind sie untereinander lesbar und nur Skript-Bedienelemente entfallen", async () => {
    const css = await Bun.file(new URL("../src/styles.css", import.meta.url)).text();
    expect(css).toContain(".view.off {\n  display: none;\n}");
    const noScript = css.slice(css.indexOf("@media (scripting: none) {"));
    expect(noScript.length).toBeGreaterThan(0);
    expect(noScript).toContain(".view.off,\n  .nojs {\n    display: block;\n  }");
    // Die Hinweis-Pillen über dem Titel sind reiner Text und bleiben ohne JavaScript sichtbar.
    expect(noScript).toMatch(/\.top,\n {2}\.sug,\n {2}\.cm,\n {2}\.ask,\n {2}\.skills,\n {2}\.skill-hint \{\n {4}display: none;/);
    expect(noScript).not.toContain(".pill");
    expect(noScript).toContain(".scroll {\n    overflow: visible;\n  }");
    expect(css).toContain(".nojs {\n  display: none;\n}");
    expect(css).toContain("@container app (max-width: 359px)");
  });

  test("die Zustandsfarben stehen als Dark-Mode-Tokens bereit", async () => {
    const css = await Bun.file(new URL("../src/styles.css", import.meta.url)).text();
    expect(css).toContain("--danger: #f28b82;");
    expect(css).toContain("--danger-line: rgb(242 139 130 / 40%);");
    expect(css).toContain("color: var(--danger);");
    expect(css).toContain("border-color: var(--danger-line);");
  });
});
