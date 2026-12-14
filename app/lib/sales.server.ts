/**
 * Analytics > Sales (optional read_orders scope): what the store sold in the last 60 days, how much
 * came from shopping channels (Google Shopping and the other feeds), and the best sellers with their
 * feed status.
 *
 * Read with one Bulk Operation in the background and stored as totals in SalesSnapshot. No customer
 * data is read or stored: no names, emails, addresses or order numbers, only amounts, products and
 * the visit source Shopify records for each order.
 */
import db from "../db.server";
import { unauthenticated } from "../shopify.server";
import { download, runBulk, type AdminClient } from "./products.server";
import { errorSummary } from "./gzip.server";
import type { FeedSettings } from "./feed/settings";
import type { CachedFeedItem } from "./feed";

/** Shopify shares the last 60 days of orders with read_orders. */
export const SALES_DAYS = 60;
/** Older than this, the next Analytics visit refreshes the numbers in the background. */
const STALE_MS = 6 * 60 * 60 * 1000;
export const SALES_WINDOWS = [7, 30, 60] as const;
export type SalesWindow = (typeof SALES_WINDOWS)[number];

export const SALES_CHANNELS = [
  { key: "google", label: "Google", test: /google|gclid|srsltid|youtube/ },
  { key: "meta", label: "Facebook & Instagram", test: /facebook|instagram|\bfb\b|\big\b|\bmeta\b/ },
  { key: "microsoft", label: "Microsoft Bing", test: /bing|microsoft|msclkid/ },
  { key: "pinterest", label: "Pinterest", test: /pinterest/ },
  { key: "tiktok", label: "TikTok", test: /tiktok/ },
  { key: "snapchat", label: "Snapchat", test: /snapchat/ },
] as const;
export type SalesChannel = (typeof SALES_CHANNELS)[number]["key"] | "other" | "direct";

/** One day: orders and sales in total, from shopping feeds, and per channel ([orders, sales]). */
export interface SalesDay {
  day: string;
  orders: number;
  sales: number;
  feedOrders: number;
  feedSales: number;
  channels: Partial<Record<SalesChannel, [number, number]>>;
}

/** One variant: [quantity, sales, quantity from feeds] per window. */
export interface SalesVariant {
  id: string; // numeric variant id, as feed items have it
  productId: string;
  title: string;
  w: Record<SalesWindow, [number, number, number]>;
}

export interface SalesData {
  currency: string;
  /** Last day counted (UTC), the end of every window. */
  until: string;
  days: SalesDay[];
  /** Best sellers over 60 days (top 100 by quantity). */
  variants: SalesVariant[];
}

// ---------------------------------------------------------------------------
// Attribution (pure; tested without Shopify)
// ---------------------------------------------------------------------------

export interface Visit {
  landingPage?: string | null;
  source?: string | null;
  utmParameters?: { source?: string | null; medium?: string | null; campaign?: string | null } | null;
}

/** UTM tags the merchant put on feed links (Feed settings and each channel). */
export function feedUtmSources(settings: Pick<FeedSettings, "utm" | "channels" | "customFeeds">) {
  const tags = [settings.utm, ...Object.values(settings.channels).map((c) => c.utm), ...settings.customFeeds.map((f) => f.utm)];
  return new Set(tags.flatMap((u) => [u.source, u.campaign]).filter(Boolean).map((v) => v.toLowerCase()));
}

const SHOPPING_MEDIUM = /shopping|product.?listing|\bpla\b|catalog|feed|free.?listing/;

/**
 * Channel of the visit that led to the order, and whether it came through a shopping feed: Google
 * adds `srsltid` to Shopping and free listing links, and the feed's own UTM tags mark the rest.
 */
