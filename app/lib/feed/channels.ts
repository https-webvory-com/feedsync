/**
 * Sales channels that read our feed (Marketplaces page). Every channel here accepts a scheduled
 * feed URL in Google's product XML format, so they all get the same feed; the URL carries
 * `?channel=<id>` only so we can show when each platform last fetched it.
 */

export const CHANNEL_IDS = ["google", "meta", "microsoft", "pinterest", "tiktok", "snapchat", "x"] as const;
export type ChannelId = (typeof CHANNEL_IDS)[number];

export interface ChannelInfo {
  id: ChannelId;
  name: string;
  /** Where the listings show, one short line. */
  reach: string;
  /** Short mark on the logo tile. */
  mark: string;
  /** Steps in the platform to add a scheduled feed. */
  steps: string[];
  /** Where to do it. */
  setupUrl: string;
  setupLabel: string;
}

export const CHANNELS: ChannelInfo[] = [
  {
    id: "google",
    name: "Google",
    reach: "Shopping ads and free listings on Google",
    mark: "G",
    steps: [
      "In Merchant Center, open Settings, then Data sources, and add a product source.",
      "Choose “Add products from a file”, then “Enter a link to your file”.",
      "Paste the feed URL and set the fetch to daily.",
    ],
    setupUrl: "https://merchants.google.com",
    setupLabel: "Open Merchant Center",
  },
  {
    id: "meta",
    name: "Facebook & Instagram",
    reach: "Shops, Marketplace and Advantage+ catalog ads",
    mark: "f",
    steps: [
      "In Commerce Manager, open your catalog and go to Data sources.",
      "Add items with a data feed and choose “Scheduled feed”.",
      "Paste the feed URL and repeat it daily.",
    ],
    setupUrl: "https://business.facebook.com/commerce",
    setupLabel: "Open Commerce Manager",
  },
  {
    id: "microsoft",
    name: "Microsoft Bing",
    reach: "Microsoft Shopping ads on Bing, Edge and partners",
    mark: "b",
    steps: [
      "In Microsoft Merchant Center, open your store and go to Feeds.",
      "Create a feed with “Scheduled download”.",
      "Paste the feed URL and set it to daily.",
    ],
    setupUrl: "https://ads.microsoft.com",
    setupLabel: "Open Microsoft Ads",
  },
  {
    id: "pinterest",
    name: "Pinterest",
    reach: "Product Pins and shopping ads",
    mark: "P",
    steps: [
      "In Pinterest Ads, go to Catalogs and add a data source.",
      "Choose XML as the file format.",
      "Paste the feed URL and pick your currency and country.",
    ],
    setupUrl: "https://ads.pinterest.com",
    setupLabel: "Open Pinterest Ads",
  },
  {
    id: "tiktok",
    name: "TikTok",
    reach: "Catalog ads and video shopping ads",
    mark: "T",
    steps: [
      "In TikTok Ads Manager, go to Assets, then Catalogs.",
      "Add products with a data feed and a scheduled update.",
      "Paste the feed URL and set it to daily.",
    ],
    setupUrl: "https://ads.tiktok.com",
    setupLabel: "Open TikTok Ads",
  },
  {
    id: "snapchat",
    name: "Snapchat",
    reach: "Dynamic product ads on Snapchat",
    mark: "S",
    steps: [
      "In Snapchat Ads Manager, go to Catalogs and create one.",
      "Choose a scheduled product feed.",
      "Paste the feed URL and set it to daily.",
    ],
    setupUrl: "https://ads.snapchat.com",
    setupLabel: "Open Snapchat Ads",
  },
  {
    id: "x",
    name: "X (Twitter)",
    reach: "Product catalog for shopping on X",
    mark: "X",
    steps: [
      "In X Ads, open Shopping Manager and go to your catalog.",
      "Add a product feed with a scheduled fetch.",
      "Paste the feed URL and set it to daily.",
    ],
    setupUrl: "https://ads.x.com",
    setupLabel: "Open X Ads",
  },
];

export const channelInfo = (id: string) => CHANNELS.find((c) => c.id === id);

// ---------------------------------------------------------------------------
// Per-channel settings (also used by custom feeds)
// ---------------------------------------------------------------------------

/** "same" keeps the IDs of the Google feed (Settings > Integration); the rest rebuild them. */
export const CHANNEL_ITEM_ID_FORMATS = ["same", "variant", "shopify", "product_variant", "sku", "barcode"] as const;
export type ChannelItemIdFormat = (typeof CHANNEL_ITEM_ID_FORMATS)[number];
export const CHANNEL_GROUP_ID_FORMATS = ["same", "product", "shopify"] as const;
export type ChannelGroupIdFormat = (typeof CHANNEL_GROUP_ID_FORMATS)[number];

