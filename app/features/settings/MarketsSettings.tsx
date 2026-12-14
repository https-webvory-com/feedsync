import { feedLabelFor, type FeedSettings } from "../../lib/feed/settings";
import { SettingsCard } from "./SettingsCard";
import { CopyButton } from "../../components/CopyButton";
import { CountryFlag } from "./CountryFlag";
import { countryName, languageName } from "./locales";

/** What the loader sends about Shopify Markets (lib/markets.server.ts). */
export interface MarketsInfo {
  granted: boolean;
  countries: { country: string; currency: string; url: string | null }[];
  /** Local prices in the stored feed, per country. */
  live: Record<string, { currency: string; items: number; url: string | null }>;
}

export interface MarketsSettingsProps {
  feedUrl: string;
  currency: string | null;
  settings: Pick<FeedSettings, "targetCountries" | "feedLabels" | "language" | "power">;
  markets: MarketsInfo | null;
  connecting: boolean;
  onConnect: () => void;
}

/** One country's price line on the Markets page. */
function priceStatus(code: string, p: MarketsSettingsProps) {
  const market = p.markets?.countries.find((m) => m.country === code);
  const live = p.markets?.live[code];
  const store = p.currency ?? "store currency";
  if (p.settings.power.currency[code] === "store") return { tone: "neutral", text: `${store} · your choice` };
  if (!market?.currency || market.currency === p.currency) return { tone: "neutral", text: `${store} · same as store` };
  if (live?.items) return { tone: "success", text: `${live.currency} · ${live.items.toLocaleString("en-US")} prices` };
  return { tone: "info", text: `${market.currency} · after next sync` };
}

/** Settings > Shopify Markets: optional access for local prices, and the feed URL per country. */
export function MarketsSettings(p: MarketsSettingsProps) {
  const { feedUrl, settings, markets } = p;
  const granted = markets?.granted ?? false;
  return (
    <div className="fs-settings-form">
      <SettingsCard
        id="markets"
        icon="globe"
        tone="info"
        heading="Shopify Markets"
        badge={granted ? "Connected" : "Optional"}
        badgeTone={granted ? "success" : "info"}
        description={
          granted
            ? "Each country's feed uses the price, currency and store link from your markets."
            : `Show each country its local price and currency. Without it, every country gets ${p.currency ?? "your store currency"}.`
        }
        action={
          granted ? (
            <s-button icon="external" href="shopify://admin/settings/markets" target="_top">
              Open Markets
            </s-button>
          ) : (
            <s-button variant="primary" icon="globe" loading={p.connecting || undefined} onClick={p.onConnect}>
              Connect Markets
            </s-button>
          )
        }
      >
        {granted ? (
          <div className="fs-mk-list">
            {settings.targetCountries.map((code) => {
              const st = priceStatus(code, p);
              // Google's first country is the plain URL; the others add ?country=.
              const url = code === settings.targetCountries[0] ? feedUrl : `${feedUrl}?country=${code}`;
              return (
                <div key={code} className="fs-mk-row">
                  <CountryFlag code={code} size={24} />
                  <span className="fs-mk-row__name">{countryName(code)}</span>
                  <span className={`fs-pill fs-tone-${st.tone}`}>{st.text}</span>
                  <CopyButton text={url} label="Feed URL" variant="tertiary" accessibilityLabel={`Copy feed URL for ${countryName(code)}`} />
                </div>
              );
            })}
            <s-text color="subdued">
              In Merchant Center, add each country&apos;s own feed URL so it gets that country&apos;s prices. Choose store or local
              currency per country in{" "}
              <s-link href="/app/settings?tab=power&page=currency">Power tools &gt; Multi-currency</s-link>.
            </s-text>
          </div>
        ) : (
          <s-text color="subdued">FeedSync only reads your markets. You can remove access anytime in Shopify admin &gt; Apps.</s-text>
        )}
      </SettingsCard>

      <SettingsCard
        id="feed-urls"
        icon="link"
        tone="success"
        heading="Data feed URL"
        description="Add this URL in Merchant Center as a product source. It covers all your target countries."
        action={<CopyButton text={feedUrl} />}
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
                  {countryName(code)}{" "}
                  <span className="fs-labels__lang">
                    · {languageName(settings.power.multiLanguage ? (settings.power.languages[code] ?? settings.language) : settings.language)}
                  </span>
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
