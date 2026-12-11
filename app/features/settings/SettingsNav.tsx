import type { Tone } from "../../components/ui";

export interface SettingsNavItem {
  id: string;
  label: string;
  icon: string;
  tone: Tone;
}

/** Left menu of settings pages: colour icon per page, card-style highlight, dot = unsaved changes. */
export function SettingsNav({
  items,
  active,
  edited,
  onSelect,
}: {
  items: SettingsNavItem[];
  active: string;
  edited: Set<string>;
  onSelect: (id: string) => void;
}) {
  return (
    <nav className="fs-subnav" aria-label="Settings pages">
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          className={`fs-subnav__link fs-tone-${item.tone}`}
          aria-current={active === item.id ? "page" : undefined}
          onClick={() => onSelect(item.id)}
        >
          <span className="fs-subnav__icon">
            <s-icon type={item.icon as "globe"} size="small" />
          </span>
          {item.label}
          {edited.has(item.id) && <span className="fs-subnav__dot" title="Unsaved changes" />}
        </button>
      ))}
    </nav>
  );
}