export interface ChannelUtm {
  source: string;
  medium: string;
  campaign: string;
}

export interface ChannelSettings {
  enabled: boolean;
  /** Target countries this channel gets a feed for (one URL each). Empty = the first target country. */
  countries: string[];
  /** Empty fields keep the UTM tags of the Google feed. */
  utm: ChannelUtm;
  itemId: ChannelItemIdFormat;
  groupId: ChannelGroupIdFormat;
}

export type FeedFormat = "xml" | "csv";

export interface CustomFeed extends ChannelSettings {
  id: string;
  name: string;
  format: FeedFormat;
  updatedAt: string;
  /**
   * Own columns, in order: which feed value goes out under which name. Empty = Google's standard
   * format (XML) or the standard export columns (CSV).
   */
  columns: CustomColumn[];
}

export interface CustomColumn {
  field: string;
  name: string;
}

/** Feed values a custom column can carry. */
export const COLUMN_FIELDS: { value: string; label: string }[] = [
  { value: "id", label: "Item ID" },
  { value: "item_group_id", label: "Group ID" },
  { value: "title", label: "Title" },
  { value: "description", label: "Description" },
  { value: "link", label: "Product link" },
  { value: "image_link", label: "Main image" },
  { value: "additional_image_link", label: "More images" },
  { value: "availability", label: "Availability" },
  { value: "price", label: "Price" },
  { value: "sale_price", label: "Sale price" },
  { value: "brand", label: "Brand" },
  { value: "gtin", label: "GTIN" },
  { value: "mpn", label: "MPN" },
  { value: "condition", label: "Condition" },
  { value: "google_product_category", label: "Google category" },
  { value: "product_type", label: "Product type" },
  { value: "color", label: "Color" },
  { value: "size", label: "Size" },
  { value: "material", label: "Material" },
  { value: "pattern", label: "Pattern" },
  { value: "gender", label: "Gender" },
  { value: "age_group", label: "Age group" },
  { value: "custom_label_0", label: "Custom label 0" },
  { value: "custom_label_1", label: "Custom label 1" },
  { value: "custom_label_2", label: "Custom label 2" },
  { value: "custom_label_3", label: "Custom label 3" },
  { value: "custom_label_4", label: "Custom label 4" },
];

export const MAX_COLUMNS = 40;
const COLUMN_SET = new Set(COLUMN_FIELDS.map((f) => f.value));

/** A column name that works as a CSV header and as an XML tag: letters, digits, _ - . (starts with a letter or _). */
export function cleanColumnName(v: unknown): string {
  const s = typeof v === "string" ? v.trim().replace(/\s+/g, "_").replace(/[^A-Za-z0-9_.-]/g, "").slice(0, 60) : "";
  return /^[A-Za-z_]/.test(s) ? s : s ? `_${s}` : "";
}

export function parseColumns(v: unknown): CustomColumn[] {
  if (!Array.isArray(v)) return [];
  const names = new Set<string>();
  const out: CustomColumn[] = [];
  for (const c of v) {
    const o = (c && typeof c === "object" ? c : {}) as Partial<CustomColumn>;
    const field = String(o.field ?? "");
    const name = cleanColumnName(o.name) || field;
    if (!COLUMN_SET.has(field) || names.has(name)) continue;
    names.add(name);
    out.push({ field, name });
    if (out.length >= MAX_COLUMNS) break;
  }
  return out;
}

export const MAX_CUSTOM_FEEDS = 20;

const UTM_SOURCE: Record<ChannelId, string> = {
  google: "",
  meta: "facebook",
  microsoft: "bing",
  pinterest: "pinterest",
  tiktok: "tiktok",
  snapchat: "snapchat",
  x: "x",
};

/** Google keeps its current feed as is; other channels start off with their own UTM source. */
export function defaultChannel(id: ChannelId): ChannelSettings {
  const tagged = id !== "google";
  return {
    enabled: id === "google",
    countries: [],
    utm: { source: UTM_SOURCE[id], medium: tagged ? "cpc" : "", campaign: tagged ? "feedsync" : "" },
    itemId: "same",
    groupId: "same",
  };
}

const text = (v: unknown, max = 100) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const oneOf = <T extends string>(v: unknown, list: readonly T[], fallback: T): T =>
  list.includes(v as T) ? (v as T) : fallback;

