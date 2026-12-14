import { randomBytes } from "node:crypto";
import { Readable } from "node:stream";
import db from "../db.server";
import {
  CHANNEL_IDS,
  CSV_HEADER,
  csvCell,
  type CustomColumn,
  MAX_CUSTOM_FEEDS,
  XML_FOOTER,
  channelIds,
  feedCountries,
  formatFeedIds,
  itemCsvLine,
  itemXml,
  itemsFromXml,
  itemsFromXmlChunks,
  parseChannelSettings,
  parseCustomFeed,
  parseFeedSettings,
  withChannelUtm,
  type ChannelId,
  type ChannelSettings,
  type CachedFeedItem,
  type FeedFormat,
  type FeedSettings,
  type GoogleItem,
  type RawIds,
} from "./feed";
import { getFeedXmlGz, getOrCreateFeed, loadItems, startSync, type FeedMeta } from "./feed.server";
import { planOf } from "./billing.server";
import { cheapestPlanWith, upgradeMessage, type PlanLimits } from "./plans";

/** Marketplaces (besides Google) a plan serves: the first N turned on, in the fixed channel order. */
export function allowedChannels(settings: FeedSettings, limits: PlanLimits): ChannelId[] {
  return CHANNEL_IDS.filter((id) => id !== "google" && settings.channels[id].enabled).slice(0, limits.marketplaces);
}
import { gunzipChunks, gunzipStream, gzipStream } from "./gzip.server";
import { loadLocalPrices, localLink, type LocalCountry } from "./markets.server";
import { loadTranslations, translateItem, type ProductText } from "./translations.server";

/**
 * Marketplaces (Channels page): per-channel and custom feeds. Each one is the stored Google feed,
 * rewritten item by item as it is sent (UTM tags, ID format), so no extra copy is stored and a
 * channel feed is always exactly as fresh as the Google one.
 */

export type FeedTarget = { kind: "channel"; id: ChannelId } | { kind: "custom"; id: string };

const targetKey = (t: FeedTarget) => (t.kind === "channel" ? t.id : `custom:${t.id}`);

/**
 * Origin for public feed URLs. Behind a tunnel or proxy the request arrives as plain http, so use the
 * app URL Shopify knows (SHOPIFY_APP_URL), and always https: Merchant Center and others expect it.
 */
export function publicOrigin(request: Request): string {
  const configured = process.env.SHOPIFY_APP_URL;
  const origin = configured ? new URL(configured).origin : new URL(request.url).origin;
  return origin.replace(/^http:\/\/(?!localhost|127\.0\.0\.1)/, "https://");
}

/** Public URL of a channel or custom feed for one country. Google's first country is the plain URL. */
export function feedUrl(origin: string, token: string, t: FeedTarget, country: string, targets: string[], format: FeedFormat = "xml") {
  const params = new URLSearchParams();
  if (t.kind === "channel" && t.id !== "google") params.set("channel", t.id);
  if (t.kind === "custom") params.set("feed", t.id);
  if (!(t.kind === "channel" && t.id === "google" && country === targets[0])) params.set("country", country);
  const query = params.toString();
  return `${origin}/feeds/${token}.${format}${query ? `?${query}` : ""}`;
}

// ---------------------------------------------------------------------------
// Serving
// ---------------------------------------------------------------------------

/** Shopify IDs by the item ID the stored Google feed carries (the reverse of formatFeedIds). */
const rawIdCache = new WeakMap<CachedFeedItem[], { key: string; map: Map<string, RawIds> }>();

async function rawIdMap(feed: FeedMeta, settings: FeedSettings): Promise<Map<string, RawIds>> {
  const items = await loadItems(feed);
  const country = settings.targetCountries[0] ?? "US";
  const key = `${settings.integrations.itemId}|${settings.integrations.groupId}|${country}`;
  const hit = rawIdCache.get(items);
  if (hit?.key === key) return hit.map;

  const kept = items.filter((i) => !i.excluded);
  const formatted = formatFeedIds(
    kept.map((i) => ({ id: i.id, item_group_id: i.productId, mpn: i.sku, gtin: i.gtin }) as GoogleItem),
    settings.integrations,
    country,
  );
  const map = new Map<string, RawIds>();
  formatted.forEach((f, i) => {
    const raw = kept[i];
    map.set(f.id, { variantId: raw.id, productId: raw.productId, sku: raw.sku, gtin: raw.gtin });
  });
  rawIdCache.set(items, { key, map });
  return map;
}

const isPlain = (cfg: ChannelSettings) =>
  cfg.itemId === "same" && cfg.groupId === "same" && !cfg.utm.source && !cfg.utm.medium && !cfg.utm.campaign;

const xmlEsc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
const cellText = (v: GoogleItem[string]) => (Array.isArray(v) ? v.join(", ") : (v ?? ""));