export function attribute(visit: Visit | null | undefined, feedTags: Set<string>): { channel: SalesChannel; feed: boolean } {
  if (!visit) return { channel: "direct", feed: false };
  const utm = visit.utmParameters ?? {};
  const landing = (visit.landingPage ?? "").toLowerCase();
  const text = [utm.source, utm.medium, utm.campaign, visit.source, landing].filter(Boolean).join(" ").toLowerCase();
  const found = SALES_CHANNELS.find((c) => c.test.test(text));
  const tagged =
    (!!utm.source && feedTags.has(utm.source.toLowerCase())) || (!!utm.campaign && feedTags.has(utm.campaign.toLowerCase()));
  const feed = /[?&]srsltid=/.test(landing) || tagged || SHOPPING_MEDIUM.test((utm.medium ?? "").toLowerCase());
  const direct = !found && (!visit.source || /^direct$/i.test(visit.source)) && !utm.source;
  return { channel: found?.key ?? (direct ? "direct" : "other"), feed };
}

// ---------------------------------------------------------------------------
// Aggregation (pure)
// ---------------------------------------------------------------------------

export interface OrderRow {
  createdAt: string;
  amount: number;
  currency: string;
  visit: Visit | null;
  lines: { variantId: string | null; productId: string | null; title: string; quantity: number; amount: number }[];
}

const lastId = (gid: string | null | undefined) => (gid ? (gid.split("/").pop() ?? gid) : "");
const dayOf = (iso: string) => iso.slice(0, 10);
const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

/** Daily totals and best sellers from order rows, ending on `until` (UTC day). */
export function aggregateSales(orders: OrderRow[], feedTags: Set<string>, until: string, currency: string): SalesData {
  const first = addDays(until, -(SALES_DAYS - 1));
  const days = new Map<string, SalesDay>();
  for (let i = 0; i < SALES_DAYS; i++) {
    const day = addDays(first, i);
    days.set(day, { day, orders: 0, sales: 0, feedOrders: 0, feedSales: 0, channels: {} });
  }
  const since = (w: SalesWindow) => addDays(until, -(w - 1));
  const variants = new Map<string, SalesVariant>();

  for (const o of orders) {
    const day = days.get(dayOf(o.createdAt));
    if (!day) continue;
    const { channel, feed } = attribute(o.visit, feedTags);
    day.orders += 1;
    day.sales += o.amount;
    if (feed) {
      day.feedOrders += 1;
      day.feedSales += o.amount;
    }
    const ch = (day.channels[channel] ??= [0, 0]);
    ch[0] += 1;
    ch[1] += o.amount;

    for (const line of o.lines) {
      const id = lastId(line.variantId);
      if (!id) continue;
      const v =
        variants.get(id) ??
        ({ id, productId: lastId(line.productId), title: line.title, w: { 7: [0, 0, 0], 30: [0, 0, 0], 60: [0, 0, 0] } } as SalesVariant);
      variants.set(id, v);
      for (const w of SALES_WINDOWS) {
        if (day.day < since(w)) continue;
        v.w[w][0] += line.quantity;
        v.w[w][1] += line.amount;
        if (feed) v.w[w][2] += line.quantity;
      }
    }
  }
  const round = (n: number) => Math.round(n * 100) / 100;
  const list = [...days.values()].map((d) => ({
    ...d,
    sales: round(d.sales),
    feedSales: round(d.feedSales),
    channels: Object.fromEntries(Object.entries(d.channels).map(([k, [n, s]]) => [k, [n, round(s)]])),
  })) as SalesDay[];
  const top = [...variants.values()].sort((a, b) => b.w[60][0] - a.w[60][0] || b.w[60][1] - a.w[60][1]).slice(0, 100);
  for (const v of top) for (const w of SALES_WINDOWS) v.w[w][1] = round(v.w[w][1]);
  return { currency, until, days: list, variants: top };
}

// ---------------------------------------------------------------------------
// What Analytics shows (pure)
// ---------------------------------------------------------------------------

export type FeedState = "ready" | "attention" | "blocked" | "excluded" | "missing";

export interface SalesView {
  window: SalesWindow;
  currency: string;
  orders: number;
  sales: number;
  feedOrders: number;
  feedSales: number;
  /** Daily [day, sales, feed sales] for the chart. */
  series: [string, number, number][];
  channels: { key: SalesChannel; label: string; orders: number; sales: number }[];
  top: { id: string; productId: string; title: string; image?: string; quantity: number; sales: number; feedQuantity: number; state: FeedState; issue?: string }[];
  /** Best sellers (top 20) that Google can't show or that have errors. */
  atRisk: number;
}

