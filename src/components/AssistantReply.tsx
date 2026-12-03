import { splitCitations, type AssistantMessage } from "../chat";
import type { DemoAnswer, DemoSource } from "../demoData";
import { SparkIcon } from "./Icons";

interface AssistantReplyProps {
  message: AssistantMessage;
  /** Index of this answer's source that is open in the source panel, otherwise `null`. */
  activeSource: number | null;
  onRetry: (messageId: string) => void;
  onOpenSource: (messageId: string, sources: DemoSource[], index: number) => void;
}

export function AssistantReply({ message, activeSource, onRetry, onOpenSource }: AssistantReplyProps) {
  return (
    <article className={`a ${message.status}`} aria-label="Antwort">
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
  if (message.status === "loading") {
    return (
      <div className="state">
        <p className="tag">Lädt</p>
        <p className="status">
          <span className="dots" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          Durchsuche die freigegebenen Demo-Quellen …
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
        <p className="tag">Fehler</p>
        <p>Die Demo-Antwort konnte nicht geladen werden. Es wurden keine Daten gesendet oder gespeichert.</p>
        <button type="button" className="btn2" onClick={() => onRetry(message.id)}>
          Erneut versuchen
        </button>
      </div>
    );
  }

  const answer = message.answer;
  if (answer === null) {
    return (
      <div className="state notice">
        <p className="tag">Keine passende Quelle</p>
        <p>Zu „{message.question}“ gibt es in den freigegebenen Demo-Quellen keine passende Quelle. Ohne Quelle gibt es keine Antwort.</p>
        <p className="muted">Probiere eine der Beispielfragen.</p>
      </div>
    );
  }

  return <Answer answer={answer} activeSource={activeSource} onOpen={(index) => onOpenSource(message.id, answer.sources, index)} />;
}

interface AnswerProps {
  answer: DemoAnswer;
  activeSource: number | null;
  onOpen: (index: number) => void;
}

function Answer({ answer, activeSource, onOpen }: AnswerProps) {
  return (
    <>
      <p className="tag">Demo-Antwort</p>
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
                aria-label={`Quelle ${part.index + 1}: ${answer.sources[part.index].title}`}
                onClick={() => onOpen(part.index)}
              >
                {part.index + 1}
              </button>
            ),
          )}
        </p>
      ))}
      <div className="t">
        <p className="tag">Quellen</p>
        <ul className="cards">
          {answer.sources.map((source, index) => (
            <li key={source.id}>
              <button type="button" className={index === activeSource ? "sc on" : "sc"} aria-expanded={index === activeSource} onClick={() => onOpen(index)}>
                <span className="cat">
                  {index + 1} · {source.category}
                </span>
                <b>{source.title}</b>
                <span className="ex">{source.excerpt}</span>
                <span className="ok">Freigegeben · Demo</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
