import { useState } from "react";
import { Dropdown, type DropdownOption } from "../../components/Dropdown";
import { CONNECT_GOOGLE_MODAL_ID } from "../../components/ConnectGoogleModal";
import { IconTile, StatCard, StatGrid } from "../../components/ui";
import { arrowNav } from "../../components/a11y";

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
  period: Period;
  country: string;
  countries: DropdownOption[];
  onChange: (next: { period?: Period; country?: string }) => void;
}

/**
 * Google performance: period and country filters, KPI cards, a trend chart and top products.
 * The numbers come from Merchant Center, so until Google is connected every value shows "—"
 * and each card offers the connect explainer. Never made-up numbers (UI_GUIDE).
 */
export function GooglePerformance({ period, country, countries, onChange }: GooglePerformanceProps) {
  const [trendMetric, setTrendMetric] = useState<Metric>("impressions");
  const [topMetric, setTopMetric] = useState<Metric>("impressions");
  const periodLabel = PERIODS.find((p) => p.value === period)?.label ?? "";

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
            <s-badge tone="info">Needs Google</s-badge>
          </span>
        </div>

        <StatGrid>
          <StatCard label="Impressions" value="—" hint={`Times shown on Google · ${periodLabel}`} icon="view" tone="info" />
          <StatCard label="Clicks" value="—" hint={`Visits from Google · ${periodLabel}`} icon="cursor" tone="magic" />
          <StatCard label="Click-through rate" value="—" hint="Clicks ÷ impressions" icon="chart-line" tone="success" />
          <StatCard label="Conversions" value="—" hint={`Orders from Google · ${periodLabel}`} icon="cart" tone="warning" />
        </StatGrid>

        <div className="fs-an-grid fs-an-grid--wide">
          <div className="fs-an-card">
            <div className="fs-an-card__head">
              <s-text type="strong">Trend</s-text>
              <MetricSwitch label="Trend metric" value={trendMetric} onChange={setTrendMetric} />
            </div>
            <div className="fs-an-lockbox">
              <div className="fs-an-lockbox__art" aria-hidden="true">
                {[0, 1, 2, 3].map((i) => (
                  <span key={i} className="fs-an-gridline" />
                ))}
              </div>
              <Locked text={`${label(trendMetric)} by day, this period vs the one before.`} />
            </div>
          </div>

          <div className="fs-an-card">
            <div className="fs-an-card__head">
              <s-text type="strong">Top products</s-text>
              <MetricSwitch label="Rank top products by" value={topMetric} onChange={setTopMetric} />
            </div>
            <div className="fs-an-lockbox">
              <div className="fs-an-lockbox__art fs-an-lockbox__art--rows" aria-hidden="true">
                {[0, 1, 2, 3, 4].map((i) => (
                  <span key={i} className="fs-an-ghost">
                    <span className="fs-an-ghost__rank">{i + 1}</span>
                    <span className="fs-an-ghost__bar" style={{ width: `${82 - i * 13}%` }} />
                  </span>
                ))}
              </div>
              <Locked text={`Your 5 products with the most ${label(topMetric).toLowerCase()}, with change.`} />
            </div>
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
        <button
          key={m.value}
          type="button"
          role="radio"
          aria-checked={value === m.value}
          onClick={() => onChange(m.value)}
        >
          {m.label}
        </button>
      ))}
    </div>
  );
}

/** What the card will show, and the way to unlock it. */
function Locked({ text }: { text: string }) {
  return (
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
  );
}
