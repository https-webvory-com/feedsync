/**
 * FeedSync plans (owner, 2026-12-14): modelled on Nabu's (Explorer / Grow / Advanced / Plus, Dec 2026)
 * at lower prices, with feed rules on every plan. Change prices and limits HERE only; the billing
 * config, the Plans page and every limit check read this file. Keep the App Store listing in step.
 */

export const PLAN_IDS = ["free", "grow", "advanced", "plus", "owner"] as const;
export type PlanId = (typeof PLAN_IDS)[number];
export type PaidPlanId = "grow" | "advanced" | "plus";
export type BillingPeriod = "monthly" | "yearly";

export interface PlanLimits {
  /** Active products in the feed; null = no limit. */
  products: number | null;
  /** Target countries; null = no limit. */
  countries: number | null;
  /** Feed rules; null = no limit. */
  rules: number | null;
  /** Marketplaces besides Google (Facebook & Instagram, Bing, …). */
  marketplaces: number;
  customFeeds: number;
  /** Custom feeds with their own columns. */
  customColumns: boolean;
  metafields: boolean;
  importExport: boolean;
  blocklist: boolean;
  /** Headless store links, item / group ID formats, product reviews matching. */
  integrations: boolean;
  /** Shopify Flow actions. */
  flow: boolean;
  /** Fastest feed refresh the plan allows. */
  refresh: "daily" | "hourly" | "on_change";
  prioritySupport: boolean;
}

export interface PlanInfo {
  id: PlanId;
  name: string;
  /** USD; null = free. */
  monthly: number | null;
  yearly: number | null;
  trialDays: number;
  pitch: string;
  limits: PlanLimits;
  /** Short lines for the Plans page, in order. */
  features: string[];
}

const UNLIMITED: PlanLimits = {
  products: null,
  countries: null,
  rules: null,
  marketplaces: 99,
  customFeeds: 20,
  customColumns: true,
  metafields: true,
  importExport: true,
  blocklist: true,
  integrations: true,
  flow: true,
  refresh: "on_change",
  prioritySupport: true,
};

export const PLANS: Record<PlanId, PlanInfo> = {
  free: {
    id: "free",
    name: "Free",
    monthly: null,
    yearly: null,
    trialDays: 0,
    pitch: "Try FeedSync on a small catalog",
    limits: {
      products: 100,
      countries: 1,
      rules: 3,
      marketplaces: 0,
      customFeeds: 0,
      customColumns: false,
      metafields: false,
      importExport: false,
      blocklist: false,
      integrations: false,
      flow: false,
      refresh: "daily",
      prioritySupport: false,
    },
    features: [
      "Up to 100 products",
      "1 target country",
      "Google feed with health check",
      "Edit for Google on every product",
      "3 feed rules with live preview",
      "Daily feed update",
    ],
  },
  grow: {
    id: "grow",
    name: "Grow",
    monthly: 29.99,
    yearly: 299,
    trialDays: 14,
    pitch: "For a growing catalog",
    limits: {
      products: null,
      countries: null,
      rules: null,
      marketplaces: 2,
      customFeeds: 1,
      customColumns: false,
      metafields: true,
      importExport: true,
      blocklist: true,
      integrations: false,
      flow: false,
      refresh: "daily",
      prioritySupport: false,
    },
    features: [
      "Unlimited products and countries",
      "Unlimited feed rules",
      "Metafields and metaobjects",
      "CSV import and export",
      "Country blocklist",
      "2 marketplaces + 1 custom feed",
    ],
  },
  advanced: {
    id: "advanced",
    name: "Advanced",
    monthly: 79.99,
    yearly: 799,
    trialDays: 14,
    pitch: "For stores selling on many channels",
    limits: {
      ...UNLIMITED,
      marketplaces: 4,
      customFeeds: 5,
      refresh: "hourly",
      prioritySupport: false,
    },
    features: [
      "Everything in Grow",
      "4 marketplaces + 5 custom feeds",
      "Custom feed columns",
      "Hourly feed updates",
      "Headless store, ID formats, product reviews",
      "Shopify Flow actions",
    ],
  },
  plus: {
    id: "plus",
    name: "Plus",
    monthly: 199.99,
    yearly: 1999,
    trialDays: 14,
    pitch: "For large, fast-moving catalogs",
    limits: UNLIMITED,
    features: [
      "Everything in Advanced",
      "Unlimited marketplaces",
      "20 custom feeds",
      "Instant updates when products change",
      "Priority support",
    ],
  },
  // The app owner's own stores (FREE_SHOPS): every feature, never billed.
  owner: {
    id: "owner",
    name: "Owner",
    monthly: null,
    yearly: null,
    trialDays: 0,
    pitch: "Your own store: every feature, no charge",
    limits: UNLIMITED,
    features: [],
  },
};

export const PAID_PLANS: PaidPlanId[] = ["grow", "advanced", "plus"];

/** Name of the Shopify subscription for a plan and period, e.g. "Grow Monthly". */
export const billingName = (plan: PaidPlanId, period: BillingPeriod) =>
  `${PLANS[plan].name} ${period === "monthly" ? "Monthly" : "Yearly"}`;

export const BILLING_NAMES = PAID_PLANS.flatMap((p) => [billingName(p, "monthly"), billingName(p, "yearly")]);

/** Plan for a Shopify subscription name ("Advanced Yearly" → advanced). */
export function planFromBillingName(name: string): { plan: PaidPlanId; period: BillingPeriod } | null {
  for (const plan of PAID_PLANS) {
    for (const period of ["monthly", "yearly"] as const) {
      if (billingName(plan, period) === name) return { plan, period };
    }
  }
  return null;
}

/** The cheapest plan that allows something, for "Upgrade to …" messages. */
export function cheapestPlanWith(test: (l: PlanLimits) => boolean): PaidPlanId {
  return PAID_PLANS.find((p) => test(PLANS[p].limits)) ?? "plus";
}

const REFRESH_ORDER = ["daily", "hourly", "on_change"] as const;
/** The refresh actually used: the merchant's choice, capped by the plan. */
export function effectiveRefresh(chosen: "daily" | "hourly" | "on_change", limits: PlanLimits) {
  return REFRESH_ORDER.indexOf(chosen) <= REFRESH_ORDER.indexOf(limits.refresh) ? chosen : limits.refresh;
}

/** "Upgrade to Grow for custom feeds." (keeps CSV, Shopify… capitalised). */
export const upgradeMessage = (what: string, plan: PaidPlanId) => {
  const proper = /^(Shopify|Google|Facebook|Microsoft|Pinterest|TikTok|Snapchat|CSV|XML|AI)\b/.test(what);
  const lower = !proper && /^[A-Z][a-z]/.test(what) ? what[0].toLowerCase() + what.slice(1) : what;
  return `Upgrade to ${PLANS[plan].name} for ${lower}.`;
};
