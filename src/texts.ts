import { createContext, useContext } from "react";
import type { ForcedDemoMode } from "./chat";
import type { ApiAnswer, DirectKind, SourceType } from "./chatApi";
import { DEFAULT_LANGUAGE, type DocumentText, type Language } from "./language";
import type { FactId, StationKind } from "./profile";
import type { MediaKind } from "./projects";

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
  /** Texts of the main profile in the "Profil" view. */
  profile: ProfileTexts;
  /** Texts of the journey "Von der Schule bis heute" below the main profile. */
  journey: JourneyTexts;
  /** Texts of the "Projekte" view and its detail panel. */
  projects: ProjectTexts;
  contact: ContactTexts;
  /** Texts of the chat that answers through the chat API from approved sources instead of the demo. */
  api: ApiTexts;
}

interface ContactTexts {
  eyebrow: string;
  title: string;
  intro: string;
  email: string;
  emailPlaceholder: string;
  message: string;
  messagePlaceholder: string;
  privacy: string;
  privacyDetails: string;
  send: string;
  sending: string;
  again: string;
  another: string;
  failed: string;
  invalidEmail: string;
  invalidMessage: string;
  sent: string;
  sentDetail: string;
  confirmation: (email: string) => string;
  limited: string;
  error: string;
  noScript: string;
}

/**
 * Texts of the chat with the chat API (`CHAT_MODE=api`). They replace the demo wording of the states, the input field
 * and the privacy note; an answer itself stays in the language it was asked in.
 */
export interface ApiTexts {
  searching: string;
  errorText: string;
  noSourceText: string;
  /** Status tag of an answer by its origin. */
  origin: Record<Exclude<ApiAnswer["origin"], "general">, string>;
  /** Text of an answer that consists of matching sources only. */
  sourcesOnly: string;
  /**
   * Fixed reply by kind. It invites questions and states nothing about the person,
   * because it has no source.
   */
  direct: Record<DirectKind, string>;
  /** Label on the source cards of an answer. */
  approved: string;
  /** Label in the source panel. */
  approvedSource: string;
  /** Category of a source card by the type of its record. */
  types: Record<SourceType, string>;
  /** Period of a station on its source card, from months in the format `YYYY-MM`. */
  period: (from: string, to: string | null) => string;
  placeholder: string;
  privacy: string;
}

/** Texts of the main profile. Questions prepared from here are put into the input field and never sent on their own. */
export interface ProfileTexts {
  /** Heading of the profile when no display name is approved; it names nobody. */
  neutralHeading: string;
  /** Button that opens the chat with a prepared, editable question. */
  ask: string;
  /** The question "Im Chat fragen" prepares. */
  question: string;
  /** Accessible name of the facts row. */
  factsLabel: string;
  facts: Record<FactId, string>;
  /** Label above the strengths for their number (one to three). */
  strengths: (count: number) => string;
  /** Label above the work samples for their number (one or two). */
  samples: (count: number) => string;
  /** Visible text of the evidence link below a strength. */
  evidence: (project: string) => string;
  evidenceQuestion: (strength: string, project: string) => string;
  sampleQuestion: (title: string) => string;
  /** Button in the details of a work sample that prepares `sampleQuestion`. */
  sampleAsk: string;
  /** Labels of the details of a work sample. */
  details: { role: string; contribution: string; result: string };
  /** Visible text of the source link of a work sample, with the host of its address. */
  source: (host: string) => string;
  /** Invisible addition to links that open in a new tab. */
  newTab: string;
  /** Invisible addition to evidence links that names what they do. */
  prepare: string;
}

