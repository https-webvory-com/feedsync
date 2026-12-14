/**
 * FeedSync design components: colourful, animated building blocks used across screens.
 * Styles live in app/styles/app.css (classes prefixed `fs-`). Polaris components inside
 * them keep the admin look; see docs/UI_GUIDE.md.
 */
import type { ReactNode } from "react";
import { Link } from "react-router";

export type Tone = "success" | "warning" | "critical" | "info" | "magic" | "neutral";

/** Polaris icon tone for each of our tones (Polaris icons have no purple tone; the tile supplies it). */
const ICON_TONE = {
  success: "success",
  warning: "warning",
  critical: "critical",
  info: "info",
  magic: "info",
  neutral: "neutral",
} as const;

export function IconTile({ icon, tone, size = "base" }: { icon: string; tone: Tone; size?: "base" | "large" }) {
  return (
    <span className={`fs-icon-tile fs-tone-${tone}${size === "large" ? " fs-icon-tile--lg" : ""}`} aria-hidden="true">
      <s-icon type={icon as "product"} tone={ICON_TONE[tone]} />
    </span>
  );
}

export interface StatCardProps {
  label: string;
  value: number | string;
  hint?: string;
  icon: string;
  tone: Tone;
  /** Percentage chip next to the value. */
  share?: number;
  /** Navigates when set; with onClick it is a toggle button; with neither it is static. */
  to?: string;
  onClick?: () => void;
  selected?: boolean;
}

/** Colourful KPI card with accent strip, icon tile and hover lift. Clickable. */
export function StatCard({ label, value, hint, icon, tone, share, to, onClick, selected }: StatCardProps) {
  const content = (
    <>
      <span className="fs-stat__head">
        <IconTile icon={icon} tone={tone} />
        {label}
      </span>
      <span className="fs-stat__value">
        {typeof value === "number" ? value.toLocaleString("en-US") : value}
        {share !== undefined && <span className="fs-stat__share">{share}%</span>}
      </span>
      {hint && <span className="fs-stat__hint">{hint}</span>}
    </>
  );

  const className = `fs-stat fs-tone-${tone}`;
  if (to) {
    return (
      <Link to={to} className={className} title={hint} aria-current={selected ? "true" : undefined}>
        {content}
      </Link>
    );
  }
  if (!onClick) return <div className={`${className} fs-stat--static`} title={hint}>{content}</div>;
  return (
    <button type="button" className={className} title={hint} onClick={onClick} aria-pressed={selected}>
      {content}
    </button>
  );
}

/** `compact`: smaller cards for page summaries (Settings), so the content below stays in view. */
export function StatGrid({ children, compact = false }: { children: ReactNode; compact?: boolean }) {
  return <div className={`fs-stat-grid fs-stagger${compact ? " fs-stat-grid--compact" : ""}`}>{children}</div>;
}

export interface Segment {
  key: string;
  label: string;
  value: number;
  tone: Tone;
  to?: string;
}

/** Thin multi-colour bar showing how a total splits across statuses, with a clickable legend. */
export function StatusBar({ segments, label }: { segments: Segment[]; label: string }) {
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  const visible = segments.filter((s) => s.value > 0);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div className="fs-bar" role="img" aria-label={label}>
        {visible.map((s) => (
          <span
            key={s.key}
            className={`fs-bar__seg fs-tone-${s.tone}`}
            style={{ flexGrow: s.value }}
            title={`${s.label}: ${s.value.toLocaleString("en-US")}`}
          />
        ))}
      </div>
      <div className="fs-legend">
        {segments.map((s) => {
          const pct = total ? Math.round((s.value / total) * 100) : 0;
          const inner = (
            <>
              <span className="fs-dot" />
              <span>
                {s.label} <strong>{s.value.toLocaleString("en-US")}</strong> · {pct}%
              </span>
            </>
          );
          return s.to ? (
            <Link key={s.key} to={s.to} className={`fs-legend__item fs-tone-${s.tone}`}>
              {inner}
            </Link>
          ) : (
            <span key={s.key} className={`fs-legend__item fs-tone-${s.tone}`}>
              {inner}
            </span>
          );
        })}
      </div>
    </div>
  );
}

/** Donut chart of segments with a big number in the middle. Arcs draw in on load. */
export function HealthRing({ segments, value, caption }: { segments: Segment[]; value: string; caption: string }) {
  const size = 148;
  const stroke = 14;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  const gap = total > 0 && segments.filter((s) => s.value > 0).length > 1 ? 3 : 0;

  const shown = segments.filter((s) => s.value > 0 && total > 0);
  const arcs = shown.map((s, i) => {
    const len = (s.value / total) * c;
    const offset = shown.slice(0, i).reduce((sum, prev) => sum + (prev.value / total) * c, 0);
    return { ...s, dash: Math.max(len - gap, 0.5), offset };
  });

  return (
    <div className="fs-ring" role="img" aria-label={`${value} ${caption}`}>
      <svg viewBox={`0 0 ${size} ${size}`}>
        <circle className="fs-ring__track" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} />
        {arcs.map((a) => (
          <circle
            key={a.key}
            className={`fs-ring__arc fs-tone-${a.tone}`}
            cx={size / 2}
            cy={size / 2}
            r={r}
            strokeWidth={stroke}
            strokeDasharray={`${a.dash} ${c}`}
            strokeDashoffset={-a.offset}
          >
            <title>{`${a.label}: ${a.value.toLocaleString("en-US")}`}</title>
          </circle>
        ))}
      </svg>
      <div className="fs-ring__center">
        <span className="fs-ring__value">{value}</span>
        <span className="fs-ring__label">{caption}</span>
      </div>
    </div>
  );
}

/** Thin progress meter in a tone colour. */
export function Meter({ percent, tone }: { percent: number; tone: Tone }) {
  return (
    <div className={`fs-meter fs-tone-${tone}`} aria-hidden="true">
      <div className="fs-meter__fill" style={{ width: `${Math.max(2, Math.min(100, percent))}%` }} />
    </div>
  );
}
