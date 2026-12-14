import { useState } from "react";
import { IconTile } from "../../components/ui";
import { arrowNav } from "../../components/a11y";
import type { HealthPoint } from "../../lib/history.server";

const W = 640;
const H = 200;
const PAD = { top: 12, right: 64, bottom: 26, left: 34 };
const SERIES = [
  { key: "readyPercent", label: "Ready %", color: "var(--fs-info-solid)" },
  { key: "score", label: "Feed score", color: "var(--fs-magic-solid)" },
] as const;

const fmtDay = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

function Delta({ now, then, suffix = "", invert = false }: { now: number; then: number; suffix?: string; invert?: boolean }) {
  const d = now - then;
  if (d === 0) return <span className="fs-hh-delta">no change</span>;
  const good = invert ? d < 0 : d > 0;
  return (
    <span className={`fs-hh-delta ${good ? "is-good" : "is-bad"}`}>
      {d > 0 ? "+" : "−"}
      {Math.abs(d).toLocaleString("en-US")}
      {suffix}
    </span>
  );
}

/**
 * Feed health over time: Ready % and feed score per day (one axis, both 0–100), with a crosshair
 * readout on hover / keyboard, and how ready, score and blocked moved over the period.
 */
export function HealthHistoryCard({ history }: { history: HealthPoint[] }) {
  const [days, setDays] = useState<30 | 90>(30);
  const [active, setActive] = useState<number | null>(null);
  // Period counted back from the newest record (no clock read during render).
  const newest = history[history.length - 1]?.day;
  const since = newest ? new Date(Date.parse(`${newest}T00:00:00Z`) - (days - 1) * 86400000).toISOString().slice(0, 10) : "";
  const points = history.filter((p) => p.day >= since);
  const first = points[0];
  const last = points[points.length - 1];

  const lows = points.flatMap((p) => [p.readyPercent, p.score]);
  const yMin = lows.length ? Math.max(0, Math.floor((Math.min(...lows) - 5) / 5) * 5) : 0;
  const yMax = 100;
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (points.length > 1 ? (i / (points.length - 1)) * innerW : innerW / 2);
  const y = (v: number) => PAD.top + (1 - (v - yMin) / (yMax - yMin || 1)) * innerH;
  const ticks = [yMin, Math.round((yMin + yMax) / 2), yMax];
  const shown = active === null ? null : points[active];

  return (
    <div className="fs-an-card">
      <div className="fs-an-card__head">
        <span className="fs-an-card__title">
          <IconTile icon="chart-line" tone="info" />
          <span>
            <s-text type="strong">Feed health over time</s-text>
            <span className="fs-an-card__sub">One point per day, from your syncs</span>
          </span>
        </span>
        <div className="fs-segmented" role="radiogroup" aria-label="Period" tabIndex={-1} onKeyDown={arrowNav}>
          {([30, 90] as const).map((d) => (
            <button key={d} type="button" role="radio" aria-checked={days === d} onClick={() => setDays(d)}>
              {d} days
            </button>
          ))}
        </div>
      </div>

      {!last ? (
        <s-text color="subdued">No history yet. It starts with your next sync.</s-text>
      ) : (
        <>
          <div className="fs-hh-kpis">
            <span>
              Ready <strong>{last.readyPercent}%</strong>{" "}
              {points.length > 1 && <Delta now={last.readyPercent} then={first.readyPercent} suffix=" pts" />}
            </span>
            <span>
              Score <strong>{last.score}</strong> {points.length > 1 && <Delta now={last.score} then={first.score} />}
            </span>
            <span>
              Blocked <strong>{last.blocked.toLocaleString("en-US")}</strong>{" "}
              {points.length > 1 && <Delta now={last.blocked} then={first.blocked} invert />}
            </span>
          </div>

          <div className="fs-hh-chart">
            <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Ready percent and feed score, last ${days} days`}>
              {ticks.map((t) => (
                <g key={t}>
                  <line className="fs-hh-grid" x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} />
                  <text className="fs-hh-axis" x={PAD.left - 6} y={y(t) + 4} textAnchor="end">
                    {t}
                  </text>
                </g>
              ))}
              <text className="fs-hh-axis" x={PAD.left} y={H - 6}>
                {fmtDay(points[0].day)}
              </text>
              {points.length > 1 && (
                <text className="fs-hh-axis" x={W - PAD.right} y={H - 6} textAnchor="end">
                  {fmtDay(last.day)}
                </text>
              )}
              {SERIES.map((s) => (
                <g key={s.key}>
                  {points.length > 1 && (
                    <polyline
                      className="fs-hh-line"
                      stroke={s.color}
                      points={points.map((p, i) => `${x(i)},${y(p[s.key])}`).join(" ")}
                    />
                  )}
                  <circle cx={x(points.length - 1)} cy={y(last[s.key])} r={4} fill={s.color} className="fs-hh-end" />
                  <text className="fs-hh-label" x={x(points.length - 1) + 8} y={y(last[s.key]) + 4} fill="#303030">
                    {s.label}
                  </text>
                </g>
              ))}
              {shown && active !== null && (
                <g>
                  <line className="fs-hh-cross" x1={x(active)} x2={x(active)} y1={PAD.top} y2={H - PAD.bottom} />
                  {SERIES.map((s) => (
                    <circle key={s.key} cx={x(active)} cy={y(shown[s.key])} r={4.5} fill={s.color} stroke="#fff" strokeWidth={2} />
                  ))}
                </g>
              )}
              {points.map((p, i) => {
                const left = i === 0 ? PAD.left : (x(i - 1) + x(i)) / 2;
                const right = i === points.length - 1 ? W - PAD.right : (x(i) + x(i + 1)) / 2;
                return (
                  <rect
                    key={p.day}
                    x={left}
                    y={PAD.top}
                    width={Math.max(right - left, 1)}
                    height={innerH}
                    fill="transparent"
                    onMouseEnter={() => setActive(i)}
                    onMouseLeave={() => setActive(null)}
                  />
                );
              })}
            </svg>
            {shown && active !== null && (
              <div
                className="fs-hh-tip"
                style={{ left: `${(x(active) / W) * 100}%`, transform: `translateX(${x(active) > W * 0.6 ? "-105%" : "8%"})` }}
              >
                <strong>{fmtDay(shown.day)}</strong>
                <span>Ready {shown.readyPercent}%</span>
                <span>Score {shown.score}</span>
                <span>Blocked {shown.blocked.toLocaleString("en-US")}</span>
              </div>
            )}
          </div>

          <div className="fs-hh-foot">
            <div className="fs-legend">
              {SERIES.map((s) => (
                <span key={s.key} className="fs-legend__item">
                  <span className="fs-dot" style={{ background: s.color }} />
                  {s.label}
                </span>
              ))}
            </div>
            {points.length < 2 && <s-text color="subdued">More points appear as your feed syncs each day.</s-text>}
          </div>

          {/* Keyboard and screen readers: the same numbers as a list. */}
          <ul className="fs-visually-hidden">
            {points.map((p) => (
              <li key={p.day}>
                {fmtDay(p.day)}: ready {p.readyPercent}%, score {p.score}, blocked {p.blocked}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
