import type { GoogleItem, ShopifyProduct, ShopifyVariant } from "../lib/feed";

/** A valid variant; override what a test cares about. */
export const variant = (over: Partial<ShopifyVariant> = {}): ShopifyVariant => ({
  id: "gid://shopify/ProductVariant/100",
  sku: "RD-S",
  barcode: "0123456789012",
  price: "29.99",
  compareAtPrice: null,
  availableForSale: true,
  selectedOptions: [
    { name: "Color", value: "Red" },
    { name: "Size", value: "S" },
  ],
  image: null,
  ...over,
});

/** A valid product with one variant. */
export const product = (over: Partial<ShopifyProduct> = {}): ShopifyProduct => ({
  id: "gid://shopify/Product/9",
  title: "Red Evening Dress",
  descriptionHtml: "<p>A lovely evening dress in soft red fabric with a flattering fit for any occasion.</p>",
  handle: "red-evening-dress",
  vendor: "Acme",
  productType: "Dresses",
  tags: ["evening", "sale"],
  status: "ACTIVE",
  images: ["https://cdn.example/a.jpg", "https://cdn.example/b.jpg", "https://cdn.example/c.jpg"],
  collections: ["new-arrivals"],
  googleCategory: "2271",
  variants: [variant()],
  ...over,
});

/** A valid feed item (passes every health check except what a test removes). */
export const item = (over: Partial<GoogleItem> = {}): GoogleItem => ({
  id: "100",
  item_group_id: "9",
  title: "Red Evening Dress - Red / S for any special occasion",
  description: "A lovely evening dress in soft red fabric with a flattering fit for any occasion, wedding or party.",
  link: "https://shop.example.com/products/red-evening-dress",
  image_link: "https://cdn.example/a.jpg",
  availability: "in_stock",
  price: "29.99 USD",
  condition: "new",
  brand: "Acme",
  gtin: "0123456789012",
  mpn: "RD-S",
  google_product_category: "2271",
  product_type: "Dresses",
  color: "Red",
  size: "S",
  gender: "female",
  age_group: "adult",
  ...over,
});
