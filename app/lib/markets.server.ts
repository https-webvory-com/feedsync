/**
 * Shopify Markets (optional read_markets scope): each target country's feed gets the price and
 * currency a shopper in that country sees, and a link that opens the store in that country.
 *
 * Google checks that the feed price matches the landing page, so a local price only goes out
 * together with the market's own store URL (subfolder or domain) when it has one.
 *
 * Stored per feed as `localPricesGz` (gzip JSON of LocalPrices), rebuilt on every sync.
 */
import db from "../db.server";
import { gunzipJson, gzipJson } from "./gzip.server";
import { download, runBulk, runQuery, type AdminClient } from "./products.server";
import { MARKETS_SCOPES, hasScopes } from "./optionalScopes";
import type { FeedSettings } from "./feed/settings";

/** Countries whose local prices one sync reads (one contextualPricing alias each). */
export const LOCAL_PRICE_MAX_COUNTRIES = 10;

export interface CountryMarket {
  country: string;
  /** Currency a shopper in this country pays in. */
  currency: string;
  /** Store URL for this country (market subfolder or domain), e.g. https://shop.com/en-ca/. */
  url: string | null;
}

export interface LocalCountry {
  currency: string;
  /** Market root URL without the trailing slash; null = same as the store's own URL. */
  root: string | null;
  /** Final feed item id -> [price, sale price?] as Google text ("12.99 CAD"). */
  items: Record<string, [string, string?]>;
}

export interface LocalPrices {
  /** Store base URL the feed links start with, e.g. https://shop.com */
  base: string;
  countries: Record<string, LocalCountry>;
}

const code = (c: string) => (/^[A-Z]{2}$/.test(c) ? c : null);

/** Currency and store URL per country, as Shopify Markets resolves them for a shopper there. */
export async function fetchCountryMarkets(admin: AdminClient, countries: string[]): Promise<CountryMarket[]> {
  const list = countries.map(code).filter((c): c is string => !!c).slice(0, 50);
  if (!list.length) return [];
  const fields = list
    .map(
      (c) => `c_${c}: marketsResolvedValues(buyerSignal: { countryCode: ${c} }) {
        currencyCode
        webPresences(first: 1) { nodes { defaultLocale { locale } rootUrls { locale url } } }
      }`,
    )
    .join("\n");
  type Resolved = {
    currencyCode: string;
    webPresences: { nodes: { defaultLocale: { locale: string }; rootUrls: { locale: string; url: string }[] }[] };
  };
  const data = await runQuery<Record<string, Resolved>>(admin, `#graphql\nquery FeedCountryMarkets {\n${fields}\n}`);
  return list.map((country) => {
    const r = data[`c_${country}`];
    const wp = r?.webPresences.nodes[0];
    const url = wp ? (wp.rootUrls.find((u) => u.locale === wp.defaultLocale.locale) ?? wp.rootUrls[0])?.url ?? null : null;
    return { country, currency: r?.currencyCode ?? "", url };
  });
}

type Money = { amount: string; currencyCode: string } | null;
type PriceLine = { id?: string } & Record<string, { price: Money; compareAtPrice: Money } | string | undefined>;

/** Price and compare-at price of every variant in each country (one Bulk Operation). */
export async function fetchLocalVariantPrices(admin: AdminClient, countries: string[], signal?: AbortSignal) {
  const list = countries.map(code).filter((c): c is string => !!c).slice(0, LOCAL_PRICE_MAX_COUNTRIES);
  const out = new Map<string, Record<string, { price: Money; compareAtPrice: Money }>>();
  if (!list.length) return out;
  const aliases = list
    .map((c) => `c_${c}: contextualPricing(context: { country: ${c} }) { price { amount currencyCode } compareAtPrice { amount currencyCode } }`)
    .join("\n");
  const url = await runBulk(admin, `{ productVariants { edges { node { id\n${aliases}\n} } } }`, signal);
  if (!url) return out;
  for await (const line of await download(url, signal)) {
    if (!line.trim()) continue;
    const row = JSON.parse(line) as PriceLine;
    if (typeof row.id !== "string") continue;
    const per: Record<string, { price: Money; compareAtPrice: Money }> = {};
    for (const c of list) {
      const p = row[`c_${c}`];
      if (p && typeof p === "object") per[c] = p;
    }
    out.set(row.id, per);
  }
  return out;
}

/** Countries the merchant wants local prices for: every target country not set to "store". */
export function localCountriesWanted(settings: Pick<FeedSettings, "targetCountries" | "power">) {
  return settings.targetCountries.filter((c) => settings.power.currency[c] !== "store");
}

const fmt = (amount: string, cur: string) => `${Number(amount).toFixed(2)} ${cur}`;

/** The feed price text a variant gets: compare-at price as `price` and the price as `sale_price` on sale. */
export function priceText(price: string, compareAt: string | null | undefined, cur: string): [string, string?] {
  return compareAt && Number(compareAt) > Number(price) ? [fmt(compareAt, cur), fmt(price, cur)] : [fmt(price, cur)];
}

/** Market root URL as a link prefix, or null when it is the store's own URL. */
export function marketRoot(url: string | null, base: string): string | null {
  if (!url) return null;
  const root = url.replace(/\/+$/, "");
  return root === base.replace(/\/+$/, "") ? null : root;
}

/** A feed link moved to the market's URL (only links on the store's own domain). */
export function localLink(link: string, base: string, root: string | null): string {
  if (!root || !link.startsWith(`${base}/`)) return link;
  return root + link.slice(base.length);
}

export const marketsGranted = (granted: string[]) => hasScopes(granted, MARKETS_SCOPES);

// ---------------------------------------------------------------------------
// Storage
// ---------------------------------------------------------------------------

const cache = new Map<string, { version: number; data: LocalPrices | null }>();

/** Local prices stored with the feed, cached per feed version. */
export async function loadLocalPrices(feed: { id: string; lastGeneratedAt: Date | null }): Promise<LocalPrices | null> {
  const version = feed.lastGeneratedAt?.getTime() ?? 0;
  const hit = cache.get(feed.id);
  if (hit && hit.version === version) return hit.data;
  const row = await db.feed.findUnique({ where: { id: feed.id }, select: { localPricesGz: true } });
  const data = gunzipJson<LocalPrices | null>(row?.localPricesGz, null);
  cache.delete(feed.id);
  cache.set(feed.id, { version, data });
  // Small: a few stores' maps at a time.
  if (cache.size > 50) cache.delete(cache.keys().next().value!);
  return data;
}

export const packLocalPrices = (data: LocalPrices | null) =>
  data && Object.keys(data.countries).length ? gzipJson(data) : null;

/** Country count and item count per country, for Settings. */
export function localPriceSummary(data: LocalPrices | null) {
  if (!data) return {};
  return Object.fromEntries(
    Object.entries(data.countries).map(([c, v]) => [c, { currency: v.currency, items: Object.keys(v.items).length, url: v.root }]),
  ) as Record<string, { currency: string; items: number; url: string | null }>;
}
