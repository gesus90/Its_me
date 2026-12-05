import { remainingSuggestions, type ChatMessage } from "../chat";
import type { ChatMode } from "../chatApi";
import type { Project } from "../projects";
import type { StartName } from "../startName";
import { useLanguage, useTexts } from "../texts";
import { AssistantReply } from "./AssistantReply";
import { HeroPills } from "./HeroPills";
import { HeroPortrait } from "./HeroPortrait";
import { HeroTitle } from "./HeroTitle";
import { Suggestions } from "./Suggestions";

/** The source open in the source panel: answer and index of its source. */
export interface ActiveSource {
  messageId: string;
  index: number;
}

interface ChatViewProps {
  /** Name of the person in the title of the landing view. */
  startName: StartName;
  /** Address of the portrait between subtitle and input field, or `null` without an image. */
  portrait: string | null;
  /** Where answers come from. With the chat API there are no demo questions to suggest. */
  chatMode: ChatMode;
  messages: ChatMessage[];
  busy: boolean;
  activeSource: ActiveSource | null;
  /** Projects shown on the site; their source cards open the project detail panel. */
  projects: readonly Project[];
  /** ID of the project open in the detail panel, or `null`. */
  openProject: string | null;
  onAsk: (question: string) => void;
  onRetry: (messageId: string) => void;
  onOpenSource: (source: ActiveSource) => void;
  onOpenProject: (id: string, trigger: HTMLElement) => void;
}

export function ChatView({ startName, portrait, chatMode, messages, busy, activeSource, projects, openProject, onAsk, onRetry, onOpenSource, onOpenProject }: ChatViewProps) {
  const language = useLanguage();
  const texts = useTexts();

  if (messages.length === 0) {
    return (
      // Only pills, title and subtitle: the area down to the input field stays free unless the person provides a portrait.
      // The portrait belongs to the title block, so it disappears with it after the first question.
      <section className="hero" aria-labelledby="hero-title">
        <HeroPills sample={startName.kind === "example"} />
        <HeroTitle name={startName} />
        <p className="lead">{texts.heroLead}</p>
        {portrait !== null && <HeroPortrait src={portrait} name={startName} />}
        <p className="nojs note">{texts.noScript}</p>
      </section>
    );
  }

  // The demo questions belong to the fictional demo; with your own data the chat suggests none.
  const suggestions = chatMode === "api" ? [] : remainingSuggestions(messages, language);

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
              chatMode={chatMode}
              activeSource={activeSource?.messageId === message.id ? activeSource.index : null}
              projects={projects}
              openProject={openProject}
              onRetry={onRetry}
              onOpenSource={onOpenSource}
              onOpenProject={onOpenProject}
            />
          ),
        )}
      </div>
      {!busy && suggestions.length > 0 && <Suggestions title={texts.moreQuestions} answers={suggestions} onAsk={onAsk} />}
    </>
  );
}
