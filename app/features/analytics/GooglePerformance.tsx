import { useState } from "react";
import { Link } from "react-router";
import { Dropdown, type DropdownOption } from "../../components/Dropdown";
import { CONNECT_GOOGLE_MODAL_ID } from "../../components/ConnectGoogleModal";
import { IconTile, StatCard, StatGrid } from "../../components/ui";
import { arrowNav } from "../../components/a11y";
import { changeHint, ctrOf, useGooglePerformance } from "../products/GooglePerformanceCards";
import type { GooglePerformance as Perf } from "../../lib/google.server";
import type { TopProduct } from "../../routes/app.google-performance";
import { thumbnailUrl } from "../../lib/format";

export const PERIODS = [
  { value: "7", label: "Last 7 days" },
  { value: "30", label: "Last 30 days" },
  { value: "90", label: "Last 90 days" },
] as const;

export type Period = (typeof PERIODS)[number]["value"];

const METRICS = [
  { value: "impressions", label: "Impressions" },
  { value: "clicks", label: "Clicks" },
  { value: "conversions", label: "Conversions" },
] as const;

type Metric = (typeof METRICS)[number]["value"];

export interface GooglePerformanceProps {
  /** Google is signed in with a Merchant Center account chosen. */
  connected: boolean;
  period: Period;
  country: string;
  countries: DropdownOption[];
  onChange: (next: { period?: Period; country?: string }) => void;
}

const fmt = (n: number) => Math.round(n).toLocaleString("en-US");

/**
 * Google performance from Merchant Center: period and country filters, KPI cards, a daily trend
 * and the top products. Not connected: "—" and the connect explainer, never made-up numbers.
 */
export function GooglePerformance({ connected, period, country, countries, onChange }: GooglePerformanceProps) {
  const [trendMetric, setTrendMetric] = useState<Metric>("impressions");
  const [topMetric, setTopMetric] = useState<Metric>("clicks");
  const days = Number(period);
  const periodLabel = PERIODS.find((p) => p.value === period)?.label ?? "";
  const { result, loading } = useGooglePerformance(connected, days, country);
  const data = result?.ok ? result.data : null;
  const products = result?.ok ? result.products : [];
  const dash = loading ? "…" : "—";

  return (
    <s-section heading="Google performance">
      <s-stack direction="block" gap="base">
        <div className="fs-an-filters">
          <Dropdown
            label="Period"
            labelHidden
            icon="calendar"
            value={period}
            options={PERIODS.map((p) => ({ value: p.value, label: p.label }))}
            onChange={(v) => onChange({ period: v as Period })}
            width="200px"
          />
          <Dropdown
            label="Country"
            labelHidden
            icon="globe"
            value={country}
            options={countries}
            onChange={(v) => onChange({ country: v })}
          />
          <span className="fs-an-filters__note">
            {connected ? (
              <s-badge tone="success">From Merchant Center</s-badge>
            ) : (
              <s-badge tone="info">Needs Google</s-badge>
            )}
          </span>
        </div>

        {result && !result.ok && connected && (
          <s-banner tone="warning" heading="Couldn't load Google performance">
            {result.message}
          </s-banner>
        )}

        <StatGrid>
          <StatCard
            label="Impressions"
            value={data ? fmt(data.totals.impressions) : dash}
            hint={data ? changeHint(data.totals.impressions, data.previous.impressions, days, `Times shown on Google · ${periodLabel}`) : `Times shown on Google · ${periodLabel}`}
            icon="view"
            tone="info"
          />
          <StatCard
            label="Clicks"
            value={data ? fmt(data.totals.clicks) : dash}
            hint={data ? changeHint(data.totals.clicks, data.previous.clicks, days, `Visits from Google · ${periodLabel}`) : `Visits from Google · ${periodLabel}`}
            icon="cursor"
            tone="magic"
          />
          <StatCard
            label="Click-through rate"
            value={data ? `${ctrOf(data.totals).toFixed(2)}%` : dash}
            hint="Clicks ÷ impressions"
            icon="chart-line"
            tone="success"
          />
          <StatCard
            label="Conversions"
            value={data ? fmt(data.totals.conversions) : dash}
            hint={`Free listings · ${periodLabel}`}
            icon="cart"
            tone="warning"
          />
        </StatGrid>

        <div className="fs-an-grid fs-an-grid--wide">
          <div className="fs-an-card">
            <div className="fs-an-card__head">
              <s-text type="strong">Trend</s-text>
              <MetricSwitch label="Trend metric" value={trendMetric} onChange={setTrendMetric} />
            </div>
            {!connected ? (
              <LockedBox rows={false} text={`${label(trendMetric)} by day for the period you pick.`} />
            ) : !data ? (
              <span className="fs-sk" style={{ inlineSize: "100%", blockSize: 200 }} />
            ) : data.daily.length === 0 ? (
              <s-text color="subdued">No data from Google for this period yet.</s-text>
            ) : (
              <TrendChart daily={data.daily} metric={trendMetric} />
            )}
          </div>

          <div className="fs-an-card">
            <div className="fs-an-card__head">
              <s-text type="strong">Top products</s-text>
              <MetricSwitch label="Rank top products by" value={topMetric} onChange={setTopMetric} />
            </div>
            {!connected ? (
              <LockedBox rows text={`Your 5 products with the most ${label(topMetric).toLowerCase()}.`} />
            ) : !data ? (
              <span className="fs-sk" style={{ inlineSize: "100%", blockSize: 200 }} />
            ) : (
              <TopList data={data} products={products} metric={topMetric} />
            )}
          </div>
        </div>
      </s-stack>
    </s-section>
  );
}

const label = (m: Metric) => METRICS.find((x) => x.value === m)?.label ?? m;

