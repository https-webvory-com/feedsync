import { useEffect, useRef } from "react";
import { useRevalidator } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";

/** Mirrors SyncProgress in lib/feed.server.ts (kept here so this file stays client-safe). */
export interface SyncProgressValue {
  percent: number;
  step: string;
  stopping?: boolean;
}

/**
 * Filling bar with the current step and percent. The fill eases between polls and a light
 * shine runs across it, so it never looks frozen. Without a number (sync started by another
 * server process) it shows a moving bar instead.
 */
export function SyncProgressBar({ progress }: { progress: SyncProgressValue | null | undefined }) {
  const percent = progress?.percent;
  return (
    <div
      className="fs-progress"
      role="progressbar"
      aria-label="Sync progress"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      aria-valuetext={progress ? `${progress.step}, ${percent}%` : "Syncing"}
    >
      <div className="fs-progress__head">
        <span className="fs-progress__step">{progress?.step ?? "Syncing with Shopify"}</span>
        {percent !== undefined && <span className="fs-progress__pct">{percent}%</span>}
      </div>
      <ProgressTrack percent={percent} />
    </div>
  );
}

function ProgressTrack({ percent }: { percent: number | undefined }) {
  return (
    <div className="fs-progress__track">
      <span
        className={`fs-progress__fill${percent === undefined ? " fs-progress__fill--moving" : ""}`}
        style={percent === undefined ? undefined : { width: `${Math.max(percent, 2)}%` }}
      />
    </div>
  );
}

/**
 * Refresh with data already on screen: one slim strip (title, step, percent, Stop) over a thin
 * bar, so the page content barely moves down.
 */
export function SyncStrip({
  progress,
  onStop,
  stopping,
}: {
  progress: SyncProgressValue | null | undefined;
  onStop?: () => void;
  stopping?: boolean;
}) {
  const stoppingNow = !!progress?.stopping || stopping;
  const percent = stoppingNow ? undefined : progress?.percent;
  return (
    <div
      className={`fs-syncstrip${stoppingNow ? " fs-syncstrip--stopping" : ""}`}
      role="progressbar"
      aria-label="Refreshing your feed"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      aria-valuetext={progress ? `${progress.step}, ${percent}%` : "Syncing"}
    >
      <div className="fs-syncstrip__row">
        <s-spinner accessibilityLabel="Syncing" size="base" />
        <span className="fs-syncstrip__title">Refreshing your feed</span>
        <span className="fs-syncstrip__step">
          {stoppingNow ? "Stopping… your current feed stays as it is" : (progress?.step ?? "Syncing with Shopify")}
        </span>
        {percent !== undefined && <span className="fs-progress__pct">{percent}%</span>}
        {onStop && !stoppingNow && (
          <button type="button" className="fs-btn fs-syncstrip__stop" onClick={onStop}>
            <span className="fs-syncstrip__stop-icon" aria-hidden="true" />
            Stop
          </button>
        )}
      </div>
      <ProgressTrack percent={stoppingNow ? 100 : percent} />
    </div>
  );
}

const POLL_MS = 3000;

/** While a background sync runs, reload the page data every few seconds; toast when it ends. */
export function useSyncPolling(syncing: boolean, syncError: string | null, stopped = false) {
  const revalidator = useRevalidator();
  const shopify = useAppBridge();
  const wasSyncing = useRef(syncing);

  useEffect(() => {
    if (!syncing) return;
    const id = setInterval(() => {
      if (revalidator.state === "idle") revalidator.revalidate();
    }, POLL_MS);
    return () => clearInterval(id);
  }, [syncing, revalidator]);

  useEffect(() => {
    if (wasSyncing.current && !syncing) {
      if (syncError) shopify.toast.show("Feed sync failed", { isError: true });
      else if (stopped) shopify.toast.show("Sync stopped. Your feed is unchanged.");
      else shopify.toast.show("Feed is up to date");
    }
    wasSyncing.current = syncing;
  }, [syncing, syncError, stopped, shopify]);
}

/** First sync: nothing to show yet, so explain what is happening instead of a blank page. */
export function FirstSyncState({ progress }: { progress?: SyncProgressValue | null }) {
  return (
    <s-section accessibilityLabel="Syncing your catalog">
      <div className="fs-sync">
        <span className="fs-sync__orb" aria-hidden="true">
          <s-spinner accessibilityLabel="Syncing" size="large" />
        </span>
        <span className="fs-hero__title">Building your Google feed</span>
        <s-paragraph color="subdued">
          We are reading your active products from Shopify and checking each variant against
          the rules Google uses. Large catalogs take a few minutes — this page updates on its own.
        </s-paragraph>
        <SyncProgressBar progress={progress} />
      </div>
    </s-section>
  );
}

export interface SyncBannerProps {
  syncing: boolean;
  progress?: SyncProgressValue | null;
  syncError: string | null;
  onRetry: () => void;
  onStop?: () => void;
  stopping?: boolean;
}

/** Status line above the content: refreshing, or failed with a retry. */
export function SyncBanner({ syncing, progress, syncError, onRetry, onStop, stopping }: SyncBannerProps) {
  if (syncing) return <SyncStrip progress={progress} onStop={onStop} stopping={stopping} />;
  if (syncError) {
    return (
      <s-banner tone="critical" heading="We couldn't sync your products">
        <s-stack direction="block" gap="small">
          <s-text>{syncError}</s-text>
          <s-stack direction="inline">
            <s-button onClick={onRetry}>Try again</s-button>
          </s-stack>
        </s-stack>
      </s-banner>
    );
  }
  return null;
}
