import type { StartName } from "../startName";
import { useTexts } from "../texts";

interface HeroPortraitProps {
  /** Address of the image in the build (`portraitAddress`). */
  src: string;
  /** Name in the start page title. Only an approved display name appears in the alternative text. */
  name: StartName;
}

/**
 * Cut-out portrait between subtitle and input field: the person presents the input field with open hands. A block of
 * its own without frame or card. Its size follows from the free space alone, never from the file, so nothing moves when
 * the image arrives. It takes no clicks and is not focusable. With an approved display name the alternative text names
 * the person; otherwise it stays empty and the image is decorative, also for the fictional example name.
 */
export function HeroPortrait({ src, name }: HeroPortraitProps) {
  const texts = useTexts();

  return (
    <div className="portrait">
      <img src={src} alt={name.kind === "approved" ? texts.portraitAlt(name.displayName) : ""} />
    </div>
  );
}
