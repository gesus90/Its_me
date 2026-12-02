interface HeroPillsProps {
  /** `true`, solange Fragen, Antworten und Quellen aus Beispieldaten stammen. Mit echten Daten entfällt die Demo-Pille. */
  demo: boolean;
}

/**
 * Hinweise über dem Titel der Startansicht. Beide Pillen sind gleich gestaltet und stehen mittig; die Demo-Pille lässt
 * sich weglassen, ohne dass sich an der übrigen Startansicht etwas verschiebt.
 */
export function HeroPills({ demo }: HeroPillsProps) {
  return (
    <div className="pills">
      <p className="pill">
        <span className="dot" aria-hidden="true" />
        Antworten nur aus freigegebenen Quellen
      </p>
      {demo && (
        <p className="pill">
          <span className="dot" aria-hidden="true" />
          Demo · Beispieldaten
        </p>
      )}
    </div>
  );
}