/** Texts of the "Projekte" view and of the detail panel that projects, work samples and source cards open. */
export interface ProjectTexts {
  title: string;
  lead: string;
  /** Neutral sentence of a file of your own without approved projects; it points to the chat. */
  empty: string;
  /** Button that opens the chat with `emptyQuestion` in the input field. */
  emptyAsk: string;
  emptyQuestion: string;
  /** Accessible name of the skill filter and its first button. */
  filter: string;
  all: string;
  /** Invisible confirmation of a selected skill with the number of matching projects. */
  filtered: (skill: string, count: number) => string;
  /** Prefix of the skills of a project. */
  skills: string;
  /** Visible text of the button that opens the detail panel. */
  details: string;
  /** Accessible name of that button with the title of the project. */
  detailsOf: (title: string) => string;
  /** Number of media on the cover ("4 Medien"). */
  mediaCount: (count: number) => string;
  /** Name of every kind of medium, on the cover, in the counter of the panel and in the note of a project without a picture. */
  kinds: Record<MediaKind, string>;
  /** Accessible name of the play button on the poster of a video in the list; it opens the panel. */
  watch: (title: string) => string;
  /** Label of the panel header ("Projekt · Atlas"). */
  panelLabel: (title: string) => string;
  close: string;
  closePanel: string;
  /** Counter of the media in the panel ("1 / 4 · Bild"). */
  position: (number: number, count: number, kind: string) => string;
  previous: string;
  next: string;
  /** Accessible name of the preview strip and of each of its entries. */
  strip: string;
  thumb: (number: number, count: number, kind: string) => string;
  /** Labels of the fields of the panel. */
  fields: { role: string; contribution: string; result: string; links: string };
  /** "Im Chat fragen" in the panel footer and the editable question it prepares. */
  ask: string;
  question: (title: string) => string;
  copy: string;
  copied: string;
  copyFailed: string;
  /** Accessible name of the code block with its language. */
  codeLabel: (language: string) => string;
  /** Surface of an embed before it is loaded: host, note and button. */
  embedFrom: (host: string) => string;
  embedNote: string;
  load: string;
  /** Link that opens the embedded page in a new tab instead. */
  openPage: (host: string) => string;
  /** Invisible addition to links that open in a new tab. */
  newTab: string;
}

/** Texts of the journey. */
export interface JourneyTexts {
  eyebrow: string;
  title: string;
  lead: string;
  play: string;
  pause: string;
  /** Label of every AI image. */
  aiImage: string;
  kinds: Record<StationKind, string>;
  /** Addition to the label of an ongoing station. */
  today: string;
  /** Years of an ongoing station. */
  since: (year: string) => string;
  /** Prefix of the skills of a station. */
  skills: string;
  /** Link of the active station that prepares a question about it. */
  askAbout: string;
  stationQuestion: (title: string) => string;
  /** Accessible name of the dot of a station. */
  dot: (number: number, count: number, title: string) => string;
  /** Accessible name of the list of stations. */
  stations: string;
  /** Alternative text of a station image, only for an approved display name. */
  imageAlt: (name: string, title: string) => string;
}

const COUNT_WORDS_DE = ["Eine", "Zwei", "Drei"];
const COUNT_WORDS_EN = ["One", "Two", "Three"];

