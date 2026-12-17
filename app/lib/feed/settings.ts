import { parseMappings, type MetafieldMapping } from "./customization.js";
import { DEFAULT_INTEGRATIONS, parseIntegrations, type IntegrationSettings } from "./integrations.js";
import { DEFAULT_CHANNELS, parseChannels, parseCustomFeeds, type ChannelsSettings, type CustomFeed } from "./channels.js";
import { DEFAULT_POWER, parseBlocklist, parsePower, type BlocklistRule, type PowerSettings } from "./powertools.js";
import { DEFAULT_APPAREL, parseApparel, type ApparelDefaults, type IdentifierMode } from "./apparel.js";

/**
 * Feed settings (Settings > Feed settings). Stored as JSON in `Feed.settingsJson`.
 * `parseFeedSettings` accepts anything and returns a complete, valid object, so old rows
 * and hand-edited JSON never break a sync.
 */

export interface FeedSettings {
  /** ISO 3166-1 alpha-2 codes, e.g. ["US", "GB"]. Shown in setup; Google targets them per data source. */
  targetCountries: string[];
  /**
   * Merchant Center feed label per target country (default: the country code). Google sets it on the
   * data source, not in the XML; we show it for setup and send it once Google is connected.
   */
  feedLabels: Record<string, string>;
  /** ISO 639-1 content language of titles and descriptions, e.g. "en". */
  language: string;
  /** 1-based position of the product image used as the main image when a variant has none. */
  imagePosition: number;
  titleSource: "product" | "seo";
  /** Adds variant options to titles, e.g. "Silk Dress - Red / M". */
  variantInTitle: boolean;
  descriptionSource: "product" | "seo";
  /** "out": products created after `optOutSince` start excluded until the merchant includes them. */
  newProducts: "in" | "out";
  optOutSince?: string;
  utm: { source: string; medium: string; campaign: string };
  /** Adds checkout_link_template so shoppers land in checkout with the item in the cart. */
  checkoutLink: boolean;
  /** Freeze the public feed: Google keeps getting the last copy until resumed. Changed by its own action. */
  paused: boolean;
  /** How fresh the public feed is kept. See REFRESH_RULES in feed.server.ts. */
  refresh: "on_change" | "hourly" | "daily";
  /** Order handling time in business days (min_handling_time / max_handling_time). Null = not sent. */
  handlingDays: { min: number | null; max: number | null };
  /** Clothing attributes for apparel items that have none (gender, age group, size system, size type). */
  apparel: ApparelDefaults;
  /** identifier_exists: "auto" sends "no" for variants with neither GTIN nor MPN. */
  identifierExists: IdentifierMode;
  /** Settings > Product customization > AI optimization. Only changes what Google gets. */
  ai: AiSettings;
  /** Master switch for feed rules (the rules live in `Feed.rulesJson`). Changed by its own action. */
  rulesEnabled: boolean;
  /** Metafields copied into Google attributes. Changed by their own actions, not the save bar. */
  mappings: MetafieldMapping[];
  /** Settings > Integration (headless links, ID formats, Shopify Flow). */
  integrations: IntegrationSettings;
  /** Power tools > Blocklist. Changed by its own actions, not the save bar. */
  blocklist: BlocklistRule[];
  /** Power tools > currency, language and local inventory preferences. */
  power: PowerSettings;
  /** Marketplaces (Channels page): on/off, countries, UTM and IDs per channel. Own actions only. */
  channels: ChannelsSettings;
  /** Channels > Custom feeds for other platforms. Own actions only. */
  customFeeds: CustomFeed[];
  /** Home setup guide: steps the merchant marked done, and whether the guide is hidden. Own actions only. */
  onboarding: Onboarding;
  /** Plan cache from Shopify billing (lib/billing.server.ts). Never set by the save bar. */
  billing: BillingCache;
}

export interface BillingCache {
  plan: "free" | "grow" | "advanced" | "plus";
  period?: "monthly" | "yearly";
  subscriptionId?: string;
  test?: boolean;
  trialDays?: number;
  renewsAt?: string;
  /** Development store: test charges. */
  devStore?: boolean;
  checkedAt?: string;
}

function parseBilling(v: unknown): BillingCache {
  const b = (v && typeof v === "object" ? v : {}) as Partial<BillingCache>;
  const str = (x: unknown) => (typeof x === "string" && x.length <= 200 ? x : undefined);
  return {
    plan: b.plan === "grow" || b.plan === "advanced" || b.plan === "plus" ? b.plan : "free",
    period: b.period === "yearly" ? "yearly" : b.period === "monthly" ? "monthly" : undefined,
    subscriptionId: str(b.subscriptionId),
    test: typeof b.test === "boolean" ? b.test : undefined,
    trialDays: typeof b.trialDays === "number" ? b.trialDays : undefined,
    renewsAt: str(b.renewsAt),
    devStore: typeof b.devStore === "boolean" ? b.devStore : undefined,
    checkedAt: str(b.checkedAt),
  };
}

