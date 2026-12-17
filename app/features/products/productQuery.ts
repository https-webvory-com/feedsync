import { READY_SCORE } from "../../lib/feed/health";
import type { CachedFeedItem } from "../../lib/feed/types";

export type ItemStatus = "ready" | "attention" | "blocked" | "excluded";
export type ProductView = "all" | ItemStatus;
export type StockFilter = "any" | "in_stock" | "out_of_stock";
/** Google's own status filter (needs Merchant Center); "missing" = not in Google yet. */
export type GoogleFilter = "" | "approved" | "warnings" | "pending" | "disapproved" | "missing";
export const GOOGLE_FILTERS: { value: Exclude<GoogleFilter, "">; label: string; tone: "success" | "warning" | "critical" | "info" | "neutral" }[] = [
  { value: "approved", label: "Approved", tone: "success" },
  { value: "warnings", label: "Approved with warnings", tone: "warning" },
  { value: "pending", label: "Pending", tone: "info" },
  { value: "disapproved", label: "Disapproved", tone: "critical" },
  { value: "missing", label: "Not in Google yet", tone: "neutral" },
];
export type SortKey = "issues" | "score-desc" | "title-asc" | "title-desc" | "price-desc" | "price-asc";

export const PAGE_SIZES = [25, 50, 100] as const;
const DEFAULT_PAGE_SIZE = 50;

export interface ProductQuery {
  view: ProductView;
  q: string;
  /** Only items with this issue code (e.g. "missing_brand"). */
  issue: string;
  stock: StockFilter;
  /** Google status filter (Merchant Center connected). */
  google: GoogleFilter;
  sort: SortKey;
  page: number;
  pageSize: number;
}

export const STATUS_META: Record<
  ItemStatus,
  { label: string; tone: "success" | "warning" | "critical" | "neutral"; hint: string }
> = {
  ready: { label: "Ready", tone: "success", hint: "Meets Google's requirements" },
  attention: { label: "Needs attention", tone: "warning", hint: "Accepted, but missing details that help it rank" },
  blocked: { label: "Blocked", tone: "critical", hint: "Errors Google will reject" },
  excluded: { label: "Excluded", tone: "neutral", hint: "Kept out of the feed by you" },
};

export const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: "issues", label: "Most issues first" },
  { value: "score-desc", label: "Highest score first" },
  { value: "title-asc", label: "Title A–Z" },
  { value: "title-desc", label: "Title Z–A" },
  { value: "price-desc", label: "Price, high to low" },
  { value: "price-asc", label: "Price, low to high" },
];

export function itemStatus(item: Pick<CachedFeedItem, "excluded" | "issues" | "score">): ItemStatus {
  if (item.excluded) return "excluded";
  if (item.issues.some((i) => i.severity === "error")) return "blocked";
  if (item.score < READY_SCORE) return "attention";
  return "ready";
}

