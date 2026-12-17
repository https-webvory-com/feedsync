import type { FeedIssue, GoogleItem } from "./types.js";
import { AGE_GROUPS, GENDERS, MAX_COLORS, MAX_SIZE_TYPES, SIZE_SYSTEMS, SIZE_TYPES, isApparel, sizeTypeList } from "./apparel.js";

/** Items with a score at or above this, and no errors, count as ready. */
export const READY_SCORE = 80;

/**
 * Validates one item against Google Merchant Center basics and returns a 0-100 score.
 * `apparelRequired`: the feed targets a country where Google requires gender, age_group, color and
 * size for clothing (US, UK, DE, FR, JP, BR); missing ones are then errors, elsewhere warnings.
 */
export function checkItem(item: GoogleItem, opts: { apparelRequired?: boolean } = {}): { score: number; issues: FeedIssue[] } {
  const issues: FeedIssue[] = [];
  const err = (code: string, message: string) => issues.push({ severity: "error", code, message });
  const warn = (code: string, message: string) => issues.push({ severity: "warning", code, message });

  if (!item.title) err("missing_title", "Title missing");
  if (!item.description) err("missing_description", "Description missing");
  if (!item.image_link) err("missing_image", "No product image in Shopify");
  if (!/^\d+(\.\d+)? [A-Z]{3}$/.test(item.price)) err("bad_price", "Price must look like '29.99 USD'");
  if (!item.link.startsWith("https://")) err("bad_link", "Link must be https");

  if (item.title.length > 150) warn("title_too_long", "Title over 150 chars gets truncated");
  else if (item.title.length < 30) warn("title_too_short", "Title under 30 chars: add brand, color, size, type");
  if (item.description.length < 90) warn("short_description", "Description under 90 chars");
  if (!item.brand) warn("missing_brand", "Brand missing");
  const noIdentifier = item.identifier_exists === "no";
  if (!item.gtin && !item.mpn && !noIdentifier) warn("missing_identifier", "No GTIN or MPN");
  if (noIdentifier && item.gtin) warn("identifier_conflict", "identifier_exists is no, but the item has a GTIN");
  if (item.identifier_exists && item.identifier_exists !== "yes" && item.identifier_exists !== "no") {
    warn("bad_identifier_exists", "identifier_exists must be yes or no");
  }
  if (!item.google_product_category) warn("missing_category", "google_product_category missing");

  if (isApparel(item)) {
    const need = opts.apparelRequired ? err : warn;
    if (!item.color) need("missing_color", "Apparel needs color");
    if (!item.size) need("missing_size", "Apparel needs size");
    if (!item.gender) need("missing_gender", "Apparel needs gender");
    if (!item.age_group) need("missing_age_group", "Apparel needs age_group");
  }
  // Values Google doesn't accept are rejected like missing ones.
  if (item.gender && !(GENDERS as readonly string[]).includes(item.gender)) err("bad_gender", "Gender must be female, male or unisex");
  if (item.age_group && !(AGE_GROUPS as readonly string[]).includes(item.age_group)) {
    err("bad_age_group", "Age group must be adult, kids, toddler, infant or newborn");
  }
  if (item.size && item.size.includes(",")) err("bad_size", "One size per item, not a list");
  if (item.color && item.color.split("/").length > MAX_COLORS) warn("bad_color", "Up to 3 colors, like Red/White");
  if (item.size_system && !(SIZE_SYSTEMS as readonly string[]).includes(item.size_system)) {
    warn("bad_size_system", "Size system Google doesn't know");
  }
  const types = sizeTypeList(item.size_type);
  if (types.length > MAX_SIZE_TYPES || types.some((t) => !(SIZE_TYPES as readonly string[]).includes(t))) {
    warn("bad_size_type", "Size type must be up to 2 of regular, petite, plus, tall, big, maternity");
  }

  const score = Math.max(
    0,
    100 - issues.filter((i) => i.severity === "error").length * 25 - issues.filter((i) => i.severity === "warning").length * 6,
  );
  return { score, issues };
}
