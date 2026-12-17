import type { GoogleItem } from "./types.js";

/**
 * Apparel and product identifier attributes, following Google's product data specification
 * (support.google.com/merchants/answer/7052112). Pure: no I/O.
 *
 * - gender, age_group, color and size are required for Apparel & Accessories in the countries
 *   listed in APPAREL_REQUIRED_COUNTRIES; elsewhere they are recommended.
 * - size_system and size_type are optional, recommended for all apparel.
 * - identifier_exists = "no" tells Google a product has no GTIN or MPN (own-brand, handmade).
 */

export const GENDERS = ["female", "male", "unisex"] as const;
export const AGE_GROUPS = ["adult", "kids", "toddler", "infant", "newborn"] as const;
/** Google's only accepted size systems (answer/6324502). India ("IN") is not one of them. */
export const SIZE_SYSTEMS = ["US", "UK", "EU", "AU", "BR", "CN", "DE", "FR", "IT", "JP", "MEX"] as const;
/** Up to two per item (answer/6324497). */
export const SIZE_TYPES = ["regular", "petite", "plus", "tall", "big", "maternity"] as const;
export const MAX_SIZE_TYPES = 2;
/** Google: up to 3 colors, "primary/secondary/secondary" (answer/6324487). */
export const MAX_COLORS = 3;

/** Where Google requires gender, age_group, color and size for apparel. */
export const APPAREL_REQUIRED_COUNTRIES = ["US", "GB", "DE", "FR", "JP", "BR"] as const;

export type Gender = (typeof GENDERS)[number];
export type AgeGroup = (typeof AGE_GROUPS)[number];
export type SizeSystem = (typeof SIZE_SYSTEMS)[number];
export type SizeType = (typeof SIZE_TYPES)[number];

/**
 * Settings > Feed configuration > Clothing attributes: values for apparel items that have none
 * from Shopify, a metafield or a rule. Empty = not sent.
 */
export interface ApparelDefaults {
  gender: Gender | "";
  ageGroup: AgeGroup | "";
  sizeSystem: SizeSystem | "";
  sizeTypes: SizeType[];
}

export const DEFAULT_APPAREL: ApparelDefaults = { gender: "", ageGroup: "", sizeSystem: "", sizeTypes: [] };

/** "auto": identifier_exists = "no" when a variant has neither a GTIN nor an MPN. "off": never sent. */
export type IdentifierMode = "auto" | "off";

const pick = <T extends string>(list: readonly T[], v: unknown): T | "" =>
  typeof v === "string" && (list as readonly string[]).includes(v) ? (v as T) : "";

export function parseApparel(v: unknown): ApparelDefaults {
  const a = (v && typeof v === "object" ? v : {}) as Partial<Record<keyof ApparelDefaults, unknown>>;
  const types = Array.isArray(a.sizeTypes) ? SIZE_TYPES.filter((t) => (a.sizeTypes as unknown[]).includes(t)) : [];
  return {
    gender: pick(GENDERS, a.gender),
    ageGroup: pick(AGE_GROUPS, a.ageGroup),
    sizeSystem: pick(SIZE_SYSTEMS, a.sizeSystem),
    sizeTypes: types.slice(0, MAX_SIZE_TYPES),
  };
}

const APPAREL_WORDS =
  /\b(dress|gown|shirt|t-shirt|tee|blouse|top|skirt|pant|trouser|jean|shorts|legging|jacket|coat|blazer|sweater|cardigan|hoodie|romper|jumpsuit|suit|lingerie|bra|swimwear|swimsuit|bikini|apparel|clothing|shoe|boot|sandal|heel|sneaker)(e?s)?\b/i;
/** Google categories that are apparel: Apparel & Accessories (166), Clothing (1604), Dresses (2271), Shoes (187). */
const APPAREL_CATEGORIES = /^(166|1604|2271|187)$|^(Apparel|Clothing) & Accessories > (Clothing|Shoes)/;

/** Clothing or shoes, judged from the Google category, product type and title. */
export function isApparel(item: Pick<GoogleItem, "title"> & Partial<GoogleItem>): boolean {
  const category = typeof item.google_product_category === "string" ? item.google_product_category.trim() : "";
  if (category && APPAREL_CATEGORIES.test(category)) return true;
  return APPAREL_WORDS.test(`${item.product_type ?? ""} ${item.title}`);
}

