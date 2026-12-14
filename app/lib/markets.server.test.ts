import { describe, expect, it } from "vitest";
import { localCountriesWanted, localLink, marketRoot, marketsGranted, packLocalPrices, priceText, localPriceSummary } from "./markets.server";
import { gunzipJson } from "./gzip.server";

describe("priceText", () => {
  it("sends one price, or the compare-at price with the price as sale price", () => {
    expect(priceText("10", null, "CAD")).toEqual(["10.00 CAD"]);
    expect(priceText("10", "15", "CAD")).toEqual(["15.00 CAD", "10.00 CAD"]);
    expect(priceText("10", "10", "CAD")).toEqual(["10.00 CAD"]);
    expect(priceText("10", "5", "CAD")).toEqual(["10.00 CAD"]);
  });
});

describe("market URLs", () => {
  it("has no market root when it is the store's own URL", () => {
    expect(marketRoot("https://shop.com/", "https://shop.com")).toBeNull();
    expect(marketRoot(null, "https://shop.com")).toBeNull();
  });

  it("uses a market's subfolder or domain without the trailing slash", () => {
    expect(marketRoot("https://shop.com/en-ca/", "https://shop.com")).toBe("https://shop.com/en-ca");
    expect(marketRoot("https://shop.ca", "https://shop.com")).toBe("https://shop.ca");
  });

  it("moves links on the store's own domain, and only those", () => {
    expect(localLink("https://shop.com/products/a?variant=1", "https://shop.com", "https://shop.com/en-ca")).toBe("https://shop.com/en-ca/products/a?variant=1");
    expect(localLink("https://shop.com/products/a", "https://shop.com", null)).toBe("https://shop.com/products/a");
    expect(localLink("https://headless.io/p/a", "https://shop.com", "https://shop.com/en-ca")).toBe("https://headless.io/p/a");
  });
});

describe("local price settings", () => {
  it("wants local prices for every target country except those set to the store currency", () => {
    const s = { targetCountries: ["US", "CA", "GB"], power: { currency: { GB: "store" as const, CA: "local" as const }, multiLanguage: false, languages: {}, localInventory: false } };
    expect(localCountriesWanted(s)).toEqual(["US", "CA"]);
  });

  it("needs the read_markets scope", () => {
    expect(marketsGranted(["read_products", "read_markets"])).toBe(true);
    expect(marketsGranted(["read_products"])).toBe(false);
  });

  it("stores nothing when no country has local data, and summarises what it stores", () => {
    expect(packLocalPrices(null)).toBeNull();
    expect(packLocalPrices({ base: "https://shop.com", countries: {} })).toBeNull();
    const data = { base: "https://shop.com", countries: { CA: { currency: "CAD", root: "https://shop.com/en-ca", items: { "1": ["1.00 CAD"] as [string] } } } };
    expect(gunzipJson(packLocalPrices(data), null)).toEqual(data);
    expect(localPriceSummary(data)).toEqual({ CA: { currency: "CAD", items: 1, url: "https://shop.com/en-ca" } });
    expect(localPriceSummary(null)).toEqual({});
  });
});
