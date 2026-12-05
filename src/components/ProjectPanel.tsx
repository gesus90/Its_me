import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { projectLabel, projectLinks, projectMedia, type Project } from "../projects";
import { useTexts } from "../texts";
import { ChatIcon, ChevronIcon, CloseIcon, ExternalIcon } from "./Icons";
import { EmbedLink, MediumStage, MediumThumb } from "./ProjectMedia";

interface ProjectPanelProps {
  project: Project;
  /** Medium shown first: the first one after "Details", the video after its play button in the list. */
  initialMedium: number;
  onClose: () => void;
  /** Opens the chat with a prepared question; `null` without a chat approval, then the panel offers none. */
  onAsk: ((question: string) => void) | null;
}

/**
 * The detail view of a project. The project list, the work samples of the profile and the source cards of the chat open
 * the same view through the stable project ID. It sits where the source panel sits: docked on the right from 1024px,
 * as a sheet from below on narrower screens. Esc closes it.
 */
export function ProjectPanel({ project, initialMedium, onClose, onAsk }: ProjectPanelProps) {
  const texts = useTexts().projects;
  const closeButton = useRef<HTMLButtonElement>(null);
  const thumbs = useRef<(HTMLButtonElement | null)[]>([]);
  const [active, setActive] = useState(initialMedium);
  // Media that could not be loaded drop out silently; an embed always keeps its surface with the link.
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set());
  const media = projectMedia(project).filter((medium) => !failed.has(medium.id));
  const count = media.length;
  const index = Math.min(active, count - 1);
  const medium = media.at(index);
  const label = projectLabel(project);
  const links = projectLinks(project);
  const fields = (["role", "contribution", "result"] as const).flatMap((id) => {
    const value = project[id];
    return value === undefined ? [] : [{ id, value }];
  });

  useEffect(() => {
    // Focus goes into the panel when it opens; the app returns it to the button that opened the panel on close.
    closeButton.current?.focus();
  }, []);

  useEffect(() => {
    function closeOnEscape(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  function fail(id: string) {
    setFailed((current) => new Set(current).add(id));
  }

  function step(by: number) {
    setActive((index + by + count) % count);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const by = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    const target = event.target;
    // Code, video and embedded page keep their own arrow keys, for scrolling and seeking.
    if (by === 0 || count < 2 || (target instanceof Element && target.closest("pre, video, iframe") !== null)) return;
    event.preventDefault();
    const next = (index + by + count) % count;
    setActive(next);
    // In the preview strip, focus follows the active medium, so the next arrow key continues from there.
    if (target instanceof HTMLElement && target.classList.contains("pm-thumb")) thumbs.current[next]?.focus();
  }

  return (
    <aside className="pn project-panel" aria-labelledby="project-panel-title">
      <div className="grip" aria-hidden="true" />
      <div className="ph">
        <p>{texts.panelLabel(project.title)}</p>
        <button ref={closeButton} type="button" className="icon" aria-label={texts.closePanel} onClick={onClose}>
          <CloseIcon />
        </button>
      </div>
      <div className="pb">
        <h2 id="project-panel-title">{project.title}</h2>
        {label !== "" && <p className="pm-meta">{label}</p>}

        {medium !== undefined && (
          <div className="pm" onKeyDown={onKeyDown}>
            <div className="pm-stage">
              {/* A new key per medium: a loaded embed or a playing video stops when another medium is chosen. */}
              <MediumStage key={medium.id} medium={medium} onError={() => fail(medium.id)} />
            </div>
            {count > 1 && (
              <div className="pm-bar">
                <p className="pm-count" aria-live="polite">
                  {texts.position(index + 1, count, texts.kinds[medium.kind])}
                </p>
                <button type="button" className="pm-arrow" aria-label={texts.previous} onClick={() => step(-1)}>
                  <ChevronIcon direction="left" />
                </button>
                <button type="button" className="pm-arrow" aria-label={texts.next} onClick={() => step(1)}>
                  <ChevronIcon direction="right" />
                </button>
              </div>
            )}
            {medium.caption !== undefined && <p className="pm-caption">{medium.caption}</p>}
            {medium.kind === "embed" && <EmbedLink medium={medium} />}
            {count > 1 && (
              <ul className="pm-thumbs" aria-label={texts.strip}>
                {media.map((entry, position) => (
                  <li key={entry.id}>
                    <button
                      ref={(element) => {
                        thumbs.current[position] = element;
                      }}
                      type="button"
                      className="pm-thumb"
                      aria-label={texts.thumb(position + 1, count, texts.kinds[entry.kind])}
                      aria-current={position === index ? "true" : undefined}
                      onClick={() => setActive(position)}
                    >
                      <MediumThumb medium={entry} onError={() => fail(entry.id)} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {fields.length > 0 && (
          <dl className="pm-fields">
            {fields.map(({ id, value }) => (
              <div key={id}>
                <dt>{texts.fields[id]}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        )}
        {links.length > 0 && (
          <div className="pm-links">
            <h3>{texts.fields.links}</h3>
            <ul>
              {links.map((link) => (
                <li key={link.url + link.label}>
                  <a href={link.url} target="_blank" rel="noopener noreferrer">
                    {link.label}
                    <ExternalIcon />
                    <span className="sr-only"> ({texts.newTab})</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <div className="pf">
        {onAsk !== null && (
          <button type="button" className="btn1 pm-ask" onClick={() => onAsk(texts.question(project.title))}>
            <ChatIcon />
            {texts.ask}
          </button>
        )}
        <button type="button" className="btn2" onClick={onClose}>
          {texts.close}
        </button>
      </div>
    </aside>
  );
}
