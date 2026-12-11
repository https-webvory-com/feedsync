import { feedLabelFor, type FeedSettings } from "../../lib/feed/settings";
import { SettingsCard } from "./SettingsCard";
import { CountryFlag } from "./CountryFlag";
import { countryName, languageName } from "./locales";

export interface MarketsSettingsProps {
  feedUrl: string;
  currency: string | null;
  settings: Pick<FeedSettings, "targetCountries" | "feedLabels" | "language">;
  onCopyFeedUrl: () => void;
}

/** Settings > Shopify Markets. */
export function MarketsSettings({ feedUrl, currency, settings, onCopyFeedUrl }: MarketsSettingsProps) {
  return (
    <div className="fs-settings-form">
      <SettingsCard
        id="markets"
        icon="globe"
        tone="info"
        heading="Shopify Markets"
        badge="Coming soon"
        description={`Local prices and languages per market. Until then, every country gets ${currency ?? "your store currency"}.`}
        action={
          <s-button icon="external" href="shopify://admin/settings/markets" target="_top">
            Open Markets
          </s-button>
        }
      />

      <SettingsCard
        id="feed-urls"
        icon="link"
        tone="success"
        heading="Data feed URL"
        description="Add this URL in Merchant Center as a product source. It covers all your target countries."
        action={
          <s-button icon="clipboard" onClick={onCopyFeedUrl}>
            Copy
          </s-button>
        }
      >
        <code className="fs-code">{feedUrl}</code>
        <div className="fs-labels">
          <span className="fs-labels__head">Country · language</span>
          <span className="fs-labels__head">Feed label in Merchant Center</span>
          {settings.targetCountries.map((code) => (
            <div key={code} className="fs-labels__row">
              <span className="fs-labels__country">
                <CountryFlag code={code} size={24} />
                <span>
                  {countryName(code)} <span className="fs-labels__lang">· {languageName(settings.language)}</span>
                </span>
              </span>
              <span className="fs-pill fs-tone-info">{feedLabelFor(settings, code)}</span>
            </div>
          ))}
        </div>
      </SettingsCard>
    </div>
  );
}
