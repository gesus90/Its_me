import { useState } from "react";
import { EXPERIENCE_TEXTS, SKILLS, STATIONS, WORK_SAMPLES, WORK_STATUS_LABELS, blocksForSkill, skillLabel } from "../experience";
import { useLanguage, useTexts } from "../texts";

interface ExperienceViewProps {
  busy: boolean;
  onAsk: (question: string) => void;
}

/**
 * Interactive CV. Selecting a skill shows the work sample sections that demonstrate it. Without JavaScript the
 * selection is omitted; all sections then appear with their skills in the prerendered HTML.
 */
export function ExperienceView({ busy, onAsk }: ExperienceViewProps) {
  const language = useLanguage();
  const texts = useTexts();
  const view = EXPERIENCE_TEXTS[language];
  const skills = SKILLS[language];
  const [skill, setSkill] = useState<string | null>(null);
  const samples = WORK_SAMPLES[language].map((sample) => ({ sample, blocks: blocksForSkill(sample, skill) })).filter((entry) => entry.blocks.length > 0);
  const shown = samples.reduce((sum, entry) => sum + entry.blocks.length, 0);

  return (
    <section className="sec exp" aria-labelledby="erfahrungen-title">
      <p className="eyebrow">{view.eyebrow}</p>
      <h1 id="erfahrungen-title">{view.title}</h1>
      <p className="lead">{view.lead}</p>

      <h2 className="sub">{view.career}</h2>
      <ol className="stations">
        {STATIONS[language].map((station) => (
          <li key={station.id} className="sc">
            <span className="cat">{station.period}</span>
            <b>{station.title}</b>
            <span className="ex">{station.text}</span>
          </li>
        ))}
      </ol>

      <h2 className="sub">{view.skills}</h2>
      <div className="skills" role="group" aria-label={view.filter}>
        <button type="button" className="skill" aria-pressed={skill === null} onClick={() => setSkill(null)}>
          {view.all}
        </button>
        {skills.map((entry) => (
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
      <p className="nojs skill-list">{view.skillList(skills.map((entry) => entry.label))}</p>
      <p className="skill-hint" aria-live="polite">
        {skill === null ? view.hint : view.selected(skillLabel(language, skill), shown)}
      </p>

      <h2 className="sub">{view.samples}</h2>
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
                  <p className="tag">{WORK_STATUS_LABELS[language][block.status]}</p>
                  {block.paragraphs.map((paragraph) => (
                    <p key={paragraph}>{paragraph}</p>
                  ))}
                  <p className="uses">
                    <span className="sr-only">{view.usesPrefix}</span>
                    {block.skills.map((id) => (
                      <span key={id} className="use">
                        {skillLabel(language, id)}
                      </span>
                    ))}
                  </p>
                </section>
              ))}
            </article>
          </li>
        ))}
      </ul>
      <p className="more">{view.more}</p>

      <button type="button" className="btn2 ask" disabled={busy} onClick={() => onAsk(view.question)}>
        {texts.askInChat(view.question)}
      </button>
    </section>
  );
}