export const ONBOARDING_STEPS = ["sync", "fix", "google", "settings", "channels"] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];
export interface Onboarding {
  done: OnboardingStep[];
  hidden: boolean;
  /** Home alerts the merchant closed (keys include when it happened, so a new one shows again). */
  dismissedAlerts: string[];
}

function parseOnboarding(v: unknown): Onboarding {
  const o = (v && typeof v === "object" ? v : {}) as Partial<Onboarding>;
  return {
    done: Array.isArray(o.done) ? ONBOARDING_STEPS.filter((s) => (o.done as unknown[]).includes(s)) : [],
    hidden: o.hidden === true,
    dismissedAlerts: Array.isArray(o.dismissedAlerts) ? o.dismissedAlerts.map(String).filter((k) => k.length <= 120).slice(-30) : [],
  };
}

export const AI_FIELDS = ["title", "description", "highlights", "details", "age_gender", "brand"] as const;
export type AiField = (typeof AI_FIELDS)[number];

export interface AiSettings {
  enabled: boolean;
  /** Target countries to optimize for (in the feed language). Empty = all target countries. */
  countries: string[];
  fields: AiField[];
  /** Which products: all, only those that need work (blocked or attention), or score below `scoreBelow`. */
  scope: "all" | "needs_work" | "score_below";
  scoreBelow: number;
  /** "review": suggestions wait for the merchant's approval; "auto": they go into the feed directly. */
  mode: "review" | "auto";
  /** Optimize again when a product changes in Shopify. */
  reoptimize: boolean;
  /** Words AI must never write (stored lowercase). */
  excludeWords: string[];
  /** Short brand summary that gives AI context about the store. */
  shopSummary: string;
}

export const MAX_SUMMARY_WORDS = 500;
export const MAX_EXCLUDE_WORDS = 50;

export const DEFAULT_AI_SETTINGS: AiSettings = {
  enabled: false,
  countries: [],
  fields: ["title", "description"],
  scope: "needs_work",
  scoreBelow: 75,
  mode: "review",
  reoptimize: true,
  // Promotional words Google disallows in titles.
  excludeWords: ["free", "discount", "offer", "sale"],
  shopSummary: "",
};

export const countWords = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

export function cleanExcludeWord(v: string): string {
  return v.trim().toLowerCase().replace(/\s+/g, " ").slice(0, 40);
}

export const MAX_HANDLING_DAYS = 30;

export const DEFAULT_FEED_SETTINGS: FeedSettings = {
  targetCountries: ["US"],
  feedLabels: {},
  language: "en",
  imagePosition: 1,
  titleSource: "product",
  variantInTitle: true,
  descriptionSource: "product",
  newProducts: "in",
  utm: { source: "", medium: "", campaign: "" },
  checkoutLink: false,
  paused: false,
  refresh: "on_change",
  handlingDays: { min: null, max: null },
  apparel: DEFAULT_APPAREL,
  identifierExists: "auto",
  ai: DEFAULT_AI_SETTINGS,
  rulesEnabled: true,
  mappings: [],
  integrations: DEFAULT_INTEGRATIONS,
  blocklist: [],
  power: DEFAULT_POWER,
  channels: DEFAULT_CHANNELS,
  customFeeds: [],
  onboarding: { done: [], hidden: false, dismissedAlerts: [] },
  billing: { plan: "free" },
};

export const MAX_IMAGE_POSITION = 10;

const utmValue = (v: unknown) =>
  typeof v === "string" ? v.trim().slice(0, 100) : "";

