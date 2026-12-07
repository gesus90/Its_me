import { describe, expect, test } from "bun:test";
import {
  demoAnswer,
  findDemoAnswer,
  readDemoMode,
  remainingSuggestions,
  resolveReply,
  splitCitations,
  type AssistantMessage,
  type ChatMessage,
} from "../src/chat";
import { DEMO_ANSWERS, NAV_ITEMS } from "../src/demoData";
import { EXPERIENCE_TEXTS, SKILLS, STATIONS, WORK_SAMPLES, WORK_STATUS_LABELS, blocksForSkill, skillLabel } from "../src/experience";
import { LANGUAGES } from "../src/language";
import { sampleProfile } from "../src/profile";

function pendingReply(question: string, attempt = 1): AssistantMessage {
  return { id: "antwort-1", role: "assistant", question, status: "loading", attempt, answerId: null, language: "de", api: null, direct: null };
}

/** IDs, order and structure of content that has to be identical in every language; only the texts may differ. */
function shape(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(shape);
  if (value !== null && typeof value === "object") {
    // Keywords belong to their language and may differ in number; IDs, states and skills must be identical.
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, key === "keywords" ? "keywords" : ["id", "status", "skills"].includes(key) ? entry : shape(entry)]),
    );
  }
  return typeof value;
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
  test("finden Antworten über den Fragetext und über Stichwörter in jeder Sprache", () => {
    expect(findDemoAnswer("  Wie kann ich Kontakt aufnehmen?  ")).toBe("kontakt");
    expect(findDemoAnswer("Hast du ein Portfolio?")).toBe("projekte");
    expect(findDemoAnswer("Was machst du aktuell?")).toBe("aktuell");
    expect(findDemoAnswer("Wie wird das Wetter morgen?")).toBeNull();
    expect(findDemoAnswer("How can I get in touch?")).toBe("kontakt");
    expect(findDemoAnswer("Can I see your projects?")).toBe("projekte");
    expect(findDemoAnswer("What are you doing currently?")).toBe("aktuell");
    expect(findDemoAnswer("What will the weather be like tomorrow?")).toBeNull();
  });

  test("liefern eine Antwort in der gewünschten Sprache und brechen bei unbekannter ID ab", () => {
    expect(demoAnswer("de", "kontakt").question).toBe("Wie kann ich Kontakt aufnehmen?");
    expect(demoAnswer("en", "kontakt").question).toBe("How can I get in touch?");
    expect(() => demoAnswer("en", "unbekannt")).toThrow("Unbekannte Demo-Antwort: unbekannt");
  });

  test("schließen Anfragen je nach Demo-Zustand ab", () => {
    expect(resolveReply(pendingReply("Wer steckt hinter dieser Seite?"), "normal")).toMatchObject({ status: "answer", answerId: "profil" });
    expect(resolveReply(pendingReply("Who is behind this site?"), "normal")).toMatchObject({ status: "answer", answerId: "profil" });
    expect(resolveReply(pendingReply("Wie wird das Wetter?"), "normal")).toMatchObject({ status: "direct", direct: "offtopic", answerId: null });
    expect(resolveReply(pendingReply("Wie hoch ist dein Gehaltswunsch?"), "normal")).toMatchObject({ status: "no-source", answerId: null });
    expect(resolveReply(pendingReply("Schreib mir deine Privatadresse."), "normal")).toMatchObject({ status: "no-source", answerId: null });
    expect(resolveReply(pendingReply("What is your home address for mail?"), "normal")).toMatchObject({ status: "no-source", answerId: null });
    expect(resolveReply(pendingReply("Wie wird das Wetter in deinem Projekt angezeigt?"), "normal")).toMatchObject({ status: "answer", answerId: "projekte" });
    expect(resolveReply(pendingReply("Wie wird das Wetter?"), "keine-quelle")).toMatchObject({ status: "no-source", direct: null });
    expect(resolveReply(pendingReply("Wer steckt hinter dieser Seite?"), "keine-quelle")).toMatchObject({ status: "no-source", answerId: null });
    expect(resolveReply(pendingReply("Wer steckt hinter dieser Seite?"), "fehler")).toMatchObject({ status: "error", answerId: null });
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

  test("schlagen nur noch nicht beantwortete Fragen in der sichtbaren Sprache vor", () => {
    const answered: ChatMessage[] = [
      { id: "frage-1", role: "user", text: "Projekte?" },
      { ...pendingReply("Projekte?"), status: "answer", answerId: "projekte" },
      { ...pendingReply("Wetter?"), id: "antwort-2", status: "no-source" },
    ];
    expect(remainingSuggestions(answered, "de").map((answer) => answer.id)).toEqual(["profil", "kontakt", "aktuell"]);
    expect(remainingSuggestions(answered, "en").map((answer) => answer.question)).toEqual([
      "Who is behind this site?",
      "How can I get in touch?",
      "What are you working on right now?",
    ]);
  });
});

