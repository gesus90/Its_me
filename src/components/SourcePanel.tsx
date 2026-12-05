import { useEffect, useRef } from "react";
import type { DemoSource } from "../demoData";
import { useTexts } from "../texts";
import { CloseIcon } from "./Icons";

interface SourcePanelProps {
  sources: DemoSource[];
  /** Label of the approval: a demo source, or an approved source of your own data. */
  approved: string;
  index: number;
  onSelect: (index: number) => void;
  onClose: () => void;
}

export function SourcePanel({ sources, approved, index, onSelect, onClose }: SourcePanelProps) {
  const texts = useTexts();
  const closeButton = useRef<HTMLButtonElement>(null);
  const source = sources[index];
  const count = sources.length;

  useEffect(() => {
    // Move focus into the panel and return it to the trigger on close so keyboard users do not lose their place.
    const trigger = document.activeElement;
    closeButton.current?.focus();
    return () => {
      if (trigger instanceof HTMLElement) trigger.focus();
    };
  }, []);

  useEffect(() => {
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  return (
    <aside className="pn" aria-labelledby="source-title">
      <div className="grip" aria-hidden="true" />
      <div className="ph">
        <p>{texts.sourcePosition(index + 1, count)}</p>
        <button ref={closeButton} type="button" className="icon" aria-label={texts.closePanel} onClick={onClose}>
          <CloseIcon />
        </button>
      </div>
      <div className="pb">
        <p className="cat">{source.category}</p>
        <h2 id="source-title">{source.title}</h2>
        <p className="ok">{approved}</p>
        {source.body.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
      </div>
      <div className="pf">
        <button type="button" className="btn2" onClick={() => onSelect((index - 1 + count) % count)}>
          {texts.previous}
        </button>
        <button type="button" className="btn1" onClick={() => onSelect((index + 1) % count)}>
          {texts.nextSource}
        </button>
      </div>
    </aside>
  );
}
