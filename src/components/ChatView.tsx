import { remainingSuggestions, type ChatMessage } from "../chat";
import { DEMO_ANSWERS, USES_DEMO_DATA, type DemoSource } from "../demoData";
import { AssistantReply } from "./AssistantReply";
import { HeroPills } from "./HeroPills";
import { Suggestions } from "./Suggestions";

/** Die im Quellenpanel geöffnete Quelle: Antwort und Position der Quelle. */
export interface ActiveSource {
  messageId: string;
  index: number;
}

interface ChatViewProps {
  messages: ChatMessage[];
  busy: boolean;
  activeSource: ActiveSource | null;
  onAsk: (question: string) => void;
  onRetry: (messageId: string) => void;
  onOpenSource: (messageId: string, sources: DemoSource[], index: number) => void;
}

export function ChatView({ messages, busy, activeSource, onAsk, onRetry, onOpenSource }: ChatViewProps) {
  if (messages.length === 0) {
    return (
      <section className="hero" aria-labelledby="hero-title">
        <HeroPills demo={USES_DEMO_DATA} />
        <h1 id="hero-title">
          Frag <span className="spec">mich</span>, was du wissen möchtest.
        </h1>
        <p className="lead">Diese Startseite antwortet als Chat. Im Prototyp stammen Fragen, Antworten und Quellen aus Beispieldaten.</p>
        <p className="nojs note">Der Chat braucht JavaScript. Profil, Projekte, Erfahrungen und Kontakt stehen weiter unten auf dieser Seite.</p>
        {/* Die Karten tragen eigene Etiketten; die Überschrift bleibt nur für Screenreader. */}
        <Suggestions title="Beispielfragen" titleHidden answers={DEMO_ANSWERS.slice(0, 3)} onAsk={onAsk} />
      </section>
    );
  }

  const suggestions = remainingSuggestions(messages);

  return (
    <>
      <h1 className="sr-only">Chat</h1>
      <div className="log" role="log" aria-label="Chatverlauf">
        {messages.map((message) =>
          message.role === "user" ? (
            <p key={message.id} className="u">
              {message.text}
            </p>
          ) : (
            <AssistantReply
              key={message.id}
              message={message}
              activeSource={activeSource?.messageId === message.id ? activeSource.index : null}
              onRetry={onRetry}
              onOpenSource={onOpenSource}
            />
          ),
        )}
      </div>
      {!busy && suggestions.length > 0 && <Suggestions title="Weitere Fragen" answers={suggestions} onAsk={onAsk} />}
    </>
  );
}
