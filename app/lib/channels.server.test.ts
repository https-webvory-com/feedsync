import { beforeEach, describe, expect, it, vi } from "vitest";
import type { GoogleItem } from "./feed";
import { item } from "../test/fixtures";
import { CSV_HEADER } from "./feed/powertools";
import { resetDb, state } from "../test/fakeDb";

vi.mock("../db.server", async () => ({ default: (await import("../test/fakeDb")).fakeDb }));

const { serveFeed, allowedChannels, recordFeedFetch } = await import("./channels.server");
const { parseFeedSettings, PLANS } = await import("./feed").then(async (f) => ({ ...f, ...(await import("./plans")) }));
const { textHash } = await import("./translations.server");

const base = "https://shop.example.com";
const items: GoogleItem[] = [
  item({ id: "1", item_group_id: "9", title: "Red Dress - S", mpn: "SKU-1", link: `${base}/products/a?variant=1` }),
  item({ id: "2", item_group_id: "9", title: "Red Dress - M", mpn: "SKU-2", link: `${base}/products/a?variant=2` }),
];

const get = async (query = "", ext: "xml" | "csv" = "xml", headers: Record<string, string> = {}) => {
  const res = await serveFeed(new Request(`https://app.example/feeds/tok123.${ext}${query}`, { headers }), "tok123", ext);
  return { res, body: res.status === 200 ? await res.text() : "" };
};
const block = (xml: string, id: string) => xml.split("<item>").find((b) => b.includes(`<g:id>${id}</g:id>`)) ?? "";

beforeEach(() => resetDb({ items }));

describe("feed URL: basics", () => {
  it("answers 404 for an unknown token", async () => {
    const res = await serveFeed(new Request("https://app.example/feeds/nope.xml"), "nope", "xml");
    expect(res.status).toBe(404);
  });

  it("stops serving the catalog after the app is uninstalled", async () => {
    await resetDb({ items, sessions: 0 });
    expect((await get()).res.status).toBe(410);
  });

  it("serves the stored Google feed as XML", async () => {
    const { res, body } = await get();
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toContain("application/xml");
    expect(res.headers.get("Cache-Control")).toContain("max-age");
    expect(body).toContain("<g:id>1</g:id>");
    expect(body.trim().endsWith("</rss>")).toBe(true);
  });

  it("sends the stored gzip bytes as they are to a client that accepts gzip", async () => {
    const { res } = await get("", "xml", { "Accept-Encoding": "gzip" });
    expect(res.headers.get("Content-Encoding")).toBe("gzip");
  });

  it("asks to try again later while the first feed is still being built", async () => {
    await resetDb({ items: null });
    const { res } = await get();
    expect(res.status).toBe(503);
    expect(res.headers.get("Retry-After")).toBeTruthy();
  });

  it("answers 404 for a country that is not a target country, or a feed in the wrong format", async () => {
    await resetDb({ items, settings: { targetCountries: ["US", "CA"] } });
    expect((await get("?country=FR")).res.status).toBe(404);
    expect((await get("?country=CA")).res.status).toBe(200);
    expect((await get("", "csv")).res.status).toBe(404);
  });
});

describe("feed URL: country feeds (Shopify Markets + Multi-language)", () => {
  const translations = {
    base,
    countries: { FR: { lang: "fr", root: `${base}/fr` }, CA: { lang: "fr", root: `${base}/fr-ca` } },
    products: { fr: { "9": ["Red Dress", "Robe rouge", textHash(items[0].description), "Une belle robe"] } },
  };
  const localPrices = { base, countries: { CA: { currency: "CAD", root: `${base}/en-ca`, items: { "1": ["14.00 CAD"] } } } };
  const settings = { targetCountries: ["US", "FR", "CA"] };

  it("leaves the first country on the store price, language and link", async () => {
    await resetDb({ items, settings, translations, localPrices });
    const { body } = await get();
    expect(block(body, "1")).toContain("<g:price>29.99 USD</g:price>");
    expect(block(body, "1")).toContain("Red Dress - S");
    expect(body).not.toContain("Robe");
    expect(body).not.toContain("CAD");
  });

  it("gives a country its language and the language's store URL", async () => {
    await resetDb({ items, settings, translations });
    const { body } = await get("?country=FR");
    expect(block(body, "1")).toContain("<title>Robe rouge - S</title>");
    expect(block(body, "1")).toContain("Une belle robe");
    expect(block(body, "2")).toContain(`<link>${base}/fr/products/a?variant=2</link>`);
  });

  it("gives a country its local price, sale price and market URL", async () => {
    await resetDb({
      items,
      settings,
      localPrices: { base, countries: { CA: { currency: "CAD", root: `${base}/en-ca`, items: { "1": ["19.00 CAD", "14.00 CAD"] } } } },
    });
    const { body } = await get("?country=CA");
    expect(block(body, "1")).toContain("<g:price>19.00 CAD</g:price>");
    expect(block(body, "1")).toContain("<g:sale_price>14.00 CAD</g:sale_price>");
    expect(block(body, "1")).toContain(`${base}/en-ca/products/a?variant=1`);
  });

  it("keeps price and link of an item that has no local price, so price and page match", async () => {
    await resetDb({ items, settings, localPrices });
    const { body } = await get("?country=CA");
    expect(block(body, "2")).toContain("<g:price>29.99 USD</g:price>");
    expect(block(body, "2")).toContain(`<link>${base}/products/a?variant=2</link>`);
  });

  it("combines language, local price and market URL (French Canada)", async () => {
    await resetDb({ items, settings, translations, localPrices });
    const { body } = await get("?country=CA");
    expect(block(body, "1")).toContain("Robe rouge - S");
    expect(block(body, "1")).toContain("<g:price>14.00 CAD</g:price>");
    // The language's URL wins for a priced item too: one store URL per country feed.
    expect(block(body, "1")).toContain(`${base}/fr-ca/products/a?variant=1`);
  });

  it("does not translate text that was changed by a rule, an edit or an import", async () => {
    const edited = [item({ id: "1", item_group_id: "9", title: "Red Dress by Acme", description: "Edited by hand", link: `${base}/products/a` })];
    await resetDb({ items: edited, settings, translations });
    const { body } = await get("?country=FR");
    expect(block(body, "1")).toContain("<title>Red Dress by Acme</title>");
    expect(block(body, "1")).toContain("Edited by hand");
  });
});

