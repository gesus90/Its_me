import { useState } from "react";
import { embedHost, formatDuration, highlightCode, stillOf, type CodeMedium, type CoverMedium, type EmbedMedium, type ProjectMedium } from "../projects";
import { useTexts } from "../texts";
import { ExternalIcon, LockIcon, MediaIcon, PlayIcon } from "./Icons";

interface ProjectCoverProps {
  medium: CoverMedium;
  /** Title of the project, for the accessible name of the play button. */
  title: string;
  /** Number of media of the project; from two on the cover names it ("4 Medien"). */
  count: number;
  /** Opens the detail panel at this medium; only the play button of a video does so. */
  onOpen: (trigger: HTMLElement) => void;
  /** The picture could not be loaded; the list then shows the project as text without a gap. */
  onError: () => void;
}

/**
 * The title picture of a project in the list: an image, the first frame of a GIF or the poster of a video, never code or
 * an embed. A video gets a play button that opens the detail panel; nothing moves or plays in the list.
 */
export function ProjectCover({ medium, title, count, onOpen, onError }: ProjectCoverProps) {
  const texts = useTexts().projects;
  const badge = [medium.kind === "video" ? `${texts.kinds.video} · ${formatDuration(medium.duration)}` : null, count > 1 ? texts.mediaCount(count) : null].filter((part) => part !== null).join(" · ");

  return (
    <div className="project-cover">
      <img src={stillOf(medium)} alt={medium.alt} onError={onError} />
      {medium.kind === "video" && (
        <button type="button" className="project-play" aria-label={texts.watch(title)} onClick={(event) => onOpen(event.currentTarget)}>
          <PlayIcon />
        </button>
      )}
      {badge !== "" && (
        <span className="project-count">
          <MediaIcon />
          {badge}
        </span>
      )}
    </div>
  );
}

interface MediumStageProps {
  medium: ProjectMedium;
  onError: () => void;
}

/**
 * One medium in the 16 : 10 stage of the detail panel. A GIF runs here, but stands still with reduced motion; a video
 * starts only on a click, muted and with controls; code is text; an embed loads nothing before "Laden".
 */
export function MediumStage({ medium, onError }: MediumStageProps) {
  switch (medium.kind) {
    case "image":
      return <img className="pm-picture" src={medium.src} alt={medium.alt} onError={onError} />;
    case "gif":
      return (
        // The browser picks the first frame itself under reduced motion; no script decides about the animation.
        <picture>
          <source media="(prefers-reduced-motion: reduce)" srcSet={medium.still} />
          <img className="pm-picture" src={medium.src} alt={medium.alt} onError={onError} />
        </picture>
      );
    case "video":
      return (
        <video className="pm-picture" controls muted playsInline preload="none" poster={medium.poster} aria-label={medium.alt}>
          <source src={medium.src} type={medium.type} onError={onError} />
          {medium.captions !== undefined && <track kind="captions" src={medium.captions.src} srcLang={medium.captions.language} label={medium.captions.label} />}
        </video>
      );
    case "code":
      return <CodeBlock medium={medium} />;
    case "embed":
      return <EmbedSurface medium={medium} />;
  }
}

type CopyState = "idle" | "copied" | "failed";

function CodeBlock({ medium }: { medium: CodeMedium }) {
  const texts = useTexts().projects;
  const [copy, setCopy] = useState<CopyState>("idle");

  function copyCode() {
    // The clipboard is only available in a secure context; without it the code stays selectable text.
    const clipboard = navigator.clipboard as Clipboard | undefined;
    if (clipboard === undefined) {
      setCopy("failed");
      return;
    }
    clipboard.writeText(medium.code).then(
      () => setCopy("copied"),
      () => setCopy("failed"),
    );
  }

  return (
    <div className="pm-code">
      <div className="pm-code-head">
        <span className="pm-lang">{medium.language}</span>
        <button type="button" className="pm-copy" onClick={copyCode}>
          {copy === "copied" ? texts.copied : copy === "failed" ? texts.copyFailed : texts.copy}
        </button>
      </div>
      {/* Focusable, so the block can be scrolled sideways by keyboard; long lines do not wrap. */}
      <pre tabIndex={0} aria-label={texts.codeLabel(medium.language)}>
        <code>
          {highlightCode(medium.code).map((token, index) =>
            token.kind === "text" ? (
              token.text
            ) : (
              <span key={index} className={`tok-${token.kind}`}>
                {token.text}
              </span>
            ),
          )}
        </code>
      </pre>
      <p className="sr-only" aria-live="polite">
        {copy === "copied" ? texts.copied : copy === "failed" ? texts.copyFailed : ""}
      </p>
    </div>
  );
}

function EmbedSurface({ medium }: { medium: EmbedMedium }) {
  const texts = useTexts().projects;
  const [loaded, setLoaded] = useState(false);
  // Media without an https address never reach the stage (`projectMedia`), so the host is always known here.
  const host = embedHost(medium.url);

  if (loaded) {
    // Only now the browser contacts the other server. The sandbox gives the page an opaque origin: no cookies or storage
    // of its own, no forms, no pop-ups and no navigation of this page.
    return <iframe className="pm-frame" src={medium.url} title={medium.title} sandbox="allow-scripts" referrerPolicy="no-referrer" />;
  }
  return (
    <div className="pm-embed">
      <LockIcon size={22} />
      <p className="pm-embed-host">{texts.embedFrom(host)}</p>
      <p className="pm-embed-note">{texts.embedNote}</p>
      <button type="button" className="btn1 pm-load" onClick={() => setLoaded(true)}>
        {texts.load}
        <span className="sr-only"> – {medium.title}</span>
      </button>
    </div>
  );
}

/** Link below an embed that opens the page in a new tab instead; it stays when the embedded page does not load. */
export function EmbedLink({ medium }: { medium: EmbedMedium }) {
  const texts = useTexts().projects;
  const host = embedHost(medium.url);
  return (
    <a className="pm-open" href={medium.url} target="_blank" rel="noopener noreferrer">
      {texts.openPage(host)}
      <ExternalIcon />
      <span className="sr-only"> ({texts.newTab})</span>
    </a>
  );
}

/** Content of an entry of the preview strip: the picture of an image, GIF or video, the start of code or a lock. */
export function MediumThumb({ medium, onError }: { medium: ProjectMedium; onError: () => void }) {
  const texts = useTexts().projects;
  if (medium.kind === "code") {
    return (
      <span className="pm-thumb-code" aria-hidden="true">
        {medium.code.split("\n").slice(0, 6).join("\n")}
      </span>
    );
  }
  if (medium.kind === "embed") {
    return (
      <span className="pm-thumb-embed" aria-hidden="true">
        <LockIcon size={16} />
        {texts.kinds.embed}
      </span>
    );
  }
  return (
    <>
      <img src={stillOf(medium)} alt="" onError={onError} />
      {medium.kind === "video" && (
        <span className="pm-thumb-play" aria-hidden="true">
          <PlayIcon />
        </span>
      )}
    </>
  );
}
