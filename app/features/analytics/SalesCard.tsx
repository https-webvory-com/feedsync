import { useState } from "react";
import { Link } from "react-router";
import { IconTile, StatCard, StatGrid, type Tone } from "../../components/ui";
import { arrowNav } from "../../components/a11y";
import type { FeedState, SalesView, SalesWindow } from "../../lib/sales.server";

export interface SalesProps {
  /** read_orders granted. */
  allowed: boolean;
  views: SalesView[] | null;
  loading: boolean;
  error: string | null;
  updated: string | null;
  connecting: boolean;
  onConnect: () => void;
  onRefresh: () => void;
}

const W = 640;
const H = 180;
const PAD = { top: 10, right: 8, bottom: 24, left: 52 };
const FEED_COLOR = "var(--fs-info-solid)";
const OTHER_COLOR = "var(--fs-neutral-solid)";

const STATE: Record<FeedState, { label: string; tone: Tone }> = {
  ready: { label: "Ready", tone: "success" },
  attention: { label: "Needs attention", tone: "warning" },
  blocked: { label: "Blocked", tone: "critical" },
  excluded: { label: "Excluded", tone: "neutral" },
  missing: { label: "Not in feed", tone: "critical" },
};

const fmtDay = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

function money(n: number, currency: string, compact = false) {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency || "USD",
      maximumFractionDigits: compact || n >= 1000 ? 0 : 2,
      notation: compact && n >= 10000 ? "compact" : "standard",
    }).format(n);
  } catch {
    return `${n.toFixed(2)} ${currency}`;
  }
}

/** Before access: what the merchant gets, and the button that asks Shopify. */
function ConnectSales({ connecting, onConnect }: Pick<SalesProps, "connecting" | "onConnect">) {
  return (
    <div className="fs-an-card fs-sales-connect">
      <IconTile icon="cart" tone="success" size="large" />
      <div className="fs-sales-connect__body">
        <s-text type="strong">See what your feed sells</s-text>
        <s-text color="subdued">
          Connect your orders to see sales from Google Shopping and your other channels, and which best sellers have feed
          problems. Covers the last 60 days.
        </s-text>
        <ul className="fs-sales-connect__list">
          <li>Sales from shopping feeds</li>
          <li>Orders by channel</li>
          <li>Best sellers and their feed status</li>
        </ul>
        <s-text color="subdued">
          Optional. FeedSync keeps only totals, never customer details. You can remove access anytime in Shopify admin &gt;
          Apps.
        </s-text>
      </div>
      <s-button variant="primary" icon="chart-vertical" loading={connecting || undefined} onClick={onConnect}>
        Show sales data
      </s-button>
    </div>
  );
}

