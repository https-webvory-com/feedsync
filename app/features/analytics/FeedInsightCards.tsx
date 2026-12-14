import { useState } from "react";
import { Link } from "react-router";
import { IconTile, Meter, StatusBar, type Tone } from "../../components/ui";
import type { FeedInsights } from "./insights";

const coverageTone = (percent: number): Tone => (percent >= 95 ? "success" : percent >= 70 ? "warning" : "critical");

/**
 * How many variants carry each attribute Google ranks on, weakest first. A row opens Products
 * filtered to the variants missing it.
 */
export function CoverageCard({ insights }: { insights: FeedInsights }) {
  const complete = insights.coverage.filter((c) => c.missing === 0).length;
  return (
    <div className="fs-an-card">
      <div className="fs-an-card__head">
        <span className="fs-an-card__title">
          <IconTile icon="list-bulleted" tone="info" />
          <span>
            <s-text type="strong">Product details</s-text>
            <span className="fs-an-card__sub">
              {complete} of {insights.coverage.length} complete · click one to fix it
            </span>
          </span>
        </span>
      </div>
      <div className="fs-list">
        {insights.coverage.map((c) => {
          const tone = coverageTone(c.percent);
          const body = (
            <>
              <span className="fs-an-cov__label">{c.label}</span>
              <span className="fs-an-cov__meter">
                <Meter percent={c.percent} tone={tone} />
              </span>
              <span className={`fs-an-cov__pct fs-tone-${tone}`}>{c.percent}%</span>
              <span className="fs-an-cov__miss">
                {c.missing ? `${c.missing.toLocaleString("en-US")} missing` : "Complete"}
              </span>
            </>
          );
          return c.missing ? (
            <Link
              key={c.key}
              to={`/app/products?issue=${c.issue}`}
              className="fs-row fs-an-cov"
              title={`${c.missing.toLocaleString("en-US")} variants have no ${c.label.toLowerCase()}`}
            >
              {body}
              <span className="fs-row__chevron">
                <s-icon type="chevron-right" />
              </span>
            </Link>
          ) : (
            <div key={c.key} className="fs-row fs-row--static fs-an-cov">
              {body}
              <span className="fs-row__chevron">
                <s-icon type="check" tone="success" />
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Price ranges as bars (hover for the count), plus stock and sale split. */
export function PriceStockCard({ insights }: { insights: FeedInsights }) {
  const [active, setActive] = useState<number | null>(null);
  const { prices, stock, sale, total, currency } = insights;
  const max = Math.max(1, ...prices.map((b) => b.count));
  // Without a hover the readout names the busiest range, so the chart says something at a glance.
  const busiest = prices.reduce<(typeof prices)[number] | null>((top, b) => (!top || b.count > top.count ? b : top), null);
  const shown = active === null ? busiest : prices[active];
  const pct = (n: number) => (total ? Math.round((n / total) * 100) : 0);

  return (
    <div className="fs-an-card">
      <div className="fs-an-card__head">
        <span className="fs-an-card__title">
          <IconTile icon="cash-dollar" tone="success" />
          <span>
            <s-text type="strong">Prices and stock</s-text>
            <span className="fs-an-card__sub">
              {insights.medianPrice !== null
                ? `Typical price ${insights.medianPrice.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${currency}`
                : "No prices yet"}
            </span>
          </span>
        </span>
      </div>

      {prices.length > 0 && (
        <div className="fs-an-hist">
          <div className="fs-an-hist__readout" aria-live="polite">
            {shown && (
              <>
                {active === null && "Most variants: "}
                <strong>
                  {shown.label} {currency}
                </strong>{" "}
                · {shown.count.toLocaleString("en-US")} variants · {pct(shown.count)}%
              </>
            )}
          </div>
          <div className="fs-an-hist__bars" role="group" aria-label={`Variants by price, ${currency}`}>
            {prices.map((b, i) => (
              <button
                key={b.label}
                type="button"
                className={`fs-an-hist__col${active === i || (active === null && b === busiest) ? " is-active" : ""}`}
                aria-label={`${b.label} ${currency}: ${b.count.toLocaleString("en-US")} variants`}
                onMouseEnter={() => setActive(i)}
                onMouseLeave={() => setActive(null)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
              >
                <span className="fs-an-hist__bar" style={{ height: `${Math.max(2, (b.count / max) * 100)}%` }} />
              </button>
            ))}
          </div>
          <div className="fs-an-hist__axis" aria-hidden="true">
            {prices.map((b) => (
              <span key={b.label}>{b.tick}</span>
            ))}
          </div>
        </div>
      )}

      <StatusBar
        label="Variants by stock"
        segments={[
          { key: "in", label: "In stock", value: stock.inStock, tone: "success", to: "/app/products?stock=in_stock" },
          { key: "out", label: "Out of stock", value: stock.outOfStock, tone: "neutral", to: "/app/products?stock=out_of_stock" },
          ...(stock.other ? [{ key: "other", label: "Preorder / backorder", value: stock.other, tone: "info" as const }] : []),
        ]}
      />

      <div className="fs-an-facts">
        <span className="fs-an-fact">
          <IconTile icon="discount" tone="magic" />
          <span>
            <strong>{sale.count.toLocaleString("en-US")}</strong> on sale
            {sale.count > 0 && <span className="fs-an-fact__sub"> · {sale.avgDiscount}% off on average</span>}
          </span>
        </span>
      </div>
    </div>
  );
}

/** Biggest brands by variants, and how many variants have no brand. */
export function BrandsCard({ insights }: { insights: FeedInsights }) {
  const { brands, brandCount, noBrand, total } = insights;
  const max = Math.max(1, ...brands.map((b) => b.count));
  return (
    <div className="fs-an-card">
      <div className="fs-an-card__head">
        <span className="fs-an-card__title">
          <IconTile icon="store" tone="magic" />
          <span>
            <s-text type="strong">Brands</s-text>
            <span className="fs-an-card__sub">
              {brandCount.toLocaleString("en-US")} {brandCount === 1 ? "brand" : "brands"} in your feed
            </span>
          </span>
        </span>
      </div>
      {brands.length === 0 ? (
        <s-text color="subdued">No brand on any variant yet. Google ranks branded listings higher.</s-text>
      ) : (
        <div className="fs-list">
          {brands.map((b) => (
            <div key={b.name} className="fs-row fs-row--static fs-an-brand">
              <span className="fs-an-brand__name" title={b.name}>
                {b.name}
              </span>
              <span className="fs-an-brand__meter">
                <Meter percent={(b.count / max) * 100} tone="info" />
              </span>
              <span className="fs-an-brand__count">
                {b.count.toLocaleString("en-US")} · {total ? Math.round((b.count / total) * 100) : 0}%
              </span>
            </div>
          ))}
        </div>
      )}
      {noBrand > 0 && (
        <Link to="/app/products?issue=missing_brand" className="fs-an-link">
          {noBrand.toLocaleString("en-US")} variants have no brand
          <s-icon type="chevron-right" />
        </Link>
      )}
    </div>
  );
}
