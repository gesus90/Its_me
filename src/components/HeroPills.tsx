import { useTexts } from "../texts";

interface HeroPillsProps {
  /** `true` while the title shows the fictional name from the template. With a file of your own the pill disappears. */
  sample: boolean;
}

/**
 * Notices above the title of the landing view. Both pills share the same styling and are centered; the sample data pill
 * differs only in its yellow dot and can be omitted without shifting anything else in the landing view.
 */
export function HeroPills({ sample }: HeroPillsProps) {
  const texts = useTexts();

  return (
    <div className="pills">
      <p className="pill">
        <span className="dot" aria-hidden="true" />
        {texts.sourcesPill}
      </p>
      {sample && (
        <p className="pill">
          <span className="dot dot-sample" aria-hidden="true" />
          {texts.samplePill}
        </p>
      )}
    </div>
  );
}
