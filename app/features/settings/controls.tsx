import { IconTile, type Tone } from "../../components/ui";
import { arrowNav } from "../../components/a11y";

/**
 * Settings controls: compact option cards (radio) and a switch row. Plain buttons with ARIA
 * roles, styled in app.css.
 */

export interface ChoiceOption<T extends string> {
  value: T;
  label: string;
  description: string;
  icon: string;
  tone: Tone;
  recommended?: boolean;
}

export function ChoiceCards<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: ChoiceOption<T>[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="fs-choice-group">
      <span className="fs-choice-group__label">{label}</span>
      <div className="fs-choices" role="radiogroup" tabIndex={-1} onKeyDown={arrowNav} aria-label={label}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={o.value === value}
            className={`fs-choice fs-tone-${o.tone}`}
            onClick={() => onChange(o.value)}
          >
            <IconTile icon={o.icon} tone={o.tone} />
            <span className="fs-choice__body">
              <span className="fs-choice__label">
                {o.label}
                {o.recommended && <span className="fs-choice__rec">Recommended</span>}
              </span>
              <span className="fs-choice__desc">{o.description}</span>
            </span>
            <span className="fs-choice__check" aria-hidden="true" />
          </button>
        ))}
      </div>
    </div>
  );
}

export function SwitchRow({
  label,
  description,
  icon,
  tone,
  checked,
  onChange,
}: {
  label: string;
  icon: string;
  tone: Tone;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <button type="button" role="switch" aria-checked={checked} className={`fs-switch-row fs-tone-${tone}`} onClick={() => onChange(!checked)}>
      <IconTile icon={icon} tone={tone} />
      <span className="fs-switch-row__text">
        <span className="fs-switch-row__label">{label}</span>
        {description && <span className="fs-switch-row__desc">{description}</span>}
      </span>
      <span className="fs-switch" aria-hidden="true">
        <span className="fs-switch__knob" />
      </span>
    </button>
  );
}

export interface CheckOption<T extends string> {
  value: T;
  label: string;
  description: string;
  icon: string;
  tone: Tone;
}

/** Multi-select version of ChoiceCards: each card is a checkbox. */
export function CheckCards<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T[];
  options: CheckOption<T>[];
  onChange: (value: T[]) => void;
}) {
  const toggle = (v: T) =>
    onChange(value.includes(v) ? value.filter((x) => x !== v) : options.map((o) => o.value).filter((x) => x === v || value.includes(x)));
  return (
    <div className="fs-choice-group">
      <span className="fs-choice-group__label">{label}</span>
      <div className="fs-choices" role="group" aria-label={label}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="checkbox"
            aria-checked={value.includes(o.value)}
            className={`fs-choice fs-choice--check fs-tone-${o.tone}`}
            onClick={() => toggle(o.value)}
          >
            <IconTile icon={o.icon} tone={o.tone} />
            <span className="fs-choice__body">
              <span className="fs-choice__label">{o.label}</span>
              <span className="fs-choice__desc">{o.description}</span>
            </span>
            <span className="fs-choice__check" aria-hidden="true" />
          </button>
        ))}
      </div>
    </div>
  );
}

/** Removable word chips plus an input to add more. */
export function WordChips({
  label,
  words,
  max,
  placeholder,
  onChange,
}: {
  label: string;
  words: string[];
  max: number;
  placeholder: string;
  onChange: (words: string[]) => void;
}) {
  const add = (input: HTMLInputElement) => {
    const next = input.value
      .split(",")
      .map((w) => w.trim().toLowerCase().replace(/\s+/g, " ").slice(0, 40))
      .filter((w) => w && !words.includes(w));
    if (next.length) onChange([...words, ...next].slice(0, max));
    input.value = "";
  };
  return (
    <div className="fs-words">
      {words.length > 0 && (
        <div className="fs-words__list" aria-label={label}>
          {words.map((w) => (
            <span key={w} className="fs-word">
              {w}
              <button type="button" className="fs-word__x" aria-label={`Remove ${w}`} onClick={() => onChange(words.filter((x) => x !== w))}>
                ×
              </button>
            </span>
          ))}
        </div>
      )}
      <form
        className="fs-words__add"
        onSubmit={(e) => {
          e.preventDefault();
          const input = e.currentTarget.elements.namedItem("word");
          if (input instanceof HTMLInputElement) add(input);
        }}
      >
        <input name="word" className="fs-input" aria-label={label} placeholder={placeholder} disabled={words.length >= max} />
        <button type="submit" className="fs-btn" disabled={words.length >= max}>
          Add
        </button>
      </form>
    </div>
  );
}
