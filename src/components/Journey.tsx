import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { yearOf, type JourneyStation } from "../profile";
import { useTexts, type JourneyTexts } from "../texts";
import { ChatIcon, PauseIcon, PlayIcon } from "./Icons";

/** Time per station while the time-lapse plays. */
export const LAPSE_MS = 3000;
/**
 * Scrolling started by the journey itself (time-lapse, arrow keys, dots) is no manual operation. Scroll events within
 * this time after such a jump neither stop the time-lapse nor pick another station.
 */
export const PROGRAMMATIC_SCROLL_MS = 1000;
/** Minimum horizontal distance of a swipe across the image block. */
export const SWIPE_PX = 40;
/** The reading line lies at this share of the visible height below the sticky block; the station above it is active. */
export const READING_LINE = 0.35;
/** Space between the sticky block (or the top of the scroll area) and a station the journey scrolls to. */
const REVEAL_GAP = 24;

const PROGRESS_START = [66, 133, 244];
const PROGRESS_END = [155, 114, 203];

interface JourneyProps {
  /** Stations in the order of the journey (`orderStations`). */
  stations: JourneyStation[];
  /** Approved display name for the alternative texts of the images; without it the images stay decorative. */
  approvedName: string | null;
  /** `true` while the "Profil" view is visible. A hidden journey neither follows scrolling nor plays. */
  visible: boolean;
  /** Puts a question into the input field of the chat without sending it. */
  onPrefill: (question: string) => void;
  /** Time per station of the time-lapse in milliseconds; tests shorten it. */
  lapseMs?: number;
}

/** `true` if the person prefers reduced motion: no cross-fades, no automatic playback, only steps. */
export function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Index of the active station from the top edges of the stations: the last one whose top edge has passed the reading
 * line, at least the first. At the end of the scroll area the last station is active, even if it cannot reach the line.
 */
export function activeIndex(tops: readonly number[], line: number, atEnd: boolean): number {
  if (atEnd) return tops.length - 1;
  return tops.reduce((active, top, index) => (top <= line ? index : active), 0);
}

/** Colour of the progress line at a share from 0 (first station) to 1 (active station), from `#4285f4` to `#9b72cb`. */
export function progressColor(share: number): string {
  const channels = PROGRESS_START.map((start, index) => Math.round(start + (PROGRESS_END[index] - start) * share));
  return `rgb(${channels.join(" ")})`;
}

/** Years of a station: "2013 – 2018", a single year, or "seit 2022" while it is ongoing. */
export function stationYears(station: JourneyStation, labels: JourneyTexts): string {
  const from = yearOf(station.from);
  if (station.to === undefined) return labels.since(from);
  const to = yearOf(station.to);
  return to === from ? from : `${from} – ${to}`;
}

/** Label of a station, for example "Studium" or, while it is ongoing, "Beruf · Heute". */
export function stationLabel(station: JourneyStation, labels: JourneyTexts): string {
  return station.to === undefined ? `${labels.kinds[station.kind]} · ${labels.today}` : labels.kinds[station.kind];
}

/**
 * The journey "Von der Schule bis heute": on the left a block with the image and the year of the active station that
 * stays in place while scrolling, on the right the stations on a line with one dot each. The station in view is active;
 * the time-lapse, the arrow keys, the dots and a swipe across the image block change it as well. The page stays at `/`.
 */
