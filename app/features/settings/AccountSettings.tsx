import { useState } from "react";
import { BrandButton } from "../../components/BrandButton";
import { GOOGLE_CONNECT_ENABLED } from "../../lib/flags";
import { Dropdown } from "../../components/Dropdown";
import { SettingsCard } from "./SettingsCard";
import { CopyButton } from "../../components/CopyButton";

export interface AccountShop {
  name: string;
  email: string;
  domain: string;
  myshopifyDomain: string;
  plan: string;
}

/** A signed-in Google user. */
export interface GoogleUser {
  name: string;
  email: string;
  photo?: string;
}

/** Google sign-in for Merchant Center (routes/app.settings.tsx wires the actions). */
export interface GoogleMerchantState {
  /** The server has Google keys (.env). */
  configured: boolean;
  connection: {
    name: string;
    email: string;
    picture: string | null;
    merchantId: string | null;
    merchantName: string | null;
    /** Our feed's data source in Merchant Center, once sent. */
    dataSourceName: string | null;
    /** Last time Google statuses were read, as "3 hours ago". */
    statusesAgo: string | null;
  } | null;
  /** Merchant Center accounts, once loaded. */
  accounts: { id: string; name: string }[] | null;
  /** Google can't list accounts yet (FeedSync isn't registered with Merchant API): type the ID. */
  needsMerchantId?: boolean;
  pending:
    | "google_connect"
    | "google_accounts"
    | "google_select"
    | "google_disconnect"
    | "google_feed_connect"
    | "google_fetch"
    | "google_feed_remove"
    | "google_statuses"
    | null;
  onConnect: () => void;
  onLoadAccounts: () => void;
  onSelect: (accountId: string) => void;
  onDisconnect: () => void;
  /** Feed in Merchant Center: add it, fetch it now, remove it; read product statuses. */
  onFeed: (intent: "google_feed_connect" | "google_fetch" | "google_feed_remove" | "google_statuses") => void;
}

