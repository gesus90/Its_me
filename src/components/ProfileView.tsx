import { FACT_IDS, MAX_SAMPLES, MAX_STRENGTHS, orderStations, sourceHost, type ProfileContent, type Strength, type WorkSample } from "../profile";
import { findProject, type Project } from "../projects";
import { useTexts } from "../texts";
import { ArrowIcon, ChatIcon } from "./Icons";
import { Journey } from "./Journey";

interface ProfileViewProps {
  profile: ProfileContent;
  /** Address of the portrait from `assets/`. It stands next to the name; without one its space is omitted without a gap. */
  portrait: string | null;
  /** Approved display name for alternative texts; `null` for the example name and without an approved name. */
  approvedName: string | null;
  /** `true` while the view is visible; the journey follows scrolling and plays only then. */
  visible: boolean;
  /** Puts a question into the input field of the chat without sending it. */
  onPrefill: (question: string) => void;
  /** Projects shown under "Projekte"; a work sample of one of them opens its detail panel. */
  projects?: readonly Project[];
  /** ID of the project open in the detail panel, or `null`. */
  openProject?: string | null;
  /** Opens the detail panel of a project; `trigger` gets the focus back when it closes. */
  onOpenProject?: (id: string, trigger: HTMLElement) => void;
}

/**
 * The "Profil" view: the main profile at the top (name, target role, short profile, facts, strengths and work samples)
 * and below it the journey "Von der Schule bis heute". Whatever the profile does not contain is omitted without a gap;
 * there are no cards, frames or background surfaces. Only evidence and work samples approved for the public chat offer a
 * prepared question.
 */
