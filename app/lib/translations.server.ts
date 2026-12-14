/**
 * Multi-language feed (optional read_translations + read_locales): each target country's feed gets
 * titles and descriptions in the language the merchant picked for it, from the store's own Shopify
 * translations, and a link to that language's store URL (e.g. https://shop.com/fr/products/...).
 *
 * Stored per feed as `translationsGz` (gzip JSON of Translations), rebuilt on every sync. Text is kept
 * per product (not per variant) and applied when a country's feed is served.
 */
import db from "../db.server";
import { gunzipJson, gzipJson } from "./gzip.server";
import { download, runBulk, runQuery, type AdminClient } from "./products.server";
import { TRANSLATIONS_SCOPES, hasScopes } from "./optionalScopes";
import { LOCALE_CODE, stripHtml, type FeedSettings, type GoogleItem } from "./feed";
import { marketRoot } from "./markets.server";

/** Languages one sync reads (one translations alias each). */
export const MAX_LANGUAGES = 5;

export const translationsGranted = (granted: string[]) => hasScopes(granted, TRANSLATIONS_SCOPES);

export interface ShopLocale {
  locale: string;
  name: string;
  primary: boolean;
  /** Store URLs for this language, e.g. https://shop.com/fr/ (one per market web presence). */
  urls: string[];
}

/** Published languages of the store, with their store URLs. */
export async function fetchShopLocales(admin: AdminClient): Promise<ShopLocale[]> {
  const data = await runQuery<{
    shopLocales: { locale: string; name: string; primary: boolean; marketWebPresences: { rootUrls: { locale: string; url: string }[] }[] }[];
  }>(
    admin,
    `#graphql
    query FeedShopLocales {
      shopLocales(published: true) {
        locale
        name
        primary
        marketWebPresences { rootUrls { locale url } }
      }
    }`,
  );
  return data.shopLocales.map((l) => ({
    locale: l.locale,
    name: l.name,
    primary: l.primary,
    urls: l.marketWebPresences.flatMap((w) => w.rootUrls.filter((r) => r.locale === l.locale).map((r) => r.url)),
  }));
}

type TranslationRow = { key: string; value: string | null };
const alias = (locale: string) => `t_${locale.replace(/-/g, "_")}`;

