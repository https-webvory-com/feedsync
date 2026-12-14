import { useEffect, useState } from "react";
import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useFetcher, useLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { useAppBridge } from "@shopify/app-bridge-react";
import { authenticate } from "../shopify.server";
import { cancelSubscription, isOwnerShop, refreshPlan, startSubscription } from "../lib/billing.server";
import { getOrCreateFeed } from "../lib/feed.server";
import { parseFeedSettings } from "../lib/feed";
import { PAID_PLANS, PLANS, type BillingPeriod, type PaidPlanId, type PlanId } from "../lib/plans";
import { arrowNav } from "../components/a11y";

const DOWNGRADE_MODAL = "plans-downgrade-modal";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session, billing, admin } = await authenticate.admin(request);
  const plan = await refreshPlan(session.shop, billing, admin, true);
  const feed = await getOrCreateFeed(session.shop);
  const settings = parseFeedSettings(feed.settingsJson);
  return {
    current: plan.id as PlanId,
    owner: isOwnerShop(session.shop),
    period: settings.billing.period ?? "monthly",
    renewsAt: settings.billing.renewsAt ?? null,
    test: settings.billing.devStore === true,
    usage: {
      products: feed.lastProductCount ?? 0,
      marketplaces: Object.entries(settings.channels).filter(([id, c]) => id !== "google" && c.enabled).length,
      customFeeds: settings.customFeeds.length,
    },
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session, billing, admin } = await authenticate.admin(request);
  if (isOwnerShop(session.shop)) return { ok: true, message: "This store has every feature for free" };
  const form = await request.formData();
  if (form.get("intent") === "cancel") {
    await cancelSubscription(session.shop, billing);
    return { ok: true, message: "You're on the Free plan now" };
  }
  const plan = String(form.get("plan")) as PaidPlanId;
  const period = (form.get("period") === "yearly" ? "yearly" : "monthly") as BillingPeriod;
  if (!PAID_PLANS.includes(plan)) return { ok: false, message: "Unknown plan" };
  // Throws a redirect to Shopify's page where the merchant approves the charge.
  return startSubscription(session.shop, billing, admin, plan, period);
};

const money = (n: number) => `$${n % 1 ? n.toFixed(2) : n.toLocaleString("en-US")}`;

