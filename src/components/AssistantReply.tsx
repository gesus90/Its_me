import { demoAnswer, splitCitations, type AssistantMessage } from "../chat";
import type { DemoAnswer } from "../demoData";
import { useLanguage, useTexts } from "../texts";
import type { ActiveSource } from "./ChatView";
import { SparkIcon } from "./Icons";

interface AssistantReplyProps {
  message: AssistantMessage;
  /** Index of this answer's source that is open in the source panel, otherwise `null`. */
  activeSource: number | null;
  onRetry: (messageId: string) => void;
  onOpenSource: (source: ActiveSource) => void;
}

export function AssistantReply({ message, activeSource, onRetry, onOpenSource }: AssistantReplyProps) {
  const texts = useTexts();

  return (
    <article className={`a ${message.status}`} aria-label={texts.answer}>
      <div className="av" aria-hidden="true">
        <SparkIcon />
      </div>
      <div className="ab">
        <ReplyBody message={message} activeSource={activeSource} onRetry={onRetry} onOpenSource={onOpenSource} />
      </div>
    </article>
  );
}

function ReplyBody({ message, activeSource, onRetry, onOpenSource }: AssistantReplyProps) {
  const language = useLanguage();
  const texts = useTexts();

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
          {texts.searching}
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
        <p>{texts.errorText}</p>
        <button type="button" className="btn2" onClick={() => onRetry(message.id)}>
          {texts.retry}
        </button>
      </div>
    );
  }

  const answerId = message.answerId;
  if (answerId === null) {
    return (
      <div className="state notice">
        <p className="tag">{texts.noSource}</p>
        <p>{texts.noSourceText(message.question)}</p>
        <p className="muted">{texts.tryExample}</p>
      </div>
    );
  }

  return (
    <Answer
      answer={demoAnswer(language, answerId)}
      activeSource={activeSource}
      onOpen={(index) => onOpenSource({ messageId: message.id, answerId, index })}
    />
  );
}

interface AnswerProps {
  answer: DemoAnswer;
  activeSource: number | null;
  onOpen: (index: number) => void;
}

function Answer({ answer, activeSource, onOpen }: AnswerProps) {
  const texts = useTexts();

  return (
    <>
      <p className="tag">{texts.demoAnswer}</p>
      {answer.paragraphs.map((paragraph) => (
        <p key={paragraph}>
          {splitCitations(paragraph).map((part, position) =>
            part.kind === "text" ? (
              part.text
            ) : (
              <button
                key={position}
                type="button"
                className={part.index === activeSource ? "cite on" : "cite"}
                aria-label={texts.citation(part.index + 1, answer.sources[part.index].title)}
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
          {answer.sources.map((source, index) => (
            <li key={source.id}>
              <button type="button" className={index === activeSource ? "sc on" : "sc"} aria-expanded={index === activeSource} onClick={() => onOpen(index)}>
                <span className="cat">
                  {index + 1} · {source.category}
                </span>
                <b>{source.title}</b>
                <span className="ex">{source.excerpt}</span>
                <span className="ok">{texts.approvedDemo}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
