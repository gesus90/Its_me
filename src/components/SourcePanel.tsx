import { useEffect, useRef } from "react";
import type { DemoSource } from "../demoData";
import { CloseIcon } from "./Icons";

interface SourcePanelProps {
  sources: DemoSource[];
  index: number;
  onSelect: (index: number) => void;
  onClose: () => void;
}

export function SourcePanel({ sources, index, onSelect, onClose }: SourcePanelProps) {
  const closeButton = useRef<HTMLButtonElement>(null);
  const source = sources[index];
  const count = sources.length;

  useEffect(() => {
    // Fokus ins Panel holen und beim Schließen an den Auslöser zurückgeben, damit Tastaturnutzer nicht den Ort verlieren.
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
        <p>
          Quelle {index + 1} von {count}
        </p>
        <button ref={closeButton} type="button" className="icon" aria-label="Quellenpanel schließen" onClick={onClose}>
          <CloseIcon />
        </button>
      </div>
      <div className="pb">
        <p className="cat">{source.category}</p>
        <h2 id="source-title">{source.title}</h2>
        <p className="ok">Freigegeben · Demo-Quelle</p>
        {source.body.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
      </div>
      <div className="pf">
        <button type="button" className="btn2" onClick={() => onSelect((index - 1 + count) % count)}>
          Vorherige
        </button>
        <button type="button" className="btn1" onClick={() => onSelect((index + 1) % count)}>
          Nächste Quelle
        </button>
      </div>
    </aside>
  );
}
