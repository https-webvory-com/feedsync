import { describe, expect, it } from "vitest";
import { DEFAULT_FEED_SETTINGS, parseFeedSettings, type CachedFeedItem } from "./feed";
import { aggregateSales, attribute, feedUtmSources, ordersBulkQuery, ordersFromJsonl, salesView, type OrderRow } from "./sales.server";

const tags = new Set(["feedsync"]);

describe("attribute (which channel an order came from)", () => {
  it("counts Google Shopping and free listing visits (srsltid) as feed sales", () => {
    const a = attribute({ landingPage: "https://x.com/products/a?srsltid=abc", source: "google" }, tags);
    expect(a).toEqual({ channel: "google", feed: true });
  });

  it("does not count ordinary Google visits as feed sales", () => {
    expect(attribute({ landingPage: "/", source: "google" }, tags)).toEqual({ channel: "google", feed: false });
  });

  it("counts the feed's own UTM tags as feed sales", () => {
    expect(attribute({ utmParameters: { source: "feedsync" } }, tags).feed).toBe(true);
    expect(attribute({ utmParameters: { campaign: "FeedSync" } }, tags).feed).toBe(true);
  });

  it("knows the other channels", () => {
    const channel = (source: string) => attribute({ utmParameters: { source } }, tags).channel;
    expect(channel("facebook")).toBe("meta");
    expect(channel("instagram")).toBe("meta");
    expect(channel("bing")).toBe("microsoft");
    expect(channel("pinterest")).toBe("pinterest");
    expect(channel("tiktok")).toBe("tiktok");
    expect(channel("snapchat")).toBe("snapchat");
  });

  it("counts a shopping medium as feed sales", () => {
    expect(attribute({ utmParameters: { source: "bing", medium: "shopping" } }, tags)).toEqual({ channel: "microsoft", feed: true });
  });

  it("tells direct, unknown and other sources apart", () => {
    expect(attribute(null, tags).channel).toBe("direct");
    expect(attribute({ source: "direct" }, tags).channel).toBe("direct");
    expect(attribute({ source: "some-newsletter" }, tags).channel).toBe("other");
  });
});

describe("feedUtmSources", () => {
  it("collects the UTM sources and campaigns of the feed, channels and custom feeds, lower case", () => {
    const s = parseFeedSettings({
      utm: { source: "Google" },
      channels: { meta: { enabled: true, utm: { source: "Facebook", campaign: "FeedSync" } } },
    });
    const set = feedUtmSources(s);
    expect(set.has("google")).toBe(true);
    expect(set.has("facebook")).toBe(true);
    expect(set.has("feedsync")).toBe(true);
    expect(feedUtmSources(DEFAULT_FEED_SETTINGS).has("")).toBe(false);
  });
});

const order = (createdAt: string, amount: number, visit: OrderRow["visit"], lines: OrderRow["lines"]): OrderRow => ({ createdAt, amount, currency: "USD", visit, lines });
const line = (variant: string, product: string, title: string, quantity: number, amount: number) => ({
  variantId: `gid://shopify/ProductVariant/${variant}`,
  productId: `gid://shopify/Product/${product}`,
  title,
  quantity,
  amount,
});

