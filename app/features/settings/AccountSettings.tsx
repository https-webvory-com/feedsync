import { BrandButton, showModal } from "../../components/BrandButton";
import { CONNECT_GOOGLE_MODAL_ID } from "../../components/ConnectGoogleModal";
import { SettingsCard } from "./SettingsCard";

export interface AccountShop {
  name: string;
  email: string;
  domain: string;
  myshopifyDomain: string;
  plan: string;
}

/** A signed-in Google user (Phase 2: filled from Google sign-in). */
export interface GoogleUser {
  name: string;
  email: string;
  photo?: string;
}

export interface AccountSettingsProps {
  shop: AccountShop | null;
  feedUrl: string;
  onCopyFeedUrl: () => void;
  /** Google sign-in for Merchant Center / Ads; null until connected. */
  merchantUser?: GoogleUser | null;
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
export function AccountSettings({ shop, feedUrl, onCopyFeedUrl, merchantUser = null, adsUser = null }: AccountSettingsProps) {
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

      <SettingsCard
        id="merchant-center"
        icon="store-online"
        tone="info"
        heading="Google Merchant Center"
        description="Where Google reviews your products. Connect to see approvals and issues here."
      >
        <GoogleAccountRow user={merchantUser} />
        <AccountField label="Merchant Center account" connected={!!merchantUser} />
        <s-checkbox label="Copy shipping settings from Shopify" checked disabled={!merchantUser} />
      </SettingsCard>

      <SettingsCard
        id="google-ads"
        icon="chart-line"
        tone="magic"
        heading="Google Ads"
        description="See clicks, cost and conversions from Shopping campaigns."
      >
        <GoogleAccountRow user={adsUser} />
        <AccountField label="Google Ads account" connected={!!adsUser} />
      </SettingsCard>

      <SettingsCard
        id="feed-url"
        icon="link"
        tone="success"
        heading="Add your feed by hand"
        description="Works today: add this URL in Merchant Center under Products > Data sources."
      >
        <code className="fs-code">{feedUrl}</code>
        <s-stack direction="inline" gap="small">
          <s-button icon="clipboard" onClick={onCopyFeedUrl}>
            Copy feed URL
          </s-button>
          <s-button icon="external" href="https://merchants.google.com/" target="_blank">
            Open Merchant Center
          </s-button>
        </s-stack>
      </SettingsCard>
    </div>
  );
}

/** Google user with photo, or an empty avatar and "Sign in with Google". */
function GoogleAccountRow({ user }: { user: GoogleUser | null }) {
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
      <BrandButton logo="google" onClick={() => showModal(CONNECT_GOOGLE_MODAL_ID)}>
        {user ? "Switch account" : "Sign in with Google"}
      </BrandButton>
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

/** Settings > Account > Billing & plan. Plans are not set yet; nothing is charged. */
export function BillingSettings() {
  return (
    <div className="fs-settings-form">
      <SettingsCard id="plan" icon="credit-card" tone="success" heading="Your plan" description="FeedSync is free during early access.">
        <div className="fs-profile fs-profile--row">
          <span className="fs-plan-badge">Free</span>
          <span className="fs-profile__text">
            <span className="fs-profile__name">Early access</span>
            <span className="fs-profile__meta">All features included. You choose a plan before anything is charged.</span>
          </span>
        </div>
      </SettingsCard>
    </div>
  );
}
