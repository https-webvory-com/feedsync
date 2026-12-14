import { describe, expect, it } from "vitest";
import { DEFAULT_FEED_SETTINGS, mapProduct, parseFeedSettings, type FeedContext } from "./index";
import { product, variant } from "../../test/fixtures";

const ctx = (settings: Partial<ReturnType<typeof parseFeedSettings>> = {}): FeedContext => ({
  shopDomain: "shop.example.com",
  currency: "USD",
  settings: { ...DEFAULT_FEED_SETTINGS, ...settings },
});

describe("mapProduct", () => {
  it("makes one item per variant with Shopify ids", () => {
    const items = mapProduct(
      product({ variants: [variant(), variant({ id: "gid://shopify/ProductVariant/101", selectedOptions: [{ name: "Size", value: "M" }] })] }),
      ctx(),
    );
    expect(items.map((i) => i.id)).toEqual(["100", "101"]);
    expect(items.every((i) => i.item_group_id === "9")).toBe(true);
  });

  it("formats the price as '29.99 USD' and has no sale price without a compare-at price", () => {
    const [i] = mapProduct(product(), ctx());
    expect(i.price).toBe("29.99 USD");
    expect(i.sale_price).toBeUndefined();
  });

  it("sends the compare-at price as price and the price as sale_price", () => {
    const [i] = mapProduct(product({ variants: [variant({ price: "20", compareAtPrice: "30" })] }), ctx());
    expect(i.price).toBe("30.00 USD");
    expect(i.sale_price).toBe("20.00 USD");
  });

  it("ignores a compare-at price that is not higher", () => {
    const [i] = mapProduct(product({ variants: [variant({ price: "20", compareAtPrice: "20" })] }), ctx());
    expect(i.price).toBe("20.00 USD");
    expect(i.sale_price).toBeUndefined();
  });

  it("adds the variant to the link only when there are several", () => {
    const [one] = mapProduct(product(), ctx());
    expect(one.link).toBe("https://shop.example.com/products/red-evening-dress");
    const two = mapProduct(product({ variants: [variant(), variant({ id: "gid://shopify/ProductVariant/101" })] }), ctx());
    expect(two[1].link).toBe("https://shop.example.com/products/red-evening-dress?variant=101");
  });

  it("adds UTM tags to the link", () => {
    const [i] = mapProduct(product(), ctx({ utm: { source: "google", medium: "cpc", campaign: "spring" } }));
    expect(i.link).toContain("utm_source=google");
    expect(i.link).toContain("utm_medium=cpc");
    expect(i.link).toContain("utm_campaign=spring");
  });

  it("puts the variant options in the title, or not on request", () => {
    const [withLabel] = mapProduct(product(), ctx());
    expect(withLabel.title).toBe("Red Evening Dress - Red / S");
    const [plain] = mapProduct(product(), ctx({ variantInTitle: false }));
    expect(plain.title).toBe("Red Evening Dress");
  });

  it("does not add 'Default Title' to the title", () => {
    const [i] = mapProduct(product({ variants: [variant({ selectedOptions: [{ name: "Title", value: "Default Title" }] })] }), ctx());
    expect(i.title).toBe("Red Evening Dress");
  });

  it("limits the title to 150 characters", () => {
    const [i] = mapProduct(product({ title: "x".repeat(200) }), ctx());
    expect(i.title.length).toBe(150);
  });

  it("uses the SEO title and description when chosen, falling back to the product's", () => {
    const seo = ctx({ titleSource: "seo", descriptionSource: "seo", variantInTitle: false });
    const [a] = mapProduct(product({ seoTitle: "SEO Dress", seoDescription: "SEO text" }), seo);
    expect([a.title, a.description]).toEqual(["SEO Dress", "SEO text"]);
    const [b] = mapProduct(product({ seoTitle: " ", seoDescription: "" }), seo);
    expect(b.title).toBe("Red Evening Dress");
    expect(b.description).toContain("lovely evening dress");
  });

  it("strips HTML from the description", () => {
    const [i] = mapProduct(product({ descriptionHtml: "<p>Soft&nbsp;&amp; <b>warm</b></p>" }), ctx());
    expect(i.description).toBe("Soft & warm");
  });

  it("reports availability", () => {
    expect(mapProduct(product({ variants: [variant({ availableForSale: false })] }), ctx())[0].availability).toBe("out_of_stock");
    expect(mapProduct(product({ variants: [variant({ availableForSale: undefined, inventoryQuantity: 3 })] }), ctx())[0].availability).toBe("in_stock");
  });

  it("picks the preferred image, then the other images without repeats", () => {
    const [i] = mapProduct(product(), ctx({ imagePosition: 2 }));
    expect(i.image_link).toBe("https://cdn.example/b.jpg");
    expect(i.additional_image_link).toEqual(["https://cdn.example/a.jpg", "https://cdn.example/c.jpg"]);
  });

  it("lets a variant's own image win and treats ?v= versions as the same file", () => {
    const [i] = mapProduct(
      product({ images: ["https://cdn.example/a.jpg?v=1", "https://cdn.example/b.jpg"], variants: [variant({ image: "https://cdn.example/a.jpg?v=2" })] }),
      ctx(),
    );
    expect(i.image_link).toBe("https://cdn.example/a.jpg?v=2");
    expect(i.additional_image_link).toEqual(["https://cdn.example/b.jpg"]);
  });

  it("sends at most 10 additional images", () => {
    const images = Array.from({ length: 15 }, (_, n) => `https://cdn.example/${n}.jpg`);
    expect(mapProduct(product({ images }), ctx())[0].additional_image_link).toHaveLength(10);
  });

  it("maps color, size, brand, identifiers and category", () => {
    const [i] = mapProduct(product(), ctx());
    expect(i).toMatchObject({ color: "Red", size: "S", brand: "Acme", gtin: "0123456789012", mpn: "RD-S", google_product_category: "2271", condition: "new" });
  });

  it("lets variant metafields win over product metafields", () => {
    const [i] = mapProduct(
      product({ metafields: { gender: "male", material: "silk" }, variants: [variant({ metafields: { gender: "female" } })] }),
      ctx(),
    );
    expect(i.gender).toBe("female");
    expect(i.material).toBe("silk");
  });

  it("adds handling times and the checkout link template when set", () => {
    const [i] = mapProduct(product(), ctx({ handlingDays: { min: 1, max: 3 }, checkoutLink: true }));
    expect([i.min_handling_time, i.max_handling_time]).toEqual(["1", "3"]);
    expect(i.checkout_link_template).toBe("https://shop.example.com/cart/{id}:1");
    const [out] = mapProduct(product({ variants: [variant({ availableForSale: false })] }), ctx({ checkoutLink: true }));
    expect(out.checkout_link_template).toBeUndefined();
  });

  it("excludes countries from the blocklist", () => {
    const settings = parseFeedSettings({
      targetCountries: ["US", "CA"],
      blocklist: [{ countries: ["CA"], collections: ["new-arrivals"], productTypes: [] }],
    });
    expect(mapProduct(product(), ctx(settings))[0].shopping_ads_excluded_country).toEqual(["CA"]);
    expect(mapProduct(product({ collections: [] }), ctx(settings))[0].shopping_ads_excluded_country).toBeUndefined();
  });
});