type LocalTarget = { base: string; country: LocalCountry; priced: boolean };
type LangTarget = { base: string; root: string | null; text: Record<string, ProductText> };

/**
 * One country's version of an item: its language (translated title and description, Multi-language)
 * and its local price (Shopify Markets), with a link to the matching store URL. An item without a
 * local price in a priced country keeps the store price and link, so price and page always match.
 */
function localize(item: GoogleItem, local: LocalTarget | null, lang: LangTarget | null): string {
  if (lang) translateItem(item, lang.text[item.item_group_id]);
  if (local) {
    const price = local.country.items[item.id];
    if (price) {
      item.price = price[0];
      item.sale_price = price[1];
    } else if (local.priced) {
      return item.link;
    }
  }
  const base = local?.base ?? lang?.base;
  const root = lang?.root ?? local?.country.root ?? null;
  return base ? localLink(item.link, base, root) : item.link;
}

/** One item in a custom feed's own columns: a CSV row, or <product> with a tag per column. */
function columnsLine(item: GoogleItem, columns: CustomColumn[], format: FeedFormat) {
  if (format === "csv") return `${columns.map((c) => csvCell(item[c.field])).join(",")}\r\n`;
  const tags = columns
    .map((c) => cellText(item[c.field]))
    .map((v, i) => (v ? `<${columns[i].name}>${xmlEsc(v)}</${columns[i].name}>` : ""))
    .filter(Boolean);
  return `<product>\n${tags.join("\n")}\n</product>\n`;
}

async function* rewrite(
  gz: Uint8Array,
  cfg: ChannelSettings,
  country: string,
  format: FeedFormat,
  raw: Map<string, RawIds> | undefined,
  columns: CustomColumn[] = [],
  local: LocalTarget | null = null,
  lang: LangTarget | null = null,
): AsyncGenerator<string> {
  const used = new Set<string>();
  const own = columns.length > 0;
  const out = (item: GoogleItem) => {
    const ids = channelIds(item, raw?.get(item.id), cfg, country, used);
    const link = localize(item, local, lang); // sets the local price and language on item first
    const next = { ...item, ...ids, link: withChannelUtm(link, cfg.utm) };
    if (own) return columnsLine(next, columns, format);
    return format === "csv" ? itemCsvLine(next) : itemXml(next);
  };

  if (own) {
    yield format === "csv"
      ? `\uFEFF${columns.map((c) => csvCell(c.name)).join(",")}\r\n`
      : `<?xml version="1.0" encoding="UTF-8"?>\n<products>\n`;
    for await (const item of itemsFromXmlChunks(gunzipChunks(gz))) yield out(item);
    if (format === "xml") yield "</products>";
    return;
  }

  if (format === "csv") yield CSV_HEADER;
  let header: string | null = null;
  let buffer = "";
  for await (const chunk of gunzipChunks(gz)) {
    buffer += chunk;
    if (header === null) {
      const start = buffer.indexOf("<item>");
      if (start === -1) continue;
      header = buffer.slice(0, start);
      buffer = buffer.slice(start);
      if (format === "xml") yield header;
    }
    const end = buffer.lastIndexOf("</item>");
    if (end === -1) continue;
    const cut = end + "</item>".length;
    for (const item of itemsFromXml(buffer.slice(0, cut))) yield out(item);
    buffer = buffer.slice(cut);
  }
  // No items: send the stored document's header and footer as they are.
  if (format === "xml") yield header === null ? buffer.slice(0, buffer.indexOf("</channel>")) : "";
  if (format === "xml") yield XML_FOOTER;
}

/** Text chunks as a plain byte stream. */
const textStream = (chunks: AsyncIterable<string>) =>
  Readable.toWeb(Readable.from(chunks, { objectMode: false })) as ReadableStream<Uint8Array>;

/**
 * Loader for the public feed URLs: /feeds/<token>.xml (Google), ?channel=<id>, ?feed=<custom id>,
 * &country=<code>; /feeds/<token>.csv for CSV custom feeds.
 */
