import { describe, expect, it } from "vitest";
import { DEFAULT_FEED_SETTINGS, type FeedSettings } from "./feed";
import { gunzipJson } from "./gzip.server";
import { languageRoot, languagesWanted, packTranslations, productText, textHash, translateItem, translationSummary, translationsGranted } from "./translations.server";
import { item } from "../test/fixtures";

const settings = DEFAULT_FEED_SETTINGS;
const p = { title: "Red Dress", descriptionHtml: "<p>A lovely&nbsp;dress</p>", seoTitle: null, seoDescription: null };
const text = productText(p, { title: "Robe rouge", body_html: "<p>Une belle robe</p>" }, settings)!;
const mk = (title: string, description = "A lovely dress") => item({ title, description });

describe("productText", () => {
  it("keeps the original and the translated title and description", () => {
    expect(text).toEqual(["Red Dress", "Robe rouge", textHash("A lovely dress"), "Une belle robe"]);
  });

  it("has nothing to translate without a title or description translation", () => {
    expect(productText(p, { handle: "robe" }, settings)).toBeNull();
    expect(productText(p, {}, settings)).toBeNull();
  });

  it("uses the SEO translations when the feed uses SEO text", () => {
    const seo = { ...settings, titleSource: "seo", descriptionSource: "seo" } as FeedSettings;
    const t = productText(
      { ...p, seoTitle: "Red Dress | Shop", seoDescription: "SEO text" },
      { title: "Robe rouge", meta_title: "Robe rouge | Boutique", meta_description: "Texte SEO" },
      seo,
    )!;
    expect(t[0]).toBe("Red Dress | Shop");
    expect(t[1]).toBe("Robe rouge | Boutique");
    expect(t[3]).toBe("Texte SEO");
  });

  it("limits the translated title to 150 characters", () => {
    expect(productText(p, { title: "x".repeat(200) }, settings)![1]).toHaveLength(150);
  });
});

describe("translateItem", () => {
  it("translates the title and the description", () => {
    const i = mk("Red Dress");
    translateItem(i, text);
    expect([i.title, i.description]).toEqual(["Robe rouge", "Une belle robe"]);
  });

  it("keeps the variant part of a title", () => {
    const i = mk("Red Dress - Red / M");
    translateItem(i, text);
    expect(i.title).toBe("Robe rouge - Red / M");
  });

  it("leaves text a rule, an edit or an import changed", () => {
    const i = mk("Red Dress by Acme", "Edited by hand");
    translateItem(i, text);
    expect([i.title, i.description]).toEqual(["Red Dress by Acme", "Edited by hand"]);
  });

  it("does nothing without a translation", () => {
    const i = mk("Red Dress");
    translateItem(i, undefined);
    expect(i.title).toBe("Red Dress");
  });
});

describe("languagesWanted", () => {
  const s = { ...settings, targetCountries: ["US", "FR", "CA"], language: "en", power: { ...settings.power, multiLanguage: true, languages: { FR: "fr", CA: "fr-CA" } } };

  it("lists the languages other than the store's main one", () => {
    expect(languagesWanted(s, "en")).toEqual({ FR: "fr", CA: "fr-CA" });
    expect(languagesWanted(s, "fr")).toEqual({ US: "en", CA: "fr-CA" });
  });

  it("wants none when Multi-language is off", () => {
    expect(languagesWanted({ ...s, power: { ...s.power, multiLanguage: false } }, "en")).toEqual({});
  });
});

describe("languageRoot", () => {
  const locale = (urls: string[]) => ({ locale: "fr", name: "French", primary: false, urls });
  it("uses the language's URL on the store's own domain", () => {
    expect(languageRoot(locale(["https://other.fr/", "https://shop.com/fr/"]), "https://shop.com")).toBe("https://shop.com/fr");
  });
  it("has none when the store has no separate URL for it", () => {
    expect(languageRoot(locale([]), "https://shop.com")).toBeNull();
    expect(languageRoot(undefined, "https://shop.com")).toBeNull();
    expect(languageRoot(locale(["https://shop.com/"]), "https://shop.com")).toBeNull();
  });
});

describe("textHash and storage", () => {
  it("hashes the same text the same way and different text differently", () => {
    expect(textHash("abc")).toBe(textHash("abc"));
    expect(textHash("abc")).not.toBe(textHash("abd"));
  });

  it("needs both translation scopes", () => {
    expect(translationsGranted(["read_translations", "read_locales"])).toBe(true);
    expect(translationsGranted(["read_translations"])).toBe(false);
  });

  it("stores nothing without countries and summarises what it stores", () => {
    expect(packTranslations(null)).toBeNull();
    expect(packTranslations({ base: "https://shop.com", countries: {}, products: {} })).toBeNull();
    const data = { base: "https://shop.com", countries: { FR: { lang: "fr", root: "https://shop.com/fr" } }, products: { fr: { "9": text, "10": text } } };
    expect(gunzipJson(packTranslations(data), null)).toEqual(data);
    expect(translationSummary(data)).toEqual({ FR: { lang: "fr", products: 2 } });
    expect(translationSummary(null)).toEqual({});
  });
});
