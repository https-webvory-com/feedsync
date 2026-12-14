import { describe, expect, it } from "vitest";
import { DEFAULT_FEED_SETTINGS, cleanFeedLabel, countWords, feedLabelFor, parseFeedSettings } from "./index";

describe("parseFeedSettings", () => {
  it("gives the defaults for missing, empty or broken input", () => {
    expect(parseFeedSettings(undefined)).toEqual(DEFAULT_FEED_SETTINGS);
    expect(parseFeedSettings("")).toEqual(DEFAULT_FEED_SETTINGS);
    expect(parseFeedSettings("{not json")).toEqual(DEFAULT_FEED_SETTINGS);
    expect(parseFeedSettings("[]")).toEqual(DEFAULT_FEED_SETTINGS);
    expect(parseFeedSettings(42)).toEqual(DEFAULT_FEED_SETTINGS);
  });

  it("reads JSON text and objects the same way", () => {
    const s = { targetCountries: ["CA"], refresh: "daily" };
    expect(parseFeedSettings(JSON.stringify(s))).toEqual(parseFeedSettings(s));
  });

  it("cleans target countries: upper case, valid codes, no repeats, up to 50", () => {
    expect(parseFeedSettings({ targetCountries: ["us", "CA", "ca", "USA", "1x", ""] }).targetCountries).toEqual(["US", "CA"]);
    expect(parseFeedSettings({ targetCountries: ["xxx"] }).targetCountries).toEqual(["US"]);
    const many = Array.from({ length: 300 }, (_, i) => String.fromCharCode(65 + Math.floor(i / 26) % 26) + String.fromCharCode(65 + (i % 26)));
    expect(parseFeedSettings({ targetCountries: many }).targetCountries).toHaveLength(50);
  });

  it("accepts only known values for choices", () => {
    const s = parseFeedSettings({ refresh: "weekly", titleSource: "x", descriptionSource: "seo", newProducts: "out", language: "english" });
    expect(s).toMatchObject({ refresh: "on_change", titleSource: "product", descriptionSource: "seo", newProducts: "out", language: "en" });
  });

  it("keeps the image position between 1 and 10", () => {
    expect(parseFeedSettings({ imagePosition: 3 }).imagePosition).toBe(3);
    expect(parseFeedSettings({ imagePosition: 0 }).imagePosition).toBe(1);
    expect(parseFeedSettings({ imagePosition: 11 }).imagePosition).toBe(1);
    expect(parseFeedSettings({ imagePosition: "4" }).imagePosition).toBe(4);
  });

  it("trims and limits UTM values", () => {
    const s = parseFeedSettings({ utm: { source: "  google ", medium: 5, campaign: "x".repeat(300) } });
    expect(s.utm.source).toBe("google");
    expect(s.utm.medium).toBe("");
    expect(s.utm.campaign).toHaveLength(100);
  });

  it("only turns flags on for a real true", () => {
    expect(parseFeedSettings({ checkoutLink: "yes", paused: 1 })).toMatchObject({ checkoutLink: false, paused: false });
    expect(parseFeedSettings({ checkoutLink: true, paused: true })).toMatchObject({ checkoutLink: true, paused: true });
    expect(parseFeedSettings({ rulesEnabled: false }).rulesEnabled).toBe(false);
  });

  it("keeps feed labels for target countries only", () => {
    const s = parseFeedSettings({ targetCountries: ["US"], feedLabels: { US: "main-us", CA: "ca" } });
    expect(s.feedLabels).toEqual({ US: "MAIN-US" });
  });

  it("drops blocklist countries that are not targets, and rules left with none", () => {
    const s = parseFeedSettings({
      targetCountries: ["US", "CA"],
      blocklist: [
        { countries: ["CA", "FR"], collections: ["a"], productTypes: [] },
        { countries: ["FR"], collections: [], productTypes: [] },
      ],
    });
    expect(s.blocklist).toHaveLength(1);
    expect(s.blocklist[0].countries).toEqual(["CA"]);
  });

  it("limits the billing cache to known plans", () => {
    expect(parseFeedSettings({ billing: { plan: "plus", period: "yearly" } }).billing).toMatchObject({ plan: "plus", period: "yearly" });
    expect(parseFeedSettings({ billing: { plan: "owner" } }).billing.plan).toBe("free");
    expect(parseFeedSettings({ billing: { plan: "plus", subscriptionId: "x".repeat(300) } }).billing.subscriptionId).toBeUndefined();
  });

  it("keeps handling days within 0..30 or null", () => {
    expect(parseFeedSettings({ handlingDays: { min: 2, max: 5 } }).handlingDays).toEqual({ min: 2, max: 5 });
    const bad = parseFeedSettings({ handlingDays: { min: -1, max: 99 } }).handlingDays;
    expect(bad.min === null || bad.min >= 0).toBe(true);
    expect(bad.max === null || bad.max <= 30).toBe(true);
  });

  it("does not change when parsed twice", () => {
    const once = parseFeedSettings({ targetCountries: ["ca", "us"], refresh: "hourly", utm: { source: " a " }, channels: { meta: { enabled: true } } });
    expect(parseFeedSettings(once)).toEqual(once);
  });
});

describe("feed labels and words", () => {
  it("cleans a feed label to A-Z, 0-9, - and _, up to 20 characters", () => {
    expect(cleanFeedLabel("my label!")).toBe("MYLABEL");
    expect(cleanFeedLabel("a".repeat(30))).toHaveLength(20);
  });

  it("uses the country code when a country has no label", () => {
    expect(feedLabelFor({ feedLabels: { US: "MAIN" } }, "US")).toBe("MAIN");
    expect(feedLabelFor({ feedLabels: {} }, "CA")).toBe("CA");
  });

  it("counts words", () => {
    expect(countWords("  one two   three ")).toBe(3);
    expect(countWords("")).toBe(0);
  });
});
