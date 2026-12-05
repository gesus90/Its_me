import { demoAnswer, splitCitations, type AssistantMessage, type ChatMessage } from "../chat";
import type { ApiAnswer, ChatMode } from "../chatApi";
import type { DemoSource } from "../demoData";
import type { Language } from "../language";
import { useLanguage, useTexts, type UiTexts } from "../texts";
import type { ActiveSource } from "./ChatView";
import { SparkIcon } from "./Icons";

interface AssistantReplyProps {
  message: AssistantMessage;
  /** Where answers come from; with the chat API the states name the approved sources instead of the demo. */
  chatMode: ChatMode;
  /** Index of this answer's source that is open in the source panel, otherwise `null`. */
  activeSource: number | null;
  onRetry: (messageId: string) => void;
  onOpenSource: (source: ActiveSource) => void;
}

/**
 * Sources of an answer as the cards and the source panel show them: those of the demo answer in the visible language,
 * or those of the chat API with the category of their type and, for a station, its period before the excerpt.
 */
export function answerSources(message: AssistantMessage, language: Language, texts: UiTexts): DemoSource[] {
  if (message.api !== null) return message.api.sources.map((source) => apiSource(source, texts));
  return message.answerId === null ? [] : demoAnswer(language, message.answerId).sources;
}

/** Sources of the answer with this ID for the source panel; none if there is no such answer. */
export function panelSources(messages: ChatMessage[], messageId: string, language: Language, texts: UiTexts): DemoSource[] {
  const message = messages.find((entry): entry is AssistantMessage => entry.role === "assistant" && entry.id === messageId);
  return message === undefined ? [] : answerSources(message, language, texts);
}

function apiSource(source: ApiAnswer["sources"][number], texts: UiTexts): DemoSource {
  const period = source.period === null ? null : texts.api.period(source.period.from, source.period.to);
  return { id: source.id, category: texts.api.types[source.type], title: source.title, excerpt: [period, source.excerpt].filter((part) => part !== null && part !== "").join(" · "), body: source.body };
}

export function AssistantReply({ message, chatMode, activeSource, onRetry, onOpenSource }: AssistantReplyProps) {
  const texts = useTexts();

  return (
    <article className={`a ${message.status}`} aria-label={texts.answer}>
      <div className="av" aria-hidden="true">
        <SparkIcon />
      </div>
      <div className="ab">
        <ReplyBody message={message} chatMode={chatMode} activeSource={activeSource} onRetry={onRetry} onOpenSource={onOpenSource} />
      </div>
    </article>
  );
}

function ReplyBody({ message, chatMode, activeSource, onRetry, onOpenSource }: AssistantReplyProps) {
  const language = useLanguage();
  const texts = useTexts();
  const api = chatMode === "api";

  if (message.status === "loading") {
    return (
      <div className="state">
        <p className="tag">{texts.loading}</p>
        <p className="status">
          <span className="dots" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          {api ? texts.api.searching : texts.searching}
        </p>
        <div className="skel" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
        <div className="skel-src" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
      </div>
    );
  }

  if (message.status === "error") {
    return (
      <div className="state notice">
        <p className="tag">{texts.error}</p>
        <p>{api ? texts.api.errorText : texts.errorText}</p>
        <button type="button" className="btn2" onClick={() => onRetry(message.id)}>
          {texts.retry}
        </button>
      </div>
    );
  }

  const open = (index: number) => onOpenSource({ messageId: message.id, index });
  if (message.api !== null) {
    const answer = message.api;
    const paragraphs = answer.origin === "sources" ? [texts.api.sourcesOnly] : answer.paragraphs;
    return (
      // The answer stays in the language of the question, also after a switch; `lang` lets screen readers follow it.
      <div lang={message.language}>
        <Answer tag={texts.api.origin[answer.origin]} paragraphs={paragraphs} sources={answerSources(message, language, texts)} approved={texts.api.approved} activeSource={activeSource} onOpen={open} />
      </div>
    );
  }

  const answerId = message.answerId;
  if (answerId === null) {
    return (
      <div className="state notice">
        <p className="tag">{texts.noSource}</p>
        <p>{api ? texts.api.noSourceText(message.question) : texts.noSourceText(message.question)}</p>
        <p className="muted">{api ? texts.api.rephrase : texts.tryExample}</p>
      </div>
    );
  }

  const demo = demoAnswer(language, answerId);
  return <Answer tag={texts.demoAnswer} paragraphs={demo.paragraphs} sources={demo.sources} approved={texts.approvedDemo} activeSource={activeSource} onOpen={open} />;
}

interface AnswerProps {
  /** Status tag above the answer: demo answer or the origin of an answer of the chat API. */
  tag: string;
  paragraphs: string[];
  sources: DemoSource[];
  /** Label of the approval on every source card. */
  approved: string;
  activeSource: number | null;
  onOpen: (index: number) => void;
}

function Answer({ tag, paragraphs, sources, approved, activeSource, onOpen }: AnswerProps) {
  const texts = useTexts();

  return (
    <>
      <p className="tag">{tag}</p>
      {paragraphs.map((paragraph) => (
        <p key={paragraph}>
          {splitCitations(paragraph).map((part, position) =>
            // A marker without a source, for example a number in brackets in an approved FAQ text, stays plain text.
            part.kind === "text" || sources[part.index] === undefined ? (
              part.kind === "text" ? part.text : `[${part.index + 1}]`
            ) : (
              <button
                key={position}
                type="button"
                className={part.index === activeSource ? "cite on" : "cite"}
                aria-label={texts.citation(part.index + 1, sources[part.index].title)}
                onClick={() => onOpen(part.index)}
              >
                {part.index + 1}
              </button>
            ),
          )}
        </p>
      ))}
      <div className="t">
        <p className="tag">{texts.sources}</p>
        <ul className="cards">
          {sources.map((source, index) => (
            <li key={source.id}>
              <button type="button" className={index === activeSource ? "sc on" : "sc"} aria-expanded={index === activeSource} onClick={() => onOpen(index)}>
                <span className="cat">
                  {index + 1} · {source.category}
                </span>
                <b>{source.title}</b>
                <span className="ex">{source.excerpt}</span>
                <span className="ok">{approved}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
