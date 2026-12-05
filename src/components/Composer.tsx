import { useId, useState, type FormEvent, type ReactNode, type RefObject } from "react";
import type { DemoMode } from "../chat";
import type { ChatMode } from "../chatApi";
import { useTexts } from "../texts";
import { LockIcon, SendIcon } from "./Icons";

interface ComposerProps {
  busy: boolean;
  /**
   * `false` until React has hydrated the prerendered HTML. The input stays disabled until then because the form would
   * otherwise be submitted without a script and change the page address.
   */
  ready: boolean;
  demoMode: DemoMode;
  /** Where answers come from; with the chat API the placeholder and the privacy note no longer speak of the demo. */
  chatMode: ChatMode;
  onSubmit: (question: string) => void;
  /** Text of the input field; the app holds it so the profile can prepare a question in it. */
  value: string;
  onValueChange: (value: string) => void;
  /** Reference to the input so the app can move focus there. */
  inputRef: RefObject<HTMLInputElement | null>;
  /** Language switch next to the footer links; the stylesheet shows it there only below 700px app width. */
  languageSwitch: ReactNode;
  /**
   * `true` in the chat view. The other views have no input: field, send button and the privacy sentence about the
   * questions are not rendered there, take no room and are no tab stops, while the footer links and the language switch
   * stay. The text of the field lives in the app, so an unsent draft is back when the chat is shown again.
   */
  showInput: boolean;
}

type QuestionFormProps = Pick<ComposerProps, "busy" | "ready" | "chatMode" | "onSubmit" | "value" | "onValueChange" | "inputRef">;

/** Position of the custom text caret: character index in the field and horizontal scroll of the field in pixels. */
interface CaretPosition {
  index: number;
  scroll: number;
}

/**
 * Determines where the custom text caret should be. Without focus there is no caret, and with selected text the browser
 * shows the selection, so the caret is omitted as well.
 */
function caretOf(field: HTMLInputElement): CaretPosition | null {
  const { selectionStart, selectionEnd } = field;
  if (field.ownerDocument.activeElement !== field || selectionStart === null || selectionStart !== selectionEnd) return null;
  return { index: selectionStart, scroll: field.scrollLeft };
}

/**
 * Input field and send button. The caret lives here, so it starts without a caret whenever the chat shows the field
 * again, even if the field lost its focus by disappearing rather than through a blur event.
 */
function QuestionForm({ busy, ready, chatMode, onSubmit, value, onValueChange, inputRef }: QuestionFormProps) {
  const texts = useTexts();
  const [caret, setCaret] = useState<CaretPosition | null>(null);
  const inputId = useId();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit(value);
    onValueChange("");
    // Clearing the field moves the insertion point to the start without the browser firing a selection event.
    setCaret((current) => (current === null ? null : { index: 0, scroll: 0 }));
  }

  return (
    <form className={busy ? "cm busy" : "cm"} onSubmit={submit}>
      <label htmlFor={inputId} className="sr-only">
        {texts.questionLabel}
      </label>
      <div className="field">
        <input
          ref={inputRef}
          id={inputId}
          type="text"
          autoComplete="off"
          disabled={!ready}
          placeholder={chatMode === "api" ? texts.api.placeholder : texts.placeholder}
          value={value}
          onChange={(event) => {
            onValueChange(event.target.value);
            setCaret(caretOf(event.target));
          }}
          onFocus={(event) => setCaret(caretOf(event.currentTarget))}
          onSelect={(event) => setCaret(caretOf(event.currentTarget))}
          onScroll={(event) => setCaret(caretOf(event.currentTarget))}
          onBlur={() => setCaret(null)}
        />
        {/* The native text caret cannot carry a gradient. The browser therefore draws it invisibly, and this caret
            takes its place: behind an invisible copy of the text up to the insertion point. */}
        {caret !== null && (
          <span className="caret-line" aria-hidden="true">
            <span className="caret-track" style={{ transform: `translateX(${-caret.scroll}px)` }}>
              <span className="caret-text">{value.slice(0, caret.index)}</span>
              {/* A new key restarts the blinking so the caret stays visible while typing and moving. */}
              <span key={caret.index} className="caret" />
            </span>
          </span>
        )}
      </div>
      <button type="submit" className="send" aria-label={texts.send} disabled={busy || value.trim() === ""}>
        <SendIcon />
      </button>
    </form>
  );
}

export function Composer({ busy, ready, demoMode, chatMode, onSubmit, value, onValueChange, inputRef, languageSwitch, showInput }: ComposerProps) {
  const texts = useTexts();

  return (
    <div className="composer">
      {showInput && <QuestionForm busy={busy} ready={ready} chatMode={chatMode} onSubmit={onSubmit} value={value} onValueChange={onValueChange} inputRef={inputRef} />}
      <div className="foot">
        {/* The privacy sentence speaks of the questions typed into the field, so it appears only together with it. */}
        {showInput && (
          <p className="privacy">
            <LockIcon />
            {chatMode === "api" ? texts.api.privacy : texts.privacy}
          </p>
        )}
        <div className="legal">
          <a href="#impressum">{texts.legalNotice}</a>
          <a href="#datenschutz">{texts.privacyLink}</a>
          {languageSwitch}
          {ready && demoMode !== "normal" && <span className="mode">{texts.demoState(demoMode)}</span>}
        </div>
      </div>
    </div>
  );
}