const CHANNEL_LABEL: Record<SalesChannel, string> = {
  ...Object.fromEntries(SALES_CHANNELS.map((c) => [c.key, c.label])),
  other: "Other sources",
  direct: "Direct and unknown",
} as Record<SalesChannel, string>;

export function salesView(data: SalesData, items: CachedFeedItem[], window: SalesWindow): SalesView {
  const from = addDays(data.until, -(window - 1));
  const days = data.days.filter((d) => d.day >= from);
  const sum = (f: (d: SalesDay) => number) => Math.round(days.reduce((n, d) => n + f(d), 0) * 100) / 100;
  const channels = new Map<SalesChannel, { orders: number; sales: number }>();
  for (const d of days) {
    for (const [k, [n, s]] of Object.entries(d.channels) as [SalesChannel, [number, number]][]) {
      const c = channels.get(k) ?? { orders: 0, sales: 0 };
      c.orders += n;
      c.sales += s;
      channels.set(k, c);
    }
  }
  const byId = new Map(items.map((i) => [i.id, i]));
  const stateOf = (item: CachedFeedItem | undefined): { state: FeedState; issue?: string } => {
    if (!item) return { state: "missing" };
    if (item.excluded) return { state: "excluded" };
    const error = item.issues.find((i) => i.severity === "error");
    if (error) return { state: "blocked", issue: error.message };
    const warning = item.issues.find((i) => i.severity === "warning");
    return warning ? { state: "attention", issue: warning.message } : { state: "ready" };
  };
  const top = data.variants
    .filter((v) => v.w[window][0] > 0)
    .sort((a, b) => b.w[window][0] - a.w[window][0] || b.w[window][1] - a.w[window][1])
    .slice(0, 20)
    .map((v) => {
      const item = byId.get(v.id);
      const [quantity, sales, feedQuantity] = v.w[window];
      return { id: v.id, productId: v.productId, title: item?.title ?? v.title, image: item?.image, quantity, sales, feedQuantity, ...stateOf(item) };
    });
  return {
    window,
    currency: data.currency,
    orders: sum((d) => d.orders),
    sales: sum((d) => d.sales),
    feedOrders: sum((d) => d.feedOrders),
    feedSales: sum((d) => d.feedSales),
    series: days.map((d) => [d.day, d.sales, d.feedSales]),
    channels: [...channels.entries()]
      .map(([key, c]) => ({ key, label: CHANNEL_LABEL[key], orders: c.orders, sales: Math.round(c.sales * 100) / 100 }))
      .sort((a, b) => b.sales - a.sales),
    top,
    atRisk: top.filter((t) => t.state === "blocked" || t.state === "missing" || t.state === "excluded").length,
  };
}

// ---------------------------------------------------------------------------
// Fetching (Bulk Operation, in the background)
// ---------------------------------------------------------------------------

const VISIT = `landingPage source utmParameters { source medium campaign }`;

export function ordersBulkQuery(since: string) {
  return `{
  orders(query: "created_at:>=${since}") {
    edges {
      node {
        id
        createdAt
        test
        cancelledAt
        currentSubtotalPriceSet { shopMoney { amount currencyCode } }
        customerJourneySummary { lastVisit { ${VISIT} } firstVisit { ${VISIT} } }
        lineItems {
          edges {
            node {
              id
              title
              quantity
              variant { id }
              product { id }
              discountedTotalSet { shopMoney { amount } }
            }
          }
        }
      }
    }
  }
}`;
}

type Line = Record<string, unknown> & { id?: string; __parentId?: string };
type MoneyBag = { shopMoney: { amount: string; currencyCode?: string } };

