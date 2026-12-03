import { useTexts } from "../texts";

interface HeroPillsProps {
  /** `true` while questions, answers and sources come from sample data. With real data the demo pill disappears. */
  demo: boolean;
}

/**
 * Notices above the title of the landing view. Both pills share the same styling and are centered; the demo pill can be
 * omitted without shifting anything else in the landing view.
 */
export function HeroPills({ demo }: HeroPillsProps) {
  const texts = useTexts();

  return (
    <div className="pills">
      <p className="pill">
        <span className="dot" aria-hidden="true" />
        {texts.sourcesPill}
      </p>
      {demo && (
        <p className="pill">
          <span className="dot" aria-hidden="true" />
          {texts.demoPill}
        </p>
      )}
    </div>
  );
}
