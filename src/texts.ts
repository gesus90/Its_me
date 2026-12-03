import { createContext, useContext } from "react";
import type { ForcedDemoMode } from "./chat";
import { DEFAULT_LANGUAGE, type DocumentText, type Language } from "./language";

/** Fixed interface texts per language. Content such as demo answers, areas and the CV lives in `demoData.ts` and `experience.ts`. */
export interface UiTexts {
  /**
   * Document title and description for the name in the start page title (`null` for the neutral title); the build and
   * the language switch set them in the document head.
   */
  document: (name: string | null) => DocumentText;
  /** Accessible name of the main navigation. */
  navigation: string;
  /** Title of the start view around the name of the person; only the name carries the gradient. */
  heroTitle: { before: string; after: string };
  /** Title of the start view when no name is approved for publication; it names nobody and has no gradient. */
  neutralTitle: string;
  heroLead: string;
  /**
   * Alternative text of the portrait between subtitle and input field, only for an approved display name. Without one the
   * image stays decorative with an empty alternative text.
   */
  portraitAlt: (name: string) => string;
  /** Replacement note under the title when the page is shown without JavaScript. */
  noScript: string;
  sourcesPill: string;
  /** Second pill above the title while the title shows the fictional name from the template. */
  samplePill: string;
  moreQuestions: string;
  chatHeading: string;
  chatLog: string;
  answer: string;
  loading: string;
  searching: string;
  error: string;
  errorText: string;
  retry: string;
  noSource: string;
  noSourceText: (question: string) => string;
  tryExample: string;
  demoAnswer: string;
  sources: string;
  citation: (number: number, title: string) => string;
  approvedDemo: string;
  questionLabel: string;
  placeholder: string;
  send: string;
  privacy: string;
  legalNotice: string;
  privacyLink: string;
  demoState: (mode: ForcedDemoMode) => string;
  askInChat: (question: string) => string;
  sourcePosition: (number: number, count: number) => string;
  closePanel: string;
  approvedSource: string;
  previous: string;
  nextSource: string;
  /** Accessible name of the language switch. */
  languageSwitch: string;
  /** Short, invisible confirmation after a switch to this language. */
  languageChanged: string;
}

const DEMO_STATES_DE: Record<ForcedDemoMode, string> = { laden: "Lädt", "keine-quelle": "Keine passende Quelle", fehler: "Fehler" };
const DEMO_STATES_EN: Record<ForcedDemoMode, string> = { laden: "Loading", "keine-quelle": "No matching source", fehler: "Error" };

