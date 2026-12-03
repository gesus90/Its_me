import { useId } from "react";
import type { DemoAnswer } from "../demoData";

interface SuggestionsProps {
  title: string;
  answers: DemoAnswer[];
  onAsk: (question: string) => void;
}

/** Further demo questions below the chat history ("Weitere Fragen"). */
export function Suggestions({ title, answers, onAsk }: SuggestionsProps) {
  const headingId = useId();

  return (
    <section className="sug" aria-labelledby={headingId}>
      <h2 id={headingId} className="eyebrow">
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
