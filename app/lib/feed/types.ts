export interface ShopifyVariant {
  id: string;
  sku?: string | null;
  barcode?: string | null; // GTIN
  price: string;
  compareAtPrice?: string | null;
  inventoryQuantity?: number | null;
  availableForSale?: boolean;
  selectedOptions?: { name: string; value: string }[];
  image?: string | null;
  /** Mapped metafields, keyed by Google attribute (see MetafieldMapping). */
  metafields?: Record<string, string>;
}

export interface ShopifyProduct {
  id: string;
  title: string;
  descriptionHtml?: string;
  seoTitle?: string | null;
  seoDescription?: string | null;
  createdAt?: string;
  handle: string;
  vendor?: string;
  productType?: string;
  tags?: string[];
  status?: "ACTIVE" | "DRAFT" | "ARCHIVED";
  images?: string[];
  collections?: string[];
  metafields?: Record<string, string>;
  /** Google product category ID, from the product's Shopify category (see google-categories.server.ts). */
  googleCategory?: string;
  variants: ShopifyVariant[];
}

export interface GoogleItem {
  id: string;
  item_group_id: string;
  title: string;
  description: string;
  link: string;
  image_link: string;
  additional_image_link?: string[];
  availability: "in_stock" | "out_of_stock";
  price: string; // "29.99 USD"
  sale_price?: string;
  brand?: string;
  gtin?: string;
  mpn?: string;
  condition: "new" | "refurbished" | "used";
  product_type?: string;
  google_product_category?: string;
  color?: string;
  size?: string;
  material?: string;
  gender?: string;
  age_group?: string;
  /** US, UK, EU... (see lib/feed/apparel.ts). */
  size_system?: string;
  /** Up to two, comma-separated in the item ("petite,plus"); one XML tag each. */
  size_type?: string;
  /** "no" when the product has no GTIN or MPN. */
  identifier_exists?: string;
  custom_label_0?: string;
  custom_label_1?: string;
  custom_label_2?: string;
  custom_label_3?: string;
  custom_label_4?: string;
  checkout_link_template?: string;
  [key: string]: string | string[] | undefined;
}

export interface FeedContext {
  shopDomain: string; // e.g. mystore.com (storefront domain)
  currency: string; // e.g. USD
  /** Settings > Feed settings. Defaults apply when missing. */
  settings?: import("./settings.js").FeedSettings;
}

/** Rule: if conditions match, apply actions to the Google item. */
export interface Condition {
  field: string; // item field or "tag" / "collection" / "vendor"
  op:
    | "equals"
    | "not_equals"
    | "contains"
    | "not_contains"
    | "any_of"
    | "none_of"
    | "starts_with"
    | "ends_with"
    | "gt"
    | "lt"
    | "empty"
    | "not_empty";
  /** For any_of / none_of: words separated by commas. */
  value?: string;
}
export interface Action {
  field: string;
  /** fill = set only when the value is empty (never overwrites). */
  type: "set" | "fill" | "prefix" | "suffix" | "template";
  value: string; // template supports {title} {brand} {color} {size} ...
}
export interface FeedRule {
  id?: string;
  name: string;
  /** Off = kept but not applied. Missing means on. */
  enabled?: boolean;
  /** "all" = every condition must match (AND, the default); "any" = one is enough (OR). */
  match?: "all" | "any";
  conditions: Condition[];
  actions: Action[];
}

export interface Filter {
  includeCollections?: string[];
  excludeTags?: string[];
  excludeVendors?: string[];
  minPrice?: number;
  maxPrice?: number;
  excludeOutOfStock?: boolean;
  /** Blocklist: numeric Shopify product IDs kept out of the feed. */
  excludeProductIds?: string[];
  /** Products already handled by the "new products start excluded" setting (never re-excluded). */
  newProductsSeen?: string[];
}

export interface FeedIssue {
  severity: "error" | "warning";
  code: string;
  message: string;
}

/** One feed item as stored in the DB snapshot that admin pages read. */
export interface CachedFeedItem {
  id: string; // variant id (Google item id)
  productId: string; // Shopify product id (Google item_group_id)
  title: string;
  image?: string;
  brand?: string;
  sku?: string;
  price: string; // "29.99 USD" (regular price)
  salePrice?: string;
  availability: string;
  gtin?: string;
  score: number;
  issues: FeedIssue[];
  excluded?: boolean; // on the blocklist: shown in the app, left out of the feed
  /** The id Google gets, when the ID format setting makes it differ from `id`. */
  googleId?: string;
  /** Google's status (approved, warnings, pending, disapproved, missing). Added by the Products page, not stored. */
  googleStatus?: string;
}

export interface CachedIssueSummary {
  code: string;
  message: string;
  severity: string;
  count: number;
}
