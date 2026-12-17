import { DEFAULT_FEED_SETTINGS, type FeedSettings } from "./settings.js";
import { productLink } from "./integrations.js";
import { blockedCountries } from "./powertools.js";
import { applyApparelDefaults } from "./apparel.js";
import type { FeedContext, Filter, GoogleItem, ShopifyProduct, ShopifyVariant } from "./types.js";

export function stripHtml(html = ""): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

export function lastId(gid: string): string {
  return gid.split("/").pop() ?? gid;
}

function opt(v: ShopifyVariant, ...names: string[]): string | undefined {
  const found = v.selectedOptions?.find((o) => names.includes(o.name.toLowerCase()));
  return found?.value;
}

export function passesFilter(p: ShopifyProduct, v: ShopifyVariant, f: Filter): boolean {
  if (p.status && p.status !== "ACTIVE") return false;
  if (f.includeCollections?.length && !p.collections?.some((c) => f.includeCollections!.includes(c))) return false;
  if (f.excludeTags?.length && p.tags?.some((t) => f.excludeTags!.includes(t))) return false;
  if (f.excludeVendors?.length && p.vendor && f.excludeVendors.includes(p.vendor)) return false;
  const price = Number(v.price);
  if (f.minPrice !== undefined && price < f.minPrice) return false;
  if (f.maxPrice !== undefined && price > f.maxPrice) return false;
  if (f.excludeOutOfStock && !isInStock(v)) return false;
  return true;
}

function isInStock(v: ShopifyVariant): boolean {
  if (v.availableForSale !== undefined) return v.availableForSale;
  return (v.inventoryQuantity ?? 0) > 0;
}

const fmt = (n: string, cur: string) => `${Number(n).toFixed(2)} ${cur}`;

/** "Red / M" from a variant's options; empty for the single "Default Title" variant. */
function variantLabel(v: ShopifyVariant): string {
  return (v.selectedOptions ?? [])
    .map((o) => o.value)
    .filter((value) => value && value !== "Default Title")
    .join(" / ");
}

function withUtm(url: string, utm: FeedSettings["utm"]): string {
  const params = new URLSearchParams();
  if (utm.source) params.set("utm_source", utm.source);
  if (utm.medium) params.set("utm_medium", utm.medium);
  if (utm.campaign) params.set("utm_campaign", utm.campaign);
  const query = params.toString();
  if (!query) return url;
  return `${url}${url.includes("?") ? "&" : "?"}${query}`;
}

/**
 * The same Shopify file can come back as different URLs (`?v=` version, http vs https), so
 * images are compared without protocol and query string.
 */
function imageKey(url: string) {
  return url.replace(/^https?:/, "").split("?")[0];
}

/** One Shopify product -> one Google item per variant. */
export function mapProduct(p: ShopifyProduct, ctx: FeedContext, filter: Filter = {}): GoogleItem[] {
  const settings = ctx.settings ?? DEFAULT_FEED_SETTINGS;
  const groupId = lastId(p.id);
  const items: GoogleItem[] = [];
  // Computed once per product; every variant shares the same strings.
  const seoDescription = settings.descriptionSource === "seo" ? (p.seoDescription ?? "").trim() : "";
  const description = (seoDescription || stripHtml(p.descriptionHtml)).slice(0, 5000);
  const baseTitle = (settings.titleSource === "seo" && p.seoTitle?.trim()) || p.title;
  const productImages = p.images ?? [];
  const excludedCountries = blockedCountries(settings.blocklist, p);
  const preferred = productImages[settings.imagePosition - 1] ?? productImages[0];

  for (const v of p.variants) {
    if (!passesFilter(p, v, filter)) continue;

    const compare = v.compareAtPrice && Number(v.compareAtPrice) > Number(v.price);
    // A variant's own image wins; otherwise the merchant's preferred product image.
    const main = v.image ?? preferred;
    // Additional images: never the main one, never the same file twice.
    const seen = new Set(main ? [imageKey(main)] : []);
    const rest = productImages.filter((src) => {
      const key = imageKey(src);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    const inStock = isInStock(v);
    const label = settings.variantInTitle ? variantLabel(v) : "";

    const item: GoogleItem = {
      id: lastId(v.id),
      item_group_id: groupId,
      title: (label ? `${baseTitle} - ${label}` : baseTitle).slice(0, 150),
      description,
      link: withUtm(
        productLink(settings.integrations, ctx.shopDomain, {
          handle: p.handle,
          productId: groupId,
          variantId: lastId(v.id),
          hasVariants: p.variants.length > 1,
        }),
        settings.utm,
      ),
      image_link: main ?? "",
      additional_image_link: rest.slice(0, 10),
      availability: inStock ? "in_stock" : "out_of_stock",
      price: fmt(compare ? v.compareAtPrice! : v.price, ctx.currency),
      sale_price: compare ? fmt(v.price, ctx.currency) : undefined,
      brand: p.vendor,
      gtin: v.barcode ?? undefined,
      mpn: v.sku ?? undefined,
      condition: "new",
      product_type: p.productType,
      google_product_category: p.googleCategory,
      color: opt(v, "color", "colour"),
      size: opt(v, "size"),
      material: opt(v, "material"),
      // Shopify cart permalink: adds the variant and opens checkout. {id} is filled in by Google.
      checkout_link_template:
        settings.checkoutLink && inStock ? `https://${ctx.shopDomain}/cart/{id}:1` : undefined,
    };
    const { min: minDays, max: maxDays } = settings.handlingDays;
    if (minDays !== null) item.min_handling_time = String(minDays);
    if (maxDays !== null) item.max_handling_time = String(maxDays);
    // metafield overrides: metafields keyed by google attribute name (e.g. gender, age_group)
    if (excludedCountries.length) item.shopping_ads_excluded_country = excludedCountries;
    // Variant values win over product values.
    for (const [k, val] of Object.entries({ ...p.metafields, ...v.metafields })) if (val) item[k] = val;
    // Clothing defaults fill only what Shopify and metafields left empty; rules run after and can change them.
    items.push(applyApparelDefaults(item, settings.apparel));
  }
  return items;
}