export interface AccountSettingsProps {
  shop: AccountShop | null;
  feedUrl: string;
  google?: GoogleMerchantState | null;
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");

/** Settings > Account: the store, Google accounts and the feed URL. */
export function AccountSettings({ shop, feedUrl, google = null }: AccountSettingsProps) {
  const conn = google?.connection ?? null;
  const merchantUser: GoogleUser | null = conn ? { name: conn.name, email: conn.email, photo: conn.picture ?? undefined } : null;
  return (
    <div className="fs-settings-form">
      <SettingsCard id="store" icon="store" tone="success" heading="Your store" description="The Shopify store this feed is built from.">
        {shop ? (
          <div className="fs-profile">
            <s-avatar initials={initials(shop.name)} alt={shop.name} size="large" />
            <span className="fs-profile__text">
              <span className="fs-profile__name">
                {shop.name}
                <s-badge tone="info">{shop.plan}</s-badge>
              </span>
              <span className="fs-profile__meta">{shop.email}</span>
              <span className="fs-profile__meta">{shop.domain}</span>
            </span>
            <img className="fs-profile__brand" src="/brand/shopify-bag.svg" alt="Shopify" width={28} height={28} />
          </div>
        ) : (
          <s-text color="subdued">Store details could not be loaded.</s-text>
        )}
      </SettingsCard>

      {GOOGLE_CONNECT_ENABLED && (
        <>
        <SettingsCard
          id="merchant-center"
          icon="store-online"
          tone="info"
          heading="Google Merchant Center"
          description="Sign in, choose your account and send your feed. Google then fetches it every day."
        >
          {google?.configured ? (
            <>
              <GoogleAccountRow
                user={merchantUser}
                loading={google.pending === "google_connect"}
                onSignIn={google.onConnect}
                onDisconnect={conn ? google.onDisconnect : undefined}
                disconnecting={google.pending === "google_disconnect"}
              />
              {conn ? <MerchantAccountPicker google={google} /> : <AccountField label="Merchant Center account" connected={false} />}
            </>
          ) : (
            <s-banner tone="warning" heading="Google sign-in is being set up">
              Connecting Merchant Center isn&apos;t available on this server yet. Until then, add your feed by hand
              with the URL below.
            </s-banner>
          )}
        </SettingsCard>

        {google?.configured && conn?.merchantId && <FeedInGoogle google={google} />}
        </>
      )}

      <SettingsCard
        id="feed-url"
        icon="link"
        tone="success"
        heading={GOOGLE_CONNECT_ENABLED ? "Add your feed by hand" : "Your feed URL"}
        description="Add this URL in Merchant Center under Products > Data sources."
      >
        <code className="fs-code">{feedUrl}</code>
        <s-stack direction="inline" gap="small">
          <CopyButton text={feedUrl} label="Copy feed URL" />
          <s-button icon="external" href="https://merchants.google.com/" target="_blank">
            Open Merchant Center
          </s-button>
        </s-stack>
      </SettingsCard>
    </div>
  );
}

const REMOVE_FEED_MODAL_ID = "remove-google-feed-modal";

/** Account chosen: send the feed to Merchant Center, fetch it now, read product statuses. */
function FeedInGoogle({ google }: { google: GoogleMerchantState }) {
  const conn = google.connection!;
  const sent = !!conn.dataSourceName;
  const busy = (intent: GoogleMerchantState["pending"]) => google.pending === intent;
  return (
    <SettingsCard
      id="google-feed"
      icon="upload"
      tone="success"
      heading="Your feed in Google"
      description={
        sent
          ? "Google fetches your feed every day. Fetch now after big changes."
          : "Add your feed to this Merchant Center account in one click. No copying URLs."
      }
      action={
        sent ? (
          <s-badge tone="success" icon="check">
            In Merchant Center
          </s-badge>
        ) : (
          <s-badge tone="warning">Not sent yet</s-badge>
        )
      }
    >
      {sent ? (
        <>
          <div className="fs-account-field">
            <span className="fs-account-field__label">Product statuses from Google</span>
            <span className="fs-account-field__value">
              <s-icon type="check-circle" tone="neutral" size="small" />
              {conn.statusesAgo ? `Updated ${conn.statusesAgo}` : "Not read yet"}
            </span>
          </div>
          <s-stack direction="inline" gap="small">
            <s-button variant="primary" icon="refresh" loading={busy("google_fetch")} onClick={() => google.onFeed("google_fetch")}>
              Fetch now
            </s-button>
            <s-button icon="check-circle" loading={busy("google_statuses")} onClick={() => google.onFeed("google_statuses")}>
              Update Google statuses
            </s-button>
            <s-button
              variant="tertiary"
              tone="critical"
              loading={busy("google_feed_remove")}
              commandFor={REMOVE_FEED_MODAL_ID}
              command="--show"
            >
              Remove from Merchant Center
            </s-button>
          </s-stack>
          <s-modal id={REMOVE_FEED_MODAL_ID} heading="Remove your feed from Merchant Center?">
            <s-paragraph>
              Google stops fetching your feed and removes these products from Merchant Center, so they stop showing on
              Google. You can send the feed again any time.
            </s-paragraph>
            <s-button
              slot="primary-action"
              variant="primary"
              tone="critical"
              commandFor={REMOVE_FEED_MODAL_ID}
              command="--hide"
              onClick={() => google.onFeed("google_feed_remove")}
            >
              Remove feed
            </s-button>
            <s-button slot="secondary-actions" commandFor={REMOVE_FEED_MODAL_ID} command="--hide">
              Cancel
            </s-button>
          </s-modal>
        </>
      ) : (
        <s-stack direction="inline" gap="small">
          <s-button variant="primary" icon="upload" loading={busy("google_feed_connect")} onClick={() => google.onFeed("google_feed_connect")}>
            Send feed to Google
          </s-button>
        </s-stack>
      )}
    </SettingsCard>
  );
}

/** Google user with photo, or an empty avatar and "Sign in with Google". */
function GoogleAccountRow({
  user,
  onSignIn,
  loading,
  onDisconnect,
  disconnecting,
}: {
  user: GoogleUser | null;
  onSignIn: () => void;
  loading?: boolean;
  onDisconnect?: () => void;
  disconnecting?: boolean;
}) {
  return (
    <div className="fs-profile fs-profile--row">
      {user ? (
        <s-avatar src={user.photo} initials={initials(user.name)} alt={user.name} size="base" />
      ) : (
        <span className="fs-avatar-empty" aria-hidden="true">
          <s-icon type="person" tone="neutral" />
        </span>
      )}
      <span className="fs-profile__text">
        <span className="fs-profile__name">{user ? user.name : "No Google account"}</span>
        <span className="fs-profile__meta">{user ? user.email : "Sign in to pick an account"}</span>
      </span>
      <s-stack direction="inline" gap="small" alignItems="center">
        {onDisconnect && (
          <s-button variant="tertiary" loading={disconnecting} onClick={onDisconnect}>
            Disconnect
          </s-button>
        )}
        <BrandButton logo="google" loading={loading} loadingText="Opening Google…" onClick={onSignIn}>
          {user ? "Switch account" : "Sign in with Google"}
        </BrandButton>
      </s-stack>
    </div>
  );
}

/** Signed in: pick the Merchant Center account the feed belongs to. */
function MerchantAccountPicker({ google }: { google: GoogleMerchantState }) {
  const conn = google.connection!;
  const loading = google.pending === "google_accounts";
  if (!google.accounts) {
    return (
      <div className="fs-account-field">
        <span className="fs-account-field__label">Merchant Center account</span>
        <s-stack direction="inline" gap="small" alignItems="center">
          <span className={`fs-account-field__value${conn.merchantId ? "" : " fs-account-field__value--empty"}`}>
            <s-icon type="store-online" tone="neutral" size="small" />
            {conn.merchantId ? `${conn.merchantName} · ${conn.merchantId}` : "No account chosen yet"}
          </span>
          <s-button loading={loading} onClick={google.onLoadAccounts}>
            {conn.merchantId ? "Change" : "Choose account"}
          </s-button>
        </s-stack>
      </div>
    );
  }
  if (google.needsMerchantId) return <MerchantIdField google={google} />;
  if (google.accounts.length === 0) {
    return (
      <s-banner tone="warning" heading="No Merchant Center account">
        This Google account has no Merchant Center account. Create one at merchants.google.com, or switch
        to the Google account that has it.
      </s-banner>
    );
  }
  return (
    <Dropdown
      label="Merchant Center account"
      value={conn.merchantId ?? ""}
      placeholder="Choose an account"
      searchable={google.accounts.length > 8}
      disabled={google.pending === "google_select"}
      options={google.accounts.map((a) => ({ value: a.id, label: a.name, hint: `ID ${a.id}` }))}
      onChange={google.onSelect}
    />
  );
}

/** First connection: Google can't list accounts until FeedSync is registered with this one. */
function MerchantIdField({ google }: { google: GoogleMerchantState }) {
  const [id, setId] = useState("");
  const clean = id.replace(/\D/g, "");
  return (
    <div className="fs-account-field">
      <s-stack direction="inline" gap="small" alignItems="end">
        <s-text-field
          label="Merchant Center ID"
          placeholder="e.g. 123456789"
          value={id}
          onInput={(e) => setId(e.currentTarget.value)}
        />
        <s-button
          variant="primary"
          disabled={!clean}
          loading={google.pending === "google_select"}
          onClick={() => google.onSelect(clean)}
        >
          Use this account
        </s-button>
      </s-stack>
      <s-text tone="neutral">
        Find it at the top right of Merchant Center. You need to be an admin of it.
      </s-text>
    </div>
  );
}

function AccountField({ label, connected }: { label: string; connected: boolean }) {
  return (
    <div className="fs-account-field">
      <span className="fs-account-field__label">{label}</span>
      <span className={`fs-account-field__value${connected ? "" : " fs-account-field__value--empty"}`}>
        <s-icon type="search" tone="neutral" size="small" />
        {connected ? "Choose an account" : "Sign in with Google first"}
      </span>
    </div>
  );
}

/** Settings > Account > Billing & plan: the current plan and a way to change it (Plans page). */
export function BillingSettings({ planName, owner }: { planName: string; owner: boolean }) {
  return (
    <div className="fs-settings-form">
      <SettingsCard
        id="plan"
        icon="credit-card"
        tone="success"
        heading="Your plan"
        description={owner ? "One of your own stores: every feature, never charged." : "Billed by Shopify. Change or cancel any time."}
        action={
          !owner && (
            <s-button variant="primary" href="/app/plans">
              See plans
            </s-button>
          )
        }
      >
        <div className="fs-profile fs-profile--row">
          <span className="fs-plan-badge">{planName}</span>
          <span className="fs-profile__text">
            <span className="fs-profile__name">{owner ? "Owner store" : `${planName} plan`}</span>
            <span className="fs-profile__meta">{owner ? "All features included." : "Compare plans and upgrade on the Plans page."}</span>
          </span>
        </div>
      </SettingsCard>
    </div>
  );
}