/** Fills apparel attributes the item has no value for. Never overwrites a value. */
export function applyApparelDefaults(item: GoogleItem, d: ApparelDefaults): GoogleItem {
  if (!d.gender && !d.ageGroup && !d.sizeSystem && !d.sizeTypes.length) return item;
  if (!isApparel(item)) return item;
  const out = { ...item };
  if (d.gender && !out.gender) out.gender = d.gender;
  if (d.ageGroup && !out.age_group) out.age_group = d.ageGroup;
  if (d.sizeSystem && !out.size_system) out.size_system = d.sizeSystem;
  if (d.sizeTypes.length && !out.size_type) out.size_type = d.sizeTypes.join(",");
  return out;
}

const GENDER_WORDS: Record<string, Gender> = {
  female: "female", women: "female", womens: "female", woman: "female", ladies: "female", girl: "female", girls: "female",
  male: "male", men: "male", mens: "male", man: "male", boy: "male", boys: "male",
  unisex: "unisex",
};
const AGE_WORDS: Record<string, AgeGroup> = {
  adult: "adult", adults: "adult", kids: "kids", kid: "kids", child: "kids", children: "kids",
  toddler: "toddler", toddlers: "toddler", infant: "infant", infants: "infant", baby: "infant", newborn: "newborn",
};
const SIZE_SYSTEM_WORDS: Record<string, SizeSystem> = { GB: "UK", MX: "MEX", EUR: "EU", USA: "US" };
const IDENTIFIER_WORDS: Record<string, "yes" | "no"> = { yes: "yes", true: "yes", no: "no", false: "no" };
/** Google: "Don't submit values such as n/a, none, or multisize." */
const EMPTY_SIZE = /^(n\/?a|none|null|-+|multisize|multi-size|various)$/i;

const word = (v: string) => v.trim().toLowerCase().replace(/[’'.]/g, "");
const str = (v: unknown) => (typeof v === "string" ? v : undefined);

/**
 * Cleans apparel and identifier values into what Google accepts: common spellings become
 * Google's words ("Women" -> "female", "GB" -> "UK", "TRUE" -> "yes"), color lists use slashes,
 * placeholder sizes ("N/A") are dropped. Unknown values stay, so the health check can flag them.
 */
export function normalizeApparel(item: GoogleItem): GoogleItem {
  const out = { ...item };
  const gender = str(out.gender);
  if (gender !== undefined) out.gender = GENDER_WORDS[word(gender)] ?? (gender.trim() || undefined);
  const age = str(out.age_group);
  if (age !== undefined) out.age_group = AGE_WORDS[word(age)] ?? (age.trim() || undefined);

  const color = str(out.color);
  if (color !== undefined) {
    const parts = color.split(/\s*[,/]\s*/).map((c) => c.trim()).filter(Boolean);
    out.color = parts.length ? parts.join("/") : undefined;
  }
  const size = str(out.size);
  if (size !== undefined) out.size = size.trim() && !EMPTY_SIZE.test(size.trim()) ? size.trim() : undefined;

  const system = str(out.size_system);
  if (system !== undefined) {
    const up = system.trim().toUpperCase();
    out.size_system = SIZE_SYSTEM_WORDS[up] ?? (up || undefined);
  }
  const sizeType = str(out.size_type);
  if (sizeType !== undefined) {
    const types = [...new Set(sizeType.split(/\s*[,/]\s*/).map(word).filter(Boolean))];
    out.size_type = types.length ? types.join(",") : undefined;
  }
  const identifier = str(out.identifier_exists);
  if (identifier !== undefined) out.identifier_exists = IDENTIFIER_WORDS[word(identifier)] ?? (identifier.trim() || undefined);
  return out;
}

/** Auto mode: identifier_exists = "no" when there is no GTIN and no MPN, unless something set it already. */
export function applyIdentifierExists(item: GoogleItem, mode: IdentifierMode): GoogleItem {
  if (mode !== "auto" || item.identifier_exists || item.gtin || item.mpn) return item;
  return { ...item, identifier_exists: "no" };
}

/**
 * The XML writes each array value as its own tag, so size_type "petite,plus" becomes two
 * <g:size_type> tags (Google: repeated field, max 2).
 */
export function sizeTypeList(v: unknown): string[] {
  return typeof v === "string" ? v.split(",").map((s) => s.trim()).filter(Boolean) : [];
}

export const requiresApparel = (countries: readonly string[]) =>
  countries.some((c) => (APPAREL_REQUIRED_COUNTRIES as readonly string[]).includes(c));
