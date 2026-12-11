import { GOOGLE_CATEGORY_BY_SHOPIFY } from "./google-categories.data.server";

/**
 * Google product category ID for a Shopify taxonomy category GID
 * (e.g. gid://shopify/TaxonomyCategory/aa-1-4 → "2271", Dresses). Walks up to the nearest
 * mapped parent, since the data only stores categories whose Google ID differs from their parent's.
 */
export function googleCategoryFor(shopifyCategoryId: string | null | undefined): string | undefined {
  let id: string | null = shopifyCategoryId?.split("/").pop() ?? null;
  while (id) {
    const google = GOOGLE_CATEGORY_BY_SHOPIFY[id];
    if (google !== undefined) return String(google);
    id = id.includes("-") ? id.slice(0, id.lastIndexOf("-")) : null;
  }
  return undefined;
}