function oneOf<T extends string>(value: string | null, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

export function parseProductQuery(params: URLSearchParams): ProductQuery {
  const pageSize = Number(params.get("pageSize"));
  return {
    view: oneOf(params.get("view"), ["all", "ready", "attention", "blocked", "excluded"], "all"),
    q: (params.get("q") ?? "").trim(),
    issue: /^[a-z_]{1,40}$/.test(params.get("issue") ?? "") ? (params.get("issue") as string) : "",
    stock: oneOf(params.get("stock"), ["any", "in_stock", "out_of_stock"], "any"),
    google: oneOf(params.get("google"), ["", ...GOOGLE_FILTERS.map((g) => g.value)], ""),
    sort: oneOf(params.get("sort"), SORT_OPTIONS.map((o) => o.value), "issues"),
    page: Math.max(1, Math.floor(Number(params.get("page"))) || 1),
    pageSize: (PAGE_SIZES as readonly number[]).includes(pageSize) ? pageSize : DEFAULT_PAGE_SIZE,
  };
}

/** Writes only non-default values so URLs stay short and shareable. */
export function toSearchParams(query: ProductQuery): URLSearchParams {
  const p = new URLSearchParams();
  if (query.view !== "all") p.set("view", query.view);
  if (query.q) p.set("q", query.q);
  if (query.google) p.set("google", query.google);
  if (query.issue) p.set("issue", query.issue);
  if (query.stock !== "any") p.set("stock", query.stock);
  if (query.sort !== "issues") p.set("sort", query.sort);
  if (query.pageSize !== DEFAULT_PAGE_SIZE) p.set("pageSize", String(query.pageSize));
  if (query.page > 1) p.set("page", String(query.page));
  return p;
}

/** Sort keys computed once per item, not once per comparison (a 200k sort makes ~3.5M comparisons). */
type Keyed = { item: CachedFeedItem; title: string; price: number };
const text = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

const SORTERS: Record<SortKey, (a: Keyed, b: Keyed) => number> = {
  issues: (a, b) => a.item.score - b.item.score || text(a.title, b.title),
  "score-desc": (a, b) => b.item.score - a.item.score || text(a.title, b.title),
  "title-asc": (a, b) => text(a.title, b.title),
  "title-desc": (a, b) => text(b.title, a.title),
  "price-desc": (a, b) => b.price - a.price,
  "price-asc": (a, b) => a.price - b.price,
};

function sortItems(items: CachedFeedItem[], sort: SortKey): CachedFeedItem[] {
  const keyed: Keyed[] = items.map((item) => ({
    item,
    title: item.title.toLowerCase(),
    price: Number.parseFloat(item.salePrice ?? item.price) || 0,
  }));
  keyed.sort(SORTERS[sort]);
  return keyed.map((k) => k.item);
}

/** Count per view only (Home): one pass, no sorting. */
export function countItems(items: CachedFeedItem[]): Record<ProductView, number> {
  const counts: Record<ProductView, number> = { all: items.length, ready: 0, attention: 0, blocked: 0, excluded: 0 };
  for (const item of items) counts[itemStatus(item)]++;
  return counts;
}

type Filtered = { inView: CachedFeedItem[]; counts: Record<ProductView, number> };
/**
 * Last few filtered + sorted lists per snapshot, so paging and coming back is instant. Keyed by
 * the snapshot array: a new sync makes a new array and the old entries are garbage-collected.
 */
const recent = new WeakMap<CachedFeedItem[], Map<string, Filtered>>();
const RECENT_PER_SNAPSHOT = 6;

/** Count per view, filter, sort and page the snapshot. Runs on the server. */
export function queryItems(items: CachedFeedItem[], query: ProductQuery) {
  const key = [query.view, query.q, query.issue, query.stock, query.google, query.sort].join("\u0000");
  let cache = recent.get(items);
  if (!cache) recent.set(items, (cache = new Map()));
  let filtered = cache.get(key);
  if (filtered) cache.delete(key); // re-insert below: most recent last
  else filtered = filterAndSort(items, query);
  cache.set(key, filtered);
  if (cache.size > RECENT_PER_SNAPSHOT) cache.delete(cache.keys().next().value as string);

  const { inView, counts } = filtered;
  const totalPages = Math.max(1, Math.ceil(inView.length / query.pageSize));
  const page = Math.min(query.page, totalPages);
  const start = (page - 1) * query.pageSize;

  return {
    rows: inView.slice(start, start + query.pageSize),
    counts,
    filteredCount: inView.length,
    page,
    totalPages,
    rangeStart: inView.length ? start + 1 : 0,
    rangeEnd: Math.min(start + query.pageSize, inView.length),
  };
}

/** Every item that matches the query's view, search and filters (all pages). */
export function filterItems(items: CachedFeedItem[], query: ProductQuery): CachedFeedItem[] {
  return filterAndSort(items, query).inView;
}

function filterAndSort(items: CachedFeedItem[], query: ProductQuery): Filtered {
  const counts: Record<ProductView, number> = { all: 0, ready: 0, attention: 0, blocked: 0, excluded: 0 };
  const q = query.q.toLowerCase();

  const matching = items.filter((item) => {
    if (q) {
      const hit =
        item.title.toLowerCase().includes(q) ||
        item.id.includes(q) ||
        (item.brand ?? "").toLowerCase().includes(q) ||
        (item.sku ?? "").toLowerCase().includes(q) ||
        (item.gtin ?? "").includes(q);
      if (!hit) return false;
    }
    if (query.stock !== "any" && item.availability !== query.stock) return false;
    if (query.issue && !item.issues.some((i) => i.code === query.issue)) return false;
    if (query.google && (item.googleStatus ?? "missing") !== query.google) return false;
    return true;
  });

  // Counts follow search and stock filters so the cards always match what a click shows.
  const inView: CachedFeedItem[] = [];
  for (const item of matching) {
    const status = itemStatus(item);
    counts.all++;
    counts[status]++;
    if (query.view === "all" || query.view === status) inView.push(item);
  }

  return { inView: sortItems(inView, query.sort), counts };
}
