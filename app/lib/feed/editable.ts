/**
 * Product page > Edit for Google: the values a merchant can set by hand. Shared by the server
 * (saveProductEdits) and the page.
 */
export const EDITABLE_FIELDS = [
  "title",
  "description",
  "brand",
  "gtin",
  "mpn",
  "google_product_category",
  "product_type",
  "condition",
  "color",
  "size",
  "material",
  "pattern",
  "gender",
  "age_group",
  "size_system",
  "size_type",
  "identifier_exists",
  "custom_label_0",
  "custom_label_1",
  "custom_label_2",
  "custom_label_3",
  "custom_label_4",
] as const;
export type EditableField = (typeof EDITABLE_FIELDS)[number];
