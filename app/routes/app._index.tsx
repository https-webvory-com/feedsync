import { useEffect } from "react";
import type {
  ActionFunctionArgs,
  HeadersFunction,
  LoaderFunctionArgs,
} from "react-router";
import { useFetcher, useLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { useAppBridge } from "@shopify/app-bridge-react";
import { authenticate } from "../shopify.server";
import { getFeedFetches, publicOrigin } from "../lib/channels.server";
import { getHealthHistory } from "../lib/history.server";
import { computeAlerts } from "../lib/alerts.server";
import { planOf } from "../lib/billing.server";
import { getFeedSummary, startSync, stopSync, updateOnboarding } from "../lib/feed.server";
import { parseFeedSettings } from "../lib/feed";
import { saveFeedback, shouldAskFeedback } from "../lib/feedback.server";
import { FirstSyncState, SyncBanner, useSyncPolling } from "../components/sync";
import { StatCard, StatGrid } from "../components/ui";
import { timeAgo } from "../lib/format";
import { countItems } from "../features/products";
import {
  AlertsCard,
  FeedbackCard,
  PlanStrip,
  HomeHero,
  OnboardingGuide,
  TopFixesCard,
  type GuideStepId,
} from "../features/home";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const [summary, askFeedback, fetches, history] = await Promise.all([
    getFeedSummary(session.shop),
    shouldAskFeedback(session.shop),
    getFeedFetches(session.shop),
    getHealthHistory(session.shop, 14),
  ]);
  const counts = countItems(summary.compactItems);
  const settings = parseFeedSettings(summary.feed.settingsJson);
  const marked = settings.onboarding.done;
  const channelsOn =
    Object.entries(settings.channels).filter(([id, c]) => id !== "google" && c.enabled).length + settings.customFeeds.length;
  const guideDone: Record<GuideStepId, boolean> = {
    sync: summary.itemCount > 0,
    fix: summary.hasSnapshot && counts.blocked === 0,
    google: !!fetches.google || marked.includes("google"),
    settings: marked.includes("settings"),
    channels: channelsOn > 0 || marked.includes("channels"),
  };

  return {
    hasSnapshot: summary.hasSnapshot,
    syncing: summary.syncing,
    syncProgress: summary.syncProgress,
    syncStopped: summary.syncStopped,
    syncError: summary.syncError,
    counts,
    readyPercent: summary.readyPercent,
    feedScore: summary.feedScore,
    itemCount: summary.itemCount,
    productCount: summary.productCount,
    truncated: summary.truncated,
    lastSynced: timeAgo(summary.feed.lastGeneratedAt),
    topIssues: summary.issues.slice(0, 5),
    feedUrl: `${publicOrigin(request)}/feeds/${summary.feed.token}.xml`,
    askFeedback,
    plan: (() => {
      const p = planOf(session.shop, settings.billing);
      return {
        id: p.id,
        name: p.name,
        productLimit: p.limits.products,
        marketplaces: Object.entries(settings.channels).filter(([id, c]) => id !== "google" && c.enabled).length,
        marketplaceLimit: p.limits.marketplaces,
      };
    })(),
    alerts: computeAlerts({ history, fetches, settings, dismissed: settings.onboarding.dismissedAlerts }),
    guide: {
      hidden: settings.onboarding.hidden,
      done: guideDone,
      googleRead: fetches.google ? timeAgo(new Date(fetches.google)) : null,
      channelsOn,
    },
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const form = await request.formData();

  if (form.get("intent") === "feedback") {
    const rating = form.get("rating");
    if (rating !== "good" && rating !== "bad" && rating !== "dismissed") {
      return { message: "Unknown feedback" };
    }
    await saveFeedback(session.shop, rating, String(form.get("message") ?? ""));
    return {
      message: rating === "dismissed" ? "Got it, we won't ask again soon" : "Thanks for your feedback",
    };
  }

  if (form.get("intent") === "guide_mark") {
    await updateOnboarding(session.shop, { step: String(form.get("step")), done: form.get("done") === "true" });
    return { message: "" };
  }
  if (form.get("intent") === "alert_dismiss") {
    await updateOnboarding(session.shop, { dismissAlert: String(form.get("key") ?? "") });
    return { message: "" };
  }
  if (form.get("intent") === "guide_hidden") {
    const hidden = form.get("hidden") === "true";
    await updateOnboarding(session.shop, { hidden });
    return { message: hidden ? "Setup guide hidden. Bring it back from the top of Home." : "" };
  }

  if (form.get("intent") === "stop_sync") {
    await stopSync(session.shop);
    return { message: "" }; // the polling toast says "Sync stopped"
  }

  startSync(session.shop); // runs in the background; the page polls for the result
  return { message: "Refreshing your feed" };
};

export default function HomePage() {
  const d = useLoaderData<typeof loader>();
  const fetcher = useFetcher<typeof action>();
  const feedbackFetcher = useFetcher<typeof action>();
  const guideFetcher = useFetcher<typeof action>();
  const shopify = useAppBridge();
  const refreshing = fetcher.state !== "idle" || d.syncing;
  const refresh = () => fetcher.submit({ intent: "refresh" }, { method: "post" });
  const stop = () => fetcher.submit({ intent: "stop_sync" }, { method: "post" });
  const stopping = fetcher.state !== "idle" && fetcher.formData?.get("intent") === "stop_sync";
  useSyncPolling(d.syncing, d.syncError, d.syncStopped);

  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data?.message)
      shopify.toast.show(fetcher.data.message);
  }, [fetcher.state, fetcher.data, shopify]);

  useEffect(() => {
    if (guideFetcher.state === "idle" && guideFetcher.data?.message) shopify.toast.show(guideFetcher.data.message);
  }, [guideFetcher.state, guideFetcher.data, shopify]);

  useEffect(() => {
    if (feedbackFetcher.state === "idle" && feedbackFetcher.data)
      shopify.toast.show(feedbackFetcher.data.message);
  }, [feedbackFetcher.state, feedbackFetcher.data, shopify]);

  // Hide the card as soon as the merchant answers; the loader agrees after revalidation.
  const showFeedback = d.askFeedback && feedbackFetcher.state === "idle" && !feedbackFetcher.data;
  const sendFeedback = (rating: "good" | "bad" | "dismissed", message?: string) =>
    feedbackFetcher.submit(
      { intent: "feedback", rating, message: message ?? "" },
      { method: "post" },
    );

  return (
    <s-page heading="Home" inlineSize="large">
      <s-button
        slot="primary-action"
        variant="primary"
        icon="refresh"
        loading={refreshing}
        onClick={refresh}
      >
        Refresh feed
      </s-button>
      {d.guide.hidden && (
        <s-button slot="secondary-actions" icon="list-bulleted" onClick={() => guideFetcher.submit({ intent: "guide_hidden", hidden: "false" }, { method: "post" })}>
          Setup guide
        </s-button>
      )}

      {!d.hasSnapshot ? (
        d.syncError ? (
          <SyncBanner
            syncing={false}
            syncError={d.syncError}
            onRetry={refresh}
          />
        ) : (
          <FirstSyncState progress={d.syncProgress} />
        )
      ) : (
        <>
          <SyncBanner
            syncing={d.syncing}
            progress={d.syncProgress}
            syncError={d.syncError}
            onRetry={refresh}
            onStop={stop}
            stopping={stopping}
          />
          {!d.guide.hidden && (
            <OnboardingGuide
              done={d.guide.done}
              itemCount={d.itemCount}
              blocked={d.counts.blocked}
              feedUrl={d.feedUrl}
              googleRead={d.guide.googleRead}
              channelsOn={d.guide.channelsOn}
              syncing={refreshing}
              pending={guideFetcher.state !== "idle" && guideFetcher.formData?.get("intent") === "guide_mark" ? String(guideFetcher.formData.get("step")) : null}
              onSync={refresh}
              onMark={(step, done) => guideFetcher.submit({ intent: "guide_mark", step, done: String(done) }, { method: "post" })}
              onHide={() => guideFetcher.submit({ intent: "guide_hidden", hidden: "true" }, { method: "post" })}
            />
          )}
          <PlanStrip
            planId={d.plan.id}
            planName={d.plan.name}
            products={d.productCount}
            productLimit={d.plan.productLimit}
            marketplaces={d.plan.marketplaces}
            marketplaceLimit={d.plan.marketplaceLimit}
          />
          <AlertsCard alerts={d.alerts} onDismiss={(key) => guideFetcher.submit({ intent: "alert_dismiss", key }, { method: "post" })} />
          <HomeContent d={d} />
          {showFeedback && <FeedbackCard onSubmit={sendFeedback} />}
        </>
      )}
    </s-page>
  );
}