export function parseChannelSettings(v: unknown, fallback: ChannelSettings, targets: string[]): ChannelSettings {
  const s = (v && typeof v === "object" ? v : {}) as Partial<ChannelSettings>;
  const utm = (s.utm && typeof s.utm === "object" ? s.utm : fallback.utm) as Partial<ChannelUtm>;
  return {
    enabled: typeof s.enabled === "boolean" ? s.enabled : fallback.enabled,
    countries: Array.isArray(s.countries) ? targets.filter((c) => (s.countries as unknown[]).includes(c)) : [],
    utm: { source: text(utm.source), medium: text(utm.medium), campaign: text(utm.campaign) },
    itemId: oneOf(s.itemId, CHANNEL_ITEM_ID_FORMATS, fallback.itemId),
    groupId: oneOf(s.groupId, CHANNEL_GROUP_ID_FORMATS, fallback.groupId),
  };
}

export type ChannelsSettings = Record<ChannelId, ChannelSettings>;

export function parseChannels(v: unknown, targets: string[]): ChannelsSettings {
  const raw = (v && typeof v === "object" && !Array.isArray(v) ? v : {}) as Record<string, unknown>;
  const out = {} as ChannelsSettings;
  for (const id of CHANNEL_IDS) out[id] = parseChannelSettings(raw[id], defaultChannel(id), targets);
  return out;
}

export const DEFAULT_CHANNELS: ChannelsSettings = parseChannels({}, []);

export function parseCustomFeed(v: unknown, targets: string[]): CustomFeed | null {
  const s = (v && typeof v === "object" ? v : {}) as Partial<CustomFeed>;
  const id = text(s.id, 40);
  const name = text(s.name, 60);
  if (!/^[a-z0-9]{6,40}$/.test(id) || !name) return null;
  const base = parseChannelSettings(s, { ...defaultChannel("google"), enabled: true }, targets);
  return {
    ...base,
    id,
    name,
    format: s.format === "csv" ? "csv" : "xml",
    updatedAt: typeof s.updatedAt === "string" ? s.updatedAt : new Date(0).toISOString(),
    columns: parseColumns(s.columns),
  };
}

export function parseCustomFeeds(v: unknown, targets: string[]): CustomFeed[] {
  if (!Array.isArray(v)) return [];
  const seen = new Set<string>();
  return v
    .map((f) => parseCustomFeed(f, targets))
    .filter((f): f is CustomFeed => !!f && !seen.has(f.id) && !!seen.add(f.id))
    .slice(0, MAX_CUSTOM_FEEDS);
}

/** Countries a feed has URLs for: its own choice, or the store's first target country. */
export const feedCountries = (s: Pick<ChannelSettings, "countries">, targets: string[]) =>
  s.countries.length ? s.countries : targets.slice(0, 1);

// ---------------------------------------------------------------------------
// Rewriting an item of the stored Google feed for a channel
// ---------------------------------------------------------------------------

export interface RawIds {
  variantId: string;
  productId: string;
  sku?: string;
  gtin?: string;
}

const safeId = (v: string | undefined) => (v ?? "").trim().slice(0, 50);

/** Sets the channel's UTM tags on a product link; empty fields keep what the link already has. */
export function withChannelUtm(link: string, utm: ChannelUtm): string {
  if (!utm.source && !utm.medium && !utm.campaign) return link;
  try {
    const url = new URL(link);
    if (utm.source) url.searchParams.set("utm_source", utm.source);
    if (utm.medium) url.searchParams.set("utm_medium", utm.medium);
    if (utm.campaign) url.searchParams.set("utm_campaign", utm.campaign);
    return url.toString();
  } catch {
    return link;
  }
}

/**
 * Channel IDs for one item. `raw` is the item's Shopify IDs (missing when unknown: the IDs then
 * stay as in the Google feed). `used` keeps item IDs unique across the feed.
 */
export function channelIds(
  current: { id: string; item_group_id: string },
  raw: RawIds | undefined,
  s: Pick<ChannelSettings, "itemId" | "groupId">,
  country: string,
  used: Set<string>,
): { id: string; item_group_id: string } {
  let id = current.id;
  let group = current.item_group_id;
  if (raw) {
    if (s.itemId === "variant") id = raw.variantId;
    if (s.itemId === "shopify") id = `shopify_${country}_${raw.productId}_${raw.variantId}`;
    if (s.itemId === "product_variant") id = `${raw.productId}_${raw.variantId}`;
    if (s.itemId === "sku") id = safeId(raw.sku) || raw.variantId;
    if (s.itemId === "barcode") id = safeId(raw.gtin) || raw.variantId;
    if (s.groupId === "product") group = raw.productId;
    if (s.groupId === "shopify") group = `shopify_${country}_${raw.productId}`;
  }
  if (used.has(id)) id = raw?.variantId && !used.has(raw.variantId) ? raw.variantId : current.id;
  used.add(id);
  return { id, item_group_id: group };
}