describe("feed URL: marketplaces and custom feeds follow the plan", () => {
  const meta = { channels: { meta: { enabled: true, utm: { source: "facebook", medium: "cpc", campaign: "feedsync" } } } };

  it("serves a marketplace to a plan that includes it, with the channel's UTM tags", async () => {
    await resetDb({ items, settings: { ...meta, billing: { plan: "grow" } } });
    const { res, body } = await get("?channel=meta");
    expect(res.status).toBe(200);
    expect(block(body, "1")).toContain("utm_source=facebook");
    expect(block(body, "1")).toContain("utm_medium=cpc");
  });

  it("refuses a marketplace on the Free plan (402)", async () => {
    await resetDb({ items, settings: { ...meta, billing: { plan: "free" } } });
    expect((await get("?channel=meta")).res.status).toBe(402);
  });

  it("answers 410 for a marketplace that is switched off, and 404 for an unknown channel", async () => {
    await resetDb({ items, settings: { billing: { plan: "plus" } } });
    expect((await get("?channel=meta")).res.status).toBe(410);
    expect((await get("?channel=nope")).res.status).toBe(404);
  });

  it("serves only as many marketplaces as the plan allows, in the app's channel order", async () => {
    const settings = parseFeedSettings({ channels: { meta: { enabled: true }, microsoft: { enabled: true }, pinterest: { enabled: true } } });
    expect(allowedChannels(settings, PLANS.grow.limits)).toEqual(["meta", "microsoft"]);
    expect(allowedChannels(settings, PLANS.free.limits)).toEqual([]);
    expect(allowedChannels(settings, PLANS.plus.limits)).toEqual(["meta", "microsoft", "pinterest"]);
  });

  const custom = { id: "custom01", name: "Sheet", format: "csv", columns: [{ field: "title", name: "Name" }, { field: "price", name: "Cost" }] };

  it("serves a CSV custom feed with its own columns on a plan that allows them", async () => {
    await resetDb({ items, settings: { customFeeds: [custom], billing: { plan: "advanced" } } });
    const { res, body } = await get("?feed=custom01", "csv");
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toContain("text/csv");
    expect(body.split("\r\n").slice(0, 2)).toEqual(["Name,Cost", "Red Dress - S,29.99 USD"]);
  });

  it("falls back to the standard columns when the plan has no custom columns", async () => {
    await resetDb({ items, settings: { customFeeds: [custom], billing: { plan: "grow" } } });
    const { body } = await get("?feed=custom01", "csv");
    expect(body.startsWith(CSV_HEADER.replace("\uFEFF", ""))).toBe(true);
  });

  it("refuses a custom feed over the plan's limit (402) and on the Free plan", async () => {
    const two = [custom, { ...custom, id: "custom02" }];
    await resetDb({ items, settings: { customFeeds: two, billing: { plan: "grow" } } });
    expect((await get("?feed=custom01", "csv")).res.status).toBe(200);
    expect((await get("?feed=custom02", "csv")).res.status).toBe(402);
    await resetDb({ items, settings: { customFeeds: [custom], billing: { plan: "free" } } });
    expect((await get("?feed=custom01", "csv")).res.status).toBe(402);
  });

  it("gives the owner's stores everything, whatever the cached plan", async () => {
    vi.stubEnv("FREE_SHOPS", "other.myshopify.com, TEST-SHOP.myshopify.com");
    try {
      await resetDb({ items, settings: { ...meta, billing: { plan: "free" } } });
      expect((await get("?channel=meta")).res.status).toBe(200);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("logs a platform's read of its feed, at most once every ten minutes", async () => {
    await resetDb({ items });
    await recordFeedFetch("test-shop.myshopify.com", "log-test");
    await recordFeedFetch("test-shop.myshopify.com", "log-test");
    expect(state.activity.filter((a) => a.type === "fetch" && a.name === "log-test")).toHaveLength(1);
  });
});
