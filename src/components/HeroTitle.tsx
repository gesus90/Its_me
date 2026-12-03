import type { StartName } from "../startName";
import { useTexts } from "../texts";

interface HeroTitleProps {
  name: StartName;
}

/**
 * Title of the landing view. With a name, only the name carries the gradient. Name and full stop form one unit
 * (`.name`): a title that is too long breaks before the name, never inside it, and only a name wider than the column
 * takes a line of its own and wraps there. Without an approved name, the neutral title has neither gradient nor gap.
 */
export function HeroTitle({ name }: HeroTitleProps) {
  const texts = useTexts();

  return (
    <h1 id="hero-title">
      {name.kind === "neutral" ? (
        texts.neutralTitle
      ) : (
        <>
          {texts.heroTitle.before}
          <span className="name">
            <span className="spec">{name.displayName}</span>
            {texts.heroTitle.after}
          </span>
        </>
      )}
    </h1>
  );
}