function MetricSwitch({ label: aria, value, onChange }: { label: string; value: Metric; onChange: (m: Metric) => void }) {
  return (
    <div className="fs-segmented" role="radiogroup" tabIndex={-1} onKeyDown={arrowNav} aria-label={aria}>
      {METRICS.map((m) => (
        <button key={m.value} type="button" role="radio" aria-checked={value === m.value} onClick={() => onChange(m.value)}>
          {m.label}
        </button>
      ))}
    </div>
  );
}

const W = 640;
const H = 200;
const PAD = { top: 12, right: 16, bottom: 26, left: 44 };
const fmtDay = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

/** One line, one point per day; hover or focus a day to read its value. */
function TrendChart({ daily, metric }: { daily: Perf["daily"]; metric: Metric }) {
  const [active, setActive] = useState<number | null>(null);
  const values = daily.map((d) => d[metric]);
  const max = Math.max(1, ...values);
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (daily.length > 1 ? (i / (daily.length - 1)) * innerW : innerW / 2);
  const y = (v: number) => PAD.top + (1 - v / max) * innerH;
  const ticks = [0, Math.round(max / 2), Math.round(max)];
  const shown = active === null ? null : daily[active];

  return (
    <div className="fs-hh-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${label(metric)} per day`}>
        {ticks.map((t) => (
          <g key={t}>
            <line className="fs-hh-grid" x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} />
            <text className="fs-hh-axis" x={PAD.left - 6} y={y(t) + 4} textAnchor="end">
              {fmt(t)}
            </text>
          </g>
        ))}
        <text className="fs-hh-axis" x={PAD.left} y={H - 6}>
          {fmtDay(daily[0].date)}
        </text>
        {daily.length > 1 && (
          <text className="fs-hh-axis" x={W - PAD.right} y={H - 6} textAnchor="end">
            {fmtDay(daily[daily.length - 1].date)}
          </text>
        )}
        {daily.length > 1 && (
          <polyline
            className="fs-hh-line"
            stroke="var(--fs-info-solid)"
            points={daily.map((d, i) => `${x(i)},${y(d[metric])}`).join(" ")}
          />
        )}
        {shown && active !== null && (
          <g>
            <line className="fs-hh-cross" x1={x(active)} x2={x(active)} y1={PAD.top} y2={H - PAD.bottom} />
            <circle cx={x(active)} cy={y(shown[metric])} r={4.5} fill="var(--fs-info-solid)" stroke="#fff" strokeWidth={2} />
          </g>
        )}
        {daily.map((d, i) => {
          const left = i === 0 ? PAD.left : (x(i - 1) + x(i)) / 2;
          const right = i === daily.length - 1 ? W - PAD.right : (x(i) + x(i + 1)) / 2;
          return (
            <rect
              key={d.date}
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
      <s-text color="subdued">
        {shown ? `${fmtDay(shown.date)}: ${fmt(shown[metric])} ${label(metric).toLowerCase()}` : "Hover a day to see its value."}
      </s-text>
    </div>
  );
}

/** The 5 products with the most of the chosen metric, with a bar for scale. */
function TopList({ data, products, metric }: { data: Perf; products: TopProduct[]; metric: Metric }) {
  const byId = new Map(products.map((p) => [p.offerId, p]));
  const top = [...data.top].sort((a, b) => b[metric] - a[metric]).filter((t) => t[metric] > 0).slice(0, 5);
  if (top.length === 0) return <s-text color="subdued">No {label(metric).toLowerCase()} from Google in this period yet.</s-text>;
  const max = top[0][metric] || 1;
  return (
    <div className="fs-list">
      {top.map((t, i) => {
        const p = byId.get(t.offerId);
        const name = p?.title ?? t.offerId;
        return (
          <div key={t.offerId} className="fs-row fs-row--static">
            <span className="fs-an-ghost__rank">{i + 1}</span>
            {p?.image ? (
              <img src={thumbnailUrl(p.image, 80)} alt="" width={32} height={32} style={{ borderRadius: 6, objectFit: "cover" }} />
            ) : (
              <IconTile icon="product" tone="info" />
            )}
            <span className="fs-row__body">
              {p?.productId ? <Link to={`/app/products/${p.productId}`}>{name}</Link> : <s-text>{name}</s-text>}
              <span className="fs-an-ghost__bar" style={{ width: `${Math.max(6, (t[metric] / max) * 100)}%`, background: "var(--fs-info-solid)" }} />
            </span>
            <s-text type="strong">{fmt(t[metric])}</s-text>
          </div>
        );
      })}
    </div>
  );
}

/** Not connected: a faint placeholder and the way to connect. */
function LockedBox({ rows, text }: { rows: boolean; text: string }) {
  return (
    <div className="fs-an-lockbox">
      <div className={`fs-an-lockbox__art${rows ? " fs-an-lockbox__art--rows" : ""}`} aria-hidden="true">
        {rows
          ? [0, 1, 2, 3, 4].map((i) => (
              <span key={i} className="fs-an-ghost">
                <span className="fs-an-ghost__rank">{i + 1}</span>
                <span className="fs-an-ghost__bar" style={{ width: `${82 - i * 13}%` }} />
              </span>
            ))
          : [0, 1, 2, 3].map((i) => <span key={i} className="fs-an-gridline" />)}
      </div>
      <div className="fs-an-locked">
        <IconTile icon="lock" tone="info" />
        <span className="fs-an-locked__text">
          <s-text type="strong">Connect Google to see this</s-text>
          <s-text color="subdued">{text}</s-text>
        </span>
        <s-button icon="link" commandFor={CONNECT_GOOGLE_MODAL_ID} command="--show">
          Connect Google
        </s-button>
      </div>
    </div>
  );
}