export function parseFeedSettings(input: unknown): FeedSettings {
  const raw = (typeof input === "string" ? safeJson(input) : input) as Partial<FeedSettings> | null;
  const s = raw && typeof raw === "object" ? raw : {};
  const d = DEFAULT_FEED_SETTINGS;
  const countries = Array.isArray(s.targetCountries)
    ? [...new Set(s.targetCountries.map(String).map((c) => c.toUpperCase()).filter((c) => /^[A-Z]{2}$/.test(c)))]
    : d.targetCountries;
  const position = Math.floor(Number(s.imagePosition));
  const targets = countries.length ? countries.slice(0, 50) : d.targetCountries;

  return {
    targetCountries: targets,
    feedLabels: parseFeedLabels(s.feedLabels, targets),
    language: typeof s.language === "string" && /^[a-z]{2}$/.test(s.language) ? s.language : d.language,
    imagePosition: position >= 1 && position <= MAX_IMAGE_POSITION ? position : d.imagePosition,
    titleSource: s.titleSource === "seo" ? "seo" : "product",
    variantInTitle: typeof s.variantInTitle === "boolean" ? s.variantInTitle : d.variantInTitle,
    descriptionSource: s.descriptionSource === "seo" ? "seo" : "product",
    newProducts: s.newProducts === "out" ? "out" : "in",
    optOutSince: s.newProducts === "out" && typeof s.optOutSince === "string" ? s.optOutSince : undefined,
    utm: {
      source: utmValue(s.utm?.source),
      medium: utmValue(s.utm?.medium),
      campaign: utmValue(s.utm?.campaign),
    },
    checkoutLink: s.checkoutLink === true,
    paused: s.paused === true,
    refresh: s.refresh === "hourly" || s.refresh === "daily" ? s.refresh : "on_change",
    handlingDays: parseHandling(s.handlingDays),
    apparel: parseApparel(s.apparel),
    identifierExists: s.identifierExists === "off" ? "off" : "auto",
    ai: parseAi(s.ai, targets),
    rulesEnabled: s.rulesEnabled !== false,
    mappings: parseMappings(s.mappings),
    integrations: parseIntegrations(s.integrations),
    blocklist: parseBlocklist(s.blocklist).map((r) => ({ ...r, countries: r.countries.filter((c) => targets.includes(c)) })).filter((r) => r.countries.length > 0),
    power: parsePower(s.power, targets),
    channels: parseChannels(s.channels, targets),
    customFeeds: parseCustomFeeds(s.customFeeds, targets),
    onboarding: parseOnboarding(s.onboarding),
    billing: parseBilling(s.billing),
  };
}

function parseAi(v: unknown, targets: string[]): AiSettings {
  const d = DEFAULT_AI_SETTINGS;
  if (!v || typeof v !== "object") return { ...d };
  const a = v as Partial<Record<keyof AiSettings, unknown>>;
  const fields = Array.isArray(a.fields) ? AI_FIELDS.filter((f) => (a.fields as unknown[]).includes(f)) : d.fields;
  const score = Math.floor(Number(a.scoreBelow));
  const words = Array.isArray(a.excludeWords)
    ? [...new Set(a.excludeWords.filter((w): w is string => typeof w === "string").map(cleanExcludeWord).filter(Boolean))]
    : d.excludeWords;
  const summary = typeof a.shopSummary === "string" ? a.shopSummary.slice(0, 6000) : "";
  return {
    enabled: a.enabled === true,
    countries: Array.isArray(a.countries) ? targets.filter((c) => (a.countries as unknown[]).includes(c)) : [],
    fields: fields.length ? fields : d.fields,
    scope: a.scope === "all" || a.scope === "score_below" ? a.scope : "needs_work",
    scoreBelow: score >= 1 && score <= 100 ? score : d.scoreBelow,
    mode: a.mode === "auto" ? "auto" : "review",
    reoptimize: typeof a.reoptimize === "boolean" ? a.reoptimize : d.reoptimize,
    excludeWords: words.slice(0, MAX_EXCLUDE_WORDS),
    shopSummary: countWords(summary) > MAX_SUMMARY_WORDS ? summary.trim().split(/\s+/).slice(0, MAX_SUMMARY_WORDS).join(" ") : summary,
  };
}

/** Google feed labels: up to 20 characters, A–Z, 0–9, "-" and "_". */
export const FEED_LABEL_PATTERN = /^[A-Z0-9_-]{1,20}$/;

export function cleanFeedLabel(v: string): string {
  return v.toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 20);
}

/** The label a country uses: its custom label, or its country code. */
export function feedLabelFor(settings: Pick<FeedSettings, "feedLabels">, country: string): string {
  return settings.feedLabels[country] ?? country;
}

function parseFeedLabels(v: unknown, countries: string[]): Record<string, string> {
  if (!v || typeof v !== "object") return {};
  const out: Record<string, string> = {};
  for (const [country, label] of Object.entries(v as Record<string, unknown>)) {
    if (!countries.includes(country) || typeof label !== "string") continue;
    const clean = cleanFeedLabel(label);
    // Only store real changes; the country code is the default.
    if (FEED_LABEL_PATTERN.test(clean) && clean !== country) out[country] = clean;
  }
  return out;
}

function days(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n >= 0 && n <= MAX_HANDLING_DAYS ? n : null;
}

function parseHandling(v: unknown): FeedSettings["handlingDays"] {
  const raw = (v && typeof v === "object" ? v : {}) as { min?: unknown; max?: unknown };
  const min = days(raw.min);
  let max = days(raw.max);
  if (min !== null && max !== null && max < min) max = min;
  return { min, max };
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
