import { useState } from "react";
import { coverOf, filterSeparates, mediaKinds, projectLabel, projectLinks, projectMedia, projectSkills, projectsWithSkill, type Project, type ProjectsContent } from "../projects";
import { useTexts } from "../texts";
import { ArrowIcon, ChatIcon, ExternalIcon, MediaIcon } from "./Icons";
import { ProjectCover } from "./ProjectMedia";

interface ProjectsViewProps {
  content: ProjectsContent;
  /** ID of the project open in the detail panel, or `null`. */
  openProject: string | null;
  /** Opens the detail panel of a project at a medium; `trigger` gets the focus back when it closes. */
  onOpen: (id: string, medium: number, trigger: HTMLElement) => void;
  /** Puts a question into the input field of the chat without sending it. */
  onPrefill: (question: string) => void;
}

/**
 * The "Projekte" view: a title, the skill filter and one row per approved project, in the order of the data. There are
 * no cards and no frames around the text; a line separates the rows. Without approved projects a neutral sentence points
 * to the chat instead of an empty list.
 */
export function ProjectsView({ content, openProject, onOpen, onPrefill }: ProjectsViewProps) {
  const texts = useTexts().projects;
  const samplePill = useTexts().samplePill;
  const { projects } = content;
  const [selected, setSelected] = useState<string | null>(null);
  const skills = projectSkills(projects);
  // A skill of another language or of a project that is gone selects nothing; the list then shows every project.
  const skill = selected !== null && skills.includes(selected) ? selected : null;
  const shown = projectsWithSkill(projects, skill);

  return (
    <section className="projects" aria-labelledby="projekte-title">
      {content.sample && (
        <p className="pill">
          <span className="dot dot-sample" aria-hidden="true" />
          {samplePill}
        </p>
      )}
      <h1 id="projekte-title">{texts.title}</h1>
      {projects.length === 0 ? (
        <>
          <p className="projects-lead">{texts.empty}</p>
          <button type="button" className="btn1 projects-ask" onClick={() => onPrefill(texts.emptyQuestion)}>
            <ChatIcon />
            {texts.emptyAsk}
          </button>
        </>
      ) : (
        <>
          <p className="projects-lead">{texts.lead}</p>
          {filterSeparates(projects) && (
            <>
              <div className="skills project-filter" role="group" aria-label={texts.filter}>
                <button type="button" className="skill" aria-pressed={skill === null} onClick={() => setSelected(null)}>
                  {texts.all}
                </button>
                {skills.map((entry) => (
                  <button key={entry} type="button" className="skill" aria-pressed={skill === entry} onClick={() => setSelected(skill === entry ? null : entry)}>
                    {entry}
                  </button>
                ))}
              </div>
              <p className="sr-only" aria-live="polite">
                {skill === null ? "" : texts.filtered(skill, shown.length)}
              </p>
            </>
          )}
          <ol className="project-list">
            {shown.map((project) => (
              <ProjectRow key={project.id} project={project} open={project.id === openProject} onOpen={onOpen} />
            ))}
          </ol>
        </>
      )}
    </section>
  );
}

interface ProjectRowProps {
  project: Project;
  open: boolean;
  onOpen: (id: string, medium: number, trigger: HTMLElement) => void;
}

/**
 * One project: text on the left, the title picture on the right (on narrow screens the picture first). Without an image,
 * GIF or video the right column is omitted, the text takes the full width and the link row names the kinds of media.
 */
function ProjectRow({ project, open, onOpen }: ProjectRowProps) {
  const texts = useTexts().projects;
  // A title picture that cannot be loaded is omitted silently; the row then stays text without a gap.
  const [broken, setBroken] = useState(false);
  const media = projectMedia(project);
  const first = coverOf(media);
  const cover = first === undefined || broken ? null : first;
  const label = projectLabel(project);
  const links = projectLinks(project);
  const kinds = first === undefined ? mediaKinds(media) : [];
  const headingId = `projekt-${project.id}`;
  const facts = (["role", "contribution", "result"] as const).flatMap((id) => {
    const value = project[id];
    return value === undefined ? [] : [{ id, value }];
  });

  return (
    <li className={cover === null ? "project" : "project with-media"}>
      <article aria-labelledby={headingId}>
        <div className="project-text">
          {label !== "" && <p className="project-label">{label}</p>}
          <h2 id={headingId}>{project.title}</h2>
          <p className="project-summary">{project.summary}</p>
          {project.skills.length > 0 && (
            <p className="project-skills">
              {texts.skills}:{" "}
              {project.skills.map((name, position) => (
                <span key={name}>
                  {position > 0 && " · "}
                  <span className="project-skill">{name}</span>
                </span>
              ))}
            </p>
          )}
          <div className="project-links">
            <button type="button" className="project-details" aria-expanded={open} onClick={(event) => onOpen(project.id, 0, event.currentTarget)}>
              <span aria-hidden="true">{texts.details}</span>
              <span className="sr-only">{texts.detailsOf(project.title)}</span>
              <ArrowIcon />
            </button>
            {links.map((link) => (
              <a key={link.url + link.label} className="project-link" href={link.url} target="_blank" rel="noopener noreferrer">
                {link.label}
                <ExternalIcon />
                <span className="sr-only"> ({texts.newTab})</span>
              </a>
            ))}
            {kinds.length > 0 && (
              <span className="project-kinds">
                <MediaIcon />
                {kinds.map((kind) => texts.kinds[kind]).join(", ")}
              </span>
            )}
          </div>
          {/* Without JavaScript the detail panel cannot open; its fields then stay readable in the row. */}
          {facts.length > 0 && (
            <dl className="nojs project-facts">
              {facts.map(({ id, value }) => (
                <div key={id}>
                  <dt>{texts.fields[id]}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
        {cover !== null && (
          <div className="project-media">
            <ProjectCover medium={cover} title={project.title} count={media.length} onOpen={(trigger) => onOpen(project.id, media.indexOf(cover), trigger)} onError={() => setBroken(true)} />
          </div>
        )}
      </article>
    </li>
  );
}