export function ProfileView({ profile, portrait, approvedName, visible, onPrefill, projects = [], openProject = null, onOpenProject }: ProfileViewProps) {
  const texts = useTexts();
  const labels = texts.profile;
  const facts = FACT_IDS.flatMap((id) => {
    const value = profile.facts[id];
    return value === undefined ? [] : [{ id, value }];
  });
  const strengths = profile.strengths.slice(0, MAX_STRENGTHS);
  const samples = profile.samples.slice(0, MAX_SAMPLES);
  const headline = [profile.role, profile.location].filter((part) => part !== undefined).join(" · ");

  return (
    <section className="profile" aria-labelledby="profil-title">
      <div className={portrait === null ? "profile-head" : "profile-head with-figure"}>
        {portrait !== null && (
          <div className="profile-figure">
            <img src={portrait} alt={approvedName === null ? "" : texts.portraitAlt(approvedName)} />
          </div>
        )}
        <div className="profile-intro">
          {profile.sample && (
            <p className="pill">
              <span className="dot dot-sample" aria-hidden="true" />
              {texts.samplePill}
            </p>
          )}
          <h1 id="profil-title">{profile.name ?? labels.neutralHeading}</h1>
          {headline !== "" && <p className="profile-role">{headline}</p>}
          {profile.summary !== undefined && <p className="profile-summary">{profile.summary}</p>}
          <button type="button" className="btn1 profile-ask" onClick={() => onPrefill(labels.question)}>
            <ChatIcon />
            {labels.ask}
          </button>
        </div>
      </div>

      {facts.length > 0 && (
        <dl className="facts" aria-label={labels.factsLabel}>
          {facts.map(({ id, value }) => (
            <div key={id} className="fact">
              <dt>{labels.facts[id]}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}

      {(strengths.length > 0 || samples.length > 0) && (
        <div className="proof">
          {strengths.length > 0 && (
            <div className="strengths">
              <h2 className="proof-label">{labels.strengths(strengths.length)}</h2>
              <ol>
                {strengths.map((strength, index) => (
                  <StrengthItem key={index} strength={strength} number={index + 1} onPrefill={onPrefill} />
                ))}
              </ol>
            </div>
          )}
          {samples.length > 0 && (
            <div className="works">
              <h2 className="proof-label">{labels.samples(samples.length)}</h2>
              <ul>
                {samples.map((sample, index) => {
                  const project = sample.project === undefined ? undefined : findProject(projects, sample.project);
                  return project !== undefined && onOpenProject !== undefined ? (
                    <ProjectWorkItem key={index} sample={sample} project={project} open={project.id === openProject} onOpen={onOpenProject} />
                  ) : (
                    <WorkItem key={index} sample={sample} onPrefill={onPrefill} />
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      )}

      {profile.stations.length > 0 && <Journey stations={orderStations(profile.stations)} approvedName={approvedName} visible={visible} onPrefill={onPrefill} />}
    </section>
  );
}

function StrengthItem({ strength, number, onPrefill }: { strength: Strength; number: number; onPrefill: (question: string) => void }) {
  const labels = useTexts().profile;
  const { evidence } = strength;

  return (
    <li className="strength">
      <span className="strength-number" aria-hidden="true">
        {String(number).padStart(2, "0")}
      </span>
      <h3>{strength.title}</h3>
      {strength.text !== undefined && <p>{strength.text}</p>}
      {evidence !== undefined &&
        (evidence.chat ? (
          <>
            <button type="button" className="evidence" onClick={() => onPrefill(labels.evidenceQuestion(strength.title, evidence.title))}>
              {labels.evidence(evidence.title)}
              <span aria-hidden="true"> →</span>
              <span className="sr-only"> – {labels.prepare}</span>
            </button>
            {/* Without JavaScript the button cannot prepare a question; the evidence then stays readable as text. */}
            <span className="nojs evidence-text">{labels.evidence(evidence.title)}</span>
          </>
        ) : (
          // Evidence that is not approved for the chat names the project or station without offering a question.
          <span className="evidence-text">{labels.evidence(evidence.title)}</span>
        ))}
    </li>
  );
}

function workSubtitle(sample: WorkSample): string {
  return [sample.summary, sample.year === undefined ? undefined : String(sample.year)].filter((part) => part !== undefined).join(" · ");
}

/**
 * A work sample of a project shown under "Projekte": the row opens the detail panel of that project, the same one the
 * project list and the source cards of the chat open. Without JavaScript the panel cannot open; the row then stays
 * text, and the project itself is readable under "Projekte" further down the page.
 */
function ProjectWorkItem({ sample, project, open, onOpen }: { sample: WorkSample; project: Project; open: boolean; onOpen: (id: string, trigger: HTMLElement) => void }) {
  const head = (
    <>
      <b>{sample.title}</b>
      <span className="work-sub">{workSubtitle(sample)}</span>
    </>
  );
  return (
    <li className="work">
      <button type="button" className="work-row work-open" aria-expanded={open} onClick={(event) => onOpen(project.id, event.currentTarget)}>
        {head}
        <span className="work-toggle">
          <ArrowIcon />
        </span>
      </button>
      <div className="nojs work-row">{head}</div>
    </li>
  );
}

/**
 * A work sample: the row with title, short description and year opens the details with your own role, contribution,
 * result and the source address. `<details>` keeps them reachable by keyboard and without JavaScript. Without any of
 * them the row stays plain text. Only a work sample approved for the chat offers "Wie wurde dieses Projekt umgesetzt?".
 */
function WorkItem({ sample, onPrefill }: { sample: WorkSample; onPrefill: (question: string) => void }) {
  const labels = useTexts().profile;
  const subtitle = workSubtitle(sample);
  const details = (["role", "contribution", "result"] as const).flatMap((id) => {
    const value = sample[id];
    return value === undefined ? [] : [{ id, value }];
  });
  const { source } = sample;
  const head = (
    <>
      <b>{sample.title}</b>
      <span className="work-sub">{subtitle}</span>
    </>
  );
  const ask = sample.chat && (
    <button type="button" className="work-ask" onClick={() => onPrefill(labels.sampleQuestion(sample.title))}>
      {labels.sampleAsk}
      <span aria-hidden="true"> →</span>
      <span className="sr-only"> – {sample.title}</span>
    </button>
  );

  if (details.length === 0 && source === undefined) {
    return (
      <li className="work">
        <div className="work-row">{head}</div>
        {ask}
      </li>
    );
  }
  return (
    <li className="work">
      <details>
        <summary className="work-row">
          {head}
          <span className="work-toggle">
            <ArrowIcon />
          </span>
        </summary>
        <div className="work-details">
          {details.length > 0 && (
            <dl>
              {details.map(({ id, value }) => (
                <div key={id}>
                  <dt>{labels.details[id]}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          )}
          {source !== undefined && (
            <a className="work-source" href={source} target="_blank" rel="noopener noreferrer">
              {labels.source(sourceHost(source))}
              <span aria-hidden="true"> ↗</span>
              <span className="sr-only"> ({labels.newTab})</span>
            </a>
          )}
          {ask}
        </div>
      </details>
    </li>
  );
}