/** Product translations per language: product GID -> key -> value (title, body_html, meta_title, …). */
export async function fetchProductTranslations(admin: AdminClient, locales: string[], signal?: AbortSignal) {
  const list = locales.filter((l) => LOCALE_CODE.test(l)).slice(0, MAX_LANGUAGES);
  const out = new Map<string, Map<string, Record<string, string>>>(list.map((l) => [l, new Map()]));
  if (!list.length) return out;
  const fields = list.map((l) => `${alias(l)}: translations(locale: "${l}") { key value }`).join("\n");
  const url = await runBulk(admin, `{ products(query: "status:active") { edges { node { id\n${fields}\n} } } }`, signal);
  if (!url) return out;
  for await (const line of await download(url, signal)) {
    if (!line.trim()) continue;
    const row = JSON.parse(line) as Record<string, unknown> & { id?: string };
    if (typeof row.id !== "string") continue;
    for (const l of list) {
      const rows = row[alias(l)] as TranslationRow[] | undefined;
      if (!rows?.length) continue;
      const values: Record<string, string> = {};
      for (const r of rows) if (r.value) values[r.key] = r.value;
      if (Object.keys(values).length) out.get(l)!.set(row.id, values);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Stored shape and applying it (pure)
// ---------------------------------------------------------------------------

/** [original title, translated title, hash of original description, translated description] ("" = none). */
export type ProductText = [string, string, string, string];

export interface Translations {
  /** Store base URL the feed links start with, e.g. https://shop.com */
  base: string;
  /** Country -> its language and that language's store URL (null = same as the store's). */
  countries: Record<string, { lang: string; root: string | null }>;
  /** Language -> final item_group_id -> text. */
  products: Record<string, Record<string, ProductText>>;
}

/** Short FNV-1a hash: tells whether a description is still the one the translation was made for. */
export function textHash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

/**
 * Puts the translated title and description on an item. Only text still as Shopify had it is
 * replaced: a title or description changed by a rule, an edit or an import stays as the merchant set
 * it. A variant title ("Dress - Red / M") keeps its variant part.
 */
export function translateItem(item: GoogleItem, text: ProductText | undefined): void {
  if (!text) return;
  const [orig, title, hash, desc] = text;
  if (title) {
    if (item.title === orig) item.title = title.slice(0, 150);
    else if (item.title.startsWith(`${orig} - `)) item.title = `${title}${item.title.slice(orig.length)}`.slice(0, 150);
  }
  if (desc && item.description && textHash(item.description) === hash) item.description = desc;
}

/** The title and description the mapper used, and their translations, per FeedSettings. */
export function productText(
  p: { title: string; descriptionHtml?: string; seoTitle?: string | null; seoDescription?: string | null },
  tr: Record<string, string>,
  settings: Pick<FeedSettings, "titleSource" | "descriptionSource">,
): ProductText | null {
  const seoDescription = settings.descriptionSource === "seo" ? (p.seoDescription ?? "").trim() : "";
  const origDesc = (seoDescription || stripHtml(p.descriptionHtml)).slice(0, 5000);
  const origTitle = (settings.titleSource === "seo" && p.seoTitle?.trim()) || p.title;
  const title = ((settings.titleSource === "seo" && tr.meta_title?.trim()) || tr.title?.trim() || "").slice(0, 150);
  const desc = ((settings.descriptionSource === "seo" && tr.meta_description?.trim()) || stripHtml(tr.body_html) || "").slice(0, 5000);
  if (!title && !desc) return null;
  return [origTitle, title, origDesc ? textHash(origDesc) : "", desc];
}

/** Language per country the merchant wants, other than the store's main language. */
export function languagesWanted(settings: Pick<FeedSettings, "targetCountries" | "power" | "language">, primary: string) {
  if (!settings.power.multiLanguage) return {};
  const out: Record<string, string> = {};
  for (const c of settings.targetCountries) {
    const lang = settings.power.languages[c] ?? settings.language;
    if (lang && lang.toLowerCase() !== primary.toLowerCase()) out[c] = lang;
  }
  return out;
}

/** Store URL for a language: the one on the store's own domain when there are several. */
export function languageRoot(locale: ShopLocale | undefined, base: string): string | null {
  if (!locale?.urls.length) return null;
  const own = locale.urls.find((u) => u.startsWith(`${base}/`)) ?? locale.urls[0];
  return marketRoot(own, base);
}

// ---------------------------------------------------------------------------
// Storage
// ---------------------------------------------------------------------------

const cache = new Map<string, { version: number; data: Translations | null }>();

export async function loadTranslations(feed: { id: string; lastGeneratedAt: Date | null }): Promise<Translations | null> {
  const version = feed.lastGeneratedAt?.getTime() ?? 0;
  const hit = cache.get(feed.id);
  if (hit && hit.version === version) return hit.data;
  const row = await db.feed.findUnique({ where: { id: feed.id }, select: { translationsGz: true } });
  const data = gunzipJson<Translations | null>(row?.translationsGz, null);
  cache.delete(feed.id);
  cache.set(feed.id, { version, data });
  if (cache.size > 20) cache.delete(cache.keys().next().value!);
  return data;
}

export const packTranslations = (data: Translations | null) =>
  data && Object.keys(data.countries).length ? gzipJson(data) : null;

/** Per country: its language and how many products have a translation, for Settings. */
export function translationSummary(data: Translations | null) {
  if (!data) return {};
  return Object.fromEntries(
    Object.entries(data.countries).map(([c, v]) => [c, { lang: v.lang, products: Object.keys(data.products[v.lang] ?? {}).length }]),
  ) as Record<string, { lang: string; products: number }>;
}
