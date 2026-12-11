import { useCallback, useEffect, useId, useRef, useState } from "react";

export interface DropdownOption {
  value: string;
  label: string;
  /** Small grey text under the label, e.g. a count. */
  hint?: string;
  /** Small round image before the label, e.g. a country flag. */
  image?: string;
}

export interface DropdownProps {
  label: string;
  /** Hide the label visually (still read by screen readers). */
  labelHidden?: boolean;
  value: string;
  options: DropdownOption[];
  onChange: (value: string) => void;
  icon?: string;
  /** Shows a search box; on by default for lists longer than 8. */
  searchable?: boolean;
  placeholder?: string;
  disabled?: boolean;
  /** List width; never narrower than the trigger. */
  width?: `${number}px`;
}

const GAP = 4;
const MAX_LIST_HEIGHT = 320;
const MIN_LIST_HEIGHT = 140;

/**
 * FeedSync's select: a field-style button that opens a styled option list (hover, check mark,
 * search) instead of the browser's plain dropdown. The list always opens below the button; when
 * space is short it gets shorter and scrolls. It lives in the browser's top layer (native
 * popover), so cards never clip it. Keyboard: arrows to move, Enter to pick, Esc to close.
 */
export function Dropdown({
  label,
  labelHidden,
  value,
  options,
  onChange,
  icon,
  searchable,
  placeholder = "Select",
  disabled,
  width = "280px",
}: DropdownProps) {
  const listId = `fs-dd-${useId().replace(/:/g, "")}`;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const current = options.find((o) => o.value === value);
  const showSearch = searchable ?? options.length > 8;
  const q = query.trim().toLowerCase();
  const shown = q ? options.filter((o) => o.label.toLowerCase().includes(q)) : options;

  /** Pin the panel under the trigger, inside the visible window. */
  const place = useCallback(() => {
    const trigger = triggerRef.current;
    const panel = panelRef.current;
    if (!trigger || !panel) return;
    const r = trigger.getBoundingClientRect();
    const panelWidth = Math.max(r.width, parseInt(width, 10));
    const left = Math.max(8, Math.min(r.left, window.innerWidth - panelWidth - 8));
    const room = window.innerHeight - r.bottom - GAP - 8;
    panel.style.top = `${r.bottom + GAP}px`;
    panel.style.left = `${left}px`;
    panel.style.width = `${panelWidth}px`;
    panel.style.maxHeight = `${Math.max(MIN_LIST_HEIGHT, Math.min(MAX_LIST_HEIGHT, room))}px`;
  }, [width]);

  const close = useCallback((refocus = true) => {
    const panel = panelRef.current;
    if (panel?.matches(":popover-open")) panel.hidePopover();
    setOpen(false);
    setQuery("");
    if (refocus) triggerRef.current?.focus();
  }, []);

  const show = () => {
    const panel = panelRef.current;
    if (!panel || disabled) return;
    place();
    panel.showPopover();
    setOpen(true);
    // Focus the search box, or the selected option, once it's painted.
    requestAnimationFrame(() => {
      const target =
        panel.querySelector<HTMLElement>(".fs-dd__search s-search-field") ??
        panel.querySelector<HTMLButtonElement>('[aria-selected="true"]') ??
        panel.querySelector<HTMLButtonElement>(".fs-dd__option");
      target?.focus();
    });
  };

  // While open: follow scrolling and resizing, close on an outside click.
  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!panelRef.current?.contains(t) && !triggerRef.current?.contains(t)) close(false);
    };
    // Esc closes; arrows move between options while focus is inside the list.
    const onKey = (e: KeyboardEvent) => {
      if (!panelRef.current?.contains(document.activeElement)) return;
      if (e.key === "Escape") {
        e.preventDefault();
        close();
        return;
      }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      const items = [...panelRef.current.querySelectorAll<HTMLButtonElement>(".fs-dd__option")];
      const i = items.indexOf(document.activeElement as HTMLButtonElement);
      const next = e.key === "ArrowDown" ? Math.min(i + 1, items.length - 1) : Math.max(i - 1, 0);
      items[next]?.focus();
    };
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, place, close]);

  const pick = (v: string) => {
    if (v !== value) onChange(v);
    close();
  };


  return (
    <div className="fs-dd">
      {!labelHidden && <span className="fs-dd__label">{label}</span>}
      <button
        ref={triggerRef}
        type="button"
        className={`fs-dd__btn${current ? "" : " fs-dd__btn--empty"}${open ? " is-open" : ""}`}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={`${label}: ${current?.label ?? placeholder}`}
        onClick={() => (open ? close() : show())}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" && !open) {
            e.preventDefault();
            show();
          }
        }}
      >
        {icon && <s-icon type={icon as "sort"} size="small" />}
        <span className="fs-dd__value">{current?.label ?? placeholder}</span>
        <span className="fs-dd__caret">
          <s-icon type="chevron-down" size="small" />
        </span>
      </button>

      <div
        ref={(el) => {
          panelRef.current = el;
          // React 18 has no `popover` prop. "manual": we decide when it closes.
          el?.setAttribute("popover", "manual");
        }}
        className="fs-dd__panel"
      >
        {showSearch && (
          <div className="fs-dd__search">
            <s-search-field
              label={`Search ${label.toLowerCase()}`}
              labelAccessibilityVisibility="exclusive"
              placeholder="Search"
              value={query}
              onInput={(e) => setQuery(e.currentTarget.value)}
            />
          </div>
        )}
        <div id={listId} className="fs-dd__list" role="listbox" aria-label={label}>
          {shown.map((o) => {
            const selected = o.value === value;
            return (
              <button
                key={o.value}
                type="button"
                role="option"
                aria-selected={selected}
                className={`fs-dd__option${selected ? " fs-dd__option--selected" : ""}`}
                onClick={() => pick(o.value)}
              >
                {o.image && <img className="fs-dd__img" src={o.image} alt="" width={20} height={20} loading="lazy" />}
                <span className="fs-dd__text">
                  <span>{o.label}</span>
                  {o.hint && <span className="fs-dd__hint">{o.hint}</span>}
                </span>
                {selected && <s-icon type="check" tone="info" size="small" />}
              </button>
            );
          })}
          {shown.length === 0 && <div className="fs-dd__empty">No matches for “{query}”</div>}
        </div>
      </div>
    </div>
  );
}
