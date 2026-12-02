import type { SectionContent } from "../demoData";

interface SectionViewProps {
  section: SectionContent;
  busy: boolean;
  onAsk: (question: string) => void;
}

export function SectionView({ section, busy, onAsk }: SectionViewProps) {
  const headingId = `${section.id}-title`;

  return (
    <section className="sec" aria-labelledby={headingId}>
      <p className="eyebrow">{section.eyebrow}</p>
      <h1 id={headingId}>{section.title}</h1>
      <p className="lead">{section.text}</p>
      <ul className="cards">
        {section.items.map((item) => (
          <li key={item.title} className="sc">
            <b>{item.title}</b>
            <span className="ex">{item.text}</span>
          </li>
        ))}
      </ul>
      <button type="button" className="btn2 ask" disabled={busy} onClick={() => onAsk(section.question)}>
        Im Chat fragen: {section.question}
      </button>
    </section>
  );
}
