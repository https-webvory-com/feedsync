import { useEffect, useState } from "react";
import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useFetcher, useLoaderData, useRevalidator, useSearchParams } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { useAppBridge } from "@shopify/app-bridge-react";
import { authenticate } from "../shopify.server";
import { getFeedSummary, startSync } from "../lib/feed.server";
import { parseFeedSettings } from "../lib/feed/settings";
import { saveFeedback } from "../lib/feedback.server";
import { getHealthHistory, healthOf, recordHealth } from "../lib/history.server";
import { SALES_WINDOWS, getSales, refreshSales, salesView } from "../lib/sales.server";
import { ORDERS_SCOPES, hasScopes } from "../lib/optionalScopes";
import { timeAgo } from "../lib/format";
import { FirstSyncState, SyncBanner, useSyncPolling } from "../components/sync";
import { ConnectGoogleModal } from "../components/ConnectGoogleModal";
import { GOOGLE_CONNECT_ENABLED } from "../lib/flags";
import { getGoogleConnection, readGoogleStatuses, summarizeGoogleIssues } from "../lib/google.server";
import { countryName } from "../features/settings/locales";
import { flagUrl } from "../features/settings/CountryFlag";
import {
  BrandsCard,
  CoverageCard,
  HealthHistoryCard,
  GooglePerformance,
  NewsCard,
  PERIODS,
  PriceStockCard,
  ProblemsCard,
  SalesCard,
  feedInsights,
  type Period,
} from "../features/analytics";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session, scopes } = await authenticate.admin(request);
  const summary = await getFeedSummary(session.shop);
  const settings = parseFeedSettings(summary.feed.settingsJson);
  const countries = settings.targetCountries;
  // Sales (optional read_orders): stored totals, refreshed in the background when old.
  const ordersAllowed = await scopes
    .query()
    .then((s) => hasScopes(s.granted, ORDERS_SCOPES))
    .catch(() => false);
  const salesState = ordersAllowed ? await getSales(session.shop, settings) : null;
  const sales = {
    allowed: ordersAllowed,
    loading: salesState?.loading ?? false,
    error: salesState?.error ?? null,
    updated: salesState?.fetchedAt ? timeAgo(new Date(salesState.fetchedAt)).toLowerCase() : null,
    views: salesState?.data ? SALES_WINDOWS.map((w) => salesView(salesState.data!, summary.compactItems, w)) : null,
  };
  const google = GOOGLE_CONNECT_ENABLED ? await getGoogleConnection(session.shop).catch(() => null) : null;
  const googleIssues =
    google?.merchantId && google.statusesAt
      ? summarizeGoogleIssues((await readGoogleStatuses(session.shop)).statuses).slice(0, 20)
      : null;
  let history = await getHealthHistory(session.shop, 90);
  // First visit (or no sync today yet): start the history from the current feed, so the chart has a point.
  if (summary.hasSnapshot && summary.feed.lastGeneratedAt) {
    const day = summary.feed.lastGeneratedAt.toISOString().slice(0, 10);
    if (!history.some((p) => p.day === day)) {
      await recordHealth(session.shop, healthOf(summary.compactItems, day)).catch(() => undefined);
      history = await getHealthHistory(session.shop, 90);
    }
  }

  return {
    hasSnapshot: summary.hasSnapshot,
    syncing: summary.syncing,
    syncProgress: summary.syncProgress,
    syncStopped: summary.syncStopped,
    syncError: summary.syncError,
    insights: feedInsights(summary.compactItems),
    issues: summary.issues,
    googleConnected: !!google?.merchantId,
    googleIssues,
    countries,
    history,
    sales,
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const form = await request.formData();
  if (form.get("intent") === "sales_refresh") {
    const summary = await getFeedSummary(session.shop);
    void refreshSales(session.shop, parseFeedSettings(summary.feed.settingsJson));
    return { message: "Refreshing sales" };
  }
  if (form.get("intent") === "sales_connected") {
    return { message: "Orders connected. Reading your sales" };
  }
  if (form.get("intent") === "idea") {
    const idea = String(form.get("message") ?? "").trim();
    if (!idea) return { message: "Write your idea first" };
    await saveFeedback(session.shop, "idea", idea);
    return { message: "Thanks, your idea reached the team" };
  }
  startSync(session.shop);
  return { message: "Refreshing your feed" };
};

