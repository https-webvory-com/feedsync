import { describe, expect, it } from "vitest";
import { DEFAULT_INTEGRATIONS, cleanHeadlessPath, cleanHeadlessUrl, formatFeedIds, parseIntegrations, productLink } from "./index";
import { item } from "../../test/fixtures";

describe("headless store URLs", () => {
  it.each([
    ["https://Shop.Example.com/", "https://shop.example.com"],
    ["shop.example.com", "https://shop.example.com"],
    ["https://shop.example.com/store/", "https://shop.example.com/store"],
    ["http://shop.example.com", ""],
    ["localhost", ""],
    ["not a url", ""],
    ["", ""],
    [42, ""],
  ])("cleans %j", (input, out) => {
    expect(cleanHeadlessUrl(input)).toBe(out);
  });

  it("keeps a path that starts with / and fixes one that doesn't", () => {
    expect(cleanHeadlessPath("p/{handle}")).toBe("/p/{handle}");
    expect(cleanHeadlessPath("/p/{handle}")).toBe("/p/{handle}");
    expect(cleanHeadlessPath("")).toBe(DEFAULT_INTEGRATIONS.headlessPath);
  });
});

describe("productLink", () => {
  const ids = { handle: "red dress", productId: "9", variantId: "100", hasVariants: true };

  it("links to the Shopify store, with the variant only when there are several", () => {
    expect(productLink(DEFAULT_INTEGRATIONS, "shop.com", ids)).toBe("https://shop.com/products/red dress?variant=100");
    expect(productLink(DEFAULT_INTEGRATIONS, "shop.com", { ...ids, hasVariants: false })).toBe("https://shop.com/products/red dress");
  });

  it("links to a headless store with the path template filled in", () => {
    const s = { headlessUrl: "https://shop.example.com", headlessPath: "/p/{handle}/{product_id}" };
    expect(productLink(s, "shop.com", ids)).toBe("https://shop.example.com/p/red%20dress/9?variant=100");
  });

  it("does not repeat the variant when the path already has it", () => {
    const s = { headlessUrl: "https://shop.example.com", headlessPath: "/p/{variant_id}" };
    expect(productLink(s, "shop.com", ids)).toBe("https://shop.example.com/p/100");
  });
});

describe("formatFeedIds", () => {
  const items = [
    item({ id: "100", item_group_id: "9", mpn: "SKU-A", gtin: "111" }),
    item({ id: "101", item_group_id: "9", mpn: "SKU-B", gtin: undefined }),
  ];

  it("returns the items untouched for the default formats", () => {
    expect(formatFeedIds(items, DEFAULT_INTEGRATIONS, "US")).toBe(items);
  });

  it("builds Shopify channel style ids with the country", () => {
    const out = formatFeedIds(items, { itemId: "shopify", groupId: "shopify" }, "US");
    expect(out[0].id).toBe("shopify_US_9_100");
    expect(out[0].item_group_id).toBe("shopify_US_9");
  });

  it("uses the SKU, falling back to the variant id", () => {
    const out = formatFeedIds([...items, item({ id: "102", mpn: undefined })], { itemId: "sku", groupId: "product" }, "US");
    expect(out.map((i) => i.id)).toEqual(["SKU-A", "SKU-B", "102"]);
  });

  it("falls back to the variant id when a value repeats, so ids stay unique", () => {
    const dup = [item({ id: "100", mpn: "SAME" }), item({ id: "101", mpn: "SAME" })];
    const out = formatFeedIds(dup, { itemId: "sku", groupId: "product" }, "US");
    expect(out.map((i) => i.id)).toEqual(["SAME", "101"]);
  });

  it("uses the barcode, or the first SKU of the product as the group id", () => {
    expect(formatFeedIds(items, { itemId: "barcode", groupId: "product" }, "US").map((i) => i.id)).toEqual(["111", "101"]);
    expect(formatFeedIds(items, { itemId: "variant", groupId: "sku" }, "US").map((i) => i.item_group_id)).toEqual(["SKU-A", "SKU-A"]);
  });

  it("builds product_variant ids", () => {
    expect(formatFeedIds(items, { itemId: "product_variant", groupId: "product" }, "US")[0].id).toBe("9_100");
  });
});

describe("parseIntegrations", () => {
  it("falls back to defaults for missing or invalid values", () => {
    expect(parseIntegrations(null)).toEqual(DEFAULT_INTEGRATIONS);
    const s = parseIntegrations({ itemId: "nope", groupId: 5, reviewsApp: "unknown", headlessUrl: "http://bad" });
    expect(s).toMatchObject({ itemId: "variant", groupId: "product", reviewsApp: "", headlessUrl: "" });
  });

  it("keeps valid values and leaves Flow on unless it is switched off", () => {
    expect(parseIntegrations({ itemId: "sku", reviewsApp: "judgeme" })).toMatchObject({ itemId: "sku", reviewsApp: "judgeme", flowEnabled: true });
    expect(parseIntegrations({ flowEnabled: false }).flowEnabled).toBe(false);
  });
});
