import { randomBytes } from "node:crypto";
import db from "../db.server";
import { unauthenticated } from "../shopify.server";
import {
  buildFeed,
  DEFAULT_INTEGRATIONS,
  EDITABLE_FIELDS,
  type EditableField,
  checkItem,
  requiresApparel,
  GENDERS,
  AGE_GROUPS,
  SIZE_SYSTEMS,
  SIZE_TYPES,
  MAX_SIZE_TYPES,
  sizeTypeList,
  applyRules,
  ruleMatches,
  googleXmlChunks,
  lastId,
  parseFeedSettings,
  ONBOARDING_STEPS,
  type OnboardingStep,
  type FeedSettings,
  READY_SCORE,
  type CachedFeedItem,
  type CachedIssueSummary,
  type Filter,
  MAX_MAPPINGS,
  MAX_RULES,
  parseMapping,
  parseRule,
  parseRules,
  formatFeedIds,
  applyOverrides,
  CSV_HEADER,
  itemCsvLine,
  itemsFromXmlChunks,
  readImport,
  parseBlocklistRule,
  MAX_BLOCKLIST_RULES,
  type Overrides,
  type GoogleItem,
  type FeedIssue,
  type ShopifyProduct,
} from "./feed";
import { healthOf, recordHealth } from "./history.server";
import { planOf } from "./billing.server";
import { cheapestPlanWith, effectiveRefresh, upgradeMessage } from "./plans";
import { errorSummary, gunzipChunks, gunzipJson, gzipChunks, gzipJson, gzipStream } from "./gzip.server";
import { fetchGrantedScopes, fetchProductById, fetchProductSample, fetchProducts, fetchShopInfo } from "./products.server";
import {
  LOCAL_PRICE_MAX_COUNTRIES,
  fetchCountryMarkets,
  fetchLocalVariantPrices,
  localCountriesWanted,
  marketRoot,
  marketsGranted,
  packLocalPrices,
  priceText,
  type LocalCountry,
  type LocalPrices,
} from "./markets.server";
import {
  MAX_LANGUAGES,
  fetchProductTranslations,
  fetchShopLocales,
  languageRoot,
  languagesWanted,
  packTranslations,
  productText,
  translationsGranted,
  type ProductText,
  type Translations,
} from "./translations.server";

export type { CachedFeedItem, CachedIssueSummary } from "./feed";

type Admin = Parameters<typeof fetchProducts>[0];

/** Every Feed column except the large blobs, for queries that don't need them. */
const FEED_META = {
  id: true,
  shop: true,
  token: true,
  filterJson: true,
  rulesJson: true,
  settingsJson: true,
  lastScore: true,
  lastProductCount: true,
  lastItemCount: true,
  lastReadyPercent: true,
  lastIssuesJson: true,
  lastGeneratedAt: true,
  lastTruncated: true,
  isStale: true,
  syncStatus: true,
  syncError: true,
  syncStartedAt: true,
  createdAt: true,
} as const;

export type FeedMeta = Awaited<ReturnType<typeof getOrCreateFeed>>;

export function getOrCreateFeed(shop: string) {
  return db.feed.upsert({ where: { shop }, update: {}, create: { shop }, select: FEED_META });
}

export function parseFilter(feed: Pick<FeedMeta, "filterJson">): Filter {
  return JSON.parse(feed.filterJson || "{}") as Filter;
}

// ---------------------------------------------------------------------------
// Item snapshot (what admin screens read), cached in memory per shop
// ---------------------------------------------------------------------------

const itemCache = new Map<string, { version: number; items: CachedFeedItem[] }>();
/** Cap by items, not shops: one 200k-variant store weighs as much as hundreds of small ones. */
const ITEM_CACHE_MAX_ITEMS = 600_000;

export async function loadItems(feed: FeedMeta): Promise<CachedFeedItem[]> {
  const version = feed.lastGeneratedAt?.getTime() ?? 0;
  const cached = itemCache.get(feed.shop);
  if (cached && cached.version === version) return cached.items;

  const row = await db.feed.findUnique({ where: { id: feed.id }, select: { itemsGz: true } });
  const items = gunzipJson<CachedFeedItem[]>(row?.itemsGz, []);
  rememberItems(feed.shop, version, items);
  return items;
}

function rememberItems(shop: string, version: number, items: CachedFeedItem[]) {
  shareIssues(items);
  itemCache.delete(shop);
  itemCache.set(shop, { version, items });
  // Drop the least recently loaded shops until the cache fits (always keep this one).
  let total = 0;
  for (const entry of itemCache.values()) total += entry.items.length;
  for (const key of itemCache.keys()) {
    if (total <= ITEM_CACHE_MAX_ITEMS || key === shop) break;
    total -= itemCache.get(key)!.items.length;
    itemCache.delete(key);
  }
}

/**
 * Most variants have the same few issues. Point identical issue lists at one shared array (and
 * identical issues at one object) instead of a copy per item: a large catalog's snapshot then
 * takes a fraction of the memory. The lists are read-only after this.
 */
function shareIssues(items: CachedFeedItem[]) {
  const issues = new Map<string, FeedIssue>();
  const lists = new Map<string, FeedIssue[]>();
  for (const item of items) {
    const key = item.issues.map((i) => `${i.severity}|${i.code}|${i.message}`).join("\n");
    let list = lists.get(key);
    if (!list) {
      list = item.issues.map((i) => {
        const k = `${i.severity}|${i.code}|${i.message}`;
        const shared = issues.get(k) ?? i;
        issues.set(k, shared);
        return shared;
      });
      lists.set(key, list);
    }
    item.issues = list;
  }
}

/** Feed-level numbers from the item snapshot. Excluded (blocklisted) items don't count. */
export function summarize(items: CachedFeedItem[]) {
  const included = items.filter((i) => !i.excluded);
  const issueCounts = new Map<string, CachedIssueSummary>();
  let errorCount = 0;
  let warningCount = 0;
  let readyCount = 0;
  let scoreSum = 0;

  for (const item of included) {
    scoreSum += item.score;
    if (item.score >= READY_SCORE && item.issues.every((i) => i.severity !== "error")) readyCount++;
    for (const issue of item.issues) {
      if (issue.severity === "error") errorCount++;
      else warningCount++;
      const row = issueCounts.get(issue.code) ?? {
        code: issue.code,
        message: issue.message,
        severity: issue.severity,
        count: 0,
      };
      row.count++;
      issueCounts.set(issue.code, row);
    }
  }

  const issues = [...issueCounts.values()].sort((a, b) =>
    a.severity === b.severity ? b.count - a.count : a.severity === "error" ? -1 : 1,
  );

  return {
    itemCount: included.length,
    feedScore: included.length ? Math.round(scoreSum / included.length) : 0,
    readyPercent: included.length ? Math.round((readyCount / included.length) * 100) : 0,
    errorCount,
    warningCount,
    issues,
  };
}

// ---------------------------------------------------------------------------
// Generation (always in the background, never inside a page request)
// ---------------------------------------------------------------------------