export async function serveFeed(request: Request, token: string, ext: FeedFormat): Promise<Response> {
  const row = await db.feed.findUnique({ where: { token }, select: { shop: true } });
  if (!row) return new Response("Not found", { status: 404 });
  // After uninstall the shop has no session; stop serving its catalog.
  if ((await db.session.count({ where: { shop: row.shop } })) === 0) {
    return new Response("Feed no longer available", { status: 410 });
  }

  const url = new URL(request.url);
  const feed = await getOrCreateFeed(row.shop);
  const settings = parseFeedSettings(feed.settingsJson);
  const channelParam = url.searchParams.get("channel");
  const customParam = url.searchParams.get("feed");

  let target: FeedTarget;
  let cfg: ChannelSettings;
  let format: FeedFormat = "xml";
  let columns: CustomColumn[] = [];
  if (customParam) {
    const custom = settings.customFeeds.find((f) => f.id === customParam);
    if (!custom) return new Response("Not found", { status: 404 });
    const limits = planOf(row.shop, settings.billing).limits;
    if (settings.customFeeds.indexOf(custom) >= limits.customFeeds) {
      return new Response("This custom feed is not included in the store's FeedSync plan", { status: 402 });
    }
    target = { kind: "custom", id: custom.id };
    cfg = custom;
    format = custom.format;
    columns = planOf(row.shop, settings.billing).limits.customColumns ? custom.columns : [];
  } else {
    const id = (channelParam ?? "google") as ChannelId;
    if (!CHANNEL_IDS.includes(id)) return new Response("Not found", { status: 404 });
    target = { kind: "channel", id };
    cfg = settings.channels[id];
    // Google is always on: its plain URL is the one most merchants already use.
    if (id !== "google" && !cfg.enabled) return new Response("This feed is turned off in FeedSync", { status: 410 });
    if (id !== "google" && !allowedChannels(settings, planOf(row.shop, settings.billing).limits).includes(id)) {
      return new Response("This channel is not included in the store's FeedSync plan", { status: 402 });
    }
  }
  if (format !== ext) return new Response("Not found", { status: 404 });

  // Google serves every target country (?country=), so each can get its Shopify Markets price.
  const chosen = feedCountries(cfg, settings.targetCountries);
  const countries = target.kind === "channel" && target.id === "google" ? [...new Set([...chosen, ...settings.targetCountries])] : chosen;
  const country = url.searchParams.get("country")?.toUpperCase() ?? countries[0];
  if (!countries.includes(country)) return new Response("Not found", { status: 404 });

  const xmlGz = await getFeedXmlGz(feed);
  if (!xmlGz) {
    return new Response("Feed is being prepared, try again in a few minutes", {
      status: 503,
      headers: { "Retry-After": "300" },
    });
  }
  recordFeedFetch(row.shop, targetKey(target)).catch(() => undefined);

  const headers = new Headers({
    "Content-Type": format === "csv" ? "text/csv; charset=utf-8" : "application/xml; charset=utf-8",
    "Cache-Control": "public, max-age=900",
    Vary: "Accept-Encoding",
  });
  if (url.searchParams.has("download")) {
    const name = `${target.kind === "custom" ? "custom" : target.id}-${country.toLowerCase()}.${format}`;
    headers.set("Content-Disposition", `attachment; filename="${name}"`);
  }
  const gzipOk = /\bgzip\b/.test(request.headers.get("Accept-Encoding") ?? "");

  const localPrices = await loadLocalPrices(feed);
  const localCountry = localPrices?.countries[country];
  const local: LocalTarget | null =
    localPrices && localCountry
      ? { base: localPrices.base, country: localCountry, priced: Object.keys(localCountry.items).length > 0 }
      : null;

  const translations = await loadTranslations(feed);
  const langCountry = translations?.countries[country];
  const lang: LangTarget | null =
    translations && langCountry
      ? { base: translations.base, root: langCountry.root, text: translations.products[langCountry.lang] ?? {} }
      : null;

  if (format === "xml" && isPlain(cfg) && !columns.length && !local && !lang) {
    // Same as the Google feed: send the stored bytes.
    if (gzipOk) {
      headers.set("Content-Encoding", "gzip");
      return new Response(new Uint8Array(xmlGz), { headers });
    }
    return new Response(gunzipStream(xmlGz), { headers });
  }

  const needIds = cfg.itemId !== "same" || cfg.groupId !== "same";
  const raw = needIds ? await rawIdMap(feed, settings) : undefined;
  const chunks = rewrite(xmlGz, cfg, country, format, raw, columns, local, lang);
  if (gzipOk) {
    headers.set("Content-Encoding", "gzip");
    return new Response(gzipStream(chunks), { headers });
  }
  return new Response(textStream(chunks), { headers });
}

// ---------------------------------------------------------------------------
// Fetch log: when each platform last read its feed (FeedActivity, type "fetch")
// ---------------------------------------------------------------------------

const FETCH_LOG_EVERY_MS = 10 * 60 * 1000;
const lastLogged = new Map<string, number>();

export async function recordFeedFetch(shop: string, key: string) {
  const mapKey = `${shop}|${key}`;
  const now = Date.now();
  if (now - (lastLogged.get(mapKey) ?? 0) < FETCH_LOG_EVERY_MS) return;
  lastLogged.set(mapKey, now);
  const existing = await db.feedActivity.findFirst({ where: { shop, type: "fetch", name: key }, select: { id: true } });
  if (existing) {
    await db.feedActivity.update({ where: { id: existing.id }, data: { createdAt: new Date(now) }, select: { id: true } });
  } else {
    await db.feedActivity.create({ data: { shop, type: "fetch", name: key, status: "completed" }, select: { id: true } });
  }
}

