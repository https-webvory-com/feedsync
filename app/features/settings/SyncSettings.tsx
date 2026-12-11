import type { FeedSettings } from "../../lib/feed/settings";
import { SettingsCard } from "./SettingsCard";
import { ChoiceCards } from "./controls";

export interface SyncSettingsProps {
  value: FeedSettings;
  onChange: (patch: Partial<FeedSettings>) => void;
}

/** Settings > Sync settings: how fresh the feed file is kept. */
export function SyncSettings({ value, onChange }: SyncSettingsProps) {
  return (
    <div className="fs-settings-form">
      <SettingsCard
        id="refresh"
        icon="refresh"
        tone="success"
        heading="Product updates"
        description="When product changes in Shopify reach your feed. Google then picks them up on its own fetch schedule."
      >
        <ChoiceCards
          label="Update the feed"
          value={value.refresh}
          onChange={(refresh) => onChange({ refresh })}
          options={[
            { value: "on_change", label: "Instant", description: "A few minutes after a change", icon: "bolt", tone: "success", recommended: true },
            { value: "hourly", label: "Hourly", description: "Once every hour", icon: "clock", tone: "info" },
            { value: "daily", label: "Daily", description: "Once a day", icon: "calendar", tone: "magic" },
          ]}
        />
      </SettingsCard>
    </div>
  );
}
