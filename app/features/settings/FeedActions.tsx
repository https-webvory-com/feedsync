import { ShopifySyncButton } from "../../components/ShopifySyncButton";
import { SyncProgressBar, type SyncProgressValue } from "../../components/sync";
import { SettingsCard } from "./SettingsCard";

const RESET_MODAL_ID = "reset-product-changes-modal";
const NEW_URL_MODAL_ID = "new-feed-url-modal";

export interface FeedActionsProps {
  syncing: boolean;
  progress?: SyncProgressValue | null;
  lastSynced: string;
  paused: boolean;
  excludedCount: number;
  rulesCount: number;
  /** Which action is being sent, if any. */
  pending: "sync" | "stop_sync" | "pause" | "resume" | "reset" | "new_url" | null;
  feedUrl: string;
  onNewUrl: () => void;
  onSync: () => void;
  onStop: () => void;
  onPause: (paused: boolean) => void;
  onReset: () => void;
}

/** Settings > Feed actions: one-click actions that apply right away (no Save). */
export function FeedActions(p: FeedActionsProps) {
  const changes = p.excludedCount + p.rulesCount;
  return (
    <div className="fs-settings-form">
      <SettingsCard
        id="force-sync"
        icon="refresh"
        tone="info"
        heading="Sync with Shopify"
        description={p.syncing ? "Syncing now. Stop keeps your current feed as it is." : `Reads all products again. Last synced ${p.lastSynced}.`}
        action={
          p.syncing ? (
            <s-button icon="x-circle" loading={p.pending === "stop_sync" || !!p.progress?.stopping} onClick={p.onStop}>
              Stop sync
            </s-button>
          ) : (
            <ShopifySyncButton loading={p.pending === "sync"} onClick={p.onSync} />
          )
        }
      >
        {p.syncing && <SyncProgressBar progress={p.progress} />}
      </SettingsCard>

      <SettingsCard
        id="pause"
        icon={p.paused ? "play-circle" : "pause-circle"}
        tone={p.paused ? "warning" : "success"}
        heading="Pause feed"
        badge={p.paused ? "Paused" : undefined}
        description={
          p.paused
            ? "Google keeps the last copy of your feed. Changes are not sent."
            : "Stop sending product changes to Google. Resume any time."
        }
        action={
          <s-button
            icon={p.paused ? "play" : "pause-circle"}
            loading={p.pending === "pause" || p.pending === "resume"}
            onClick={() => p.onPause(!p.paused)}
          >
            {p.paused ? "Resume feed" : "Pause feed"}
          </s-button>
        }
      />

      <SettingsCard
        id="reset"
        icon="undo"
        tone="critical"
        heading="Reset product changes"
        description={
          changes === 0
            ? "Nothing to reset. Excluded products and feed rules would be cleared here."
            : `Brings back ${p.excludedCount.toLocaleString("en-US")} excluded products and removes ${p.rulesCount} feed rules.`
        }
        action={
          <s-button
            tone="critical"
            disabled={changes === 0}
            loading={p.pending === "reset"}
            commandFor={RESET_MODAL_ID}
            command="--show"
          >
            Reset
          </s-button>
        }
      />

      <SettingsCard
        id="new-url"
        icon="key"
        tone="warning"
        heading="New feed URL"
        description="Shared a feed URL by mistake? Make new ones; the old URLs stop working right away."
        action={
          <s-button icon="refresh" loading={p.pending === "new_url"} commandFor={NEW_URL_MODAL_ID} command="--show">
            Make new URL
          </s-button>
        }
      >
        <code className="fs-ch-url__code">{p.feedUrl}</code>
      </SettingsCard>

      <s-modal id={NEW_URL_MODAL_ID} heading="Make a new feed URL?">
        <s-stack direction="block" gap="base">
          <s-paragraph>
            Every feed gets a new secret URL: Google, every channel and every custom feed. The current URLs stop working
            right away, so products stop updating until you add the new ones.
          </s-paragraph>
          <s-banner tone="warning">
            Right after this, paste the new URL in Merchant Center and in each channel you use (Channels shows them all).
          </s-banner>
        </s-stack>
        <s-button
          slot="primary-action"
          variant="primary"
          tone="critical"
          commandFor={NEW_URL_MODAL_ID}
          command="--hide"
          onClick={p.onNewUrl}
        >
          Make new URL
        </s-button>
        <s-button slot="secondary-actions" commandFor={NEW_URL_MODAL_ID} command="--hide">
          Cancel
        </s-button>
      </s-modal>

      <s-modal id={RESET_MODAL_ID} heading="Reset product changes?">
        <s-paragraph>
          {p.excludedCount.toLocaleString("en-US")} excluded products go back into the feed and {p.rulesCount} feed rules are
          removed. This cannot be undone.
        </s-paragraph>
        <s-button
          slot="primary-action"
          variant="primary"
          tone="critical"
          commandFor={RESET_MODAL_ID}
          command="--hide"
          onClick={p.onReset}
        >
          Reset changes
        </s-button>
        <s-button slot="secondary-actions" commandFor={RESET_MODAL_ID} command="--hide">
          Cancel
        </s-button>
      </s-modal>
    </div>
  );
}