export const UI_TEXTS: Record<Language, UiTexts> = {
  de: {
    document: (name) =>
      name === null
        ? {
            title: "Its me! – Chat, Profil, Projekte und Erfahrungen (Testvorschau)",
            description: "Persönliche Website mit einem Chat als Startseite. Profil, Projekte, Erfahrungen und Kontakt stehen auf einer Seite – als Testvorschau mit Beispieldaten.",
          }
        : {
            title: `Its me! – ${name}: Chat, Profil, Projekte und Erfahrungen (Testvorschau)`,
            description: `Persönliche Website von ${name}: Chat als Startseite, dazu Profil, Projekte, Erfahrungen und Kontakt auf einer Seite – als Testvorschau mit Beispieldaten.`,
          },
    navigation: "Hauptnavigation",
    heroTitle: { before: "Hallo, ich bin ", after: "." },
    neutralTitle: "Frag mich, was du wissen möchtest.",
    heroLead: "Frag mich nach meiner Erfahrung, meinen Projekten und meinen Fähigkeiten.",
    portraitAlt: (name) => `Porträt von ${name} mit offenen Händen`,
    noScript: "Der Chat braucht JavaScript. Profil, Projekte, Erfahrungen und Kontakt stehen weiter unten auf dieser Seite.",
    sourcesPill: "Antworten nur aus freigegebenen Quellen",
    samplePill: "Beispieldaten",
    moreQuestions: "Weitere Fragen",
    chatHeading: "Chat",
    chatLog: "Chatverlauf",
    answer: "Antwort",
    loading: "Lädt",
    searching: "Durchsuche die freigegebenen Demo-Quellen …",
    error: "Fehler",
    errorText: "Die Demo-Antwort konnte nicht geladen werden. Es wurden keine Daten gesendet oder gespeichert.",
    retry: "Erneut versuchen",
    noSource: "Keine passende Quelle",
    noSourceText: (question) => `Zu „${question}“ gibt es in den freigegebenen Demo-Quellen keine passende Quelle. Ohne Quelle gibt es keine Antwort.`,
    tryExample: "Probiere eine der Beispielfragen.",
    demoAnswer: "Demo-Antwort",
    sources: "Quellen",
    citation: (number, title) => `Quelle ${number}: ${title}`,
    approvedDemo: "Freigegeben · Demo",
    questionLabel: "Frage stellen",
    placeholder: "Stell eine Frage zur Demo …",
    send: "Frage senden",
    privacy: "Kein Tracking. Der Chatverlauf wird nicht gespeichert.",
    legalNotice: "Impressum",
    privacyLink: "Datenschutz",
    demoState: (mode) => `Demo-Zustand: ${DEMO_STATES_DE[mode]}`,
    askInChat: (question) => `Im Chat fragen: ${question}`,
    sourcePosition: (number, count) => `Quelle ${number} von ${count}`,
    closePanel: "Quellenpanel schließen",
    approvedSource: "Freigegeben · Demo-Quelle",
    previous: "Vorherige",
    nextSource: "Nächste Quelle",
    languageSwitch: "Sprache",
    languageChanged: "Sprache: Deutsch",
  },
  en: {
    document: (name) =>
      name === null
        ? {
            title: "Its me! – Chat, profile, projects and experience (test preview)",
            description: "Personal website with a chat as its start page. Profile, projects, experience and contact are on one page – as a test preview with sample data.",
          }
        : {
            title: `Its me! – ${name}: chat, profile, projects and experience (test preview)`,
            description: `Personal website of ${name}: a chat as its start page, plus profile, projects, experience and contact on one page – as a test preview with sample data.`,
          },
    navigation: "Main navigation",
    heroTitle: { before: "Hi, I am ", after: "." },
    neutralTitle: "Ask me anything.",
    heroLead: "Ask me about my experience, my projects and my skills.",
    portraitAlt: (name) => `Portrait of ${name} with open hands`,
    noScript: "The chat needs JavaScript. Profile, projects, experience and contact are further down on this page.",
    sourcesPill: "Answers only from approved sources",
    samplePill: "Sample data",
    moreQuestions: "More questions",
    chatHeading: "Chat",
    chatLog: "Chat history",
    answer: "Answer",
    loading: "Loading",
    searching: "Searching the approved demo sources …",
    error: "Error",
    errorText: "The demo answer could not be loaded. No data was sent or stored.",
    retry: "Try again",
    noSource: "No matching source",
    noSourceText: (question) => `There is no matching source for “${question}” in the approved demo sources. Without a source, there is no answer.`,
    tryExample: "Try one of the sample questions.",
    demoAnswer: "Demo answer",
    sources: "Sources",
    citation: (number, title) => `Source ${number}: ${title}`,
    approvedDemo: "Approved · Demo",
    questionLabel: "Ask a question",
    placeholder: "Ask a question about the demo …",
    send: "Send question",
    privacy: "No tracking. The chat history is not saved.",
    legalNotice: "Legal notice",
    privacyLink: "Privacy",
    demoState: (mode) => `Demo state: ${DEMO_STATES_EN[mode]}`,
    askInChat: (question) => `Ask in the chat: ${question}`,
    sourcePosition: (number, count) => `Source ${number} of ${count}`,
    closePanel: "Close source panel",
    approvedSource: "Approved · Demo source",
    previous: "Previous",
    nextSource: "Next source",
    languageSwitch: "Language",
    languageChanged: "Language: English",
  },
};

/** Visible language of the page. The app provides it; components read their texts for it. */
export const LanguageContext = createContext<Language>(DEFAULT_LANGUAGE);

export function useLanguage(): Language {
  return useContext(LanguageContext);
}

export function useTexts(): UiTexts {
  return UI_TEXTS[useLanguage()];
}
