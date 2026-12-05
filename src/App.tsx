import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { applyApiReply, chatHistory, isPendingReply, resolveReply, type ChatMessage, type DemoMode } from "./chat";
import { askChat, type ChatMode } from "./chatApi";
import { Backdrop } from "./components/Backdrop";
import { panelSources } from "./components/AssistantReply";
import { ChatView, type ActiveSource } from "./components/ChatView";
import { Composer } from "./components/Composer";
import { ExperienceView } from "./components/ExperienceView";
import { LanguageSwitch } from "./components/LanguageSwitch";
import { Navigation } from "./components/Navigation";
import { ProfileView } from "./components/ProfileView";
import { ProjectPanel } from "./components/ProjectPanel";
import { ProjectsView } from "./components/ProjectsView";
import { SectionView } from "./components/SectionView";
import { SourcePanel } from "./components/SourcePanel";
import { NAV_ITEMS, SECTIONS, type ViewId } from "./demoData";
import { browserStorage, storeLanguage, type Language } from "./language";
import { profileFor, type PublicProfile } from "./profile";
import { findProject, projectsFor, type Project } from "./projects";
import { documentText, type StartName } from "./startName";
import { LanguageContext, UI_TEXTS } from "./texts";

export interface AppProps {
  /** Forced demo state for testing loading, no matching source and error on purpose. */
  demoMode: DemoMode;
  /**
   * Language on load. In the build it is the language of the prerendered markup that the inline script has chosen
   * (`languageBootScript`), so that React hydrates the HTML without a mismatch.
   */
  language: Language;
  /**
   * Name of the person in the start page title. In the build it comes from the backend and is part of the prerendered
   * markup (`readStartName`), so that the title does not change while the page loads.
   */
  startName: StartName;
  /**
   * Address of the portrait between subtitle and input field. In the build it comes from `assets/` and is part of the
   * prerendered markup (`readPortrait`); without an image, and on the development server, there is none.
   */
  portrait?: string | null;
  /**
   * Public profile of a CV file of your own for the "Profil" view. In the build it comes from the backend and is part of
   * the prerendered markup (`readProfile`); without a file of your own, and on the development server, there is none and
   * the view shows the marked sample profile.
   */
  profile?: PublicProfile | null;
  /**
   * Approved projects of a CV file of your own for the "Projekte" view. Without a file of your own the view shows the
   * marked sample projects; with a file of your own but without approved projects it shows a neutral sentence with a
   * way to the chat. The build does not provide projects yet; the data model and its approvals follow separately.
   */
  projects?: Project[] | null;
  /**
   * Where answers come from: the demo answers in the browser, or the chat API of the same site with your own approved
   * sources. In the build it is part of the prerendered markup (`readChatMode`); on the development server it is the demo.
   */
  chatMode?: ChatMode;
  /** Asks the chat API; tests replace it instead of the network. */
  requestAnswer?: typeof askChat;
  /** Simulated demo response time in milliseconds. */
  replyDelayMs?: number;
}

function subscribeNever() {
  return () => {};
}

/**
 * `false` while prerendering in the build and while React hydrates the delivered HTML, `true` afterwards. This keeps
 * the first render in the browser identical to the prerendered HTML, and everything that depends on the browser
 * follows only afterwards.
 */
function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );
}

function scrollToLatestQuestion(element: HTMLElement) {
  // Scroll the latest question to the top instead of jumping to the end so the start of the answer stays visible on phones too.
  const questions = element.querySelectorAll<HTMLElement>(".u");
  const latest = questions.item(questions.length - 1);
  element.scrollTop = latest === null ? 0 : latest.offsetTop - 12;
}

/** The project open in the detail panel and the medium it opened with. */
interface OpenProject {
  id: string;
  medium: number;
}

