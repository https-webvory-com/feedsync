import { BrandButton, showModal } from "../../components/BrandButton";
import { CONNECT_GOOGLE_MODAL_ID } from "../../components/ConnectGoogleModal";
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
  } | null;
  /** Merchant Center accounts, once loaded. */
  accounts: { id: string; name: string }[] | null;
  pending: "google_connect" | "google_accounts" | "google_select" | "google_disconnect" | null;
  onConnect: () => void;
  onLoadAccounts: () => void;
  onSelect: (accountId: string) => void;
  onDisconnect: () => void;
}

export interface AccountSettingsProps {
  shop: AccountShop | null;
  feedUrl: string;
  google?: GoogleMerchantState | null;
  /** Google Ads sign-in comes later. */
  adsUser?: GoogleUser | null;
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");

/** Settings > Account: the store, Google accounts and the feed URL. */
export function AccountSettings({ shop, feedUrl, google = null, adsUser = null }: AccountSettingsProps) {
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
          description="Where Google reviews your products. Connect to see approvals and issues here."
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
            <>
              <GoogleAccountRow user={null} onSignIn={() => showModal(CONNECT_GOOGLE_MODAL_ID)} />
              <AccountField label="Merchant Center account" connected={false} />
            </>
          )}
          <s-checkbox label="Copy shipping settings from Shopify" checked disabled={!conn?.merchantId} />
        </SettingsCard>

        <SettingsCard
          id="google-ads"
          icon="chart-line"
          tone="magic"
          heading="Google Ads"
          description="See clicks, cost and conversions from Shopping campaigns."
        >
          <GoogleAccountRow user={adsUser} onSignIn={() => showModal(CONNECT_GOOGLE_MODAL_ID)} />
          <AccountField label="Google Ads account" connected={!!adsUser} />
        </SettingsCard>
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
