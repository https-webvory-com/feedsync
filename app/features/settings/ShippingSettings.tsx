import { MAX_HANDLING_DAYS, type FeedSettings } from "../../lib/feed/settings";
import { CONNECT_GOOGLE_MODAL_ID } from "../../components/ConnectGoogleModal";
import { GOOGLE_CONNECT_ENABLED } from "../../lib/flags";
import { SettingsCard } from "./SettingsCard";
import { countryName } from "./locales";
import { CountryFlag } from "./CountryFlag";

const SHIPPING_HELP = "https://support.google.com/merchants/answer/6324484";

export interface ShippingSettingsProps {
  value: FeedSettings;
  onChange: (patch: Partial<FeedSettings>) => void;
}

const toDays = (v: string) =>
  v.trim() === "" ? null : Math.max(0, Math.min(MAX_HANDLING_DAYS, Math.floor(Number(v)) || 0));

/** Settings > Shipping: rates live in Merchant Center; handling time goes in the feed. */
export function ShippingSettings({ value, onChange }: ShippingSettingsProps) {
  const { min, max } = value.handlingDays;
  return (
    <div className="fs-settings-form">
      <SettingsCard
        id="shipping-rates"
        icon="delivery"
        tone="info"
        heading="Shipping rates"
        description={
          GOOGLE_CONNECT_ENABLED
            ? "Set rates in Merchant Center. Copying them from Shopify needs a Google connection."
            : "Set your shipping rates in Merchant Center. Handling time below goes into the feed."
        }
        learnMore={SHIPPING_HELP}
      >
        <div className="fs-country-grid">
          {value.targetCountries.map((code) => (
            <div key={code} className="fs-country">
              <CountryFlag code={code} />
              <span className="fs-country__name">{countryName(code)}</span>
              {GOOGLE_CONNECT_ENABLED && <s-badge tone="warning">Not synced</s-badge>}
            </div>
          ))}
        </div>
        {GOOGLE_CONNECT_ENABLED && (
          <s-stack direction="inline" gap="small" justifyContent="end">
            <s-button icon="link" commandFor={CONNECT_GOOGLE_MODAL_ID} command="--show">
              Copy shipping from Shopify
            </s-button>
          </s-stack>
        )}
      </SettingsCard>

      <SettingsCard
        id="handling"
        icon="clock"
        tone="magic"
        heading="Order handling time"
        description="Business days before an order ships. Leave empty to use Merchant Center's value."
        learnMore={SHIPPING_HELP}
      >
        <s-grid gridTemplateColumns="repeat(auto-fit, minmax(160px, 200px))" gap="base">
          <s-number-field
            label="Minimum days"
            placeholder="e.g. 1"
            min={0}
            max={MAX_HANDLING_DAYS}
            step={1}
            value={min === null ? "" : String(min)}
            onInput={(e) => onChange({ handlingDays: { min: toDays(e.currentTarget.value), max } })}
          />
          <s-number-field
            label="Maximum days"
            placeholder="e.g. 3"
            min={0}
            max={MAX_HANDLING_DAYS}
            step={1}
            value={max === null ? "" : String(max)}
            onInput={(e) => onChange({ handlingDays: { min, max: toDays(e.currentTarget.value) } })}
          />
        </s-grid>
      </SettingsCard>
    </div>
  );
}
