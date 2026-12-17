import { Dropdown } from "../../components/Dropdown";
import { CONNECT_GOOGLE_MODAL_ID } from "../../components/ConnectGoogleModal";
import { GOOGLE_CONNECT_ENABLED } from "../../lib/flags";

export interface ProductToolbarProps {
  currency: string | null;
  lastSynced: string;
  syncing: boolean;
  /** Set once the feed is in Merchant Center. */
  google: { statusesAgo: string | null } | null;
  syncingGoogle: boolean;
  onSyncGoogle: () => void;
}

const MERCHANT_CENTER_DIAGNOSTICS = "https://merchants.google.com/mc/products/diagnostics";

/** Market picker, Google sync shortcuts and when Shopify was last read. */
export function ProductToolbar({ currency, lastSynced, syncing, google, syncingGoogle, onSyncGoogle }: ProductToolbarProps) {
  return (
    <s-grid gridTemplateColumns="minmax(180px, 260px) 1fr auto" gap="base" alignItems="center">
      <Dropdown
        label="Market"
        labelHidden
        icon="globe"
        value="all"
        options={[{ value: "all", label: currency ? `All markets · ${currency}` : "All markets", hint: "More markets arrive with Shopify Markets sync" }]}
        onChange={() => undefined}
      />
      <s-stack direction="inline" gap="small" alignItems="center">
        <span className={`fs-live${syncing ? " fs-live--busy" : ""}`} aria-hidden="true" />
        <s-text color="subdued">
          {syncing ? "Syncing with Shopify…" : `Synced from Shopify ${lastSynced}`}
        </s-text>
      </s-stack>
      <s-stack direction="inline" gap="small">
        {GOOGLE_CONNECT_ENABLED &&
          (google ? (
            <s-button
              icon="refresh"
              loading={syncingGoogle}
              onClick={onSyncGoogle}
              accessibilityLabel={google.statusesAgo ? `Sync Google statuses, last ${google.statusesAgo}` : "Sync Google statuses"}
            >
              Sync Google statuses
            </s-button>
          ) : (
            <s-button icon="link" commandFor={CONNECT_GOOGLE_MODAL_ID} command="--show">
              Connect Google
            </s-button>
          ))}
        <s-button icon="external" href={MERCHANT_CENTER_DIAGNOSTICS} target="_blank">
          Merchant Center issues
        </s-button>
      </s-stack>
    </s-grid>
  );
}