describe("Beispieldaten", () => {
  test("jedes Zitat verweist auf eine vorhandene Quelle und jede Quelle wird zitiert", () => {
    for (const language of LANGUAGES) {
      for (const answer of DEMO_ANSWERS[language]) {
        expect(answer.sources.length).toBeGreaterThan(0);
        expect(answer.sources.length).toBeLessThanOrEqual(3);
        const cited = new Set(answer.paragraphs.flatMap((paragraph) => splitCitations(paragraph).flatMap((part) => (part.kind === "cite" ? [part.index] : []))));
        expect([...cited].sort()).toEqual(answer.sources.map((_, index) => index));
        expect(findDemoAnswer(answer.question)).toBe(answer.id);
      }
    }
  });

  test("beide Sprachen haben dieselben Antworten, Quellen und Navigationspunkte in derselben Reihenfolge", () => {
    expect(shape(DEMO_ANSWERS.en)).toEqual(shape(DEMO_ANSWERS.de));
    expect(shape(NAV_ITEMS.en)).toEqual(shape(NAV_ITEMS.de));
    // Every citation sits at the same position in both languages, so a switch keeps the open source.
    for (const [index, answer] of DEMO_ANSWERS.de.entries()) {
      const english = DEMO_ANSWERS.en[index];
      const citations = (paragraphs: string[]) => paragraphs.map((paragraph) => paragraph.match(/\[\d+\]/g));
      expect(citations(english.paragraphs)).toEqual(citations(answer.paragraphs));
      expect(english.sources.map((source) => source.id)).toEqual(answer.sources.map((source) => source.id));
    }
  });

  test("die Navigation nennt die fünf Bereiche und die Frage aus Erfahrungen hat eine Demo-Antwort", () => {
    expect(NAV_ITEMS.de.map((item) => item.label)).toEqual(["Chat", "Profil", "Projekte", "Erfahrungen", "Kontakt"]);
    expect(NAV_ITEMS.en.map((item) => item.label)).toEqual(["Chat", "Profile", "Projects", "Experience", "Contact"]);
    for (const language of LANGUAGES) {
      expect(DEMO_ANSWERS[language].some((answer) => answer.question === EXPERIENCE_TEXTS[language].question)).toBe(true);
    }
  });

  test("der Datenschutztext sagt, dass die Sprachwahl auf dem Gerät bleibt", () => {
    const privacy = (language: "de" | "en") => DEMO_ANSWERS[language].flatMap((answer) => answer.sources).find((source) => source.id === "datenschutz")?.body;
    expect(privacy("de")).toContain("Die Sprachwahl bleibt auf deinem Gerät.");
    expect(privacy("en")).toContain("Your language choice stays on your device.");
  });

  test("verweisen nicht auf eine eigene Kontaktseite, weil Kontakt ein Bereich derselben Seite ist", () => {
    expect(JSON.stringify(DEMO_ANSWERS)).not.toMatch(/eigene(n)? (Kontakt)?[Ss]eite|separate contact page|contact page of (its|their) own/i);
    expect(demoAnswer("de", "kontakt").paragraphs[0]).toContain("Unter Kontakt findest du das Formular.");
    expect(demoAnswer("en", "kontakt").paragraphs[0]).toContain("Use the form under Contact");
  });

  test("enthalten keine Planungsnummern", () => {
    const texts = JSON.stringify({ DEMO_ANSWERS, NAV_ITEMS, SKILLS, STATIONS, WORK_SAMPLES, EXPERIENCE_TEXTS, profile: [sampleProfile("de"), sampleProfile("en")] });
    expect(texts).not.toMatch(/\b[A-Z]{2,}[-_ ]?\d+\b/);
  });
});