/** Daily sales as stacked bars: from shopping feeds (blue) and the rest (gray), hover for the numbers. */
function SalesChart({ view }: { view: SalesView }) {
  const [active, setActive] = useState<number | null>(null);
  const points = view.series;
  const max = Math.max(1, ...points.map((p) => p[1]));
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const slot = innerW / points.length;
  const barW = Math.max(2, Math.min(18, slot - 2));
  const y = (v: number) => PAD.top + innerH - (v / max) * innerH;
  const ticks = [0, max / 2, max];
  const shown = active === null ? null : points[active];
  const cx = (i: number) => PAD.left + slot * i + slot / 2;

  return (
    <div className="fs-hh-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Daily sales, last ${view.window} days`}>
        {ticks.map((t, i) => (
          <g key={i}>
            <line className="fs-hh-grid" x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} />
            <text className="fs-hh-axis" x={PAD.left - 6} y={y(t) + 4} textAnchor="end">
              {money(t, view.currency, true)}
            </text>
          </g>
        ))}
        <text className="fs-hh-axis" x={PAD.left} y={H - 6}>
          {fmtDay(points[0][0])}
        </text>
        <text className="fs-hh-axis" x={W - PAD.right} y={H - 6} textAnchor="end">
          {fmtDay(points[points.length - 1][0])}
        </text>
        {points.map(([day, sales, feed], i) => {
          const x = cx(i) - barW / 2;
          const feedTop = y(feed);
          const otherTop = y(sales);
          const gap = feed > 0 && sales - feed > 0 ? 2 : 0;
          return (
            <g key={day} opacity={active === null || active === i ? 1 : 0.45}>
              {sales - feed > 0 && (
                <rect x={x} y={otherTop} width={barW} height={Math.max(feedTop - otherTop - gap, 1)} rx={Math.min(3, barW / 2)} fill={OTHER_COLOR} />
              )}
              {feed > 0 && (
                <rect x={x} y={feedTop} width={barW} height={Math.max(PAD.top + innerH - feedTop, 1)} rx={Math.min(3, barW / 2)} fill={FEED_COLOR} />
              )}
            </g>
          );
        })}
        {points.map(([day], i) => (
          <rect
            key={`hit-${day}`}
            x={PAD.left + slot * i}
            y={PAD.top}
            width={slot}
            height={innerH}
            fill="transparent"
            onMouseEnter={() => setActive(i)}
            onMouseLeave={() => setActive(null)}
          />
        ))}
      </svg>
      {shown && active !== null && (
        <div className="fs-hh-tip" style={{ left: `${(cx(active) / W) * 100}%`, transform: `translateX(${cx(active) > W * 0.6 ? "-105%" : "8%"})` }}>
          <strong>{fmtDay(shown[0])}</strong>
          <span>Sales {money(shown[1], view.currency)}</span>
          <span>From feeds {money(shown[2], view.currency)}</span>
        </div>
      )}
      <ul className="fs-visually-hidden">
        {points.map(([day, sales, feed]) => (
          <li key={day}>
            {fmtDay(day)}: sales {money(sales, view.currency)}, from shopping feeds {money(feed, view.currency)}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Analytics > Sales: optional (read_orders). Totals, daily chart, channels and best sellers. */
export function SalesCard(p: SalesProps) {
  const [win, setWin] = useState<SalesWindow>(30);
  if (!p.allowed) return <ConnectSales connecting={p.connecting} onConnect={p.onConnect} />;

  const view = p.views?.find((v) => v.window === win) ?? null;
  const head = (
    <div className="fs-an-card__head">
      <span className="fs-an-card__title">
        <IconTile icon="cart" tone="success" />
        <span>
          <s-text type="strong">Sales</s-text>
          <span className="fs-an-card__sub">
            {p.loading ? "Reading your orders from Shopify…" : p.updated ? `From your Shopify orders · updated ${p.updated}` : "From your Shopify orders"}
          </span>
        </span>
      </span>
      <span className="fs-sales-tools">
        <div className="fs-segmented" role="radiogroup" aria-label="Period" tabIndex={-1} onKeyDown={arrowNav}>
          {([7, 30, 60] as const).map((d) => (
            <button key={d} type="button" role="radio" aria-checked={win === d} onClick={() => setWin(d)}>
              {d} days
            </button>
          ))}
        </div>
        <s-button variant="tertiary" icon="refresh" accessibilityLabel="Refresh sales" loading={p.loading || undefined} onClick={p.onRefresh} />
      </span>
    </div>
  );

  if (!view) {
    return (
      <div className="fs-an-card fs-sales">
        {head}
        {p.error ? (
          <s-banner tone="warning">
            {p.error}{" "}
            <s-link onClick={p.onRefresh}>Try again</s-link>
          </s-banner>
        ) : (
          <div className="fs-sales-wait">
            <s-spinner size="base" accessibilityLabel="Loading sales" />
            <s-text color="subdued">Reading the last 60 days of orders. This takes a few seconds to a minute.</s-text>
          </div>
        )}
      </div>
    );
  }

  const share = view.sales ? Math.round((view.feedSales / view.sales) * 100) : 0;
  const maxChannel = Math.max(1, ...view.channels.map((c) => c.sales));
  return (
    <div className="fs-an-card fs-sales">
      {head}
      {p.error && <s-banner tone="warning">{p.error}</s-banner>}

      <StatGrid compact>
        <StatCard label="Sales" value={money(view.sales, view.currency)} hint={`Last ${win} days`} icon="money" tone="success" />
        <StatCard label="Orders" value={view.orders.toLocaleString("en-US")} hint={view.orders ? `${money(view.sales / view.orders, view.currency)} average` : "No orders yet"} icon="order" tone="info" />
        <StatCard label="From shopping feeds" value={money(view.feedSales, view.currency)} hint={`${share}% of sales`} icon="product" tone="magic" share={share} />
        <StatCard label="Feed orders" value={view.feedOrders.toLocaleString("en-US")} hint="Google Shopping and other feeds" icon="cart" tone="warning" />
      </StatGrid>

      {view.orders > 0 && (
        <>
          <SalesChart view={view} />
          <div className="fs-legend">
            <span className="fs-legend__item">
              <span className="fs-dot" style={{ background: FEED_COLOR }} />
              From shopping feeds
            </span>
            <span className="fs-legend__item">
              <span className="fs-dot" style={{ background: OTHER_COLOR }} />
              Other sales
            </span>
          </div>
        </>
      )}

      {view.atRisk > 0 && (
        <s-banner tone="critical">
          {view.atRisk} of your best sellers can&apos;t show on Google. Fix them first: they already sell.
        </s-banner>
      )}

      {view.orders === 0 ? (
        <s-text color="subdued">No orders in the last {win} days.</s-text>
      ) : (
        <div className="fs-sales-cols">
          <div>
            <s-text type="strong">By channel</s-text>
            <ul className="fs-sales-channels">
              {view.channels.map((c) => (
                <li key={c.key}>
                  <span className="fs-sales-channels__name">{c.label}</span>
                  <span className="fs-sales-channels__bar" aria-hidden="true">
                    <span style={{ width: `${(c.sales / maxChannel) * 100}%` }} />
                  </span>
                  <span className="fs-sales-channels__num">
                    {money(c.sales, view.currency)} <span>· {c.orders.toLocaleString("en-US")} orders</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <s-text type="strong">Best sellers</s-text>
            <ul className="fs-sales-top">
              {view.top.slice(0, 8).map((t) => (
                <li key={t.id}>
                  <Link to={`/app/products/${t.productId}`} className="fs-sales-top__link">
                    <span className="fs-sales-top__img">{t.image ? <img src={t.image} alt="" loading="lazy" /> : null}</span>
                    <span className="fs-sales-top__text">
                      <span className="fs-sales-top__title">{t.title}</span>
                      <span className="fs-sales-top__meta">
                        {t.quantity.toLocaleString("en-US")} sold · {money(t.sales, view.currency)}
                        {t.feedQuantity > 0 && ` · ${t.feedQuantity.toLocaleString("en-US")} from feeds`}
                      </span>
                    </span>
                    <span className={`fs-pill fs-tone-${STATE[t.state].tone}`} title={t.issue}>
                      {STATE[t.state].label}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
      <s-text color="subdued">
        Feed sales are orders whose visit came from a Google Shopping link or a link with your feed&apos;s UTM tags.
      </s-text>
    </div>
  );
}
