import { NAV_ITEMS, type ViewId } from "../demoData";

interface NavigationProps {
  active: ViewId;
  onSelect: (view: ViewId) => void;
}

export function Navigation({ active, onSelect }: NavigationProps) {
  return (
    <nav className="nav" aria-label="Hauptnavigation">
      <ul>
        {NAV_ITEMS.map((item) => (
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