describe("Lebenslauf unter Erfahrungen", () => {
  const blocks = WORK_SAMPLES.de.flatMap((sample) => sample.blocks);
  const englishBlocks = WORK_SAMPLES.en.flatMap((sample) => sample.blocks);

  test("jede Fähigkeit zeigt sich an mindestens einer Arbeitsprobe und jeder Abschnitt nennt nur bekannte Fähigkeiten", () => {
    for (const skill of SKILLS.de) {
      expect(blocks.some((block) => block.skills.includes(skill.id))).toBe(true);
    }
    for (const block of blocks) {
      expect(block.skills.length).toBeGreaterThan(0);
      for (const id of block.skills) expect(SKILLS.de.map((skill) => skill.id)).toContain(id);
    }
    expect(skillLabel("de", "tests")).toBe("Tests und CI");
    expect(skillLabel("en", "tests")).toBe("Tests and CI");
    expect(() => skillLabel("de", "unbekannt")).toThrow("Unbekannte Fähigkeit: unbekannt");
  });

  test("beide Sprachen haben dieselben Arbeitsproben, Abschnitte, Stände, Fähigkeiten und Stationen", () => {
    expect(shape(WORK_SAMPLES.en)).toEqual(shape(WORK_SAMPLES.de));
    expect(shape(SKILLS.en)).toEqual(shape(SKILLS.de));
    expect(shape(STATIONS.en)).toEqual(shape(STATIONS.de));
    expect(Object.keys(WORK_STATUS_LABELS.en)).toEqual(Object.keys(WORK_STATUS_LABELS.de));
    expect(Object.values(WORK_STATUS_LABELS.en)).toEqual(["Implemented and verified", "Not implemented yet", "Planned"]);
    for (const language of LANGUAGES) {
      const texts = EXPERIENCE_TEXTS[language];
      expect(texts.skillList(["A", "B"])).toMatch(/: A, B\.$/);
      expect(texts.selected("A", 1)).not.toBe(texts.selected("A", 2));
    }
    expect(EXPERIENCE_TEXTS.en.selected("Tests and CI", 1)).toBe("“Tests and CI” shows in 1 section of the work samples.");
    expect(EXPERIENCE_TEXTS.en.selected("Architecture", 3)).toBe("“Architecture” shows in 3 sections of the work samples.");
  });

  test("filtert die Abschnitte einer Arbeitsprobe nach Fähigkeit", () => {
    const [site] = WORK_SAMPLES.de;
    expect(blocksForSkill(site, null)).toBe(site.blocks);
    expect(blocksForSkill(site, "tests").map((block) => block.id)).toEqual(["pruefung"]);
    expect(blocksForSkill(site, "datenschutz").map((block) => block.id)).toEqual(["spa", "backend", "rag"]);
  });

  test("die Website „Its me!“ ist die erste Arbeitsprobe und trennt den tatsächlichen Stand der Qdrant-Anbindung von geplanten RAG-Funktionen", () => {
    const [site] = WORK_SAMPLES.de;
    expect(site.title).toBe("Its me!");
    // The summary states what is implemented, how the SPA is structured, what backend and Qdrant are meant to do and how it is tested.
    expect(site.summary).toContain("was ich umgesetzt habe");
    expect(site.summary).toContain("wie die Single-Page-Anwendung aufgebaut ist");
    expect(site.summary).toContain("welche Aufgaben das Backend übernehmen soll, wofür Qdrant gedacht ist");
    expect(site.summary).toContain("wie ich alles prüfe");
    expect(Object.keys(WORK_STATUS_LABELS.de)).toEqual(["umgesetzt", "offen", "geplant"]);
    const done = blocks.filter((block) => block.status === "umgesetzt");
    expect(done.map((block) => block.id)).toEqual(["oberflaeche", "spa", "pruefung"]);
    // What counts as implemented must not present Qdrant, search or model answers as available.
    for (const block of done) expect(block.paragraphs.join(" ")).not.toMatch(/Qdrant|Vektor|RAG|Modellantwort|Sprachmodell/);
    const backend = blocks.find((block) => block.id === "backend");
    expect(backend?.title).toBe("Backend und Qdrant");
    expect(backend?.status).toBe("offen");
    // First the status, then the intended tasks of the backend and the purpose of Qdrant.
    expect(backend?.paragraphs).toHaveLength(3);
    expect(backend?.paragraphs[0]).toStartWith("Stand: Vorbereitet sind die Infrastruktur und das Einlesen der Lebenslaufdaten.");
    // The import reads a file of your own outside the repository or the fictional template and rejects faulty files.
    expect(backend?.paragraphs[0]).toContain("aus einer eigenen JSONL-Datei außerhalb des Repositorys oder aus einer fiktiven Vorlage");
    expect(backend?.paragraphs[0]).toContain("eine fehlerhafte Datei übernimmt es gar nicht.");
    // The status names the prepared connection to an empty instance, but neither content nor answers from the backend.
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
    // Wherever search, answers or Qdrant appear, they are described as plans, never as an existing feature.
    for (const block of blocks.filter((entry) => entry.status !== "umgesetzt")) {
      expect(block.paragraphs.join(" ")).not.toMatch(/\b(ist|sind) (jetzt |bereits )?(verfügbar|angebunden|verbunden)\b/);
    }
  });

  test("die englische Fassung trennt Stand, Aufgaben und Zweck genauso und stellt nichts Geplantes als verfügbar dar", () => {
    const [site] = WORK_SAMPLES.en;
    expect(site.title).toBe("Its me!");
    expect(site.summary).toContain("what I have implemented, how the single-page application is built");
    for (const block of englishBlocks.filter((entry) => entry.status === "umgesetzt")) {
      expect(block.paragraphs.join(" ")).not.toMatch(/\b(Qdrant|[Vv]ectors?|RAG|model answers?|language model)\b/);
    }
    const backend = englishBlocks.find((block) => block.id === "backend");
    expect(backend?.title).toBe("Backend and Qdrant");
    expect(backend?.paragraphs[0]).toStartWith("Status: The infrastructure and the reading of the CV data are prepared.");
    expect(backend?.paragraphs[0]).toContain("The knowledge base is empty, and the backend does not accept questions yet.");
    expect(backend?.paragraphs[0]).toContain("the chat answers exclusively from demo data in the browser.");
    expect(backend?.paragraphs[1]).toStartWith("Tasks of the backend: It is meant to accept the questions from the chat");
    expect(backend?.paragraphs[1]).toContain("The browser never accesses Qdrant directly.");
    expect(backend?.paragraphs[2]).toStartWith("Purpose of Qdrant: Qdrant is a vector database.");
    expect(backend?.paragraphs[2]).toContain("The page remains buildable and usable even without a running Qdrant service.");
    expect(englishBlocks.find((block) => block.id === "rag")?.paragraphs.join(" ")).toContain("Search and model answers are not available yet, and there is no knowledge base yet.");
    for (const block of englishBlocks.filter((entry) => entry.status !== "umgesetzt")) {
      expect(block.paragraphs.join(" ")).not.toMatch(/\b(is|are) (now |already )?(available|connected)\b/);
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
      "Sprachwahl",
      "ohne JavaScript",
      "CI-Workflow für GitHub Actions",
      "bei jedem Push",
      "Build, Tests und Seite brauchen kein Backend.",
    ]) {
      expect(checks).toContain(part);
    }
    const englishChecks = englishBlocks.find((block) => block.id === "pruefung")?.paragraphs.join(" ") ?? "";
    for (const part of [
      "ESLint",
      "strict TypeScript check",
      "unit and component tests in Happy DOM",
      "cover 100 % of the application code, measured by statements, branches, functions and lines",
      "Playwright in Chromium",
      "smartphone, tablet portrait and landscape and desktop",
      "language selection",
      "without JavaScript",
      "CI workflow for GitHub Actions",
      "on every push",
      "Build, tests and page need no backend.",
    ]) {
      expect(englishChecks).toContain(part);
    }
    // The browser tests for the language selection exist.
    expect(await Bun.file(`${root}e2e/language.spec.ts`).exists()).toBe(true);

    // Every statement in the text is backed by the project configuration; if a check is removed, this test fails.
    // Read as text, because an import would pull the check tooling into Bun's own coverage of the application code.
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
    expect(STATIONS.de).toHaveLength(1);
    expect(STATIONS.de[0].period).toBe("Platzhalter");
    expect(STATIONS.en[0].period).toBe("Placeholder");
    expect(JSON.stringify({ STATIONS, WORK_SAMPLES })).not.toMatch(/@|\+?\d[\d /-]{6,}/);
  });
});