/** Order rows from the Bulk Operation JSONL (orders, then line items with `__parentId`). */
export async function ordersFromJsonl(lines: AsyncIterable<string> | Iterable<string>): Promise<OrderRow[]> {
  const orders = new Map<string, OrderRow>();
  const items: Line[] = [];
  for await (const raw of lines) {
    if (!raw.trim()) continue;
    const row = JSON.parse(raw) as Line;
    if (row.__parentId) {
      items.push(row);
      continue;
    }
    if (row.test || row.cancelledAt) continue;
    const money = (row.currentSubtotalPriceSet as MoneyBag | undefined)?.shopMoney;
    const journey = row.customerJourneySummary as { lastVisit?: Visit | null; firstVisit?: Visit | null } | null;
    orders.set(String(row.id), {
      createdAt: String(row.createdAt),
      amount: Number(money?.amount ?? 0),
      currency: money?.currencyCode ?? "",
      visit: journey?.lastVisit ?? journey?.firstVisit ?? null,
      lines: [],
    });
  }
  for (const li of items) {
    const order = orders.get(li.__parentId!);
    if (!order) continue;
    order.lines.push({
      variantId: (li.variant as { id: string } | null)?.id ?? null,
      productId: (li.product as { id: string } | null)?.id ?? null,
      title: String(li.title ?? ""),
      quantity: Number(li.quantity ?? 0),
      amount: Number((li.discountedTotalSet as MoneyBag | undefined)?.shopMoney.amount ?? 0),
    });
  }
  return [...orders.values()];
}

async function fetchSalesData(admin: AdminClient, settings: FeedSettings, now = new Date()): Promise<SalesData> {
  const until = now.toISOString().slice(0, 10);
  const since = addDays(until, -(SALES_DAYS - 1));
  const url = await runBulk(admin, ordersBulkQuery(since));
  const orders = url ? await ordersFromJsonl(await download(url)) : [];
  const currency = orders.find((o) => o.currency)?.currency ?? "";
  return aggregateSales(orders, feedUtmSources(settings), until, currency);
}

// ---------------------------------------------------------------------------
// Snapshot + background refresh
// ---------------------------------------------------------------------------

const running = new Map<string, Promise<void>>();
const failures = new Map<string, string>();

/** Plain words for why orders couldn't be read. */
function failureText(err: unknown) {
  const text = errorSummary(err);
  if (/access denied|ACCESS_DENIED|protected customer data|not approved/i.test(text)) {
    return "Shopify hasn't allowed FeedSync to read orders yet. Try again later.";
  }
  return "Couldn't read your orders from Shopify. Try again in a few minutes.";
}

/** Reads orders in the background and stores the totals. One run per shop at a time. */
export function refreshSales(shop: string, settings: FeedSettings): Promise<void> {
  const current = running.get(shop);
  if (current) return current;
  failures.delete(shop);
  const job = (async () => {
    try {
      const { admin } = await unauthenticated.admin(shop);
      const data = await fetchSalesData(admin, settings);
      const dataJson = JSON.stringify(data);
      await db.salesSnapshot.upsert({
        where: { shop },
        update: { dataJson, fetchedAt: new Date() },
        create: { shop, dataJson },
      });
    } catch (err) {
      console.warn(`[sales] ${shop}: ${errorSummary(err)}`);
      failures.set(shop, failureText(err));
    } finally {
      running.delete(shop);
    }
  })();
  running.set(shop, job);
  return job;
}

export interface SalesState {
  data: SalesData | null;
  fetchedAt: string | null;
  loading: boolean;
  error: string | null;
}

/** Stored totals; starts a background refresh when there are none or they are old. */
export async function getSales(shop: string, settings: FeedSettings, now = Date.now()): Promise<SalesState> {
  const row = await db.salesSnapshot.findUnique({ where: { shop } });
  const stale = !row || now - row.fetchedAt.getTime() > STALE_MS;
  if (stale && !running.has(shop) && !failures.has(shop)) void refreshSales(shop, settings);
  let data: SalesData | null = null;
  try {
    data = row ? (JSON.parse(row.dataJson) as SalesData) : null;
  } catch {
    data = null;
  }
  return { data, fetchedAt: row?.fetchedAt.toISOString() ?? null, loading: running.has(shop), error: failures.get(shop) ?? null };
}

