import { useId, useState, type FormEvent, type RefObject } from "react";
import { DEMO_MODE_LABELS, type DemoMode } from "../chat";
import { LockIcon, SendIcon } from "./Icons";

interface ComposerProps {
  busy: boolean;
  /**
   * `false`, solange React das vorgerenderte HTML noch nicht übernommen hat. Das Eingabefeld bleibt bis dahin gesperrt,
   * weil das Formular sonst ohne Skript abgeschickt würde und die Adresse der Seite änderte.
   */
  ready: boolean;
  demoMode: DemoMode;
  onSubmit: (question: string) => void;
  /** Verweis auf das Eingabefeld, damit die App den Fokus dorthin legen kann. */
  inputRef: RefObject<HTMLInputElement | null>;
}

/** Lage des eigenen Textcursors: Zeichenposition im Feld und waagerechter Bildlauf des Felds in Pixeln. */
interface CaretPosition {
  index: number;
  scroll: number;
}

/**
 * Ermittelt, wo der eigene Textcursor stehen soll. Ohne Fokus gibt es keinen Cursor, und bei markiertem Text zeigt der
 * Browser die Markierung, der Cursor entfällt dann ebenfalls.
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
    // Das geleerte Feld setzt die Einfügemarke an den Anfang, ohne dass der Browser dafür ein Auswahlereignis meldet.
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
          {/* Ein Verlauf lässt sich dem nativen Textcursor nicht geben. Der Browser zeichnet ihn deshalb unsichtbar, und
              dieser Cursor steht an seiner Stelle: hinter einer unsichtbaren Kopie des Texts bis zur Einfügemarke. */}
          {caret !== null && (
            <span className="caret-line" aria-hidden="true">
              <span className="caret-track" style={{ transform: `translateX(${-caret.scroll}px)` }}>
                <span className="caret-text">{value.slice(0, caret.index)}</span>
                {/* Ein neuer Schlüssel startet das Blinken neu, damit der Cursor beim Tippen und Bewegen sichtbar bleibt. */}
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
