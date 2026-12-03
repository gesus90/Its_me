import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { isPendingReply, resolveReply, type ChatMessage, type DemoMode } from "./chat";
import { Backdrop } from "./components/Backdrop";
import { ChatView, type ActiveSource } from "./components/ChatView";
import { Composer } from "./components/Composer";
import { ExperienceView } from "./components/ExperienceView";
import { Navigation } from "./components/Navigation";
import { SectionView } from "./components/SectionView";
import { SourcePanel } from "./components/SourcePanel";
import { NAV_ITEMS, SECTIONS, type DemoSource, type ViewId } from "./demoData";

export interface AppProps {
  /** Forced demo state for testing loading, no matching source and error on purpose. */
  demoMode: DemoMode;
  /** Simulated demo response time in milliseconds. */
  replyDelayMs?: number;
}

interface OpenSource extends ActiveSource {
  sources: DemoSource[];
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

export function App({ demoMode, replyDelayMs = 900 }: AppProps) {
  const [view, setView] = useState<ViewId>("chat");
  // The history lives only in React state and disappears on reload; there is deliberately no persistence.
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [openSource, setOpenSource] = useState<OpenSource | null>(null);
  const nextId = useRef(0);
  const scroller = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const pending = messages.find(isPendingReply);
  const hydrated = useHydrated();

  useEffect(() => {
    // In the "laden" state the request stays open so the loading view can be inspected at leisure.
    if (pending === undefined || demoMode === "laden") return;
    const timer = window.setTimeout(() => {
      setMessages((current) => current.map((message) => (message.id === pending.id ? resolveReply(pending, demoMode) : message)));
    }, replyDelayMs);
    return () => window.clearTimeout(timer);
  }, [pending, demoMode, replyDelayMs]);

  useEffect(() => {
    // All views share one scroll area, so a section always starts at the top instead of at the chat's scroll position.
    const element = scroller.current;
    if (element !== null && view !== "chat") element.scrollTop = 0;
  }, [view]);

  useEffect(() => {
    const element = scroller.current;
    if (element !== null && view === "chat") scrollToLatestQuestion(element);
  }, [messages, view]);

  function ask(question: string) {
    const text = question.trim();
    if (text === "" || pending !== undefined) return;
    nextId.current += 1;
    const id = String(nextId.current);
    setMessages((current) => [
      ...current,
      { id: `frage-${id}`, role: "user", text },
      { id: `antwort-${id}`, role: "assistant", question: text, status: "loading", attempt: 1, answer: null },
    ]);
    setView("chat");
    setOpenSource(null);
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

  function selectView(next: ViewId) {
    setView(next);
    setOpenSource(null);
  }

  function showSource(messageId: string, sources: DemoSource[], index: number) {
    setOpenSource({ messageId, sources, index });
  }

  const closeSource = useCallback(() => setOpenSource(null), []);

  return (
    <div className={openSource === null ? "app" : "app open"}>
      <Backdrop />
      <div className="frame">
        <div className="chat">
          <header className="top">
            <Navigation active={view} onSelect={selectView} />
          </header>
          <main className="main">
            <div className="scroll" ref={scroller}>
              <div className="col">
                {/* All views are in the HTML so Profil, Projekte and Erfahrungen stay readable without JavaScript too.
                    With JavaScript the stylesheet hides the views that are not selected; the address stays unchanged. */}
                {NAV_ITEMS.map((item) => (
                  <div key={item.id} className={item.id === view ? "view" : "view off"} data-view={item.id}>
                    {item.id === "chat" ? (
                      <ChatView
                        messages={messages}
                        busy={pending !== undefined}
                        activeSource={openSource}
                        onAsk={ask}
                        onRetry={retry}
                        onOpenSource={showSource}
                      />
                    ) : item.id === "erfahrungen" ? (
                      <ExperienceView busy={pending !== undefined} onAsk={ask} />
                    ) : (
                      <SectionView section={SECTIONS[item.id]} busy={pending !== undefined} onAsk={ask} />
                    )}
                  </div>
                ))}
              </div>
            </div>
            <div className="dock">
              <div className="col">
                <Composer busy={pending !== undefined} ready={hydrated} demoMode={demoMode} onSubmit={ask} inputRef={input} />
              </div>
            </div>
          </main>
        </div>
        {openSource !== null && (
          <>
            <div className="scrim" aria-hidden="true" onClick={closeSource} />
            <SourcePanel
              sources={openSource.sources}
              index={openSource.index}
              onSelect={(index) => setOpenSource({ ...openSource, index })}
              onClose={closeSource}
            />
          </>
        )}
      </div>
    </div>
  );
}
