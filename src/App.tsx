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
  /** Erzwungener Demo-Zustand, um Laden, keine passende Quelle und Fehler gezielt zu prüfen. */
  demoMode: DemoMode;
  /** Simulierte Antwortzeit der Demo in Millisekunden. */
  replyDelayMs?: number;
}

interface OpenSource extends ActiveSource {
  sources: DemoSource[];
}

function subscribeNever() {
  return () => {};
}

/**
 * `false` beim Vorrendern im Build und solange React das ausgelieferte HTML übernimmt, danach `true`. So stimmt das
 * erste Rendern im Browser mit dem vorgerenderten HTML überein, und alles, was vom Browser abhängt, folgt erst danach.
 */
function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );
}

function scrollToLatestQuestion(element: HTMLElement) {
  // Die letzte Frage oben einblenden statt ans Ende zu springen, damit auch auf dem Handy der Anfang der Antwort sichtbar ist.
  const questions = element.querySelectorAll<HTMLElement>(".u");
  const latest = questions.item(questions.length - 1);
  element.scrollTop = latest === null ? 0 : latest.offsetTop - 12;
}

export function App({ demoMode, replyDelayMs = 900 }: AppProps) {
  const [view, setView] = useState<ViewId>("chat");
  // Der Verlauf lebt nur im React-Zustand und verschwindet beim Neuladen; es gibt bewusst keine Speicherung.
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [openSource, setOpenSource] = useState<OpenSource | null>(null);
  const nextId = useRef(0);
  const scroller = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const pending = messages.find(isPendingReply);
  const hydrated = useHydrated();

  useEffect(() => {
    // Im Zustand „laden“ bleibt die Anfrage offen, damit sich die Ladeansicht in Ruhe prüfen lässt.
    if (pending === undefined || demoMode === "laden") return;
    const timer = window.setTimeout(() => {
      setMessages((current) => current.map((message) => (message.id === pending.id ? resolveReply(pending, demoMode) : message)));
    }, replyDelayMs);
    return () => window.clearTimeout(timer);
  }, [pending, demoMode, replyDelayMs]);

  useEffect(() => {
    // Alle Ansichten teilen sich einen Scrollbereich; ein Bereich beginnt deshalb immer oben statt an der Stelle des Chats.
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
    // Die Schaltfläche verschwindet mit dem Fehler; ohne neues Ziel landete der Tastaturfokus am Seitenanfang.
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
                {/* Alle Ansichten stehen im HTML, damit Profil, Projekte und Erfahrungen auch ohne JavaScript lesbar sind.
                    Mit JavaScript blendet das Stylesheet die nicht gewählten Ansichten aus; die Adresse bleibt dabei unverändert. */}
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