function HomeContent({
  d,
}: {
  d: ReturnType<typeof useLoaderData<typeof loader>>;
}) {
  const scoreTone =
    d.feedScore >= 80 ? "success" : d.feedScore >= 50 ? "warning" : "critical";
  return (
    <>
      {d.truncated && (
        <s-banner
          tone="warning"
          heading="Some products aren't in your feed yet"
        >
          The last sync couldn&apos;t use Shopify&apos;s full-catalog export, so only
          the first 2,000 products were added. Refresh the feed to try again.
        </s-banner>
      )}

      <HomeHero counts={d.counts} readyPercent={d.readyPercent} />

      <s-section accessibilityLabel="Feed at a glance">
        <StatGrid>
          <StatCard
            label="Feed score"
            value={`${d.feedScore}/100`}
            hint="Average listing quality"
            icon="star"
            tone={scoreTone}
            to="/app/products?sort=issues"
          />
          <StatCard
            label="Variants in feed"
            value={d.itemCount}
            hint="Sent to Google"
            icon="product"
            tone="info"
            to="/app/products"
          />
          <StatCard
            label="Products synced"
            value={d.productCount}
            hint="Active in Shopify"
            icon="store"
            tone="magic"
            to="/app/products"
          />
          <StatCard
            label="Last sync"
            value={d.lastSynced}
            hint="Updates when products change"
            icon="clock"
            tone="neutral"
          />
        </StatGrid>
      </s-section>

      <TopFixesCard issues={d.topIssues} itemCount={d.itemCount} />


    </>
  );
}

export const headers: HeadersFunction = (headersArgs) =>
  boundary.headers(headersArgs);
