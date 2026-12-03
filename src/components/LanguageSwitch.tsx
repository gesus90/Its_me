import { LANGUAGE_NAMES, LANGUAGES, type Language } from "../language";
import { useLanguage, useTexts } from "../texts";

interface LanguageSwitchProps {
  /** `top` in the header from 700px app width, `foot` next to the footer links below that (DESIGN.md, section 10). */
  placement: "top" | "foot";
  onSelect: (language: Language) => void;
}

/**
 * Pill with one button per language. Each button names its language in that language and carries the matching `lang`
 * attribute, so screen readers pronounce "Deutsch" and "English" correctly. The buttons stay the same elements across a
 * switch, so focus stays on the chosen button.
 */
export function LanguageSwitch({ placement, onSelect }: LanguageSwitchProps) {
  const language = useLanguage();
  const texts = useTexts();

  return (
    <div className={`lang lang-${placement}`} role="group" aria-label={texts.languageSwitch}>
      {LANGUAGES.map((option) => (
        <button key={option} type="button" lang={option} aria-label={LANGUAGE_NAMES[option]} aria-pressed={option === language} onClick={() => onSelect(option)}>
          {option.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