/** Last fetch time per channel id or "custom:<id>". */
export async function getFeedFetches(shop: string): Promise<Record<string, string>> {
  const rows = await db.feedActivity.findMany({ where: { shop, type: "fetch" }, select: { name: true, createdAt: true } });
  return Object.fromEntries(rows.map((r) => [r.name, r.createdAt.toISOString()]));
}

// ---------------------------------------------------------------------------
// Saving
// ---------------------------------------------------------------------------

async function updateSettings(shop: string, change: (s: FeedSettings) => void) {
  const feed = await getOrCreateFeed(shop);
  const settings = parseFeedSettings(feed.settingsJson);
  change(settings);
  await db.feed.update({ where: { id: feed.id }, data: { settingsJson: JSON.stringify(settings) }, select: { id: true } });
  return settings;
}

export async function saveChannel(shop: string, id: string, input: unknown) {
  if (!CHANNEL_IDS.includes(id as ChannelId)) return { ok: false as const, message: "Unknown channel" };
  await updateSettings(shop, (s) => {
    const next = parseChannelSettings(input, s.channels[id as ChannelId], s.targetCountries);
    if (id === "google") next.enabled = true;
    s.channels[id as ChannelId] = next;
  });
  return { ok: true as const, message: "Channel saved" };
}

export async function setChannelEnabled(shop: string, id: string, enabled: boolean): Promise<{ ok: boolean; message: string }> {
  if (!CHANNEL_IDS.includes(id as ChannelId) || id === "google") return { ok: false, message: "Unknown channel" };
  let result = { ok: true, message: enabled ? "Feed turned on" : "Feed turned off" };
  await updateSettings(shop, (s) => {
    const limits = planOf(shop, s.billing).limits;
    const on = CHANNEL_IDS.filter((c) => c !== "google" && s.channels[c].enabled && c !== id).length;
    if (enabled && on >= limits.marketplaces) {
      result = {
        ok: false,
        message: upgradeMessage(
          limits.marketplaces === 0 ? "Marketplaces besides Google" : `More than ${limits.marketplaces} marketplaces`,
          cheapestPlanWith((l) => l.marketplaces > on),
        ),
      };
      return;
    }
    s.channels[id as ChannelId].enabled = enabled;
  });
  return result;
}

export async function saveCustomFeed(shop: string, input: unknown) {
  const raw = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  let result: { ok: boolean; message: string } = { ok: true, message: "Custom feed saved" };
  await updateSettings(shop, (s) => {
    const isNew = !raw.id;
    const limits = planOf(shop, s.billing).limits;
    if (isNew && s.customFeeds.length >= Math.min(MAX_CUSTOM_FEEDS, limits.customFeeds)) {
      result = {
        ok: false,
        message:
          s.customFeeds.length >= MAX_CUSTOM_FEEDS
            ? `You can have up to ${MAX_CUSTOM_FEEDS} custom feeds`
            : upgradeMessage(limits.customFeeds === 0 ? "Custom feeds" : `More than ${limits.customFeeds} custom feeds`, cheapestPlanWith((l) => l.customFeeds > s.customFeeds.length)),
      };
      return;
    }
    if (!limits.customColumns && Array.isArray(raw.columns) && raw.columns.length) {
      result = { ok: false, message: upgradeMessage("Custom feed columns", cheapestPlanWith((l) => l.customColumns)) };
      return;
    }
    const id = isNew ? randomBytes(8).toString("hex") : String(raw.id);
    const feed = parseCustomFeed({ ...raw, id, updatedAt: new Date().toISOString() }, s.targetCountries);
    if (!feed) {
      result = { ok: false, message: "Give the feed a name" };
      return;
    }
    const at = s.customFeeds.findIndex((f) => f.id === id);
    if (at === -1 && !isNew) {
      result = { ok: false, message: "That feed no longer exists" };
      return;
    }
    if (at === -1) s.customFeeds.push(feed);
    else s.customFeeds[at] = feed;
    result = { ok: true, message: isNew ? "Custom feed created" : "Custom feed saved" };
  });
  return result;
}

export async function deleteCustomFeed(shop: string, id: string) {
  await updateSettings(shop, (s) => {
    s.customFeeds = s.customFeeds.filter((f) => f.id !== id);
  });
  await db.feedActivity.deleteMany({ where: { shop, type: "fetch", name: `custom:${id}` } });
}

/** "Sync" on a feed: rebuild the shared Google feed (every channel feed reads it). */
export const syncFeeds = (shop: string) => startSync(shop);
