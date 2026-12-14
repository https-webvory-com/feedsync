import { describe, expect, it } from "vitest";
import {
  CHANNEL_IDS,
  DEFAULT_CHANNELS,
  channelIds,
  cleanColumnName,
  defaultChannel,
  feedCountries,
  parseChannelSettings,
  parseChannels,
  parseColumns,
  parseCustomFeed,
  parseCustomFeeds,
  withChannelUtm,
} from "./index";

describe("channels", () => {
  it("starts with only Google on, and the others tagged with their own UTM source", () => {
    expect(DEFAULT_CHANNELS.google.enabled).toBe(true);
    expect(CHANNEL_IDS.filter((id) => id !== "google").every((id) => !DEFAULT_CHANNELS[id].enabled)).toBe(true);
    expect(defaultChannel("meta").utm).toEqual({ source: "facebook", medium: "cpc", campaign: "feedsync" });
    expect(defaultChannel("google").utm).toEqual({ source: "", medium: "", campaign: "" });
  });

  it("parses every channel, falling back to the defaults for bad input", () => {
    const all = parseChannels("nope", ["US"]);
    expect(Object.keys(all)).toEqual([...CHANNEL_IDS]);
    expect(parseChannels({ meta: { enabled: true, itemId: "bogus" } }, ["US"]).meta).toMatchObject({ enabled: true, itemId: "same" });
  });

  it("keeps a channel's countries to the store's target countries", () => {
    const s = parseChannelSettings({ countries: ["US", "FR"] }, defaultChannel("meta"), ["US", "CA"]);
    expect(s.countries).toEqual(["US"]);
  });

  it("gives a feed its own countries, or the first target country", () => {
    expect(feedCountries({ countries: ["CA"] }, ["US", "CA"])).toEqual(["CA"]);
    expect(feedCountries({ countries: [] }, ["US", "CA"])).toEqual(["US"]);
  });
});

describe("custom feeds", () => {
  const valid = { id: "abc123def", name: "My feed", format: "csv", columns: [{ field: "title", name: "Name" }] };

  it("needs a valid id and a name", () => {
    expect(parseCustomFeed(valid, ["US"])).toMatchObject({ id: "abc123def", name: "My feed", format: "csv" });
    expect(parseCustomFeed({ ...valid, id: "A B" }, ["US"])).toBeNull();
    expect(parseCustomFeed({ ...valid, name: " " }, ["US"])).toBeNull();
    expect(parseCustomFeed(null, ["US"])).toBeNull();
  });

  it("defaults to XML", () => {
    expect(parseCustomFeed({ ...valid, format: "pdf" }, ["US"])?.format).toBe("xml");
  });

  it("drops repeated ids and keeps up to 20 feeds", () => {
    expect(parseCustomFeeds([valid, valid], ["US"])).toHaveLength(1);
    const many = Array.from({ length: 30 }, (_, i) => ({ ...valid, id: `feed${String(i).padStart(4, "0")}` }));
    expect(parseCustomFeeds(many, ["US"])).toHaveLength(20);
    expect(parseCustomFeeds("nope", ["US"])).toEqual([]);
  });
});

describe("custom columns", () => {
  it("cleans a column name to something that works as a CSV header and an XML tag", () => {
    expect(cleanColumnName("Product Name!")).toBe("Product_Name");
    expect(cleanColumnName("1st")).toBe("_1st");
    expect(cleanColumnName("")).toBe("");
    expect(cleanColumnName(5)).toBe("");
  });

  it("keeps known fields, drops unknown ones and repeated names, and names a column after its field by default", () => {
    const cols = parseColumns([
      { field: "title", name: "Name" },
      { field: "title", name: "Name" },
      { field: "price" },
      { field: "not_a_field", name: "x" },
    ]);
    expect(cols).toEqual([
      { field: "title", name: "Name" },
      { field: "price", name: "price" },
    ]);
  });

  it("keeps up to 40 columns", () => {
    expect(parseColumns(Array.from({ length: 60 }, (_, i) => ({ field: "title", name: `c${i}` })))).toHaveLength(40);
  });
});

describe("withChannelUtm", () => {
  it("sets the channel's tags, replacing the ones already on the link", () => {
    const out = new URL(withChannelUtm("https://s.com/p?utm_source=old&x=1", { source: "facebook", medium: "cpc", campaign: "" }));
    expect(out.searchParams.get("utm_source")).toBe("facebook");
    expect(out.searchParams.get("utm_medium")).toBe("cpc");
    expect(out.searchParams.get("x")).toBe("1");
    expect(out.searchParams.has("utm_campaign")).toBe(false);
  });

  it("leaves the link alone without tags or when it isn't a URL", () => {
    expect(withChannelUtm("https://s.com/p", { source: "", medium: "", campaign: "" })).toBe("https://s.com/p");
    expect(withChannelUtm("not a url", { source: "a", medium: "", campaign: "" })).toBe("not a url");
  });
});

describe("channelIds", () => {
  const raw = { variantId: "100", productId: "9", sku: "SKU-A", gtin: "111" };
  const current = { id: "feed-id", item_group_id: "feed-group" };
  // `null` = the Shopify ids are unknown.
  const ids = (s: Parameters<typeof channelIds>[2], r: typeof raw | null = raw, used = new Set<string>()) =>
    channelIds(current, r ?? undefined, s, "US", used);

  it("keeps the Google feed's ids with 'same'", () => {
    expect(ids({ itemId: "same", groupId: "same" })).toEqual(current);
  });

  it("builds ids from the Shopify ids", () => {
    expect(ids({ itemId: "shopify", groupId: "shopify" })).toEqual({ id: "shopify_US_9_100", item_group_id: "shopify_US_9" });
    expect(ids({ itemId: "product_variant", groupId: "product" })).toEqual({ id: "9_100", item_group_id: "9" });
    expect(ids({ itemId: "sku", groupId: "same" }).id).toBe("SKU-A");
    expect(ids({ itemId: "barcode", groupId: "same" }).id).toBe("111");
  });

  it("falls back to the variant id without a SKU or barcode", () => {
    expect(ids({ itemId: "sku", groupId: "same" }, { ...raw, sku: "" as string }).id).toBe("100");
  });

  it("keeps the feed's own ids when the Shopify ids are unknown", () => {
    expect(ids({ itemId: "shopify", groupId: "shopify" }, null)).toEqual(current);
  });

  it("keeps ids unique across the feed", () => {
    const used = new Set<string>();
    const first = ids({ itemId: "sku", groupId: "same" }, raw, used);
    const second = ids({ itemId: "sku", groupId: "same" }, { ...raw, variantId: "101" }, used);
    expect(first.id).toBe("SKU-A");
    expect(second.id).toBe("101");
  });
});