describe("aggregateSales and salesView", () => {
  const orders = [
    order("2026-12-14T10:00:00Z", 50, { landingPage: "/p?srsltid=1", source: "google" }, [line("100", "9", "Dress", 2, 50)]),
    order("2026-12-10T10:00:00Z", 30, { source: "direct" }, [line("100", "9", "Dress", 1, 30)]),
    order("2026-11-01T10:00:00Z", 20, null, [line("200", "8", "Top", 1, 20)]),
    order("2026-09-01T10:00:00Z", 999, null, [line("300", "7", "Too old", 1, 999)]),
  ];
  const data = aggregateSales(orders, tags, "2026-12-14", "USD");
  const items = [
    { id: "100", productId: "9", title: "Dress - Red", score: 50, issues: [{ severity: "error", code: "x", message: "Missing GTIN" }], price: "1 USD", availability: "in_stock" },
    { id: "400", productId: "5", title: "Ready one", score: 100, issues: [], price: "1 USD", availability: "in_stock" },
  ] as CachedFeedItem[];

  it("covers 60 days ending on the last day and leaves older orders out", () => {
    expect(data.days).toHaveLength(60);
    expect(data.days[59].day).toBe("2026-12-14");
    expect(data.days[0].day).toBe("2026-10-16");
    expect(data.days.reduce((n, d) => n + d.sales, 0)).toBe(100);
  });

  it("sums sales, orders and feed sales per window", () => {
    const v7 = salesView(data, items, 7);
    expect([v7.orders, v7.sales, v7.feedOrders, v7.feedSales]).toEqual([2, 80, 1, 50]);
    const v30 = salesView(data, items, 30);
    expect([v30.orders, v30.sales]).toEqual([2, 80]);
    const v60 = salesView(data, items, 60);
    expect([v60.orders, v60.sales]).toEqual([3, 100]);
    expect(v60.series).toHaveLength(60);
  });

  it("splits sales by channel, biggest first", () => {
    const v = salesView(data, items, 60);
    const sales = v.channels.map((c) => c.sales);
    expect(sales).toEqual([...sales].sort((x, y) => y - x));
    expect(Object.fromEntries(v.channels.map((c) => [c.key, c.sales]))).toEqual({ google: 50, direct: 50 });
    expect(v.channels.find((c) => c.key === "google")?.label).toBe("Google");
  });

  it("ranks best sellers and shows their feed status and the feed's title", () => {
    const v = salesView(data, items, 60);
    expect(v.top.map((t) => t.id)).toEqual(["100", "200"]);
    expect(v.top[0]).toMatchObject({ quantity: 3, sales: 80, feedQuantity: 2, state: "blocked", issue: "Missing GTIN", title: "Dress - Red" });
    expect(v.top[1]).toMatchObject({ state: "missing", title: "Top" });
    expect(v.atRisk).toBe(2);
  });

  it("marks excluded, warning and ready items", () => {
    const state = (item: Partial<CachedFeedItem>) => {
      const d = aggregateSales([order("2026-12-14T10:00:00Z", 10, null, [line("100", "9", "Dress", 1, 10)])], tags, "2026-12-14", "USD");
      return salesView(d, [{ id: "100", productId: "9", title: "T", score: 90, issues: [], price: "", availability: "", ...item } as CachedFeedItem], 7).top[0].state;
    };
    expect(state({ excluded: true })).toBe("excluded");
    expect(state({ issues: [{ severity: "warning", code: "w", message: "w" }] })).toBe("attention");
    expect(state({})).toBe("ready");
  });
});

describe("ordersFromJsonl", () => {
  const jsonl = [
    JSON.stringify({ id: "gid://shopify/Order/1", createdAt: "2026-12-14T10:00:00Z", test: false, cancelledAt: null, currentSubtotalPriceSet: { shopMoney: { amount: "50.00", currencyCode: "USD" } }, customerJourneySummary: { lastVisit: { source: "google" } } }),
    JSON.stringify({ id: "gid://shopify/LineItem/11", __parentId: "gid://shopify/Order/1", title: "Dress", quantity: 2, variant: { id: "gid://shopify/ProductVariant/100" }, product: { id: "gid://shopify/Product/9" }, discountedTotalSet: { shopMoney: { amount: "50.00" } } }),
    JSON.stringify({ id: "gid://shopify/Order/2", createdAt: "2026-12-13T10:00:00Z", test: true, currentSubtotalPriceSet: { shopMoney: { amount: "999", currencyCode: "USD" } } }),
    JSON.stringify({ id: "gid://shopify/Order/3", createdAt: "2026-12-12T10:00:00Z", test: false, cancelledAt: "2026-12-12T11:00:00Z", currentSubtotalPriceSet: { shopMoney: { amount: "999", currencyCode: "USD" } } }),
    "",
    JSON.stringify({ id: "gid://shopify/LineItem/99", __parentId: "gid://shopify/Order/404", title: "Orphan", quantity: 1 }),
  ];

  it("skips test and cancelled orders, blank lines and orphan lines", async () => {
    const orders = await ordersFromJsonl(jsonl);
    expect(orders).toHaveLength(1);
    expect(orders[0]).toMatchObject({ amount: 50, currency: "USD", visit: { source: "google" } });
    expect(orders[0].lines).toEqual([{ variantId: "gid://shopify/ProductVariant/100", productId: "gid://shopify/Product/9", title: "Dress", quantity: 2, amount: 50 }]);
  });

  it("falls back to the first visit, and keeps lines of deleted variants", async () => {
    const orders = await ordersFromJsonl([
      JSON.stringify({ id: "gid://shopify/Order/1", createdAt: "2026-12-14T10:00:00Z", currentSubtotalPriceSet: { shopMoney: { amount: "5" } }, customerJourneySummary: { lastVisit: null, firstVisit: { source: "bing" } } }),
      JSON.stringify({ id: "gid://shopify/LineItem/1", __parentId: "gid://shopify/Order/1", title: "Gone", quantity: 1, variant: null, product: null, discountedTotalSet: { shopMoney: { amount: "5" } } }),
    ]);
    expect(orders[0].visit).toEqual({ source: "bing" });
    expect(orders[0].lines[0].variantId).toBeNull();
  });

  it("never reads customer details", () => {
    const q = ordersBulkQuery("2026-10-16");
    for (const forbidden of ["email", "phone", "firstName", "lastName", "shippingAddress", "billingAddress", "customer {", "name\n"]) {
      expect(q).not.toContain(forbidden);
    }
    expect(q).toContain("created_at:>=2026-10-16");
  });
});
