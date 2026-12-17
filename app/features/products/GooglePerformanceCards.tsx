import { useEffect } from "react";
import { useFetcher } from "react-router";
import { StatCard, StatGrid } from "../../components/ui";
import { CONNECT_GOOGLE_MODAL_ID } from "../../components/ConnectGoogleModal";
import type { GooglePerformanceResult } from "../../routes/app.google-performance";
import type { PerformanceTotals } from "../../lib/google.server";

/** Loads Google performance after the page (Merchant Center reports can take a few seconds). */
export function useGooglePerformance(enabled: boolean, days: number, country?: string) {
  const fetcher = useFetcher<GooglePerformanceResult>();
  const { load } = fetcher;
  useEffect(() => {
    if (!enabled) return;
    const params = new URLSearchParams({ days: String(days) });
    if (country && country !== "all") params.set("country", country);
    load(`/app/google-performance?${params}`);
  }, [enabled, days, country, load]);
  return { result: fetcher.data, loading: enabled && (fetcher.state !== "idle" || !fetcher.data) };
}

const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
export const ctrOf = (t: PerformanceTotals) => (t.impressions ? (t.clicks / t.impressions) * 100 : 0);

/** "+12% vs previous 30 days" (or nothing when there is no earlier data to compare). */
export function changeHint(now: number, before: number, days: number, base: string) {
  if (!before) return base;
  const pct = Math.round(((now - before) / before) * 100);
  return `${pct >= 0 ? "+" : ""}${pct}% vs previous ${days} days`;
}

/**
 * Google performance KPIs (last 30 days) from Merchant Center. Not connected: "—" and a connect
 * prompt, never made-up numbers.
 */
export function GooglePerformanceCards({ connected }: { connected: boolean }) {
  const { result, loading } = useGooglePerformance(connected, 30);
  const data = result?.ok ? result.data : null;
  const dash = loading ? "…" : "—";
  const conversionRate = data && data.totals.clicks ? (data.totals.conversions / data.totals.clicks) * 100 : null;

  return (
    <s-section heading="Google performance">
      <s-stack direction="block" gap="base">
        <s-grid gridTemplateColumns="1fr auto" gap="small" alignItems="center">
          <s-text color="subdued">
            {!connected
              ? "Last 30 days · Connect Google Merchant Center to see these numbers."
              : result && !result.ok
                ? result.message
                : "Last 30 days, from Merchant Center. Conversions count free listings only."}
          </s-text>
          {!connected && (
            <s-button icon="link" commandFor={CONNECT_GOOGLE_MODAL_ID} command="--show">
              Connect Google
            </s-button>
          )}
        </s-grid>
        <StatGrid>
          <StatCard
            label="Impressions"
            value={data ? fmt(data.totals.impressions) : dash}
            hint={data ? changeHint(data.totals.impressions, data.previous.impressions, 30, "Times shown on Google") : "Times shown on Google"}
            icon="view"
            tone="info"
          />
          <StatCard
            label="Clicks"
            value={data ? fmt(data.totals.clicks) : dash}
            hint={data ? changeHint(data.totals.clicks, data.previous.clicks, 30, "Visits from Google") : "Visits from Google"}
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
            label="Conversion rate"
            value={conversionRate !== null ? `${conversionRate.toFixed(2)}%` : dash}
            hint="Conversions ÷ clicks"
            icon="cart"
            tone="warning"
          />
        </StatGrid>
      </s-stack>
    </s-section>
  );
}
