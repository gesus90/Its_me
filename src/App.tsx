import { useCallback, useEffect, useRef, useState } from "react";
import { isPendingReply, resolveReply, type ChatMessage, type DemoMode } from "./chat";
import { Backdrop } from "./components/Backdrop";
import { ChatView, type ActiveSource } from "./components/ChatView";
import { Composer } from "./components/Composer";
import { Navigation } from "./components/Navigation";
import { SectionView } from "./components/SectionView";
import { SourcePanel } from "./components/SourcePanel";
import { SECTIONS, type DemoSource, type ViewId } from "./demoData";

export interface AppProps {
  /** Erzwungener Demo-Zustand, um Laden, keine passende Quelle und Fehler gezielt zu prüfen. */
  demoMode: DemoMode;
  /** Simulierte Antwortzeit der Demo in Millisekunden. */
  replyDelayMs?: number;
}

interface OpenSource extends ActiveSource {
  sources: DemoSource[];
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

  useEffect(() => {
    // Im Zustand „laden“ bleibt die Anfrage offen, damit sich die Ladeansicht in Ruhe prüfen lässt.
    if (pending === undefined || demoMode === "laden") return;
    const timer = window.setTimeout(() => {
      setMessages((current) => current.map((message) => (message.id === pending.id ? resolveReply(pending, demoMode) : message)));
    }, replyDelayMs);
    return () => window.clearTimeout(timer);
  }, [pending, demoMode, replyDelayMs]);

  useEffect(() => {
    // Die letzte Frage oben einblenden statt ans Ende zu springen, damit auch auf dem Handy der Anfang der Antwort sichtbar ist.
    const element = scroller.current;
    if (element === null) return;
    const questions = element.querySelectorAll<HTMLElement>(".u");
    const latest = questions.item(questions.length - 1);
    element.scrollTop = latest === null ? 0 : latest.offsetTop - 12;
  }, [messages]);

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
                {view === "chat" ? (
                  <ChatView
                    messages={messages}
                    busy={pending !== undefined}
                    activeSource={openSource}
                    onAsk={ask}
                    onRetry={retry}
                    onOpenSource={showSource}
                  />
                ) : (
                  <SectionView section={SECTIONS[view]} busy={pending !== undefined} onAsk={ask} />
                )}
              </div>
            </div>
            <div className="dock">
              <div className="col">
                <Composer busy={pending !== undefined} demoMode={demoMode} onSubmit={ask} inputRef={input} />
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