export function Journey({ stations, approvedName, visible, onPrefill, lapseMs = LAPSE_MS }: JourneyProps) {
  const labels = useTexts().journey;
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState(false);
  // Images that could not be loaded are omitted silently; the text of the station stays.
  const [failed, setFailed] = useState<ReadonlySet<string>>(() => new Set());
  const section = useRef<HTMLElement>(null);
  const visual = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const ignoreScrollUntil = useRef(0);
  const swipeStart = useRef<{ x: number; y: number } | null>(null);
  // Scrolls a station into view; it needs the scroll area and is therefore set up while the journey is visible.
  const reveal = useRef<(index: number) => void>(() => {});
  const last = stations.length - 1;
  const current = stations[Math.min(active, last)];

  function imageOf(station: JourneyStation): string | null {
    return station.image !== undefined && !failed.has(station.id) ? station.image : null;
  }

  function select(index: number, manual: boolean) {
    const next = Math.max(0, Math.min(last, index));
    // Every operation by hand stops the time-lapse; its own steps do not.
    if (manual) setPlaying(false);
    setActive(next);
    reveal.current(next);
  }

  useEffect(() => {
    // Leaving the view stops the time-lapse, so a hidden journey does not scroll the shared scroll area.
    if (!visible) setPlaying(false);
  }, [visible]);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => {
      if (active < last) select(active + 1, false);
      else setPlaying(false);
    }, lapseMs);
    return () => window.clearTimeout(timer);
  }, [playing, active, last, lapseMs]);

  useEffect(() => {
    const root = section.current;
    const block = visual.current;
    const items = list.current;
    const scroller = root?.closest<HTMLElement>(".scroll") ?? null;
    if (!visible || root === null || block === null || items === null || scroller === null) return;

    /** Top edge of the free reading area: below the sticky block when it stands above the stations (narrow screens). */
    const readingTop = (box: DOMRect): number => {
      const blockBox = block.getBoundingClientRect();
      const listBox = items.getBoundingClientRect();
      return blockBox.right <= listBox.left ? box.top : Math.max(box.top, blockBox.bottom);
    };

    const follow = () => {
      if (Date.now() < ignoreScrollUntil.current) return;
      setPlaying(false);
      const box = scroller.getBoundingClientRect();
      const top = readingTop(box);
      const line = top + (box.bottom - top) * READING_LINE;
      const atEnd = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 2;
      setActive(activeIndex(Array.from(items.children, (item) => item.getBoundingClientRect().top), line, atEnd));
    };

    const stopByHand = () => {
      ignoreScrollUntil.current = 0;
      setPlaying(false);
    };

    reveal.current = (index) => {
      const box = scroller.getBoundingClientRect();
      const offset = readingTop(box) - box.top + REVEAL_GAP;
      ignoreScrollUntil.current = Date.now() + PROGRAMMATIC_SCROLL_MS;
      scroller.scrollTo({
        top: scroller.scrollTop + items.children[index].getBoundingClientRect().top - box.top - offset,
        behavior: prefersReducedMotion() ? "auto" : "smooth",
      });
    };

    scroller.addEventListener("scroll", follow, { passive: true });
    // A wheel or a finger dragging the page is an operation by hand even right after a jump of the journey.
    scroller.addEventListener("wheel", stopByHand, { passive: true });
    scroller.addEventListener("touchmove", stopByHand, { passive: true });
    return () => {
      scroller.removeEventListener("scroll", follow);
      scroller.removeEventListener("wheel", stopByHand);
      scroller.removeEventListener("touchmove", stopByHand);
    };
  }, [visible]);

  function toggleLapse() {
    if (prefersReducedMotion()) {
      // Without motion there is no playback, only steps: every press moves one station on, after the last back to the first.
      select(active < last ? active + 1 : 0, true);
    } else if (playing) {
      setPlaying(false);
    } else {
      select(0, false);
      setPlaying(true);
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    const next = Math.max(0, Math.min(last, active + step));
    select(next, true);
    // On a dot, keyboard focus follows the active station, so the next arrow key continues from there.
    if (event.target instanceof HTMLElement && event.target.classList.contains("station-dot")) {
      list.current?.querySelectorAll<HTMLButtonElement>(".station-dot")[next].focus();
    }
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    swipeStart.current = { x: event.clientX, y: event.clientY };
  }

  function onPointerUp(event: PointerEvent<HTMLDivElement>) {
    const start = swipeStart.current;
    swipeStart.current = null;
    if (start === null) return;
    const dx = event.clientX - start.x;
    if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < Math.abs(event.clientY - start.y)) return;
    select(active + (dx < 0 ? 1 : -1), true);
  }

  function onPointerCancel() {
    swipeStart.current = null;
  }

  const currentImage = imageOf(current);

  return (
    <section className="journey" aria-labelledby="reise-title" ref={section} onKeyDown={onKeyDown}>
      <div className="journey-head">
        <div>
          <p className="journey-eyebrow">{labels.eyebrow}</p>
          <h2 id="reise-title">{labels.title}</h2>
          <p className="journey-lead">{labels.lead}</p>
        </div>
        {stations.length > 1 && (
          <button type="button" className="btn2 lapse" onClick={toggleLapse}>
            {playing ? <PauseIcon /> : <PlayIcon />}
            {playing ? labels.pause : labels.play}
          </button>
        )}
      </div>

      <div className="journey-body">
        <div className="journey-visual" ref={visual} onPointerDown={onPointerDown} onPointerUp={onPointerUp} onPointerCancel={onPointerCancel}>
          {currentImage !== null && (
            <div className="journey-frame">
              {stations.map((station) => {
                const image = imageOf(station);
                if (image === null) return null;
                const shown = station.id === current.id;
                return (
                  <img
                    key={station.id}
                    className={shown ? "on" : undefined}
                    src={image}
                    alt={shown && approvedName !== null ? labels.imageAlt(approvedName, station.title) : ""}
                    draggable={false}
                    onError={() => setFailed((previous) => new Set(previous).add(station.id))}
                  />
                );
              })}
            </div>
          )}
          <div className="journey-caption">
            <p className="journey-year">
              <span className="spec">{yearOf(current.from)}</span>
            </p>
            <p className="journey-meta">
              {currentImage !== null && <span className="ai-tag">{labels.aiImage}</span>}
              <span>{stationLabel(current, labels)}</span>
            </p>
          </div>
        </div>

        <ol className="stations-line" ref={list} aria-label={labels.stations}>
          {stations.map((station, index) => {
            const on = station.id === current.id;
            return (
              <li key={station.id} className={on ? "station on" : "station"}>
                {/* Segment of the line down to the next dot; up to the active station it carries the progress gradient. */}
                <span
                  className="station-track"
                  aria-hidden="true"
                  style={index < active ? { backgroundImage: `linear-gradient(${progressColor(index / active)}, ${progressColor((index + 1) / active)})` } : undefined}
                />
                <button
                  type="button"
                  className="station-dot"
                  aria-label={labels.dot(index + 1, stations.length, station.title)}
                  aria-current={on ? "step" : undefined}
                  onClick={() => select(index, true)}
                />
                <p className="station-kind">{stationLabel(station, labels)}</p>
                <h3>{station.title}</h3>
                <p className="station-place">
                  {station.place} · {stationYears(station, labels)}
                </p>
                <p className="station-text">{station.text}</p>
                {station.skills.length > 0 && (
                  <p className="station-skills">
                    <span>{`${labels.skills}:`}</span> {station.skills.join(" · ")}
                  </p>
                )}
                {/* Every station approved for the chat keeps the space of the link, and the stylesheet shows it only at the
                    active one. Otherwise the list would change its height whenever the active station changes while
                    scrolling, and the browser would shift the scroll position to compensate. Hidden, it is neither
                    focusable nor read out. A station without that approval never has the link, so its height stays too. */}
                {station.chat && (
                  <button type="button" className="station-ask" onClick={() => onPrefill(labels.stationQuestion(station.title))}>
                    <ChatIcon />
                    {labels.askAbout}
                  </button>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
