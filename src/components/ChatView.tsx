import { remainingSuggestions, type ChatMessage } from "../chat";
import type { StartName } from "../startName";
import { useLanguage, useTexts } from "../texts";
import { AssistantReply } from "./AssistantReply";
import { HeroPills } from "./HeroPills";
import { HeroTitle } from "./HeroTitle";
import { Suggestions } from "./Suggestions";

/** The source open in the source panel: answer, demo answer and index of the source. */
export interface ActiveSource {
  messageId: string;
  answerId: string;
  index: number;
}

interface ChatViewProps {
  /** Name of the person in the title of the landing view. */
  startName: StartName;
  messages: ChatMessage[];
  busy: boolean;
  activeSource: ActiveSource | null;
  onAsk: (question: string) => void;
  onRetry: (messageId: string) => void;
  onOpenSource: (source: ActiveSource) => void;
}

export function ChatView({ startName, messages, busy, activeSource, onAsk, onRetry, onOpenSource }: ChatViewProps) {
  const language = useLanguage();
  const texts = useTexts();

  if (messages.length === 0) {
    return (
      // Only pills, title and subtitle: the area down to the input field stays free.
      <section className="hero" aria-labelledby="hero-title">
        <HeroPills sample={startName.kind === "example"} />
        <HeroTitle name={startName} />
        <p className="lead">{texts.heroLead}</p>
        <p className="nojs note">{texts.noScript}</p>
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