export function App({ demoMode: requestedMode, language: initial, startName, portrait = null, profile = null, projects = null, chatMode = "demo", requestAnswer = askChat, replyDelayMs = 900 }: AppProps) {
  // The forced demo states belong to the demo answers; with the chat API every question gets its real answer.
  const demoMode = chatMode === "api" ? "normal" : requestedMode;
  const [language, setLanguage] = useState<Language>(initial);
  // Confirms a manual switch to screen readers; empty on load, so nothing is announced then.
  const [announcement, setAnnouncement] = useState("");
  const [view, setView] = useState<ViewId>("chat");
  // The history lives only in React state and disappears on reload; there is deliberately no persistence.
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [openSource, setOpenSource] = useState<ActiveSource | null>(null);
  const [openProject, setOpenProject] = useState<OpenProject | null>(null);
  // The button that opened the project panel; focus returns to it when the panel closes.
  const projectTrigger = useRef<HTMLElement | null>(null);
  // Text of the input field. It lives here so the profile can prepare a question in it without sending it, and so an
  // unsent draft survives the other views, which show no input field.
  const [draft, setDraft] = useState("");
  // Counts prepared questions; every new one moves focus to the end of the input field.
  const [prepared, setPrepared] = useState(0);
  const nextId = useRef(0);
  const scroller = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const pending = messages.find(isPendingReply);
  const hydrated = useHydrated();
  const projectContent = projectsFor(language, startName, projects);
  const shownProject = openProject === null ? undefined : findProject(projectContent.projects, openProject.id);

  useEffect(() => {
    // Document language, title and description follow the visible language. In the build the inline script has already
    // set them for the first paint; here they follow every switch without a reload.
    const { title, description } = documentText(language, startName);
    document.documentElement.lang = language;
    document.title = title;
    document.querySelector('meta[name="description"]')?.setAttribute("content", description);
  }, [language, startName]);

  useEffect(() => {
    // Exactly one request per pending question. A new attempt or leaving the page aborts it, and a late reply of an
    // aborted request changes nothing. The question takes the earlier exchanges of this tab along, so that a
    // follow-up can be understood; they come from the messages in memory and are stored nowhere.
    if (pending === undefined || chatMode !== "api") return;
    const controller = new AbortController();
    void requestAnswer(pending.question, pending.language, chatHistory(messages, pending.id), controller.signal).then((reply) => {
      if (controller.signal.aborted) return;
      setMessages((current) => current.map((message) => (message.id === pending.id ? applyApiReply(pending, reply) : message)));
    });
    return () => controller.abort();
  }, [pending, messages, chatMode, requestAnswer]);

  useEffect(() => {
    // In the "laden" state the request stays open so the loading view can be inspected at leisure.
    if (pending === undefined || chatMode === "api" || demoMode === "laden") return;
    const timer = window.setTimeout(() => {
      setMessages((current) => current.map((message) => (message.id === pending.id ? resolveReply(pending, demoMode) : message)));
    }, replyDelayMs);
    return () => window.clearTimeout(timer);
  }, [pending, chatMode, demoMode, replyDelayMs]);

  useEffect(() => {
    // All views share one scroll area, so a section always starts at the top instead of at the chat's scroll position.
    const element = scroller.current;
    if (element !== null && view !== "chat") element.scrollTop = 0;
  }, [view]);

  useEffect(() => {
    const element = scroller.current;
    if (element !== null && view === "chat") scrollToLatestQuestion(element);
  }, [messages, view]);

  useEffect(() => {
    // Only after the prepared question is in the field, so the insertion point lands at its end and it can be edited at once.
    const field = input.current;
    if (prepared === 0 || field === null) return;
    field.focus();
    field.setSelectionRange(field.value.length, field.value.length);
  }, [prepared]);

  function ask(question: string) {
    const text = question.trim();
    if (text === "" || pending !== undefined) return;
    nextId.current += 1;
    const id = String(nextId.current);
    setMessages((current) => [
      ...current,
      { id: `frage-${id}`, role: "user", text },
      { id: `antwort-${id}`, role: "assistant", question: text, status: "loading", attempt: 1, answerId: null, language, api: null, direct: null },
    ]);
    setView("chat");
    setOpenSource(null);
    setOpenProject(null);
  }

  function retry(messageId: string) {
    setMessages((current) =>
      current.map((message) =>
        message.id === messageId && message.role === "assistant" ? { ...message, status: "loading", attempt: message.attempt + 1 } : message,
      ),
    );
    // The button disappears with the error; without a new target, keyboard focus would land at the top of the page.
    input.current?.focus();
  }

  /** Opens the chat with a question in the input field. Nothing is sent; the visitor can edit or send it. */
  function prepareQuestion(question: string) {
    setDraft(question);
    setView("chat");
    setOpenSource(null);
    setOpenProject(null);
    setPrepared((count) => count + 1);
  }

  function selectView(next: ViewId) {
    setView(next);
    setOpenSource(null);
    setOpenProject(null);
  }

  /** Opens the detail panel of a project; the list, work samples of the profile and source cards all open the same one. */
  function showProject(id: string, medium: number, trigger: HTMLElement) {
    projectTrigger.current = trigger;
    setOpenSource(null);
    setOpenProject({ id, medium });
  }

  function showSource(source: ActiveSource) {
    setOpenProject(null);
    setOpenSource(source);
  }

  function chooseLanguage(next: Language) {
    // Only a manual choice is remembered, and only in this browser; it takes precedence over the locale on the next visit.
    storeLanguage(browserStorage(), next);
    if (next === language) return;
    setLanguage(next);
    setAnnouncement(UI_TEXTS[next].languageChanged);
  }

  const closeSource = useCallback(() => setOpenSource(null), []);
  const closeProject = useCallback(() => {
    setOpenProject(null);
    // Back to "Details" (or whatever opened the panel), so keyboard users continue where they were.
    projectTrigger.current?.focus();
  }, []);

  return (
    <LanguageContext.Provider value={language}>
      <div className={openSource === null && shownProject === undefined ? "app" : "app open"}>
        <Backdrop />
        <div className="frame">
          <div className="chat">
            <header className="top">
              <Navigation active={view} onSelect={selectView} />
              <LanguageSwitch placement="top" onSelect={chooseLanguage} />
            </header>
            <main className="main">
              <div className="scroll" ref={scroller}>
                <div className="col">
                  {/* All views are in the HTML so Profil, Projekte and Erfahrungen stay readable without JavaScript too.
                      With JavaScript the stylesheet hides the views that are not selected; the address stays unchanged. */}
                  {NAV_ITEMS[language].map((item) => (
                    <div key={item.id} className={item.id === view ? "view" : "view off"} data-view={item.id}>
                      {item.id === "chat" ? (
                        <ChatView
                          startName={startName}
                          portrait={portrait}
                          chatMode={chatMode}
                          messages={messages}
                          busy={pending !== undefined}
                          activeSource={openSource}
                          projects={projectContent.projects}
                          openProject={shownProject?.id ?? null}
                          onAsk={ask}
                          onRetry={retry}
                          onOpenSource={showSource}
                          onOpenProject={(id, trigger) => showProject(id, 0, trigger)}
                        />
                      ) : item.id === "erfahrungen" ? (
                        <ExperienceView busy={pending !== undefined} onAsk={ask} />
                      ) : item.id === "profil" ? (
                        <ProfileView
                          profile={profileFor(language, startName, profile)}
                          portrait={portrait}
                          approvedName={startName.kind === "approved" ? startName.displayName : null}
                          visible={view === "profil"}
                          projects={projectContent.projects}
                          openProject={shownProject?.id ?? null}
                          onPrefill={prepareQuestion}
                          onOpenProject={(id, trigger) => showProject(id, 0, trigger)}
                        />
                      ) : item.id === "projekte" ? (
                        <ProjectsView content={projectContent} openProject={shownProject?.id ?? null} onOpen={showProject} onPrefill={prepareQuestion} />
                      ) : (
                        <SectionView section={SECTIONS[language][item.id]} busy={pending !== undefined} onAsk={ask} />
                      )}
                    </div>
                  ))}
                </div>
              </div>
              <div className="dock">
                <div className="col">
                  <Composer
                    busy={pending !== undefined}
                    ready={hydrated}
                    demoMode={demoMode}
                    chatMode={chatMode}
                    onSubmit={ask}
                    value={draft}
                    onValueChange={setDraft}
                    inputRef={input}
                    languageSwitch={<LanguageSwitch placement="foot" onSelect={chooseLanguage} />}
                    showInput={view === "chat"}
                  />
                </div>
              </div>
            </main>
          </div>
          {openSource !== null && (
            <>
              <div className="scrim" aria-hidden="true" onClick={closeSource} />
              <SourcePanel
                sources={panelSources(messages, openSource.messageId, language, UI_TEXTS[language])}
                approved={chatMode === "api" ? UI_TEXTS[language].api.approvedSource : UI_TEXTS[language].approvedSource}
                index={openSource.index}
                onSelect={(index) => setOpenSource({ ...openSource, index })}
                onClose={closeSource}
              />
            </>
          )}
          {openProject !== null && shownProject !== undefined && (
            <>
              <div className="scrim" aria-hidden="true" onClick={closeProject} />
              <ProjectPanel key={shownProject.id} project={shownProject} initialMedium={openProject.medium} onClose={closeProject} onAsk={shownProject.chat ? prepareQuestion : null} />
            </>
          )}
        </div>
        <p className="sr-only" role="status" aria-live="polite">
          {announcement}
        </p>
      </div>
    </LanguageContext.Provider>
  );
}