/** Fetch products, run the pipeline, and store stats + gzip snapshot + gzip XML. */
async function generateFeed(admin: Admin, shop: string, signal: AbortSignal) {
  const startedAt = Date.now();
  const step = (percent: number, label: string) => setProgress(shop, percent, label);
  const feed = await getOrCreateFeed(shop);
  const settings = parseFeedSettings(feed.settingsJson);
  // Plan limits (lib/plans.ts): features a plan doesn't include are left out of the feed, so a
  // downgrade takes effect on the next sync.
  const limits = planOf(shop, settings.billing).limits;
  if (!limits.metafields) settings.mappings = [];
  if (!limits.blocklist) settings.blocklist = [];
  if (!limits.integrations) settings.integrations = DEFAULT_INTEGRATIONS;
  if (limits.countries !== null) settings.targetCountries = settings.targetCountries.slice(0, limits.countries);
  // Metaobject values need an optional scope; without it, read the metafield's own value.
  // Optional scopes the store has granted (metaobjects, Shopify Markets).
  const granted = await fetchGrantedScopes(admin).catch(() => [] as string[]);
  let mappings = settings.mappings;
  if (mappings.some((m) => m.metaobjectField) && !granted.includes("read_metaobjects")) {
    mappings = mappings.map((m) => ({ ...m, metaobjectField: undefined }));
  }
  const [info, { products: allProducts, truncated }] = await Promise.all([
    fetchShopInfo(admin),
    fetchProducts(admin, {
      mappings,
      signal,
      onProgress: (done, total, phase) => {
        const part = total ? Math.min(done / total, 1) : 0;
        const of = total ? ` · ${done.toLocaleString("en-US")} of ${total.toLocaleString("en-US")}` : "";
        if (phase === "read") step(3 + part * 57, `Reading products from Shopify${of}`);
        else step(60 + part * 20, `Downloading products${of}`);
      },
    }),
  ]);
  // Plans with a product limit get the first N active products.
  const products = limits.products !== null ? allProducts.slice(0, limits.products) : allProducts;
  signal.throwIfAborted();
  step(82, "Checking products for Google");

  const filter = await excludeNewProducts(feed, settings, products);
  const blocklist = new Set(filter.excludeProductIds ?? []);
  const result = buildFeed(
    products,
    { shopDomain: info.domain, currency: info.currency, settings },
    { filter, rules: settings.rulesEnabled ? parseRules(feed.rulesJson).slice(0, limits.rules ?? undefined) : [] },
  );

  const compactItems: CachedFeedItem[] = result.checked.map(({ item, score, issues }) => ({
    id: item.id,
    productId: item.item_group_id,
    title: item.title,
    image: item.image_link || undefined,
    brand: item.brand,
    sku: item.mpn,
    price: item.price,
    salePrice: item.sale_price,
    availability: item.availability,
    gtin: item.gtin,
    score,
    issues,
    excluded: blocklist.has(item.item_group_id) || undefined,
  }));
  // Review apps match on SKU or other IDs; only the XML for Google changes, admin screens keep Shopify IDs.
  const keptAt = result.items.flatMap((item, i) => (blocklist.has(item.item_group_id) ? [] : [i]));
  const overrides = await readOverrides(feed.id);
  const feedItems = applyOverrides(
    formatFeedIds(keptAt.map((i) => result.items[i]), settings.integrations, settings.targetCountries[0] ?? "US"),
    overrides,
  );
  // Google reports statuses by the id it got; remember it where the ID format changed it.
  feedItems.forEach((final, k) => {
    const compact = compactItems[keptAt[k]];
    if (final.id !== compact.id) compact.googleId = final.id;
  });
  // Edited or imported values change what Google gets, so those variants are checked again on their
  // final values (a gender added by hand clears "missing gender").
  if (Object.keys(overrides).length) {
    feedItems.forEach((final, k) => {
      if (!overrides[final.id]) return;
      const compact = compactItems[keptAt[k]];
      const { score, issues } = checkItem(final, { apparelRequired: requiresApparel(settings.targetCountries) });
      Object.assign(compact, {
        title: final.title,
        brand: final.brand,
        gtin: final.gtin,
        sku: final.mpn,
        score,
        issues,
      });
    });
  }
  const stats = summarize(compactItems);
  signal.throwIfAborted();
  // Shopify Markets (optional): each country's local price and store URL.
  let localPrices: LocalPrices | null = null;
  if (marketsGranted(granted) && localCountriesWanted(settings).length) {
    step(88, "Reading local prices from Shopify Markets");
    localPrices = await buildLocalPrices(admin, settings, info, products, result.items, keptAt, feedItems, signal);
  }
  // Multi-language (optional): translated titles and descriptions per country.
  let translations: Translations | null = null;
  if (translationsGranted(granted) && settings.power.multiLanguage) {
    step(90, "Reading your Shopify translations");
    translations = await buildTranslations(admin, settings, info, products, result.items, keptAt, feedItems, signal);
  }
  step(92, "Saving your feed");
  // Paused: admin screens refresh, but Google keeps the frozen copy (if there is one).
  const keepFrozen = settings.paused && (await hasStoredXml(feed.id));
  const xmlGz = keepFrozen
    ? undefined
    : await gzipChunks(googleXmlChunks(feedItems, { title: info.domain, link: `https://${info.domain}` }));
  const generatedAt = new Date();
  // Last point to stop: after this the new feed replaces the old one.
  signal.throwIfAborted();

  await db.feed.update({
    where: { id: feed.id },
    data: {
      lastScore: stats.feedScore,
      lastProductCount: products.length,
      lastItemCount: stats.itemCount,
      lastReadyPercent: stats.readyPercent,
      lastIssuesJson: JSON.stringify(stats.issues),
      lastGeneratedAt: generatedAt,
      itemsGz: gzipJson(compactItems),
      ...(xmlGz ? { xmlGz, localPricesGz: packLocalPrices(localPrices), translationsGz: packTranslations(translations) } : {}),
      lastTruncated: truncated,
      // A product change that arrived while we were reading products isn't in this feed yet.
      isStale: (lastChange.get(shop) ?? 0) > startedAt,
    },
    select: { id: true },
  });
  rememberItems(shop, generatedAt.getTime(), compactItems);
  // Feed health over time (Analytics chart, Home alerts). A failure here never fails the sync.
  await recordHealth(shop, healthOf(compactItems)).catch((err) => console.warn(`[feed] health history: ${errorSummary(err)}`));
}

/**
 * Translated title and description per product for each country's language (Shopify translations),
 * and the language's store URL. Languages the store hasn't published are left out. A failure here
 * leaves every country in the feed language; it never fails the sync.
 */
async function buildTranslations(
  admin: Admin,
  settings: FeedSettings,
  info: { domain: string },
  products: ShopifyProduct[],
  items: GoogleItem[],
  keptAt: number[],
  feedItems: GoogleItem[],
  signal: AbortSignal,
): Promise<Translations | null> {
  try {
    const base = `https://${info.domain}`;
    const locales = await fetchShopLocales(admin);
    const primary = locales.find((l) => l.primary)?.locale ?? settings.language;
    const published = new Map(locales.map((l) => [l.locale.toLowerCase(), l]));
    const wanted = Object.entries(languagesWanted(settings, primary)).filter(([, l]) => published.has(l.toLowerCase()));
    const langs = [...new Set(wanted.map(([, l]) => l))].slice(0, MAX_LANGUAGES);
    if (!langs.length) return null;
    const texts = await fetchProductTranslations(admin, langs, signal);
    const byId = new Map(products.map((p) => [lastId(p.id), p]));
    const out: Translations = { base, countries: {}, products: {} };
    for (const lang of langs) {
      const tr = texts.get(lang);
      const map: Record<string, ProductText> = {};
      const seen = new Set<string>();
      feedItems.forEach((final, k) => {
        if (seen.has(final.item_group_id)) return;
        seen.add(final.item_group_id);
        const p = byId.get(items[keptAt[k]].item_group_id);
        const t = p && tr?.get(p.id);
        const text = p && t ? productText(p, t, settings) : null;
        if (text) map[final.item_group_id] = text;
      });
      out.products[lang] = map;
    }
    for (const [country, lang] of wanted) {
      if (langs.includes(lang)) out.countries[country] = { lang, root: languageRoot(published.get(lang.toLowerCase()), base) };
    }
    return out;
  } catch (err) {
    if (signal.aborted) throw err;
    console.warn(`[feed] translations: ${errorSummary(err)}`);
    return null;
  }
}

