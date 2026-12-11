/**
 * Settings > Integration: headless storefront links, item / group ID formats for review apps,
 * and the Shopify Flow switch. Pure helpers shared by the mapper, the sync and the screens.
 */
import type { GoogleItem } from "./types.js";

export type ItemIdFormat = "variant" | "shopify" | "product_variant" | "sku" | "barcode";
export type GroupIdFormat = "product" | "shopify" | "sku";

export interface IntegrationSettings {
  /** Headless storefront, e.g. "https://shop.example.com". Empty = links go to the Shopify store. */
  headlessUrl: string;
  /** Product path on the headless storefront. Tokens: {handle} {product_id} {variant_id}. */
  headlessPath: string;
  itemId: ItemIdFormat;
  groupId: GroupIdFormat;
  /** Reviews app the ID formats were picked for ("" = none chosen). Display only. */
  reviewsApp: string;
  /** Run our Shopify Flow actions (include / exclude a product). */
  flowEnabled: boolean;
}

export const DEFAULT_INTEGRATIONS: IntegrationSettings = {
  headlessUrl: "",
  headlessPath: "/products/{handle}",
  itemId: "variant",
  groupId: "product",
  reviewsApp: "",
  flowEnabled: true,
};

/** Reviews apps and the ID formats their Google reviews feed matches on. */
export const REVIEWS_APPS: { value: string; label: string; itemId: ItemIdFormat; groupId: GroupIdFormat }[] = [
  { value: "judgeme", label: "Judge.me", itemId: "sku", groupId: "product" },
  { value: "reviewsio", label: "Reviews.io", itemId: "sku", groupId: "product" },
  { value: "stamped", label: "Stamped", itemId: "variant", groupId: "sku" },
  { value: "loox", label: "Loox", itemId: "variant", groupId: "sku" },
  { value: "okendo", label: "Okendo", itemId: "variant", groupId: "sku" },
  { value: "yotpo", label: "Yotpo", itemId: "variant", groupId: "sku" },
  { value: "other", label: "Other or none", itemId: "variant", groupId: "product" },
];

export const ITEM_ID_FORMATS: { value: ItemIdFormat; label: string; example: string }[] = [
  { value: "variant", label: "Variant ID", example: "44012345678901" },
  { value: "shopify", label: "Shopify Google channel", example: "shopify_US_8123456789_44012345678901" },
  { value: "product_variant", label: "Product and variant ID", example: "8123456789_44012345678901" },
  { value: "sku", label: "SKU", example: "DRESS-RED-M" },
  { value: "barcode", label: "Barcode (GTIN, UPC, EAN)", example: "0123456789012" },
];

export const GROUP_ID_FORMATS: { value: GroupIdFormat; label: string; example: string }[] = [
  { value: "product", label: "Product ID", example: "8123456789" },
  { value: "shopify", label: "Shopify Google channel", example: "shopify_US_8123456789" },
  { value: "sku", label: "SKU of the first variant", example: "DRESS-RED" },
];

const ITEM_SET = new Set<string>(ITEM_ID_FORMATS.map((f) => f.value));
const GROUP_SET = new Set<string>(GROUP_ID_FORMATS.map((f) => f.value));

/** "https://Shop.Example.com/" -> "https://shop.example.com"; anything not https -> "". */
export function cleanHeadlessUrl(v: unknown): string {
  if (typeof v !== "string" || !v.trim()) return "";
  try {
    const url = new URL(v.trim().includes("://") ? v.trim() : `https://${v.trim()}`);
    if (url.protocol !== "https:" || !url.hostname.includes(".")) return "";
    return `https://${url.host.toLowerCase()}${url.pathname.replace(/\/+$/, "")}`;
  } catch {
    return "";
  }
}

export function cleanHeadlessPath(v: unknown): string {
  const path = typeof v === "string" ? v.trim().slice(0, 200) : "";
  if (!path) return DEFAULT_INTEGRATIONS.headlessPath;
  return path.startsWith("/") ? path : `/${path}`;
}

export function parseIntegrations(v: unknown): IntegrationSettings {
  const d = DEFAULT_INTEGRATIONS;
  if (!v || typeof v !== "object") return { ...d };
  const s = v as Partial<Record<keyof IntegrationSettings, unknown>>;
  return {
    headlessUrl: cleanHeadlessUrl(s.headlessUrl),
    headlessPath: cleanHeadlessPath(s.headlessPath),
    itemId: ITEM_SET.has(String(s.itemId)) ? (s.itemId as ItemIdFormat) : d.itemId,
    groupId: GROUP_SET.has(String(s.groupId)) ? (s.groupId as GroupIdFormat) : d.groupId,
    reviewsApp: REVIEWS_APPS.some((a) => a.value === s.reviewsApp) ? String(s.reviewsApp) : "",
    flowEnabled: s.flowEnabled !== false,
  };
}

/** Storefront product link, before UTM tags. Headless stores use their own URL and path. */
export function productLink(
  s: Pick<IntegrationSettings, "headlessUrl" | "headlessPath">,
  shopDomain: string,
  ids: { handle: string; productId: string; variantId: string; hasVariants: boolean },
): string {
  if (!s.headlessUrl) {
    return `https://${shopDomain}/products/${ids.handle}${ids.hasVariants ? `?variant=${ids.variantId}` : ""}`;
  }
  const path = s.headlessPath
    .replaceAll("{handle}", encodeURIComponent(ids.handle))
    .replaceAll("{product_id}", ids.productId)
    .replaceAll("{variant_id}", ids.variantId);
  // Keep the variant in the link unless the path already names it.
  const variant = ids.hasVariants && !s.headlessPath.includes("{variant_id}") ? `${path.includes("?") ? "&" : "?"}variant=${ids.variantId}` : "";
  return `${s.headlessUrl}${path}${variant}`;
}

const safeId = (v: string | undefined) => (v ?? "").trim().slice(0, 50);

/**
 * Rewrites `id` / `item_group_id` for the XML Google reads. Items without a SKU or barcode, or whose
 * value repeats, keep the default ID so every item stays unique. Admin screens keep Shopify IDs.
 */
export function formatFeedIds(items: GoogleItem[], s: Pick<IntegrationSettings, "itemId" | "groupId">, country: string): GoogleItem[] {
  if (s.itemId === "variant" && s.groupId === "product") return items;
  const firstSku = new Map<string, string>();
  for (const item of items) {
    if (!firstSku.has(item.item_group_id) && safeId(item.mpn)) firstSku.set(item.item_group_id, safeId(item.mpn));
  }
  const used = new Set<string>();
  return items.map((item) => {
    const variantId = item.id;
    const productId = item.item_group_id;
    let id = variantId;
    if (s.itemId === "shopify") id = `shopify_${country}_${productId}_${variantId}`;
    if (s.itemId === "product_variant") id = `${productId}_${variantId}`;
    if (s.itemId === "sku") id = safeId(item.mpn) || variantId;
    if (s.itemId === "barcode") id = safeId(item.gtin) || variantId;
    if (used.has(id)) id = variantId;
    used.add(id);

    let group = productId;
    if (s.groupId === "shopify") group = `shopify_${country}_${productId}`;
    if (s.groupId === "sku") group = firstSku.get(productId) ?? productId;
    return { ...item, id, item_group_id: group };
  });
}
