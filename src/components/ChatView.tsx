import { remainingSuggestions, type ChatMessage } from "../chat";
import { DEMO_ANSWERS, USES_DEMO_DATA } from "../demoData";
import { useLanguage, useTexts } from "../texts";
import { AssistantReply } from "./AssistantReply";
import { HeroPills } from "./HeroPills";
import { Suggestions } from "./Suggestions";

/** The source open in the source panel: answer, demo answer and index of the source. */
export interface ActiveSource {
  messageId: string;
  answerId: string;
  index: number;
}

interface ChatViewProps {
  messages: ChatMessage[];
  busy: boolean;
  activeSource: ActiveSource | null;
  onAsk: (question: string) => void;
  onRetry: (messageId: string) => void;
  onOpenSource: (source: ActiveSource) => void;
}

export function ChatView({ messages, busy, activeSource, onAsk, onRetry, onOpenSource }: ChatViewProps) {
  const language = useLanguage();
  const texts = useTexts();

  if (messages.length === 0) {
    return (
      <section className="hero" aria-labelledby="hero-title">
        <HeroPills demo={USES_DEMO_DATA} />
        <h1 id="hero-title">
          {texts.heroTitle.before}
          <span className="spec">{texts.heroTitle.highlight}</span>
          {texts.heroTitle.after}
        </h1>
        <p className="lead">{texts.heroLead}</p>
        <p className="nojs note">{texts.noScript}</p>
        {/* The cards carry their own labels; the heading remains for screen readers only. */}
        <Suggestions title={texts.examples} titleHidden answers={DEMO_ANSWERS[language].slice(0, 3)} onAsk={onAsk} />
      </section>
    );
  }

  const suggestions = remainingSuggestions(messages, language);

  return (
    <>
      <h1 className="sr-only">{texts.chatHeading}</h1>
      <div className="log" role="log" aria-label={texts.chatLog}>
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
      {!busy && suggestions.length > 0 && <Suggestions title={texts.moreQuestions} answers={suggestions} onAsk={onAsk} />}
    </>
  );
}
