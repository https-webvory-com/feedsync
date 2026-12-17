import { describe, expect, it } from "vitest";
import {
  applyApparelDefaults,
  applyIdentifierExists,
  isApparel,
  normalizeApparel,
  parseApparel,
  requiresApparel,
} from "./apparel";
import { applyOverrides } from "./powertools";
import { itemXml } from "./xml";
import { buildFeed } from "./index";
import { parseFeedSettings } from "./settings";
import { item, product, variant } from "../../test/fixtures";

const dresses = { gender: "female", ageGroup: "adult", sizeSystem: "US", sizeTypes: ["petite"] } as const;

describe("apparel attributes", () => {
  it("knows clothing from the Google category, product type or title", () => {
    expect(isApparel(item({ google_product_category: "2271", product_type: "", title: "Style 1042" }))).toBe(true);
    expect(isApparel(item({ google_product_category: "", product_type: "Dresses", title: "Style 1042" }))).toBe(true);
    expect(isApparel(item({ google_product_category: "", product_type: "", title: "Sequin evening gown" }))).toBe(true);
    expect(isApparel(item({ google_product_category: "2169", product_type: "Mugs", title: "Laptop stand and tablecloth" }))).toBe(false);
  });

  it("fills only empty clothing values with the defaults", () => {
    const filled = applyApparelDefaults(item({ gender: undefined, age_group: "kids" }), { ...dresses, sizeTypes: ["petite"] });
    expect(filled).toMatchObject({ gender: "female", age_group: "kids", size_system: "US", size_type: "petite" });
    const mug = item({ google_product_category: "2169", product_type: "Mugs", title: "Ceramic mug", gender: undefined });
    expect(applyApparelDefaults(mug, { ...dresses, sizeTypes: [] }).gender).toBeUndefined();
  });

  it("turns common spellings into Google's values", () => {
    const n = normalizeApparel(
      item({ gender: "Women's", age_group: "Adults", color: "Navy Blue, White", size: "N/A", size_system: "gb", size_type: "Petite / Plus", identifier_exists: "FALSE" }),
    );
    expect(n).toMatchObject({ gender: "female", age_group: "adult", color: "Navy Blue/White", size_system: "UK", size_type: "petite,plus", identifier_exists: "no" });
    expect(n.size).toBeUndefined();
    expect(normalizeApparel(item({ size_system: "MX" })).size_system).toBe("MEX");
    // Unknown values stay so the health check can flag them.
    expect(normalizeApparel(item({ gender: "teen girls only" })).gender).toBe("teen girls only");
  });

  it("sends identifier_exists = no only when there is no GTIN and no MPN", () => {
    expect(applyIdentifierExists(item({ gtin: undefined, mpn: undefined }), "auto").identifier_exists).toBe("no");
    expect(applyIdentifierExists(item({ gtin: undefined }), "auto").identifier_exists).toBeUndefined();
    expect(applyIdentifierExists(item({ gtin: undefined, mpn: undefined }), "off").identifier_exists).toBeUndefined();
    expect(applyIdentifierExists(item({ gtin: undefined, mpn: undefined, identifier_exists: "yes" }), "auto").identifier_exists).toBe("yes");
  });

  it("drops an automatic identifier_exists = no when a GTIN is added by hand", () => {
    const [edited] = applyOverrides([item({ gtin: undefined, mpn: undefined, identifier_exists: "no" })], {
      [item().id]: { gtin: "0123456789012" },
    });
    expect(edited.identifier_exists).toBeUndefined();
    const [imported] = applyOverrides([item()], { [item().id]: { gender: "Womens" } });
    expect(imported.gender).toBe("female");
  });

  it("writes each size type as its own XML tag", () => {
    const xml = itemXml(item({ size_type: "petite,plus" }));
    expect(xml).toContain("<g:size_type>petite</g:size_type>");
    expect(xml).toContain("<g:size_type>plus</g:size_type>");
  });

  it("keeps only valid saved defaults", () => {
    expect(parseApparel({ gender: "female", ageGroup: "teen", sizeSystem: "IN", sizeTypes: ["plus", "oversize", "petite", "tall"] })).toEqual({
      gender: "female",
      ageGroup: "",
      sizeSystem: "",
      sizeTypes: ["petite", "plus"],
    });
  });

  it("knows where Google requires clothing attributes", () => {
    expect(requiresApparel(["US"])).toBe(true);
    expect(requiresApparel(["IN", "AE"])).toBe(false);
    expect(requiresApparel(["IN", "GB"])).toBe(true);
  });

  it("runs through the whole pipeline: defaults, rules, identifier and a strict check for the US", () => {
    const settings = parseFeedSettings({ targetCountries: ["US"], apparel: { gender: "female", ageGroup: "adult", sizeSystem: "US" } });
    const p = product({ variants: [variant({ barcode: null, sku: null }), variant({ id: "gid://shopify/ProductVariant/101", selectedOptions: [{ name: "Color", value: "Red" }] })] });
    const rule = { id: "r1", name: "Kids line", enabled: true, conditions: [{ field: "tag", op: "contains" as const, value: "evening" }], actions: [{ field: "age_group", type: "set" as const, value: "Kids" }] };
    const { items, checked } = buildFeed([p], { shopDomain: "shop.example.com", currency: "USD", settings }, { rules: [rule] });
    expect(items[0]).toMatchObject({ gender: "female", age_group: "kids", size_system: "US", identifier_exists: "no" });
    expect(items[1].identifier_exists).toBeUndefined();
    // The second variant has no size: an error where Google requires it.
    expect(checked[1].issues.find((i) => i.code === "missing_size")?.severity).toBe("error");
    expect(checked[0].issues.map((i) => i.code)).not.toContain("missing_identifier");
  });
});