/** Number word for one to three, as in the design ("Drei Stärken, belegt"); larger numbers stay digits. */
function countWord(words: readonly string[], count: number): string {
  return words[count - 1] ?? String(count);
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
    profile: {
      neutralHeading: "Profil",
      ask: "Im Chat fragen",
      question: "Wer steckt hinter dieser Seite?",
      factsLabel: "Eckdaten",
      facts: { role: "Zielrolle", available: "Verfügbar", workMode: "Arbeitsweise", languages: "Sprachen" },
      strengths: (count) => `${countWord(COUNT_WORDS_DE, count)} ${count === 1 ? "Stärke" : "Stärken"}, belegt`,
      samples: (count) => `${countWord(COUNT_WORDS_DE, count)} ${count === 1 ? "Arbeitsprobe" : "Arbeitsproben"}`,
      evidence: (project) => `Beleg: ${project}`,
      evidenceQuestion: (strength, project) => `Wie zeigt sich „${strength}“ bei ${project}?`,
      sampleQuestion: (title) => `Wie wurde das Projekt „${title}“ umgesetzt?`,
      sampleAsk: "Wie wurde dieses Projekt umgesetzt?",
      details: { role: "Meine Rolle", contribution: "Mein Beitrag", result: "Ergebnis" },
      source: (host) => `Quelle: ${host}`,
      newTab: "öffnet in einem neuen Tab",
      prepare: "Frage im Chat vorbereiten",
    },
    journey: {
      eyebrow: "Profil · Meine Reise",
      title: "Von der Schule bis heute",
      lead: "Abschluss, Studium und alle Stationen danach.",
      play: "Zeitraffer",
      pause: "Pause",
      aiImage: "KI-Bild",
      kinds: { school: "Schule · Abschluss", study: "Studium", apprenticeship: "Ausbildung", job: "Beruf" },
      today: "Heute",
      since: (year) => `seit ${year}`,
      skills: "Fähigkeiten",
      askAbout: "Frag mich dazu",
      stationQuestion: (title) => `Erzähl mir mehr über deine Station „${title}“.`,
      dot: (number, count, title) => `Station ${number} von ${count}: ${title}`,
      stations: "Stationen",
      imageAlt: (name, title) => `Porträt von ${name} in der Station ${title}`,
    },
    projects: {
      title: "Woran ich gearbeitet habe",
      lead: "Eine Auswahl mit Bildern, kurzen Erklärungen und Verweisen. Mehr dazu erzählt dir der Chat.",
      empty: "Hier stehen noch keine freigegebenen Projekte. Frag im Chat nach meiner Arbeit.",
      emptyAsk: "Im Chat fragen",
      emptyQuestion: "Woran hast du gearbeitet?",
      filter: "Projekte nach Fähigkeit filtern",
      all: "Alle",
      filtered: (skill, count) => `„${skill}“: ${count} ${count === 1 ? "Projekt" : "Projekte"}`,
      skills: "Fähigkeiten",
      details: "Details",
      detailsOf: (title) => `Details zu ${title}`,
      mediaCount: (count) => `${count} Medien`,
      kinds: { image: "Bild", gif: "GIF", video: "Video", code: "Code", embed: "Einbettung" },
      watch: (title) => `Video ansehen: ${title}`,
      panelLabel: (title) => `Projekt · ${title}`,
      close: "Schließen",
      closePanel: "Projektdetails schließen",
      position: (number, count, kind) => `${number} / ${count} · ${kind}`,
      previous: "Vorheriges Medium",
      next: "Nächstes Medium",
      strip: "Medien",
      thumb: (number, count, kind) => `Medium ${number} von ${count}: ${kind}`,
      fields: { role: "Meine Rolle", contribution: "Mein Beitrag", result: "Ergebnis", links: "Verweise" },
      ask: "Im Chat fragen",
      question: (title) => `Wie wurde das Projekt „${title}“ umgesetzt?`,
      copy: "Kopieren",
      copied: "Kopiert",
      copyFailed: "Kopieren nicht möglich",
      codeLabel: (language) => `Code: ${language}`,
      embedFrom: (host) => `von ${host}`,
      embedNote: "Fremder Inhalt. Er lädt erst nach einem Klick.",
      load: "Laden",
      openPage: (host) => `In neuem Tab öffnen: ${host}`,
      newTab: "öffnet in einem neuen Tab",
    },
    contact: {
      eyebrow: "Kontakt",
      title: "Schreib mir",
      intro: "Du willst mich kennenlernen? Hinterlass deine E‑Mail und eine Nachricht. Ich melde mich.",
      email: "E-Mail-Adresse",
      emailPlaceholder: "name@beispiel.de",
      message: "Nachricht",
      messagePlaceholder: "Worum geht es?",
      privacy: "Deine Angaben werden per E-Mail an mich gesendet, damit ich antworten kann.",
      privacyDetails: "Zum Schutz vor Massenversand begrenzt der Server Einsendungen kurzzeitig pro IP-Adresse. Dein Entwurf bleibt in diesem Tab. Die Anwendung protokolliert weder deine E-Mail-Adresse noch deine Nachricht.",
      send: "Nachricht senden",
      sending: "Wird gesendet …",
      again: "Erneut senden",
      another: "Weitere Nachricht schreiben",
      failed: "Nicht gesendet",
      invalidEmail: "Bitte gib eine gültige E-Mail-Adresse ein.",
      invalidMessage: "Bitte schreib eine Nachricht.",
      sent: "Gesendet",
      sentDetail: "Danke, deine Nachricht ist unterwegs.",
      confirmation: (email) => `Ich antworte dir an ${email}.`,
      limited: "Gerade kommen zu viele Nachrichten an. Bitte versuch es in ein paar Minuten noch einmal.",
      error: "Das Senden hat nicht geklappt. Dein Text bleibt erhalten.",
      noScript: "Das Formular braucht JavaScript.",
    },
    api: {
      searching: "Antwort wird vorbereitet …",
      errorText: "Die Antwort konnte gerade nicht erstellt werden. Der Chatverlauf wird nicht gespeichert.",
      noSourceText: "Dazu habe ich keine freigegebene Angabe.",
      origin: { faq: "Antwort aus den FAQ", model: "Antwort aus freigegebenen Quellen", sources: "Passende Quellen" },
      sourcesOnly: "Eine geprüfte Antwort in Worten gibt es dazu nicht. Diese freigegebenen Quellen kommen deiner Frage am nächsten:",
      direct: {
        greeting: "Hallo! Was möchtest du wissen?",
        thanks: "Gern geschehen! Wenn du noch etwas wissen möchtest, frag einfach weiter.",
        farewell: "Danke für deinen Besuch und bis bald! Wenn du später noch etwas wissen möchtest, frag gern wieder.",
        smalltalk: "Schön, mit dir zu plaudern!",
        offtopic: "Dafür fehlen mir aktuelle Daten oder die passenden Werkzeuge.",
        correction: "Danke für die Korrektur.",
        contact: "Unter Kontakt findest du das Formular. Hinterlass dort deine E-Mail-Adresse und eine Nachricht.",
      },
      approved: "Freigegeben",
      approvedSource: "Freigegebene Quelle",
      types: { profile: "Profil", station: "Station", skill: "Fähigkeit", project: "Projekt", faq: "FAQ" },
      period: (from, to) => (to === null ? `seit ${from}` : `${from} – ${to}`),
      placeholder: "Stell eine Frage …",
      privacy: "Kein Tracking. Fragen gehen nur an diese Website und werden nicht gespeichert.",
    },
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
    profile: {
      neutralHeading: "Profile",
      ask: "Ask in the chat",
      question: "Who is behind this site?",
      factsLabel: "Key facts",
      facts: { role: "Target role", available: "Available", workMode: "Way of working", languages: "Languages" },
      strengths: (count) => `${countWord(COUNT_WORDS_EN, count)} ${count === 1 ? "strength" : "strengths"}, with evidence`,
      samples: (count) => `${countWord(COUNT_WORDS_EN, count)} ${count === 1 ? "work sample" : "work samples"}`,
      evidence: (project) => `Evidence: ${project}`,
      evidenceQuestion: (strength, project) => `How does “${strength}” show at ${project}?`,
      sampleQuestion: (title) => `How was the project “${title}” built?`,
      sampleAsk: "How was this project built?",
      details: { role: "My role", contribution: "My contribution", result: "Result" },
      source: (host) => `Source: ${host}`,
      newTab: "opens in a new tab",
      prepare: "Prepare a question in the chat",
    },
    journey: {
      eyebrow: "Profile · My journey",
      title: "From school to today",
      lead: "Graduation, studies and every station since.",
      play: "Time-lapse",
      pause: "Pause",
      aiImage: "AI image",
      kinds: { school: "School · Graduation", study: "Studies", apprenticeship: "Apprenticeship", job: "Work" },
      today: "Today",
      since: (year) => `since ${year}`,
      skills: "Skills",
      askAbout: "Ask me about it",
      stationQuestion: (title) => `Tell me more about your station “${title}”.`,
      dot: (number, count, title) => `Station ${number} of ${count}: ${title}`,
      stations: "Stations",
      imageAlt: (name, title) => `Portrait of ${name} at the station ${title}`,
    },
    projects: {
      title: "What I have worked on",
      lead: "A selection with pictures, short explanations and links. The chat tells you more.",
      empty: "There are no approved projects here yet. Ask about my work in the chat.",
      emptyAsk: "Ask in the chat",
      emptyQuestion: "What have you worked on?",
      filter: "Filter projects by skill",
      all: "All",
      filtered: (skill, count) => `“${skill}”: ${count} ${count === 1 ? "project" : "projects"}`,
      skills: "Skills",
      details: "Details",
      detailsOf: (title) => `Details of ${title}`,
      mediaCount: (count) => `${count} media`,
      kinds: { image: "Image", gif: "GIF", video: "Video", code: "Code", embed: "Embed" },
      watch: (title) => `Watch video: ${title}`,
      panelLabel: (title) => `Project · ${title}`,
      close: "Close",
      closePanel: "Close project details",
      position: (number, count, kind) => `${number} / ${count} · ${kind}`,
      previous: "Previous medium",
      next: "Next medium",
      strip: "Media",
      thumb: (number, count, kind) => `Medium ${number} of ${count}: ${kind}`,
      fields: { role: "My role", contribution: "My contribution", result: "Result", links: "Links" },
      ask: "Ask in the chat",
      question: (title) => `How was the project “${title}” built?`,
      copy: "Copy",
      copied: "Copied",
      copyFailed: "Copying not possible",
      codeLabel: (language) => `Code: ${language}`,
      embedFrom: (host) => `from ${host}`,
      embedNote: "Third-party content. It loads only after a click.",
      load: "Load",
      openPage: (host) => `Open in a new tab: ${host}`,
      newTab: "opens in a new tab",
    },
    contact: {
      eyebrow: "Contact",
      title: "Write to me",
      intro: "Want to get to know me? Leave your email and a message. I will get back to you.",
      email: "Email address",
      emailPlaceholder: "name@example.com",
      message: "Message",
      messagePlaceholder: "What is it about?",
      privacy: "Your details are sent to me by email so that I can reply.",
      privacyDetails: "To prevent bulk submissions, the server briefly limits submissions per IP address. Your draft stays in this tab. The application does not log your email address or message.",
      send: "Send message",
      sending: "Sending …",
      again: "Send again",
      another: "Write another message",
      failed: "Not sent",
      invalidEmail: "Please enter a valid email address.",
      invalidMessage: "Please write a message.",
      sent: "Sent",
      sentDetail: "Thank you, your message is on its way.",
      confirmation: (email) => `I will reply to ${email}.`,
      limited: "Too many messages right now. Please try again in a few minutes.",
      error: "Sending did not work. Your text is still here.",
      noScript: "The form needs JavaScript.",
    },
    api: {
      searching: "Preparing a reply …",
      errorText: "The answer could not be created right now. The chat history is not saved.",
      noSourceText: "I don’t have an approved source for that.",
      origin: { faq: "Answer from the FAQ", model: "Answer from approved sources", sources: "Matching sources" },
      sourcesOnly: "There is no verified answer in words for this. These approved sources come closest to your question:",
      direct: {
        greeting: "Hi! What would you like to know?",
        thanks: "You are welcome! If there is anything else you would like to know, just ask.",
        farewell: "Thanks for stopping by, and see you soon! If you would like to know more later, just ask again.",
        smalltalk: "It’s nice chatting with you!",
        offtopic: "I don’t have the live data or tools to answer that.",
        correction: "Thanks for the correction.",
        contact: "Use the form under Contact to leave your email address and a message.",
      },
      approved: "Approved",
      approvedSource: "Approved source",
      types: { profile: "Profile", station: "Station", skill: "Skill", project: "Project", faq: "FAQ" },
      period: (from, to) => (to === null ? `since ${from}` : `${from} – ${to}`),
      placeholder: "Ask a question …",
      privacy: "No tracking. Questions go to this website only and are not saved.",
    },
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