/**
 * Local price and market URL per target country (Shopify Markets). Only variants still at their
 * Shopify price get a local price: a price set by a rule, an edit or an import stays as it is.
 * A failure here leaves every country on the store price; it never fails the sync.
 */
async function buildLocalPrices(
  admin: Admin,
  settings: FeedSettings,
  info: { domain: string; currency: string },
  products: ShopifyProduct[],
  items: GoogleItem[],
  keptAt: number[],
  feedItems: GoogleItem[],
  signal: AbortSignal,
): Promise<LocalPrices | null> {
  try {
    const base = `https://${info.domain}`;
    const markets = await fetchCountryMarkets(admin, localCountriesWanted(settings));
    const priced = markets
      .filter((m) => m.currency && m.currency !== info.currency)
      .map((m) => m.country)
      .slice(0, LOCAL_PRICE_MAX_COUNTRIES);
    const prices = await fetchLocalVariantPrices(admin, priced, signal);
    const variants = new Map(products.flatMap((p) => p.variants.map((v) => [lastId(v.id), v] as const)));
    const countries: LocalPrices["countries"] = {};
    for (const m of markets) {
      const root = marketRoot(m.url, base);
      const isPriced = priced.includes(m.country);
      if (!isPriced && !root) continue;
      const out: LocalCountry = { currency: isPriced ? m.currency : info.currency, root, items: {} };
      if (isPriced) {
        feedItems.forEach((final, k) => {
          const v = variants.get(items[keptAt[k]].id);
          if (!v) return;
          const [p, sale] = priceText(v.price, v.compareAtPrice, info.currency);
          if (final.price !== p || final.sale_price !== sale) return;
          const local = prices.get(v.id)?.[m.country];
          if (!local?.price || local.price.currencyCode !== m.currency) return;
          out.items[final.id] = priceText(local.price.amount, local.compareAtPrice?.amount, local.price.currencyCode);
        });
      }
      countries[m.country] = out;
    }
    return { base, countries };
  } catch (err) {
    if (signal.aborted) throw err;
    console.warn(`[feed] local prices: ${errorSummary(err)}`);
    return null;
  }
}

/**
 * "New products start excluded": products created after the merchant chose it go on the
 * blocklist once. They are remembered, so including one by hand sticks.
 */
async function excludeNewProducts(feed: FeedMeta, settings: FeedSettings, products: { id: string; createdAt?: string }[]) {
  const filter = parseFilter(feed);
  if (settings.newProducts !== "out" || !settings.optOutSince) return filter;

  const since = Date.parse(settings.optOutSince);
  const seen = new Set(filter.newProductsSeen ?? []);
  const fresh = products
    .filter((p) => p.createdAt && Date.parse(p.createdAt) > since)
    .map((p) => lastId(p.id))
    .filter((id) => !seen.has(id));
  if (fresh.length === 0) return filter;

  // Re-read so a blocklist change made during this sync isn't overwritten.
  const latest = parseFilter(await getOrCreateFeed(feed.shop));
  latest.excludeProductIds = [...new Set([...(latest.excludeProductIds ?? []), ...fresh])];
  latest.newProductsSeen = [...new Set([...(latest.newProductsSeen ?? []), ...fresh])];
  await db.feed.update({ where: { id: feed.id }, data: { filterJson: JSON.stringify(latest) }, select: { id: true } });
  return latest;
}

/** A sync older than this is treated as dead (server restarted mid-sync). */
const SYNC_TIMEOUT_MS = 15 * 60 * 1000;

export interface SyncProgress {
  /** 0–99 while running; the sync ending is the 100%. */
  percent: number;
  step: string;
  /** Stop was pressed; the run is winding down. */
  stopping?: boolean;
}

/**
 * Running syncs, their progress and stop handles, per shop. Kept on globalThis so a dev reload
 * of this module still sees a sync that was already running.
 */
type SyncState = {
  inFlight: Map<string, Promise<void>>;
  progress: Map<string, SyncProgress>;
  stops: Map<string, AbortController>;
  /** Last product webhook per shop (ms). */
  lastChange: Map<string, number>;
  changeTimers: Map<string, ReturnType<typeof setTimeout>>;
};
const syncState = ((globalThis as { __feedSync?: SyncState }).__feedSync ??= {
  inFlight: new Map(),
  progress: new Map(),
  stops: new Map(),
  lastChange: new Map(),
  changeTimers: new Map(),
});
syncState.lastChange ??= new Map(); // state created by an older version of this module
syncState.changeTimers ??= new Map();
const { inFlight, progress, stops, lastChange, changeTimers } = syncState;

function setProgress(shop: string, percent: number, step: string) {
  const prev = progress.get(shop);
  if (prev?.stopping) return; // late updates from the stopped run don't undo "Stopping"
  progress.set(shop, { percent: Math.max(prev?.percent ?? 0, Math.min(99, Math.round(percent))), step });
}

/** Progress of the shop's running sync, or null (not syncing, or started by another process). */
export function getSyncProgress(shop: string): SyncProgress | null {
  return progress.get(shop) ?? null;
}

/**
 * Start a background sync for the shop unless one is already running, and return its promise.
 * Status is stored on the Feed row so screens can show progress and errors.
 */
export function startSync(shop: string): Promise<void> {
  const running = inFlight.get(shop);
  if (running) return running;

  const stop = new AbortController();
  stops.set(shop, stop);
  const runStartedAt = Date.now();
  const run = (async () => {
    await db.feed.update({
      where: { shop },
      data: { syncStatus: "syncing", syncError: null, syncStartedAt: new Date() },
      select: { id: true },
    });
    setProgress(shop, 1, "Connecting to Shopify");
    try {
      const { admin } = await unauthenticated.admin(shop);
      await generateFeed(admin, shop, stop.signal);
      await db.feed.update({ where: { shop }, data: { syncStatus: "idle" }, select: { id: true } });
    } catch (err) {
      if (stop.signal.aborted) {
        // Stopped by the merchant: the previous feed stays as it was.
        await db.feed
          .update({ where: { shop }, data: { syncStatus: "stopped", syncError: null }, select: { id: true } })
          .catch(() => undefined);
        return;
      }
      const message = errorSummary(err);
      console.error(`[feed] sync failed for ${shop}: ${message}`);
      await db.feed
        .update({ where: { shop }, data: { syncStatus: "failed", syncError: message }, select: { id: true } })
        .catch(() => undefined);
      throw err;
    }
  })().finally(() => {
    inFlight.delete(shop);
    progress.delete(shop);
    stops.delete(shop);
    // Products changed during this run: schedule the next one so they reach Google.
    if (!stop.signal.aborted && (lastChange.get(shop) ?? 0) > runStartedAt) {
      void scheduleChangeSync(shop).catch(() => undefined);
    }
  });

  inFlight.set(shop, run);
  run.catch(() => undefined); // errors are recorded on the Feed row
  return run;
}

