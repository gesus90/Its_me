import { useState } from "react";
import { SKILLS, STATIONS, WORK_SAMPLES, WORK_STATUS_LABELS, blocksForSkill, skillLabel } from "../experience";

interface ExperienceViewProps {
  busy: boolean;
  onAsk: (question: string) => void;
}

const QUESTION = "Woran arbeitest du gerade?";

/**
 * Interaktiver Lebenslauf. Die Auswahl einer Fähigkeit blendet die Abschnitte der Arbeitsproben ein, die sie belegen.
 * Ohne JavaScript entfällt die Auswahl; alle Abschnitte stehen dann mit ihren Fähigkeiten im vorgerenderten HTML.
 */
export function ExperienceView({ busy, onAsk }: ExperienceViewProps) {
  const [skill, setSkill] = useState<string | null>(null);
  const samples = WORK_SAMPLES.map((sample) => ({ sample, blocks: blocksForSkill(sample, skill) })).filter((entry) => entry.blocks.length > 0);
  const shown = samples.reduce((sum, entry) => sum + entry.blocks.length, 0);

  return (
    <section className="sec exp" aria-labelledby="erfahrungen-title">
      <p className="eyebrow">Erfahrungen · Lebenslauf</p>
      <h1 id="erfahrungen-title">Erfahrungen</h1>
      <p className="lead">
        Lebenslauf mit Werdegang, Fähigkeiten und Arbeitsproben. Fähigkeiten stehen hier nicht als bloße Liste, sondern an den Arbeitsproben, an denen
        sie sich zeigen.
      </p>

      <h2 className="sub">Werdegang</h2>
      <ol className="stations">
        {STATIONS.map((station) => (
          <li key={station.id} className="sc">
            <span className="cat">{station.period}</span>
            <b>{station.title}</b>
            <span className="ex">{station.text}</span>
          </li>
        ))}
      </ol>

      <h2 className="sub">Fähigkeiten</h2>
      <div className="skills" role="group" aria-label="Arbeitsproben nach Fähigkeit filtern">
        <button type="button" className="skill" aria-pressed={skill === null} onClick={() => setSkill(null)}>
          Alle
        </button>
        {SKILLS.map((entry) => (
          <button
            key={entry.id}
            type="button"
            className="skill"
            aria-pressed={skill === entry.id}
            onClick={() => setSkill(skill === entry.id ? null : entry.id)}
          >
            {entry.label}
          </button>
        ))}
      </div>
      <p className="nojs skill-list">{`Gezeigt an den Arbeitsproben: ${SKILLS.map((entry) => entry.label).join(", ")}.`}</p>
      <p className="skill-hint" aria-live="polite">
        {skill === null
          ? "Wähle eine Fähigkeit, um nur die Abschnitte der Arbeitsproben zu sehen, die sie belegen."
          : `„${skillLabel(skill)}“ zeigt sich in ${shown} ${shown === 1 ? "Abschnitt" : "Abschnitten"} der Arbeitsproben.`}
      </p>

      <h2 className="sub">Arbeitsproben</h2>
      <ul className="samples">
        {samples.map(({ sample, blocks }) => (
          <li key={sample.id}>
            <article className="sample" aria-labelledby={`probe-${sample.id}`}>
              <p className="cat">{sample.eyebrow}</p>
              <h3 id={`probe-${sample.id}`}>{sample.title}</h3>
              <p className="ex">{sample.summary}</p>
              {blocks.map((block) => (
                <section key={block.id} className={`blk ${block.status}`} aria-labelledby={`probe-${sample.id}-${block.id}`}>
                  <h4 id={`probe-${sample.id}-${block.id}`}>{block.title}</h4>
                  <p className="tag">{WORK_STATUS_LABELS[block.status]}</p>
                  {block.paragraphs.map((paragraph) => (
                    <p key={paragraph}>{paragraph}</p>
                  ))}
                  <p className="uses">
                    <span className="sr-only">Fähigkeiten: </span>
                    {block.skills.map((id) => (
                      <span key={id} className="use">
                        {skillLabel(id)}
                      </span>
                    ))}
                  </p>
                </section>
              ))}
            </article>
          </li>
        ))}
      </ul>
      <p className="more">Weitere Arbeitsproben folgen, sobald sie freigegeben sind.</p>

      <button type="button" className="btn2 ask" disabled={busy} onClick={() => onAsk(QUESTION)}>
        Im Chat fragen: {QUESTION}
      </button>
    </section>
  );
}