export default function AnalyticsPage() {
  const d = useLoaderData<typeof loader>();
  const [params, setParams] = useSearchParams();
  const fetcher = useFetcher<typeof action>();
  const shopify = useAppBridge();
  useSyncPolling(d.syncing, d.syncError, d.syncStopped);
  const revalidator = useRevalidator();

  // Sales are read in the background: check again every 3 seconds until they arrive.
  useEffect(() => {
    if (!d.sales.loading) return;
    const t = setTimeout(() => revalidator.revalidate(), 3000);
    return () => clearTimeout(t);
  }, [d.sales.loading, d.sales.updated, revalidator]);

  // read_orders is optional: Shopify asks the merchant, then the loader starts reading orders.
  const [connecting, setConnecting] = useState(false);
  const connectOrders = async () => {
    setConnecting(true);
    try {
      const res = await shopify.scopes.request(ORDERS_SCOPES);
      if (res.result === "granted-all") fetcher.submit({ intent: "sales_connected" }, { method: "post" });
    } catch {
      shopify.toast.show("Couldn't ask for permission. Try again.", { isError: true });
    } finally {
      setConnecting(false);
    }
  };

  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data?.message) shopify.toast.show(fetcher.data.message);
  }, [fetcher.state, fetcher.data, shopify]);

  // Filters live in the URL so the view is shareable and Back works. Only the Google cards use them.
  const period = (PERIODS.some((p) => p.value === params.get("period")) ? params.get("period") : "30") as Period;
  const country = d.countries.includes(params.get("country") ?? "") ? (params.get("country") as string) : "all";
  const countryOptions = [
    { value: "all", label: "All countries", hint: `${d.countries.length} target ${d.countries.length === 1 ? "country" : "countries"}` },
    ...d.countries.map((c) => ({ value: c, label: countryName(c), image: flagUrl(c) })),
  ];
  const setFilters = (next: { period?: Period; country?: string }) => {
    const p = new URLSearchParams(params);
    const nextPeriod = next.period ?? period;
    const nextCountry = next.country ?? country;
    if (nextPeriod === "30") p.delete("period");
    else p.set("period", nextPeriod);
    if (nextCountry === "all") p.delete("country");
    else p.set("country", nextCountry);
    setParams(p, { replace: true, preventScrollReset: true });
  };

  const refresh = () => fetcher.submit({ intent: "refresh" }, { method: "post" });
  const sendingIdea = fetcher.state !== "idle" && fetcher.formData?.get("intent") === "idea";

  return (
    <s-page heading="Analytics" inlineSize="large">
      {!d.hasSnapshot ? (
        d.syncError ? (
          <SyncBanner syncing={false} syncError={d.syncError} onRetry={refresh} />
        ) : (
          <FirstSyncState progress={d.syncProgress} />
        )
      ) : (
        <>
          <SyncBanner syncing={d.syncing} progress={d.syncProgress} syncError={d.syncError} onRetry={refresh} />

          {GOOGLE_CONNECT_ENABLED && (
            <GooglePerformance connected={d.googleConnected} period={period} country={country} countries={countryOptions} onChange={setFilters} />
          )}

          <s-section accessibilityLabel="Sales">
            <SalesCard
              {...d.sales}
              connecting={connecting}
              onConnect={connectOrders}
              onRefresh={() => fetcher.submit({ intent: "sales_refresh" }, { method: "post" })}
            />
          </s-section>

          <s-section heading="Your feed">
            <div style={{ marginBottom: 16 }}>
              <HealthHistoryCard history={d.history} />
            </div>
            {/* Two columns that end level: the last card of each grows (the price chart gets taller). */}
            <div className="fs-an-cols">
              <div className="fs-an-col">
                <CoverageCard insights={d.insights} />
                <BrandsCard insights={d.insights} />
              </div>
              <div className="fs-an-col">
                <ProblemsCard issues={d.issues} total={d.insights.total} google={d.googleConnected ? d.googleIssues ?? [] : null} />
                <PriceStockCard insights={d.insights} />
              </div>
            </div>
          </s-section>

          <s-section accessibilityLabel="News and ideas">
            <NewsCard
              sending={sendingIdea}
              onSuggest={(idea) => fetcher.submit({ intent: "idea", message: idea }, { method: "post" })}
            />
          </s-section>
        </>
      )}
      {GOOGLE_CONNECT_ENABLED && <ConnectGoogleModal />}
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