export default function PlansPage() {
  const d = useLoaderData<typeof loader>();
  const fetcher = useFetcher<typeof action>();
  const shopify = useAppBridge();
  const [period, setPeriod] = useState<BillingPeriod>(d.period);
  const sent = fetcher.state !== "idle" ? String(fetcher.formData?.get("plan") ?? fetcher.formData?.get("intent") ?? "") : "";

  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data?.message) shopify.toast.show(fetcher.data.message, { isError: !fetcher.data.ok });
  }, [fetcher.state, fetcher.data, shopify]);

  const choose = (plan: PaidPlanId) => fetcher.submit({ intent: "subscribe", plan, period }, { method: "post" });
  const rank = (id: PlanId) => ["free", "grow", "advanced", "plus", "owner"].indexOf(id);

  return (
    <s-page heading="Plans" inlineSize="large">
      {d.owner ? (
        <s-banner tone="success" heading="This is one of your own stores">
          Every feature is on and this store is never charged.
        </s-banner>
      ) : (
        <s-section accessibilityLabel="Your plan">
          <div className="fs-plan-now">
            <span>
              <span className="fs-plan-now__label">Your plan</span>
              <span className="fs-plan-now__name">{PLANS[d.current].name}</span>
              {d.current !== "free" && d.renewsAt && (
                <s-text color="subdued">
                  {d.period === "yearly" ? "Yearly" : "Monthly"} · renews {new Date(d.renewsAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                </s-text>
              )}
            </span>
            <span className="fs-plan-usage">
              <span>
                <strong>{d.usage.products.toLocaleString("en-US")}</strong> products
              </span>
              <span>
                <strong>{d.usage.marketplaces}</strong> marketplaces on
              </span>
              <span>
                <strong>{d.usage.customFeeds}</strong> custom feeds
              </span>
            </span>
            {d.test && <s-badge tone="info">Test charges on this development store</s-badge>}
          </div>
        </s-section>
      )}

      <s-section accessibilityLabel="Choose a plan">
        <div className="fs-plans-head">
          <span>
            <span className="fs-hero__title">Simple pricing, cancel any time</span>
            <s-text color="subdued">Billed by Shopify. Every paid plan starts with a 14-day free trial.</s-text>
          </span>
          <div className="fs-segmented" role="radiogroup" aria-label="Billing period" tabIndex={-1} onKeyDown={arrowNav}>
            <button type="button" role="radio" aria-checked={period === "monthly"} onClick={() => setPeriod("monthly")}>
              Monthly
            </button>
            <button type="button" role="radio" aria-checked={period === "yearly"} onClick={() => setPeriod("yearly")}>
              Yearly <span className="fs-plans-save">2 months free</span>
            </button>
          </div>
        </div>

        <div className="fs-plans fs-stagger">
          {(["free", ...PAID_PLANS] as PlanId[]).map((id) => {
            const p = PLANS[id];
            const isCurrent = !d.owner && d.current === id && (id === "free" || d.period === period);
            const price = p.monthly === null ? 0 : period === "monthly" ? p.monthly : (p.yearly ?? 0);
            return (
              <div key={id} className={`fs-plan${id === "advanced" ? " is-popular" : ""}${isCurrent ? " is-current" : ""}`}>
                {id === "advanced" && <span className="fs-plan__ribbon">Most popular</span>}
                <span className="fs-plan__name">{p.name}</span>
                <span className="fs-plan__pitch">{p.pitch}</span>
                <span className="fs-plan__price">
                  {price === 0 ? "Free" : money(price)}
                  {price > 0 && <span className="fs-plan__per">/{period === "monthly" ? "month" : "year"}</span>}
                </span>
                {price > 0 && period === "yearly" && p.monthly && (
                  <span className="fs-plan__note">{money(Math.round((price / 12) * 100) / 100)}/month, billed yearly</span>
                )}
                <ul className="fs-plan__features">
                  {p.features.map((f) => (
                    <li key={f}>
                      <s-icon type="check" tone="success" size="small" />
                      {f}
                    </li>
                  ))}
                </ul>
                <span className="fs-plan__cta">
                  {d.owner ? (
                    <s-button disabled>Included</s-button>
                  ) : isCurrent ? (
                    <s-button disabled>Current plan</s-button>
                  ) : id === "free" ? (
                    <s-button commandFor={DOWNGRADE_MODAL} command="--show" loading={sent === "cancel"}>
                      Switch to Free
                    </s-button>
                  ) : (
                    <s-button
                      variant={id === "advanced" || rank(id) > rank(d.current) ? "primary" : "secondary"}
                      loading={sent === id}
                      onClick={() => choose(id as PaidPlanId)}
                    >
                      {d.current === "free" ? "Start 14-day free trial" : rank(id) > rank(d.current) ? `Upgrade to ${p.name}` : `Switch to ${p.name}`}
                    </s-button>
                  )}
                </span>
              </div>
            );
          })}
        </div>
        <s-text color="subdued">Prices in US dollars. Taxes may apply. Change or cancel your plan here at any time.</s-text>
      </s-section>

      <s-modal id={DOWNGRADE_MODAL} heading="Switch to the Free plan?">
        <s-paragraph>
          Your paid plan ends now. Features outside the Free plan stop: only the first 100 products and 1 country are sent,
          marketplaces and custom feeds stop, and the feed updates daily.
        </s-paragraph>
        <s-button
          slot="primary-action"
          variant="primary"
          tone="critical"
          commandFor={DOWNGRADE_MODAL}
          command="--hide"
          onClick={() => fetcher.submit({ intent: "cancel" }, { method: "post" })}
        >
          Switch to Free
        </s-button>
        <s-button slot="secondary-actions" commandFor={DOWNGRADE_MODAL} command="--hide">
          Keep my plan
        </s-button>
      </s-modal>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