/**
 * Stop the shop's running sync. The feed Google reads is left as it was. A "syncing" row with no
 * running sync here (server restarted) is simply marked stopped.
 */
export async function stopSync(shop: string) {
  const stop = stops.get(shop);
  if (stop) {
    progress.set(shop, { percent: progress.get(shop)?.percent ?? 0, step: "Stopping…", stopping: true });
    stop.abort();
    return;
  }
  await db.feed.updateMany({ where: { shop, syncStatus: "syncing" }, data: { syncStatus: "stopped" } });
}

/** App uninstalled: stop the running sync and any scheduled one (no session to use anyway). */
export function stopShopWork(shop: string) {
  stops.get(shop)?.abort();
  clearTimeout(changeTimers.get(shop));
  changeTimers.delete(shop);
  lastChange.delete(shop);
}

/** GDPR shop/redact: delete everything stored for the shop, in every table. */
export async function deleteShopData(shop: string) {
  stopShopWork(shop);
  await db.$transaction([
    db.googleConnection.deleteMany({ where: { shop } }),
    db.googleOAuthState.deleteMany({ where: { shop } }),
    db.feedActivity.deleteMany({ where: { shop } }),
    db.savedView.deleteMany({ where: { shop } }),
    db.feedback.deleteMany({ where: { shop } }),
    db.salesSnapshot.deleteMany({ where: { shop } }),
    db.feed.deleteMany({ where: { shop } }),
    db.session.deleteMany({ where: { shop } }),
  ]);
}

function isSyncing(feed: FeedMeta): boolean {
  if (inFlight.has(feed.shop)) return true;
  return (
    feed.syncStatus === "syncing" &&
    !!feed.syncStartedAt &&
    Date.now() - feed.syncStartedAt.getTime() < SYNC_TIMEOUT_MS
  );
}

// ---------------------------------------------------------------------------
// Public feed URL
// ---------------------------------------------------------------------------

/**
 * How fresh the public feed is kept, per Settings > Sync settings.
 * maxAgeMs: rebuild after this long anyway. followChanges: product webhooks trigger a rebuild.
 */
const REFRESH_RULES = {
  on_change: { maxAgeMs: 6 * 60 * 60 * 1000, followChanges: true },
  hourly: { maxAgeMs: 60 * 60 * 1000, followChanges: false },
  daily: { maxAgeMs: 24 * 60 * 60 * 1000, followChanges: false },
} as const;
/** Product webhooks mark the feed stale; still regenerate at most this often. */
const MIN_REGEN_INTERVAL_MS = 15 * 60 * 1000;
/** Wait this long after a product change before rebuilding, so bulk edits cause one sync. */
const CHANGE_DEBOUNCE_MS = 2 * 60 * 1000;

async function readXmlGz(feedId: string) {
  const row = await db.feed.findUnique({ where: { id: feedId }, select: { xmlGz: true } });
  return row?.xmlGz ?? null;
}

async function hasStoredXml(feedId: string) {
  return (await db.feed.count({ where: { id: feedId, xmlGz: { not: null } } })) > 0;
}

/**
 * Gzip XML for the public feed URL. Serves the stored copy while fresh; when old or stale it
 * serves the stored copy and refreshes in the background. Only waits when there is no copy yet.
 * While paused, the stored copy is served as is.
 */
export async function getFeedXmlGz(feed: FeedMeta): Promise<Uint8Array | null> {
  const settings = parseFeedSettings(feed.settingsJson);
  const rule = REFRESH_RULES[effectiveRefresh(settings.refresh, planOf(feed.shop, settings.billing).limits)];
  const age = feed.lastGeneratedAt ? Date.now() - feed.lastGeneratedAt.getTime() : Infinity;
  const staleFromChange = rule.followChanges && feed.isStale && age >= MIN_REGEN_INTERVAL_MS;
  const fresh = age < rule.maxAgeMs && !staleFromChange;
  const stored = await readXmlGz(feed.id);

  if (stored && (fresh || settings.paused)) return stored;
  if (stored) {
    startSync(feed.shop);
    return stored;
  }
  try {
    await startSync(feed.shop);
  } catch {
    return null;
  }
  return readXmlGz(feed.id);
}

/**
 * Called by product webhooks. Marks the feed stale and, when the merchant chose "when products
 * change", rebuilds it a couple of minutes later so Google's next fetch gets fresh data.
 */
export async function onProductsChanged(shop: string) {
  lastChange.set(shop, Date.now());
  const feed = await db.feed.findUnique({ where: { shop }, select: { id: true } });
  if (!feed) return;
  await db.feed.update({ where: { id: feed.id }, data: { isStale: true }, select: { id: true } });
  await scheduleChangeSync(shop);
}

/**
 * One rebuild per burst of changes. The timer is not pushed back by later changes (a store that
 * edits all day still syncs), waits CHANGE_DEBOUNCE_MS so a bulk edit is one sync, and keeps
 * MIN_REGEN_INTERVAL_MS between rebuilds (a large catalog takes minutes to read).
 */
async function scheduleChangeSync(shop: string) {
  if (changeTimers.has(shop)) return;
  const feed = await db.feed.findUnique({ where: { shop }, select: { settingsJson: true, lastGeneratedAt: true } });
  if (!feed) return;
  const settings = parseFeedSettings(feed.settingsJson);
  const refresh = effectiveRefresh(settings.refresh, planOf(shop, settings.billing).limits);
  if (settings.paused || !REFRESH_RULES[refresh].followChanges) return;
  const nextAllowed = (feed.lastGeneratedAt?.getTime() ?? 0) + MIN_REGEN_INTERVAL_MS;
  const delay = Math.max(CHANGE_DEBOUNCE_MS, nextAllowed - Date.now());
  changeTimers.set(
    shop,
    setTimeout(() => {
      changeTimers.delete(shop);
      startSync(shop);
    }, delay),
  );
}

// ---------------------------------------------------------------------------
// Admin screens
// ---------------------------------------------------------------------------

/**
 * Snapshot + stats for admin screens. Never waits for Shopify: when there is no snapshot,
 * or it predates the current format, it starts a background sync and reports `syncing`.
 */
export async function getFeedSummary(shop: string) {
  const feed = await getOrCreateFeed(shop);
  const needsSync = !feed.lastGeneratedAt || feed.lastProductCount === null;
  if (needsSync && !isSyncing(feed) && feed.syncStatus !== "failed") startSync(shop);

  const compactItems = needsSync ? [] : await loadItems(feed);
  const issues = JSON.parse(feed.lastIssuesJson || "[]") as CachedIssueSummary[];
  let errorCount = 0;
  let warningCount = 0;
  for (const issue of issues) {
    if (issue.severity === "error") errorCount += issue.count;
    else warningCount += issue.count;
  }

  return {
    feed,
    hasSnapshot: !needsSync,
    syncing: isSyncing(feed) || (needsSync && feed.syncStatus !== "failed"),
    syncProgress: getSyncProgress(shop),
    syncStopped: feed.syncStatus === "stopped",
    syncError: feed.syncStatus === "failed" ? feed.syncError : null,
    productCount: feed.lastProductCount ?? 0,
    truncated: feed.lastTruncated,
    compactItems,
    itemCount: needsSync ? 0 : (feed.lastItemCount ?? compactItems.length),
    feedScore: feed.lastScore ?? 0,
    readyPercent: feed.lastReadyPercent ?? 0,
    errorCount,
    warningCount,
    issues: needsSync ? [] : issues,
  };
}

