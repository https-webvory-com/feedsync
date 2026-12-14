import { BillingInterval } from "@shopify/shopify-app-react-router/server";
import db from "../db.server";
import { parseFeedSettings, type BillingCache } from "./feed";
import {
  BILLING_NAMES,
  PAID_PLANS,
  PLANS,
  billingName,
  planFromBillingName,
  type BillingPeriod,
  type PaidPlanId,
  type PlanInfo,
} from "./plans";

/**
 * Billing with Shopify's Billing API. Plans and prices live in lib/plans.ts.
 * - The app owner's stores (FREE_SHOPS env: comma-separated myshopify domains) get every feature and
 *   are never charged.
 * - Development stores and BILLING_TEST=true get test charges (no real money), so reviewers can try it.
 * - Everyone else: no active subscription = Free plan.
 * The resolved plan is cached in the feed settings (checked again every 10 minutes on admin pages),
 * so background syncs and public feed URLs can apply limits without calling Shopify.
 */

/** Shopify billing config for shopifyApp({ billing }). */
export const BILLING_CONFIG = Object.fromEntries(
  PAID_PLANS.flatMap((plan) =>
    (["monthly", "yearly"] as const).map((period) => [
      billingName(plan, period),
      {
        trialDays: PLANS[plan].trialDays,
        lineItems: [
          {
            amount: (period === "monthly" ? PLANS[plan].monthly : PLANS[plan].yearly) as number,
            currencyCode: "USD",
            interval: period === "monthly" ? BillingInterval.Every30Days : BillingInterval.Annual,
          },
        ],
      },
    ]),
  ),
) as Record<string, { trialDays: number; lineItems: { amount: number; currencyCode: string; interval: BillingInterval.Every30Days | BillingInterval.Annual }[] }>;

const CHECK_EVERY_MS = 10 * 60 * 1000;

export function isOwnerShop(shop: string): boolean {
  return (process.env.FREE_SHOPS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
    .includes(shop.toLowerCase());
}

/** The plan in force for a shop, from the cache (no Shopify call). */
export async function getPlan(shop: string): Promise<PlanInfo> {
  if (isOwnerShop(shop)) return PLANS.owner;
  const feed = await db.feed.findUnique({ where: { shop }, select: { settingsJson: true } });
  const cache = parseFeedSettings(feed?.settingsJson ?? "{}").billing;
  return PLANS[cache.plan] ?? PLANS.free;
}

/** Same, from settings already loaded. */
export function planOf(shop: string, billing: BillingCache): PlanInfo {
  return isOwnerShop(shop) ? PLANS.owner : (PLANS[billing.plan] ?? PLANS.free);
}

async function saveCache(shop: string, cache: BillingCache) {
  const feed = await db.feed.findUnique({ where: { shop }, select: { id: true, settingsJson: true } });
  if (!feed) return;
  const settings = parseFeedSettings(feed.settingsJson);
  settings.billing = cache;
  await db.feed.update({ where: { id: feed.id }, data: { settingsJson: JSON.stringify(settings) }, select: { id: true } });
}

type BillingApi = {
  check: (options?: { plans?: string[]; isTest?: boolean }) => Promise<{ appSubscriptions: { id: string; name: string; status: string; test: boolean; trialDays: number; currentPeriodEnd: string }[] }>;
  request: (options: { plan: string; isTest?: boolean; returnUrl?: string }) => Promise<never>;
  cancel: (options: { subscriptionId: string; isTest?: boolean; prorate?: boolean }) => Promise<unknown>;
};
type AdminApi = { graphql: (query: string) => Promise<Response> };

/** Test charges on development stores (or when BILLING_TEST=true). Cached once per shop. */
async function isTestShop(admin: AdminApi, cache: BillingCache): Promise<boolean> {
  if (process.env.BILLING_TEST === "true") return true;
  if (typeof cache.devStore === "boolean") return cache.devStore;
  try {
    const res = await admin.graphql(`#graphql
      query BillingShopPlan { shop { plan { partnerDevelopment } } }`);
    const json = (await res.json()) as { data?: { shop?: { plan?: { partnerDevelopment?: boolean } } } };
    return json.data?.shop?.plan?.partnerDevelopment === true;
  } catch {
    return false;
  }
}

/**
 * Asks Shopify which plan the shop pays for (at most every 10 minutes unless `force`) and caches it.
 * Never throws: on an error the cached plan stays.
 */
export async function refreshPlan(shop: string, billing: BillingApi, admin: AdminApi, force = false): Promise<PlanInfo> {
  if (isOwnerShop(shop)) return PLANS.owner;
  const feed = await db.feed.findUnique({ where: { shop }, select: { settingsJson: true } });
  const cache = parseFeedSettings(feed?.settingsJson ?? "{}").billing;
  if (!force && cache.checkedAt && Date.now() - Date.parse(cache.checkedAt) < CHECK_EVERY_MS) return PLANS[cache.plan] ?? PLANS.free;
  try {
    const devStore = await isTestShop(admin, cache);
    const { appSubscriptions } = await billing.check({ plans: BILLING_NAMES, isTest: devStore });
    const active = appSubscriptions.find((s) => s.status === "ACTIVE" && planFromBillingName(s.name));
    const found = active ? planFromBillingName(active.name) : null;
    const next: BillingCache = {
      plan: found?.plan ?? "free",
      period: found?.period,
      subscriptionId: active?.id,
      test: active?.test,
      trialDays: active?.trialDays,
      renewsAt: active?.currentPeriodEnd,
      devStore,
      checkedAt: new Date().toISOString(),
    };
    await saveCache(shop, next);
    return PLANS[next.plan];
  } catch (err) {
    console.warn(`[billing] check failed for ${shop}: ${err instanceof Error ? err.message : err}`);
    return PLANS[cache.plan] ?? PLANS.free;
  }
}

/** Sends the merchant to Shopify's approve-charge page (throws a redirect). */
export async function startSubscription(
  shop: string,
  billing: BillingApi,
  admin: AdminApi,
  plan: PaidPlanId,
  period: BillingPeriod,
): Promise<never> {
  const feed = await db.feed.findUnique({ where: { shop }, select: { settingsJson: true } });
  const cache = parseFeedSettings(feed?.settingsJson ?? "{}").billing;
  const isTest = await isTestShop(admin, cache);
  // Re-check on return, so the new plan applies right away.
  await saveCache(shop, { ...cache, checkedAt: undefined });
  const storeHandle = shop.replace(/\.myshopify\.com$/, "");
  const returnUrl = `https://admin.shopify.com/store/${storeHandle}/apps/${process.env.SHOPIFY_API_KEY}/app/plans`;
  return billing.request({ plan: billingName(plan, period), isTest, returnUrl });
}

/** Cancels the paid plan; the shop goes back to Free. */
export async function cancelSubscription(shop: string, billing: BillingApi): Promise<void> {
  const feed = await db.feed.findUnique({ where: { shop }, select: { settingsJson: true } });
  const cache = parseFeedSettings(feed?.settingsJson ?? "{}").billing;
  if (cache.subscriptionId) {
    await billing.cancel({ subscriptionId: cache.subscriptionId, isTest: cache.test ?? cache.devStore ?? false, prorate: true });
  }
  await saveCache(shop, { plan: "free", devStore: cache.devStore, checkedAt: new Date().toISOString() });
}
