import { useId } from "react";
import type { DemoAnswer } from "../demoData";

interface SuggestionsProps {
  title: string;
  /** Hides the heading visually while keeping it for screen readers, e.g. when the cards already carry their own labels. */
  titleHidden?: boolean;
  answers: DemoAnswer[];
  onAsk: (question: string) => void;
}

export function Suggestions({ title, titleHidden = false, answers, onAsk }: SuggestionsProps) {
  const headingId = useId();

  return (
    <section className="sug" aria-labelledby={headingId}>
      <h2 id={headingId} className={titleHidden ? "sr-only" : "eyebrow"}>
        {title}
      </h2>
      <ul className="chips">
        {answers.map((answer) => (
          <li key={answer.id}>
            <button type="button" className="chip" onClick={() => onAsk(answer.question)}>
              <span className="cat">{answer.label}</span>
              <span className="q">{answer.question}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
