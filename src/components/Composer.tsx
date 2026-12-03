import { useId, useState, type FormEvent, type RefObject } from "react";
import { DEMO_MODE_LABELS, type DemoMode } from "../chat";
import { LockIcon, SendIcon } from "./Icons";

interface ComposerProps {
  busy: boolean;
  /**
   * `false` until React has hydrated the prerendered HTML. The input stays disabled until then because the form would
   * otherwise be submitted without a script and change the page address.
   */
  ready: boolean;
  demoMode: DemoMode;
  onSubmit: (question: string) => void;
  /** Reference to the input so the app can move focus there. */
  inputRef: RefObject<HTMLInputElement | null>;
}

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

export function Composer({ busy, ready, demoMode, onSubmit, inputRef }: ComposerProps) {
  const [value, setValue] = useState("");
  const [caret, setCaret] = useState<CaretPosition | null>(null);
  const inputId = useId();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit(value);
    setValue("");
    // Clearing the field moves the insertion point to the start without the browser firing a selection event.
    setCaret((current) => (current === null ? null : { index: 0, scroll: 0 }));
  }

  return (
    <div className="composer">
      <form className={busy ? "cm busy" : "cm"} onSubmit={submit}>
        <label htmlFor={inputId} className="sr-only">
          Frage stellen
        </label>
        <div className="field">
          <input
            ref={inputRef}
            id={inputId}
            type="text"
            autoComplete="off"
            disabled={!ready}
            placeholder="Stell eine Frage zur Demo …"
            value={value}
            onChange={(event) => {
              setValue(event.target.value);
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
        <button type="submit" className="send" aria-label="Frage senden" disabled={busy || value.trim() === ""}>
          <SendIcon />
        </button>
      </form>
      <div className="foot">
        <p className="privacy">
          <LockIcon />
          Kein Tracking. Der Chatverlauf wird nicht gespeichert.
        </p>
        <p className="legal">
          <a href="#impressum">Impressum</a>
          <a href="#datenschutz">Datenschutz</a>
          {ready && demoMode !== "normal" && <span className="mode">Demo-Zustand: {DEMO_MODE_LABELS[demoMode]}</span>}
        </p>
      </div>
    </div>
  );
}
