import { NAV_ITEMS, type ViewId } from "../demoData";
import { useLanguage, useTexts } from "../texts";

interface NavigationProps {
  active: ViewId;
  onSelect: (view: ViewId) => void;
}

export function Navigation({ active, onSelect }: NavigationProps) {
  const language = useLanguage();
  const texts = useTexts();

  return (
    <nav className="nav" aria-label={texts.navigation}>
      <ul>
        {NAV_ITEMS[language].map((item) => (
          <li key={item.id}>
            <button type="button" aria-current={item.id === active ? "page" : undefined} onClick={() => onSelect(item.id)}>
              {item.label}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
