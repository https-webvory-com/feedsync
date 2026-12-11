import { ShopifySyncButton } from "../../components/ShopifySyncButton";
import { SyncProgressBar, type SyncProgressValue } from "../../components/sync";
import { SettingsCard } from "./SettingsCard";

const RESET_MODAL_ID = "reset-product-changes-modal";

export interface FeedActionsProps {
  syncing: boolean;
  progress?: SyncProgressValue | null;
  lastSynced: string;
  paused: boolean;
  excludedCount: number;
  rulesCount: number;
  /** Which action is being sent, if any. */
  pending: "sync" | "stop_sync" | "pause" | "resume" | "reset" | null;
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
            : `Brings back ${p.excludedCount.toLocaleString()} excluded products and removes ${p.rulesCount} feed rules.`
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

      <s-modal id={RESET_MODAL_ID} heading="Reset product changes?">
        <s-paragraph>
          {p.excludedCount.toLocaleString()} excluded products go back into the feed and {p.rulesCount} feed rules are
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