describe("mapProduct filters", () => {
  const count = (p: ReturnType<typeof product>, filter: Parameters<typeof mapProduct>[2]) => mapProduct(p, ctx(), filter).length;

  it("leaves out products that are not active", () => {
    expect(count(product({ status: "DRAFT" }), {})).toBe(0);
    expect(count(product({ status: "ARCHIVED" }), {})).toBe(0);
  });

  it("keeps only the chosen collections", () => {
    expect(count(product(), { includeCollections: ["new-arrivals"] })).toBe(1);
    expect(count(product(), { includeCollections: ["clearance"] })).toBe(0);
  });

  it("leaves out tags and vendors", () => {
    expect(count(product(), { excludeTags: ["sale"] })).toBe(0);
    expect(count(product(), { excludeVendors: ["Acme"] })).toBe(0);
    expect(count(product(), { excludeTags: ["other"], excludeVendors: ["Other"] })).toBe(1);
  });

  it("applies a price range", () => {
    expect(count(product(), { minPrice: 30 })).toBe(0);
    expect(count(product(), { maxPrice: 20 })).toBe(0);
    expect(count(product(), { minPrice: 10, maxPrice: 50 })).toBe(1);
  });

  it("can leave out of-stock variants", () => {
    const p = product({ variants: [variant(), variant({ id: "gid://shopify/ProductVariant/101", availableForSale: false })] });
    expect(count(p, { excludeOutOfStock: true })).toBe(1);
    expect(count(p, {})).toBe(2);
  });
});
