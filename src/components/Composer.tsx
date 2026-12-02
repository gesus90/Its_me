import { useId, useState, type FormEvent, type RefObject } from "react";
import { DEMO_MODE_LABELS, type DemoMode } from "../chat";
import { SendIcon } from "./Icons";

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

export function Composer({ busy, ready, demoMode, onSubmit, inputRef }: ComposerProps) {
  const [value, setValue] = useState("");
  const inputId = useId();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit(value);
    setValue("");
  }

  return (
    <div className="composer">
      <p className="hint">
        <span className="dot" aria-hidden="true" />
        Antworten nur aus freigegebenen Quellen
      </p>
      <form className="cm" onSubmit={submit}>
        <label htmlFor={inputId} className="sr-only">
          Frage stellen
        </label>
        <input
          ref={inputRef}
          id={inputId}
          type="text"
          autoComplete="off"
          disabled={!ready}
          placeholder="Stell eine Frage zur Demo …"
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
        <button type="submit" className="send" aria-label="Frage senden" disabled={busy || value.trim() === ""}>
          <SendIcon />
        </button>
      </form>
      <p className="foot">
        <span>Kein Tracking. Der Chatverlauf wird nicht gespeichert.</span>
        <a href="#impressum">Impressum</a>
        <a href="#datenschutz">Datenschutz</a>
        {ready && demoMode !== "normal" && <span className="mode">Demo-Zustand: {DEMO_MODE_LABELS[demoMode]}</span>}
      </p>
    </div>
  );
}
