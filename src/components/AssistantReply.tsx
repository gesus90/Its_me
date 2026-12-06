import { useState } from "react";
import { demoAnswer, splitCitations, type AssistantMessage, type ChatMessage } from "../chat";
import type { ApiAnswer, ChatMode } from "../chatApi";
import type { DemoSource } from "../demoData";
import type { Language } from "../language";
import { coverOf, findProject, projectMedia, stillOf, type CoverMedium, type Project } from "../projects";
import { useLanguage, useTexts, type UiTexts } from "../texts";
import type { ActiveSource } from "./ChatView";
import { SparkIcon } from "./Icons";

interface AssistantReplyProps {
  message: AssistantMessage;
  /** Where answers come from; with the chat API the states name the approved sources instead of the demo. */
  chatMode: ChatMode;
  /** Index of this answer's source that is open in the source panel, otherwise `null`. */
  activeSource: number | null;
  /** Projects shown on the site; a source of one of them opens its detail panel and may show its title picture. */
  projects: readonly Project[];
  /** ID of the project open in the detail panel, or `null`. */
  openProject: string | null;
  onRetry: (messageId: string) => void;
  onOpenSource: (source: ActiveSource) => void;
  onOpenProject: (id: string, trigger: HTMLElement) => void;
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

export function AssistantReply(props: AssistantReplyProps) {
  const texts = useTexts();

  return (
    <article className={`a ${props.message.status}`} aria-label={texts.answer}>
      <div className="av" aria-hidden="true">
        <SparkIcon />
      </div>
      <div className="ab">
        <ReplyBody {...props} />
      </div>
    </article>
  );
}

function ReplyBody({ message, chatMode, activeSource, projects, openProject, onRetry, onOpenSource, onOpenProject }: AssistantReplyProps) {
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

  // Fixed replies follow the visible language and make no claim that needs a citation.
  if (message.direct !== null) return <p>{texts.api.direct[message.direct]}</p>;

  const open = (index: number) => onOpenSource({ messageId: message.id, index });
  const links = { projects, openProject, onOpenProject };
  if (message.api !== null) {
    const answer = message.api;
    if (answer.origin === "general") {
      return <div lang={message.language}>{answer.paragraphs.map((text) => <p key={text}>{text}</p>)}</div>;
    }
    const paragraphs = answer.origin === "sources" ? [texts.api.sourcesOnly] : answer.paragraphs;
    return (
      // The answer stays in the language of the question, also after a switch; `lang` lets screen readers follow it.
      <div lang={message.language}>
        <Answer tag={texts.api.origin[answer.origin]} paragraphs={paragraphs} sources={answerSources(message, language, texts)} approved={texts.api.approved} activeSource={activeSource} onOpen={open} {...links} />
      </div>
    );
  }

  const answerId = message.answerId;
  if (answerId === null) {
    return (
      <div className="state notice">
        <p className="tag">{texts.noSource}</p>
        <p>{api ? texts.api.noSourceText : texts.noSourceText(message.question)}</p>
        {!api && <p className="muted">{texts.tryExample}</p>}
      </div>
    );
  }

  const demo = demoAnswer(language, answerId);
  return <Answer tag={texts.demoAnswer} paragraphs={demo.paragraphs} sources={demo.sources} approved={texts.approvedDemo} activeSource={activeSource} onOpen={open} {...links} />;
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
  projects: readonly Project[];
  openProject: string | null;
  onOpenProject: (id: string, trigger: HTMLElement) => void;
}

function Answer({ tag, paragraphs, sources, approved, activeSource, onOpen, projects, openProject, onOpenProject }: AnswerProps) {
  const texts = useTexts();
  // A source of a project shown on the site opens the same detail panel as the project list. A project that is only
  // approved for the chat is not among them and stays a text source in the source panel, without a picture.
  const linked = sources.map((source) => (source.project === undefined ? undefined : findProject(projects, source.project)));
  const isOn = (index: number) => {
    const project = linked[index];
    return project === undefined ? index === activeSource : project.id === openProject;
  };
  const openIndex = (index: number, trigger: HTMLElement) => {
    const project = linked[index];
    if (project === undefined) onOpen(index);
    else onOpenProject(project.id, trigger);
  };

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
                className={isOn(part.index) ? "cite on" : "cite"}
                aria-label={texts.citation(part.index + 1, sources[part.index].title)}
                onClick={(event) => openIndex(part.index, event.currentTarget)}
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
          {sources.map((source, index) => {
            const project = linked[index];
            const cover = project === undefined ? undefined : coverOf(projectMedia(project));
            return (
              <li key={source.id}>
                <button type="button" className={isOn(index) ? "sc on" : "sc"} aria-expanded={isOn(index)} onClick={(event) => openIndex(index, event.currentTarget)}>
                  {cover !== undefined && <SourceCover medium={cover} />}
                  <span className="cat">
                    {index + 1} · {source.category}
                  </span>
                  <b>{source.title}</b>
                  <span className="ex">{source.excerpt}</span>
                  <span className="ok">{approved}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </>
  );
}

/** Title picture of a project on its source card; decorative next to the title, and omitted if it cannot be loaded. */
function SourceCover({ medium }: { medium: CoverMedium }) {
  const [broken, setBroken] = useState(false);
  return broken ? null : <img className="sc-cover" src={stillOf(medium)} alt="" onError={() => setBroken(true)} />;
}