describe("Auslieferung ohne Tracking und fremde Server", () => {
  const sourceFiles = Array.from(new Bun.Glob("src/**/*.{ts,tsx,css}").scanSync({ cwd: new URL("..", import.meta.url).pathname }));

  test("Chat und Kontakt senden nur an dieselbe Website und nur die Sprachwahl nutzt localStorage", async () => {
    expect(sourceFiles.length).toBeGreaterThan(0);
    for (const file of sourceFiles) {
      const content = await Bun.file(new URL(`../${file}`, import.meta.url)).text();
      expect(content).not.toMatch(/\b(XMLHttpRequest|WebSocket|EventSource|sendBeacon|sessionStorage|indexedDB|caches|document\.cookie|cookieStore)\b/);
      // No address of another server, except the namespace of the placeholder SVGs (an XML name, never requested) and
      // the reserved example domains of the fictional sample projects: links that open in a new tab on a click, and an
      // embed that loads only after "Laden" (tests/projects.test.tsx).
      const addresses = Array.from(content.matchAll(/https?:\/\/[^\s"'`)]+/g), (match) => match[0]);
      expect({ file, addresses: addresses.filter((address) => address !== "http://www.w3.org/2000/svg" && !/^https:\/\/example\.(org|net)\//.test(address)) }).toEqual({ file, addresses: [] });
      if (addresses.some((address) => address.startsWith("https://example."))) expect(file).toBe("src/projects.ts");
      if (file !== "src/chatApi.ts" && file !== "src/contact.ts") expect({ file, fetch: /\bfetch\b/.test(content) }).toEqual({ file, fetch: false });
      // Only the language module touches localStorage, and only for the key of the language choice.
      if (file !== "src/language.ts") expect({ file, storage: /\blocalStorage\b/.test(content) }).toEqual({ file, storage: false });
    }
    const language = await Bun.file(new URL("../src/language.ts", import.meta.url)).text();
    // Besides the browser object itself, only reading the key appears; writing goes through the storage parameter.
    expect([...new Set(Array.from(language.matchAll(/localStorage\.?(\w*)/g), (match) => match[1]))].sort()).toEqual(["", "getItem"]);
    expect(language).toContain('storage.setItem(STORAGE_KEY, language)');
    expect(language).toContain('storage.getItem(STORAGE_KEY)');
    // The chat module sends to the relative address of the chat API only, with the question, the language and the
    // earlier exchanges of the same tab, which exist only in the messages the page holds in memory.
    const chat = await Bun.file(new URL("../src/chatApi.ts", import.meta.url)).text();
    expect(chat).toContain('export const CHAT_API_PATH = "/api/chat";');
    expect(Array.from(chat.matchAll(/\brequest\(([^,]+),/g), (match) => match[1])).toEqual(["CHAT_API_PATH"]);
    expect(chat).toContain("body: JSON.stringify({ question, language, history }),");
    const contact = await Bun.file(new URL("../src/contact.ts", import.meta.url)).text();
    expect(contact).toContain('export const CONTACT_PATH = "/api/contact";');
    expect(Array.from(contact.matchAll(/\brequest\(([^,]+),/g), (match) => match[1])).toEqual(["CONTACT_PATH"]);
    expect(contact).toContain("body: JSON.stringify({ email, message }),");
    expect(contact).toContain('redirect: "error",');
    const app = await Bun.file(new URL("../src/App.tsx", import.meta.url)).text();
    expect(app).toContain("chatHistory(messages, pending.id)");
    expect(app).toContain("const [messages, setMessages] = useState<ChatMessage[]>([]);");
  });

  test("Build und Seite hängen weder von einem Backend noch von einem Qdrant-Dienst ab", async () => {
    const root = new URL("..", import.meta.url).pathname;
    const codeFiles = [
      ...Array.from(new Bun.Glob("src/**/*.{ts,tsx}").scanSync({ cwd: root })),
      ...Array.from(new Bun.Glob("scripts/*.mjs").scanSync({ cwd: root })),
    ];
    expect(codeFiles).toContain("scripts/prerender.mjs");
    // Without environment variables the build needs no service URL and no credentials.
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
    expect(css).toContain("@container app (min-width: 700px)");
    expect(css).not.toMatch(/@media[^{]*(min|max)-width/);
  });

  test("alle Ansichten stehen im HTML; ohne JavaScript sind sie untereinander lesbar und nur Skript-Bedienelemente entfallen", async () => {
    const css = await Bun.file(new URL("../src/styles.css", import.meta.url)).text();
    expect(css).toContain(".view.off {\n  display: none;\n}");
    const noScript = css.slice(css.indexOf("@media (scripting: none) {"));
    expect(noScript.length).toBeGreaterThan(0);
    expect(noScript).toContain(".view.off,\n  .nojs {\n    display: block;\n  }");
    // The notice pills above the title are plain text and stay visible without JavaScript.
    for (const selector of [".top", ".sug", ".cm", ".contact-form", ".ask", ".skills", ".skill-hint", ".lang"]) {
      expect(noScript).toMatch(new RegExp(`^  \\.${selector.slice(1)}(?:,| \\{)[^}]+display: none;`, "m"));
    }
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
