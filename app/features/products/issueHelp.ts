/** How to fix each feed check, one short line, plus where to do it. Codes come from lib/feed/health.ts. */
export const ISSUE_HELP: Record<string, { fix: string; action?: { label: string; to: string } }> = {
  missing_title: { fix: "Add a title to the product in Shopify." },
  missing_description: { fix: "Add a description in Shopify, or switch to the SEO description in Feed configuration." },
  missing_image: { fix: "Add at least one image to the product in Shopify." },
  bad_price: { fix: "Set a price on the variant in Shopify." },
  bad_link: { fix: "Product links must use https. Check your store domain or headless URL.", action: { label: "Headless settings", to: "/app/settings?tab=integration&page=headless" } },
  title_too_long: { fix: "Shorten the title, or a feed rule can set a shorter one for Google.", action: { label: "Feed rules", to: "/app/settings?tab=customization&page=rules" } },
  title_too_short: { fix: "Add brand, color, size or type. A feed rule can do it for Google only.", action: { label: "Feed rules", to: "/app/settings?tab=customization&page=rules" } },
  short_description: { fix: "Write at least 90 characters: material, fit, what it's for." },
  missing_brand: { fix: "Fill in the product's Vendor in Shopify, or map a brand metafield.", action: { label: "Metafields", to: "/app/settings?tab=customization&page=metafields" } },
  missing_identifier: { fix: "Add a barcode (GTIN) or SKU to the variant in Shopify. Fine to skip for your own products." },
  missing_category: { fix: "Set the product's category in Shopify; the Google category follows on the next sync." },
  missing_color: { fix: "Add a Color option to the variants, or map a color metafield.", action: { label: "Metafields", to: "/app/settings?tab=customization&page=metafields" } },
  missing_size: { fix: "Add a Size option to the variants, or map a size metafield.", action: { label: "Metafields", to: "/app/settings?tab=customization&page=metafields" } },
  missing_gender: { fix: "Map a gender metafield, or add a feed rule that sets it for this collection.", action: { label: "Feed rules", to: "/app/settings?tab=customization&page=rules" } },
  missing_age_group: { fix: "Map an age group metafield, or add a feed rule that sets it (usually “adult”).", action: { label: "Feed rules", to: "/app/settings?tab=customization&page=rules" } },
};
