import type { FeedIssue, GoogleItem } from "./types.js";

/** Items with a score at or above this, and no errors, count as ready. */
export const READY_SCORE = 80;

const APPAREL = /dress|shirt|top|skirt|pant|jean|jacket|coat|gown|romper|jumpsuit|apparel|cloth/i;

/** Validates one item against Google Merchant Center basics and returns a 0-100 score. */
export function checkItem(item: GoogleItem): { score: number; issues: FeedIssue[] } {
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
  if (!item.gtin && !item.mpn) warn("missing_identifier", "No GTIN or MPN");
  if (!item.google_product_category) warn("missing_category", "google_product_category missing");

  const looksApparel = APPAREL.test(`${item.product_type ?? ""} ${item.title}`);
  if (looksApparel) {
    if (!item.color) warn("missing_color", "Apparel needs color");
    if (!item.size) warn("missing_size", "Apparel needs size");
    if (!item.gender) warn("missing_gender", "Apparel needs gender");
    if (!item.age_group) warn("missing_age_group", "Apparel needs age_group");
  }

  const score = Math.max(
    0,
    100 - issues.filter((i) => i.severity === "error").length * 25 - issues.filter((i) => i.severity === "warning").length * 6,
  );
  return { score, issues };
}