/**
 * Put products on, or take them off, the blocklist. Updates the snapshot and stats right away
 * and drops the stored XML so the public feed is rebuilt with the change.
 */
export async function setProductsExcluded(shop: string, productIds: string[], excluded: boolean) {
  const feed = await getOrCreateFeed(shop);
  const filter = parseFilter(feed);
  const blocklist = new Set(filter.excludeProductIds ?? []);
  for (const id of productIds) {
    if (excluded) blocklist.add(id);
    else blocklist.delete(id);
  }
  filter.excludeProductIds = [...blocklist];

  const items = (await loadItems(feed)).map((item) => ({
    ...item,
    excluded: blocklist.has(item.productId) || undefined,
  }));
  const stats = summarize(items);
  const paused = parseFeedSettings(feed.settingsJson).paused;

  await db.feed.update({
    where: { id: feed.id },
    data: {
      filterJson: JSON.stringify(filter),
      itemsGz: gzipJson(items),
      lastItemCount: stats.itemCount,
      lastScore: stats.feedScore,
      lastReadyPercent: stats.readyPercent,
      lastIssuesJson: JSON.stringify(stats.issues),
      ...(paused ? {} : { xmlGz: null }),
    },
    select: { id: true },
  });
  rememberItems(shop, feed.lastGeneratedAt?.getTime() ?? 0, items);
  startSync(shop); // rebuild the XML without the excluded products
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

export async function getFeedSettings(shop: string) {
  return parseFeedSettings((await getOrCreateFeed(shop)).settingsJson);
}

/** Save feed settings and rebuild the feed with them in the background. */
export async function saveFeedSettings(shop: string, input: unknown): Promise<{ settings: FeedSettings; notes: string[] }> {
  const feed = await getOrCreateFeed(shop);
  const previous = parseFeedSettings(feed.settingsJson);
  const next = parseFeedSettings(input);
  const limits = planOf(shop, previous.billing).limits;
  const notes: string[] = [];
  if (limits.countries !== null && next.targetCountries.length > limits.countries) {
    next.targetCountries = next.targetCountries.slice(0, limits.countries);
    notes.push(upgradeMessage(`More than ${limits.countries} target ${limits.countries === 1 ? "country" : "countries"}`, cheapestPlanWith((l) => l.countries === null)));
  }
  if (effectiveRefresh(next.refresh, limits) !== next.refresh) {
    next.refresh = effectiveRefresh(next.refresh, limits);
    notes.push(upgradeMessage("Faster feed updates", cheapestPlanWith((l) => l.refresh !== "daily")));
  }
  if (!limits.integrations && JSON.stringify(next.integrations) !== JSON.stringify(previous.integrations)) {
    next.integrations = previous.integrations;
    notes.push(upgradeMessage("Headless links, ID formats, reviews and Flow", cheapestPlanWith((l) => l.integrations)));
  }
  // Changed only by their own actions (setFeedPaused, rules and mapping actions).
  next.paused = previous.paused;
  next.rulesEnabled = previous.rulesEnabled;
  next.mappings = previous.mappings;
  next.blocklist = previous.blocklist;
  next.channels = previous.channels;
  next.customFeeds = previous.customFeeds;
  next.onboarding = previous.onboarding;
  next.billing = previous.billing;
  // The opt-out clock starts when the merchant switches to it, not on every save.
  next.optOutSince =
    next.newProducts === "out" ? (previous.newProducts === "out" ? previous.optOutSince : undefined) ?? new Date().toISOString() : undefined;

  // AI settings do not change the XML by themselves, so they need no rebuild.
  const feedChanged = JSON.stringify({ ...previous, ai: null }) !== JSON.stringify({ ...next, ai: null });
  await db.feed.update({
    where: { id: feed.id },
    data: { settingsJson: JSON.stringify(next), ...(feedChanged && !next.paused ? { xmlGz: null } : {}) },
    select: { id: true },
  });
  if (feedChanged) startSync(shop);
  return { settings: next, notes };
}

/** Pause freezes what Google gets; resume rebuilds the feed right away. */
export async function setFeedPaused(shop: string, paused: boolean) {
  const feed = await getOrCreateFeed(shop);
  const settings = parseFeedSettings(feed.settingsJson);
  settings.paused = paused;
  await db.feed.update({
    where: { id: feed.id },
    data: { settingsJson: JSON.stringify(settings) },
    select: { id: true },
  });
  if (!paused) startSync(shop);
}

/** Remove the merchant's product changes: excluded products and feed rules. Settings stay. */
export async function resetProductChanges(shop: string) {
  const feed = await getOrCreateFeed(shop);
  const filter = parseFilter(feed);
  const excludedCount = filter.excludeProductIds?.length ?? 0;
  filter.excludeProductIds = [];
  const paused = parseFeedSettings(feed.settingsJson).paused;
  await db.feed.update({
    where: { id: feed.id },
    data: { filterJson: JSON.stringify(filter), rulesJson: "[]", ...(paused ? {} : { xmlGz: null }) },
    select: { id: true },
  });
  startSync(shop);
  return { excludedCount };
}

/** Light status for Settings (no item snapshot). */
export async function getFeedStatus(shop: string) {
  const feed = await getOrCreateFeed(shop);
  const settings = parseFeedSettings(feed.settingsJson);
  const filter = parseFilter(feed);
  return {
    feed,
    settings,
    syncing: isSyncing(feed),
    syncProgress: getSyncProgress(shop),
    syncStopped: feed.syncStatus === "stopped",
    syncError: feed.syncStatus === "failed" ? feed.syncError : null,
    lastGeneratedAt: feed.lastGeneratedAt,
    excludedCount: filter.excludeProductIds?.length ?? 0,
    rulesCount: (JSON.parse(feed.rulesJson || "[]") as unknown[]).length,
    rules: parseRules(feed.rulesJson),
  };
}

// ---------------------------------------------------------------------------
// Product customization: feed rules and metafield mappings (saved right away, then rebuilt)
// ---------------------------------------------------------------------------

type Result = { ok: true } | { ok: false; message: string };

async function updateFeed(shop: string, data: { rulesJson?: string; settingsJson?: string }) {
  const feed = await getOrCreateFeed(shop);
  const paused = parseFeedSettings(data.settingsJson ?? feed.settingsJson).paused;
  await db.feed.update({ where: { id: feed.id }, data: { ...data, ...(paused ? {} : { xmlGz: null }) }, select: { id: true } });
  startSync(shop);
}

/** Adds a rule, or replaces the one with the same id. */
export async function saveRule(shop: string, input: unknown): Promise<Result> {
  const rule = parseRule(input);
  if (!rule) return { ok: false, message: "Add an action with a value" };
  const feed = await getOrCreateFeed(shop);
  const rules = parseRules(feed.rulesJson);
  const at = rules.findIndex((r) => r.id === rule.id);
  if (at === -1 && rules.length >= MAX_RULES) return { ok: false, message: `You can have up to ${MAX_RULES} rules` };
  const ruleLimit = planOf(shop, parseFeedSettings(feed.settingsJson).billing).limits.rules;
  if (at === -1 && ruleLimit !== null && rules.length >= ruleLimit) {
    return { ok: false, message: upgradeMessage(`More than ${ruleLimit} feed rules`, cheapestPlanWith((l) => l.rules === null)) };
  }
  if (at === -1) rules.push(rule);
  else rules[at] = rule;
  await updateFeed(shop, { rulesJson: JSON.stringify(rules) });
  return { ok: true };
}

export async function deleteRule(shop: string, id: string) {
  const feed = await getOrCreateFeed(shop);
  await updateFeed(shop, { rulesJson: JSON.stringify(parseRules(feed.rulesJson).filter((r) => r.id !== id)) });
}

export async function setRuleEnabled(shop: string, id: string, enabled: boolean) {
  const feed = await getOrCreateFeed(shop);
  const rules = parseRules(feed.rulesJson).map((r) => (r.id === id ? { ...r, enabled } : r));
  await updateFeed(shop, { rulesJson: JSON.stringify(rules) });
}

async function updateSettings(shop: string, change: (s: FeedSettings) => void) {
  const feed = await getOrCreateFeed(shop);
  const settings = parseFeedSettings(feed.settingsJson);
  change(settings);
  await updateFeed(shop, { settingsJson: JSON.stringify(settings) });
}

export const setRulesEnabled = (shop: string, enabled: boolean) =>
  updateSettings(shop, (s) => {
    s.rulesEnabled = enabled;
  });

/** Adds a metafield mapping, or replaces the one with the same id. One mapping per attribute and owner. */
export async function saveMapping(shop: string, input: unknown): Promise<Result> {
  const mapping = parseMapping(input);
  if (!mapping) return { ok: false, message: "Choose a metafield and an attribute" };
  const feed = await getOrCreateFeed(shop);
  if (!planOf(shop, parseFeedSettings(feed.settingsJson).billing).limits.metafields) {
    return { ok: false, message: upgradeMessage("Metafields", cheapestPlanWith((l) => l.metafields)) };
  }
  const { mappings } = parseFeedSettings(feed.settingsJson);
  const others = mappings.filter((m) => m.id !== mapping.id);
  if (others.some((m) => m.attribute === mapping.attribute && m.owner === mapping.owner)) {
    return { ok: false, message: "That attribute already has a metafield. Edit that one instead." };
  }
  if (others.length >= MAX_MAPPINGS) return { ok: false, message: `You can map up to ${MAX_MAPPINGS} metafields` };
  const at = mappings.findIndex((m) => m.id === mapping.id);
  await updateSettings(shop, (s) => {
    s.mappings = at === -1 ? [...mappings, mapping] : mappings.map((m) => (m.id === mapping.id ? mapping : m));
  });
  return { ok: true };
}

export const deleteMapping = (shop: string, id: string) =>
  updateSettings(shop, (s) => {
    s.mappings = s.mappings.filter((m) => m.id !== id);
  });

// ---------------------------------------------------------------------------
// Power tools: blocklist, import / export
// ---------------------------------------------------------------------------

export async function saveBlocklistRule(shop: string, input: unknown): Promise<Result> {
  const feed = await getOrCreateFeed(shop);
  if (!planOf(shop, parseFeedSettings(feed.settingsJson).billing).limits.blocklist) {
    return { ok: false, message: upgradeMessage("The blocklist", cheapestPlanWith((l) => l.blocklist)) };
  }
  const { blocklist, targetCountries } = parseFeedSettings(feed.settingsJson);
  const rule = parseBlocklistRule(input, targetCountries);
  if (!rule) return { ok: false, message: "Choose at least one country" };
  const at = blocklist.findIndex((r) => r.id === rule.id);
  if (at === -1 && blocklist.length >= MAX_BLOCKLIST_RULES) {
    return { ok: false, message: `You can have up to ${MAX_BLOCKLIST_RULES} blocklist rules` };
  }
  await updateSettings(shop, (s) => {
    s.blocklist = at === -1 ? [...blocklist, rule] : blocklist.map((r) => (r.id === rule.id ? rule : r));
  });
  return { ok: true };
}

export const deleteBlocklistRule = (shop: string, id: string) =>
  updateSettings(shop, (s) => {
    s.blocklist = s.blocklist.filter((r) => r.id !== id);
  });

async function readOverrides(feedId: string): Promise<Overrides> {
  const row = await db.feed.findUnique({ where: { id: feedId }, select: { overridesGz: true } });
  return gunzipJson<Overrides>(row?.overridesGz, {});
}

async function logActivity(shop: string, data: { type: "import" | "export"; name: string; status: string; rows?: number; message?: string }) {
  await db.feedActivity.create({ data: { shop, ...data, name: data.name.slice(0, 120), message: data.message?.slice(0, 300) } });
}

/** Imported values per item, merged into earlier imports (a later file wins). */
export async function importFile(shop: string, name: string, text: string) {
  const plan = planOf(shop, parseFeedSettings((await getOrCreateFeed(shop)).settingsJson).billing);
  if (!plan.limits.importExport) return { ok: false as const, message: upgradeMessage("CSV import", cheapestPlanWith((l) => l.importExport)) };
  const result = readImport(text);
  if (result.error || result.rows === 0) {
    const message = result.error ?? "No rows with an id and a value to change.";
    await logActivity(shop, { type: "import", name, status: "failed", message });
    return { ok: false as const, message };
  }
  const feed = await getOrCreateFeed(shop);
  // Keep only real changes: re-importing an untouched export must not freeze every value.
  const currentXml = await readXmlGz(feed.id);
  // Stream the feed and keep only the imported items (the whole feed can be hundreds of MB).
  const current = new Map<string, GoogleItem>();
  if (currentXml) {
    for await (const item of itemsFromXmlChunks(gunzipChunks(currentXml))) {
      if (result.overrides[item.id]) current.set(item.id, item);
    }
  }
  const merged = await readOverrides(feed.id);
  let changed = 0;
  for (const [id, values] of Object.entries(result.overrides)) {
    const now = current.get(id);
    const diff = Object.fromEntries(
      Object.entries(values).filter(([k, v]) => (merged[id]?.[k] ?? (now ? String(now[k] ?? "") : undefined)) !== v),
    );
    if (Object.keys(diff).length === 0) continue;
    merged[id] = { ...merged[id], ...diff };
    changed++;
  }
  if (changed === 0) {
    await logActivity(shop, { type: "import", name, status: "completed", rows: 0, message: "No changes" });
    return { ok: true as const, rows: 0, columns: [], ignored: result.ignored };
  }
  const paused = parseFeedSettings(feed.settingsJson).paused;
  await db.feed.update({
    where: { id: feed.id },
    data: { overridesGz: gzipJson(merged), ...(paused ? {} : { xmlGz: null }) },
    select: { id: true },
  });
  startSync(shop);
  await logActivity(shop, { type: "import", name, status: "completed", rows: changed, message: result.columns.join(", ") });
  return { ok: true as const, rows: changed, columns: result.columns, ignored: result.ignored };
}

/** Removes every imported value. */
export async function clearImports(shop: string) {
  const feed = await getOrCreateFeed(shop);
  await db.feed.update({ where: { id: feed.id }, data: { overridesGz: null }, select: { id: true } });
  startSync(shop);
}

export async function getImportStats(shop: string) {
  const feed = await getOrCreateFeed(shop);
  const overrides = await readOverrides(feed.id);
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const activity = await db.feedActivity.findMany({
    where: { shop, createdAt: { gte: since }, type: { in: ["import", "export"] } },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: { id: true, type: true, name: true, status: true, rows: true, message: true, createdAt: true },
  });
  return { importedItems: Object.keys(overrides).length, activity };
}

/**
 * The feed as CSV: exactly what Google gets (from the stored XML). Returned as a gzip stream,
 * item by item, so a large feed never sits in memory whole (and transfers ~40x smaller).
 */
export async function exportFeedCsv(shop: string) {
  const feed = await getOrCreateFeed(shop);
  const gz = await getFeedXmlGz(feed);
  const name = `feedsync-products-${new Date().toISOString().slice(0, 10)}.csv`;
  async function* lines() {
    yield CSV_HEADER;
    let rows = 0;
    if (gz) {
      for await (const item of itemsFromXmlChunks(gunzipChunks(gz))) {
        rows++;
        yield itemCsvLine(item);
      }
    }
    await logActivity(shop, { type: "export", name, status: rows ? "completed" : "failed", rows }).catch(() => undefined);
  }
  return { name, gzipBody: gzipStream(lines()) };
}

// ---------------------------------------------------------------------------
// Product detail page
// ---------------------------------------------------------------------------

/**
 * One product run through the same pipeline as a sync (filters, rules, ID format, imported values),
 * read fresh from Shopify: what the next sync sends Google for each variant, with its checks.
 */
export async function getProductDetail(admin: Admin, shop: string, productId: string) {
  const feed = await getOrCreateFeed(shop);
  const settings = parseFeedSettings(feed.settingsJson);
  // Optional scopes the store has granted (metaobjects, Shopify Markets).
  const granted = await fetchGrantedScopes(admin).catch(() => [] as string[]);
  let mappings = settings.mappings;
  if (mappings.some((m) => m.metaobjectField) && !granted.includes("read_metaobjects")) {
    mappings = mappings.map((m) => ({ ...m, metaobjectField: undefined }));
  }
  const [info, product] = await Promise.all([fetchShopInfo(admin), fetchProductById(admin, productId, mappings)]);
  if (!product) return null;

  const filter = parseFilter(feed);
  const result = buildFeed(
    [product],
    { shopDomain: info.domain, currency: info.currency, settings },
    { filter, rules: settings.rulesEnabled ? parseRules(feed.rulesJson) : [] },
  );
  const overrides = await readOverrides(feed.id);
  const formatted = formatFeedIds(result.items, settings.integrations, settings.targetCountries[0] ?? "US");
  const final = applyOverrides(formatted, overrides);

  return {
    product: {
      id: productId,
      title: product.title,
      handle: product.handle,
      vendor: product.vendor,
      productType: product.productType,
      status: product.status ?? "ACTIVE",
      image: product.images?.[0],
      images: (product.images ?? []).slice(0, 8),
      collections: product.collections ?? [],
      variantCount: product.variants.length,
    },
    excluded: (filter.excludeProductIds ?? []).includes(productId),
    variants: result.checked.map((c, i) => {
      const edited = overrides[final[i].id] ?? {};
      // Edited values change what Google gets, so check the final values (same as a sync does).
      const check = Object.keys(edited).length ? checkItem(final[i], { apparelRequired: requiresApparel(settings.targetCountries) }) : c;
      return {
        variantId: c.item.id,
        item: final[i],
        /** Values before edits and imports: what "Reset" goes back to. */
        base: Object.fromEntries(EDITABLE_FIELDS.map((f) => [f, String(formatted[i][f] ?? "")])) as Record<EditableField, string>,
        edited: Object.keys(edited).filter((f) => (EDITABLE_FIELDS as readonly string[]).includes(f)) as EditableField[],
        score: check.score,
        issues: check.issues,
      };
    }),
    imported: final.some((item) => !!overrides[item.id]),
    rulesOn: settings.rulesEnabled,
    lastSynced: feed.lastGeneratedAt,
  };
}

/**
 * New secret for every public feed URL (Google, channels, custom feeds). The old URLs stop working
 * at once (404). "Last read" is cleared so the merchant sees which platforms still need the new URL.
 */
export async function regenerateFeedToken(shop: string) {
  const feed = await getOrCreateFeed(shop);
  const token = randomBytes(18).toString("base64url");
  await db.$transaction([
    db.feed.update({ where: { id: feed.id }, data: { token }, select: { id: true } }),
    db.feedActivity.deleteMany({ where: { shop, type: "fetch" } }),
  ]);
  return token;
}

// ---------------------------------------------------------------------------
// Rule preview (Settings > Feed rules)
// ---------------------------------------------------------------------------

const SAMPLE_TTL_MS = 5 * 60 * 1000;
const sampleCache = new Map<string, { at: number; info: { domain: string; currency: string }; products: Awaited<ReturnType<typeof fetchProductSample>> }>();

export interface RulePreview {
  sampleProducts: number;
  sampleVariants: number;
  matchedProducts: number;
  matchedVariants: number;
  changedVariants: number;
  examples: { title: string; image?: string; field: string; before: string; after: string }[];
  warnings: string[];
}

const show = (v: GoogleItem[string]) => (Array.isArray(v) ? v.join(", ") : (v ?? ""));

/**
 * Runs a draft rule on a sample of live products (cached 5 min per shop), after the other active
 * rules, and reports what it matches and changes. The draft replaces its saved version when editing.
 */
export async function previewRule(admin: Admin, shop: string, input: unknown): Promise<{ ok: true; preview: RulePreview } | { ok: false; message: string }> {
  const draft = parseRule({ ...(input as object), id: (input as { id?: string })?.id || "preview" });
  if (!draft) return { ok: false, message: "Add an action with a value to see a preview" };
  draft.enabled = true;

  const feed = await getOrCreateFeed(shop);
  const settings = parseFeedSettings(feed.settingsJson);
  let cached = sampleCache.get(shop);
  if (!cached || Date.now() - cached.at > SAMPLE_TTL_MS) {
    const [info, products] = await Promise.all([
      fetchShopInfo(admin),
      fetchProductSample(admin, settings.mappings.map((m) => ({ ...m, metaobjectField: undefined }))),
    ]);
    cached = { at: Date.now(), info, products };
    sampleCache.set(shop, cached);
  }

  const saved = settings.rulesEnabled ? parseRules(feed.rulesJson) : [];
  const at = saved.findIndex((r) => r.id === draft.id);
  const before = at === -1 ? saved : saved.filter((_, i) => i !== at);
  const after = at === -1 ? [...saved, draft] : saved.map((r, i) => (i === at ? draft : r));
  // Rules before the draft, to test its conditions on the values it really sees.
  const upTo = at === -1 ? saved : saved.slice(0, at);
  const ctx = { shopDomain: cached.info.domain, currency: cached.info.currency, settings };
  const filter = parseFilter(feed);
  const fields = [...new Set(draft.actions.map((a) => a.field))];

  const preview: RulePreview = { sampleProducts: 0, sampleVariants: 0, matchedProducts: 0, matchedVariants: 0, changedVariants: 0, examples: [], warnings: [] };
  let longTitles = 0;
  let emptied = 0;
  for (const p of cached.products) {
    const base = buildFeed([p], ctx, { filter, rules: [] }).items;
    if (!base.length) continue;
    preview.sampleProducts++;
    preview.sampleVariants += base.length;
    const seen = applyRules(base, p, upTo);
    const was = applyRules(base, p, before);
    const now = applyRules(base, p, after);
    let productMatched = false;
    seen.forEach((item, i) => {
      if (!ruleMatches(draft, item, p)) return;
      productMatched = true;
      preview.matchedVariants++;
      const changed = fields.filter((f) => show(was[i][f]) !== show(now[i][f]));
      if (changed.length) preview.changedVariants++;
      for (const f of changed) {
        const value = show(now[i][f]);
        if (f === "title" && value.length > 150) longTitles++;
        if (!value.trim()) emptied++;
        // One example per product keeps the list varied.
        if (preview.examples.length < 8 && !preview.examples.some((e) => e.title === p.title && e.field === f)) {
          preview.examples.push({ title: p.title, image: p.images?.[0], field: f, before: show(was[i][f]), after: value });
        }
      }
    });
    if (productMatched) preview.matchedProducts++;
  }
  if (longTitles) preview.warnings.push(`${longTitles} titles go over 150 characters; Google cuts them off.`);
  if (emptied) preview.warnings.push(`${emptied} values become empty. Check {tokens} the products may not have.`);
  return { ok: true, preview };
}

// ---------------------------------------------------------------------------
// Home setup guide
// ---------------------------------------------------------------------------

/** Marks a guide step done by hand (or not), or hides / shows the guide. No feed rebuild. */
export async function updateOnboarding(shop: string, change: { step?: string; done?: boolean; hidden?: boolean; dismissAlert?: string }) {
  const feed = await getOrCreateFeed(shop);
  const settings = parseFeedSettings(feed.settingsJson);
  const o = settings.onboarding;
  if (change.step && (ONBOARDING_STEPS as readonly string[]).includes(change.step)) {
    const step = change.step as OnboardingStep;
    o.done = change.done === false ? o.done.filter((s) => s !== step) : [...new Set([...o.done, step])];
  }
  if (typeof change.hidden === "boolean") o.hidden = change.hidden;
  if (change.dismissAlert && change.dismissAlert.length <= 120) o.dismissedAlerts = [...new Set([...o.dismissedAlerts, change.dismissAlert])].slice(-30);
  await db.feed.update({ where: { id: feed.id }, data: { settingsJson: JSON.stringify(settings) }, select: { id: true } });
  return o;
}

// ---------------------------------------------------------------------------
// Product edits (product page > Edit for Google)
// ---------------------------------------------------------------------------



const FIELD_MAX: Partial<Record<EditableField, number>> = { title: 150, description: 5000 };
const ALLOWED: Partial<Record<EditableField, readonly string[]>> = {
  gender: GENDERS,
  age_group: AGE_GROUPS,
  size_system: SIZE_SYSTEMS,
  identifier_exists: ["yes", "no"],
  condition: ["new", "refurbished", "used"],
};

/**
 * Saves hand edits for some feed items: `set` values win over Shopify, rules and metafields; `clear`
 * fields go back to them. Items are the feed item IDs shown on the product page. Rebuilds the feed.
 */
type EditSet = Partial<Record<EditableField, string>>;

/** Validates "set" and "clear" from the client. Shared by Edit for Google and bulk edit. */
function parseEdits(raw: { set?: unknown; clear?: unknown }): { ok: true; set: EditSet; clear: EditableField[] } | { ok: false; message: string } {
  const set: EditSet = {};
  for (const [k, v] of Object.entries((raw.set && typeof raw.set === "object" ? raw.set : {}) as Record<string, unknown>)) {
    if (!(EDITABLE_FIELDS as readonly string[]).includes(k) || typeof v !== "string") continue;
    const field = k as EditableField;
    const value = v.trim().replace(/\s+/g, " ").slice(0, FIELD_MAX[field] ?? 500);
    if (!value) continue;
    if (ALLOWED[field] && !ALLOWED[field]!.includes(value)) return { ok: false, message: `Pick a valid ${field.replaceAll("_", " ")}` };
    if (field === "size_type") {
      const types = sizeTypeList(value.toLowerCase());
      if (types.length > MAX_SIZE_TYPES || types.some((t) => !(SIZE_TYPES as readonly string[]).includes(t))) {
        return { ok: false, message: "Size type: up to two of regular, petite, plus, tall, big, maternity" };
      }
      set[field] = types.join(",");
      continue;
    }
    set[field] = value;
  }
  const clear = Array.isArray(raw.clear) ? raw.clear.filter((f): f is EditableField => (EDITABLE_FIELDS as readonly string[]).includes(String(f))) : [];
  if (!Object.keys(set).length && !clear.length) return { ok: false, message: "Nothing changed" };
  return { ok: true, set, clear };
}

/** Writes the edits into the stored overrides of these items, then rebuilds the feed in the background. */
async function writeEdits(shop: string, itemIds: string[], set: EditSet, clear: EditableField[]): Promise<{ paused: boolean }> {
  const feed = await getOrCreateFeed(shop);
  const overrides = await readOverrides(feed.id);
  for (const id of itemIds) {
    const next = { ...overrides[id], ...set };
    for (const f of clear) delete next[f];
    if (Object.keys(next).length) overrides[id] = next;
    else delete overrides[id];
  }
  const paused = parseFeedSettings(feed.settingsJson).paused;
  // The stored feed keeps serving while the new one is built in the background.
  await db.feed.update({ where: { id: feed.id }, data: { overridesGz: gzipJson(overrides) }, select: { id: true } });
  startSync(shop);
  return { paused };
}

const savedMessage = (paused: boolean, lead = "Saved.") =>
  paused ? `${lead} Your feed is paused, so Google gets it after you resume.` : `${lead} Google gets it with the next feed update.`;

export async function saveProductEdits(shop: string, input: unknown): Promise<{ ok: boolean; message: string }> {
  const raw = (input && typeof input === "object" ? input : {}) as { itemIds?: unknown; set?: unknown; clear?: unknown };
  const itemIds = Array.isArray(raw.itemIds) ? raw.itemIds.map(String).filter((id) => id && id.length <= 120).slice(0, 100) : [];
  if (!itemIds.length) return { ok: false, message: "Pick a variant to edit" };
  const edits = parseEdits(raw);
  if (!edits.ok) return edits;
  const { paused } = await writeEdits(shop, itemIds, edits.set, edits.clear);
  return { ok: true, message: savedMessage(paused) };
}

/** Most variants one bulk edit may change. */
export const MAX_BULK_ITEMS = 50_000;

/**
 * Products > select > Edit for Google: the same values on many variants at once. Only variants
 * that are in the stored feed are changed.
 */
export async function saveBulkEdits(
  shop: string,
  ids: string[],
  input: unknown,
): Promise<{ ok: boolean; message: string }> {
  const raw = (input && typeof input === "object" ? input : {}) as { set?: unknown; clear?: unknown };
  const edits = parseEdits(raw);
  if (!edits.ok) return edits;

  const summary = await getFeedSummary(shop);
  const known = new Set(summary.compactItems.map((i) => i.id));
  const itemIds = [...new Set(ids.map(String))].filter((id) => known.has(id));
  if (!itemIds.length) return { ok: false, message: "No products selected" };
  if (itemIds.length > MAX_BULK_ITEMS) return { ok: false, message: `Edit up to ${MAX_BULK_ITEMS.toLocaleString("en-US")} variants at a time` };

  const { paused } = await writeEdits(shop, itemIds, edits.set, edits.clear);
  const n = itemIds.length.toLocaleString("en-US");
  return { ok: true, message: savedMessage(paused, `${n} ${itemIds.length === 1 ? "variant" : "variants"} updated.`) };
}
