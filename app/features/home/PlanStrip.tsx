import { Link } from "react-router";
import { IconTile, Meter, type Tone } from "../../components/ui";

export interface PlanStripProps {
  planId: string;
  planName: string;
  products: number;
  productLimit: number | null;
  marketplaces: number;
  marketplaceLimit: number;
}

/**
 * Home: the current plan in one slim, clickable card (opens Plans). Owner stores show what they get;
 * other plans show usage against their limits and the way to upgrade.
 */
export function PlanStrip(p: PlanStripProps) {
  const owner = p.planId === "owner";
  const free = p.planId === "free";
  const capped = p.productLimit !== null && p.products >= p.productLimit;
  const tone: Tone = owner ? "success" : capped ? "warning" : "magic";
  const unlimitedMarkets = p.marketplaceLimit >= 99;

  return (
    <s-section accessibilityLabel="Your plan" padding="none">
      <Link to="/app/plans" className={`fs-planstrip fs-tone-${tone}`}>
        <IconTile icon={owner ? "star" : "credit-card"} tone={tone} />
        <span className="fs-planstrip__text">
          <span className="fs-planstrip__title">
            {p.planName} plan
            <span className="fs-planstrip__tag">{owner ? "All features" : free ? "Free" : "Active"}</span>
          </span>
          <span className="fs-planstrip__meta">
            {owner
              ? "Your own store: every feature, never charged."
              : capped
                ? `Only the first ${p.productLimit!.toLocaleString("en-US")} products go to Google on this plan.`
                : free
                  ? "Upgrade for more products, countries and marketplaces."
                  : "Billed by Shopify. Change or cancel any time."}
          </span>
        </span>

        <span className="fs-planstrip__chips">
          {owner ? (
            ["Unlimited products", "All marketplaces", "Instant updates"].map((t) => (
              <span key={t} className="fs-planstrip__chip">
                <s-icon type="check" size="small" tone="success" />
                {t}
              </span>
            ))
          ) : (
            <>
              <span className="fs-planstrip__usage">
                <span>
                  Products{" "}
                  <strong>
                    {p.products.toLocaleString("en-US")}
                    {p.productLimit !== null && ` / ${p.productLimit.toLocaleString("en-US")}`}
                  </strong>
                </span>
                {p.productLimit !== null && (
                  <Meter percent={(p.products / p.productLimit) * 100} tone={capped ? "warning" : "success"} />
                )}
              </span>
              <span className="fs-planstrip__usage">
                <span>
                  Marketplaces{" "}
                  <strong>
                    {p.marketplaces}
                    {!unlimitedMarkets && ` / ${p.marketplaceLimit}`}
                  </strong>
                </span>
                {!unlimitedMarkets && p.marketplaceLimit > 0 && (
                  <Meter percent={(p.marketplaces / p.marketplaceLimit) * 100} tone="info" />
                )}
              </span>
            </>
          )}
        </span>

        <span className={`fs-planstrip__cta${free || capped ? " is-strong" : ""}`}>
          {owner ? "View plans" : free || capped ? "Upgrade" : "See plans"}
          <s-icon type="chevron-right" size="small" />
        </span>
      </Link>
    </s-section>
  );
}
