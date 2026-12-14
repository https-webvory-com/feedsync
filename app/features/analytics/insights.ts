import type { CachedFeedItem } from "../../lib/feed/types";

/**
 * Feed insights for the Analytics page, computed from the feed snapshot (our own data, no Google
 * connection needed). One pass over the items; cached per snapshot array.
 */

export interface CoverageRow {
  key: string;
  label: string;
  /** Issue code that marks the value as missing; the row links to Products filtered by it. */
  issue: string;
  missing: number;
  percent: number;
}

export interface PriceBucket {
  label: string;
  /** Short axis label: the lower edge ("200"), or "1.6k+" for the open range. */
  tick: string;
  min: number;
  /** Exclusive upper edge; null for the last, open-ended bucket. */
  max: number | null;
  count: number;
}

export interface BrandRow {
  name: string;
  count: number;
}

export interface FeedInsights {
  /** Variants in the feed (excluded ones left out). */
  total: number;
  coverage: CoverageRow[];
  currency: string;
  prices: PriceBucket[];
  medianPrice: number | null;
  stock: { inStock: number; outOfStock: number; other: number };
  sale: { count: number; avgDiscount: number };
  brands: BrandRow[];
  brandCount: number;
  noBrand: number;
}

/** Attributes Google uses to match and rank listings, with the issue code that flags each one. */
const ATTRIBUTES: { key: string; label: string; issue: string }[] = [
  { key: "image", label: "Product image", issue: "missing_image" },
  { key: "description", label: "Description", issue: "missing_description" },
  { key: "brand", label: "Brand", issue: "missing_brand" },
  { key: "identifier", label: "GTIN or MPN", issue: "missing_identifier" },
  { key: "category", label: "Google category", issue: "missing_category" },
  { key: "color", label: "Color", issue: "missing_color" },
  { key: "size", label: "Size", issue: "missing_size" },
  { key: "gender", label: "Gender", issue: "missing_gender" },
  { key: "age_group", label: "Age group", issue: "missing_age_group" },
];

/** Most closed price ranges before the open "and up" one. */
const MAX_BUCKETS = 8;

/** Smallest round step (1, 2, 2.5, 5 × 10^k) that fits `top` into MAX_BUCKETS ranges. */
function niceStep(top: number) {
  const raw = Math.max(top, 1) / MAX_BUCKETS;
  const pow = 10 ** Math.floor(Math.log10(raw));
  for (const m of [1, 2, 2.5, 5, 10]) {
    const step = m * pow;
    if (step >= 1 && Math.ceil((top + 0.01) / step) <= MAX_BUCKETS) return step;
  }
  return Math.max(1, 10 * pow);
}

const cache = new WeakMap<CachedFeedItem[], FeedInsights>();

const amount = (price: string | undefined) => {
  const n = Number.parseFloat(price ?? "");
  return Number.isFinite(n) && n >= 0 ? n : null;
};

/** Short range edge for axis labels: 25, 2.5, 1.2k. */
const money = (n: number) =>
  n >= 1000 ? `${Number((n / 1000).toFixed(1))}k` : Number.isInteger(n) ? String(n) : String(Number(n.toFixed(2)));

export function feedInsights(items: CachedFeedItem[]): FeedInsights {
  const hit = cache.get(items);
  if (hit) return hit;

  const missing = new Map<string, number>();
  const brands = new Map<string, number>();
  const prices: number[] = [];
  const stock = { inStock: 0, outOfStock: 0, other: 0 };
  let total = 0;
  let saleCount = 0;
  let discountSum = 0;
  let noBrand = 0;
  let currency = "";

  for (const item of items) {
    if (item.excluded) continue;
    total++;
    for (const issue of item.issues) missing.set(issue.code, (missing.get(issue.code) ?? 0) + 1);

    const brand = item.brand?.trim();
    if (brand) brands.set(brand, (brands.get(brand) ?? 0) + 1);
    else noBrand++;

    if (item.availability === "in_stock") stock.inStock++;
    else if (item.availability === "out_of_stock") stock.outOfStock++;
    else stock.other++;

    const regular = amount(item.price);
    const sale = amount(item.salePrice);
    if (!currency) currency = item.price.split(" ")[1] ?? "";
    // The price shoppers see on Google: the sale price when there is one.
    if (sale !== null && regular !== null && sale < regular) {
      saleCount++;
      discountSum += regular > 0 ? (regular - sale) / regular : 0;
      prices.push(sale);
    } else if (regular !== null) {
      prices.push(regular);
    }
  }

  const coverage = ATTRIBUTES.map((a) => {
    const miss = missing.get(a.issue) ?? 0;
    return { ...a, missing: miss, percent: total ? Math.floor(((total - miss) / total) * 100) : 100 };
  }).sort((a, b) => a.percent - b.percent || a.label.localeCompare(b.label));

  prices.sort((a, b) => a - b);
  const topBrands = [...brands.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 5)
    .map(([name, count]) => ({ name, count }));

  const result: FeedInsights = {
    total,
    coverage,
    currency,
    prices: priceBuckets(prices),
    medianPrice: prices.length ? prices[Math.floor(prices.length / 2)] : null,
    stock,
    sale: { count: saleCount, avgDiscount: saleCount ? Math.round((discountSum / saleCount) * 100) : 0 },
    brands: topBrands,
    brandCount: brands.size,
    noBrand,
  };
  cache.set(items, result);
  return result;
}

/**
 * Even, round price ranges up to the 95th percentile, then one open "and up" range, so a few very
 * expensive items don't squash every other bar. `sorted` is ascending.
 */
export function priceBuckets(sorted: number[]): PriceBucket[] {
  if (!sorted.length) return [];
  const top = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
  const step = niceStep(top);
  const closed = Math.max(1, Math.ceil((top + 0.01) / step));
  const buckets: PriceBucket[] = Array.from({ length: closed }, (_, i) => ({
    label: `${money(i * step)}–${money((i + 1) * step)}`,
    tick: money(i * step),
    min: i * step,
    max: (i + 1) * step,
    count: 0,
  }));
  const last = closed * step;
  const open: PriceBucket = { label: `${money(last)}+`, tick: `${money(last)}+`, min: last, max: null, count: 0 };

  for (const p of sorted) {
    const i = Math.floor(p / step);
    if (i < closed) buckets[i].count++;
    else open.count++;
  }
  return open.count ? [...buckets, open] : buckets;
}
