/**
 * Settings > Power tools: country blocklist, CSV import / export, multi-currency, multi-language and
 * local inventory preferences. Pure helpers shared by the sync and the screens.
 */
import { GOOGLE_ATTRIBUTES } from "./customization.js";
import { normalizeApparel } from "./apparel.js";
import type { GoogleItem, ShopifyProduct } from "./types.js";

// ---------------------------------------------------------------------------
// Blocklist: keep products out of Shopping ads in chosen countries
// ---------------------------------------------------------------------------

export interface BlocklistRule {
  id: string;
  /** Countries where matching products are not shown (shopping_ads_excluded_country). */
  countries: string[];
  /** Collection handles. A product matches when it is in any of them… */
  collections: string[];
  /** …or has any of these product types. Both empty = every product. */
  productTypes: string[];
}

export const MAX_BLOCKLIST_RULES = 30;

const strings = (v: unknown, max: number, len = 255) =>
  Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string").map((x) => x.trim().slice(0, len)).filter(Boolean))].slice(0, max) : [];

export function parseBlocklistRule(input: unknown, targets?: string[]): BlocklistRule | null {
  if (!input || typeof input !== "object") return null;
  const r = input as Partial<BlocklistRule>;
  const countries = strings(r.countries, 50, 2)
    .map((c) => c.toUpperCase())
    .filter((c) => /^[A-Z]{2}$/.test(c) && (!targets || targets.includes(c)));
  if (countries.length === 0) return null;
  return {
    id: typeof r.id === "string" && /^[a-z0-9]{1,20}$/.test(r.id) ? r.id : Math.random().toString(36).slice(2, 10),
    countries,
    collections: strings(r.collections, 100),
    productTypes: strings(r.productTypes, 100),
  };
}

export function parseBlocklist(v: unknown): BlocklistRule[] {
  return Array.isArray(v)
    ? v.map((r) => parseBlocklistRule(r)).filter((r): r is BlocklistRule => !!r).slice(0, MAX_BLOCKLIST_RULES)
    : [];
}

/** Countries a product must not be advertised in, from every rule it matches. */
export function blockedCountries(rules: BlocklistRule[], product: Pick<ShopifyProduct, "collections" | "productType">): string[] {
  const out = new Set<string>();
  const type = (product.productType ?? "").toLowerCase();
  for (const rule of rules) {
    const anyFilter = rule.collections.length > 0 || rule.productTypes.length > 0;
    const inCollection = rule.collections.some((c) => product.collections?.includes(c));
    const ofType = rule.productTypes.some((t) => t.toLowerCase() === type);
    if (!anyFilter || inCollection || ofType) rule.countries.forEach((c) => out.add(c));
  }
  return [...out];
}

// ---------------------------------------------------------------------------
// Import / export
// ---------------------------------------------------------------------------

/** Columns in the export, in order. Import accepts `id` plus any of the editable ones. */
export const EXPORT_COLUMNS = [
  "id",
  "item_group_id",
  "title",
  "description",
  "link",
  "image_link",
  "availability",
  "price",
  "sale_price",
  ...GOOGLE_ATTRIBUTES.map((a) => a.value).filter((a) => a !== "title" && a !== "description"),
] as const;

export const IMPORTABLE = new Set<string>(GOOGLE_ATTRIBUTES.map((a) => a.value));

/** Imported values per feed item id: { "44012…": { title: "…", custom_label_0: "…" } }. */
export type Overrides = Record<string, Record<string, string>>;

export const MAX_IMPORT_ROWS = 20000;

/** Applies imported values; they win over rules and metafields. */
export function applyOverrides(items: GoogleItem[], overrides: Overrides): GoogleItem[] {
  if (Object.keys(overrides).length === 0) return items;
  return items.map((item) => {
    const o = overrides[item.id];
    if (!o) return item;
    const merged = normalizeApparel({ ...item, ...o });
    // A GTIN or MPN added by hand means the product has an identifier after all.
    if ((o.gtin || o.mpn) && !o.identifier_exists && merged.identifier_exists === "no") delete merged.identifier_exists;
    return merged;
  });
}

/** CSV or TSV (detected from the header) to rows. Handles quotes, escaped quotes and new lines in cells. */
export function parseDelimited(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, "");
  const firstLine = clean.slice(0, clean.indexOf("\n") === -1 ? undefined : clean.indexOf("\n"));
  const sep = firstLine.includes("\t") ? "\t" : firstLine.includes(";") && !firstLine.includes(",") ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (quoted) {
      if (ch === '"' && clean[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === sep) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && clean[i + 1] === "\n") i++;
      row.push(cell);
      if (row.some((c) => c !== "")) rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c !== "")) rows.push(row);
  return rows;
}

export interface ImportResult {
  overrides: Overrides;
  rows: number;
  /** Columns that were used. */
  columns: string[];
  /** Header names that are not editable attributes (ignored). */
  ignored: string[];
  error?: string;
}

/**
 * Reads an uploaded sheet. Needs an `id` column; empty cells change nothing. Values are capped to
 * Google's limits (title 150, description 5000, others 1000 characters).
 */
export function readImport(text: string): ImportResult {
  const rows = parseDelimited(text);
  const header = (rows[0] ?? []).map((h) => h.trim().toLowerCase().replace(/^g:/, "").replace(/\s+/g, "_"));
  const idCol = header.indexOf("id");
  if (idCol === -1) return { overrides: {}, rows: 0, columns: [], ignored: [], error: "The file needs an id column." };
  const cols = header.map((h, i) => (i !== idCol && IMPORTABLE.has(h) ? h : null));
  const ignored = header.filter((h, i) => i !== idCol && !IMPORTABLE.has(h) && h !== "");
  const used = new Set<string>();
  const overrides: Overrides = {};
  let count = 0;
  for (const r of rows.slice(1, MAX_IMPORT_ROWS + 1)) {
    const id = (r[idCol] ?? "").trim();
    if (!id) continue;
    const values: Record<string, string> = {};
    cols.forEach((col, i) => {
      const v = (r[i] ?? "").trim();
      if (!col || !v) return;
      const max = col === "title" ? 150 : col === "description" ? 5000 : 1000;
      values[col] = v.slice(0, max);
      used.add(col);
    });
    if (Object.keys(values).length) {
      overrides[id] = { ...overrides[id], ...values };
      count++;
    }
  }
  return { overrides, rows: count, columns: [...used], ignored: [...new Set(ignored)] };
}

export const csvCell = (v: unknown) => {
  const s = Array.isArray(v) ? v.join(",") : String(v ?? "");
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** First CSV line: BOM (so Excel reads accents) + column names. */
export const CSV_HEADER = `\uFEFF${EXPORT_COLUMNS.join(",")}\r\n`;

/** One item as a CSV line. */
export const itemCsvLine = (item: GoogleItem) => `${EXPORT_COLUMNS.map((c) => csvCell(item[c])).join(",")}\r\n`;

/** Feed items as CSV (UTF-8 with BOM so Excel reads accents). Small lists only; big feeds stream. */
export function itemsToCsv(items: GoogleItem[]): string {
  return CSV_HEADER + items.map(itemCsvLine).join("");
}

const unesc = (s: string) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

/** Reads our own feed XML back into items (for export: exactly what Google gets). */
export function itemsFromXml(xml: string): GoogleItem[] {
  const items: GoogleItem[] = [];
  for (const block of xml.split("<item>").slice(1)) {
    const body = block.slice(0, block.indexOf("</item>"));
    const item: Record<string, string | string[]> = {};
    for (const m of body.matchAll(/<(?:g:)?([a-z_0-9]+)>([\s\S]*?)<\/(?:g:)?\1>/g)) {
      const [, key, raw] = m;
      const value = unesc(raw);
      const prev = item[key];
      item[key] = prev === undefined ? value : Array.isArray(prev) ? [...prev, value] : [prev, value];
    }
    items.push(item as unknown as GoogleItem);
  }
  return items;
}

/**
 * Items from feed XML that arrives in chunks: parses each complete <item> as soon as it's in, so
 * the whole XML never sits in memory as one string.
 */
export async function* itemsFromXmlChunks(chunks: AsyncIterable<string>): AsyncGenerator<GoogleItem> {
  let buffer = "";
  for await (const chunk of chunks) {
    buffer += chunk;
    const end = buffer.lastIndexOf("</item>");
    if (end === -1) continue;
    const cut = end + "</item>".length;
    yield* itemsFromXml(buffer.slice(0, cut));
    buffer = buffer.slice(cut);
  }
}

// ---------------------------------------------------------------------------
// Multi-currency, multi-language, local inventory (preferences; used by per-country feeds)
// ---------------------------------------------------------------------------

export interface PowerSettings {
  /** Per country: prices in the store currency, or in the country's local currency. */
  currency: Record<string, "store" | "local">;
  multiLanguage: boolean;
  /** Per country: content language, when multi-language is on. */
  languages: Record<string, string>;
  localInventory: boolean;
}

/** Shopify locale codes: "fr", "pt-BR", "zh-TW". */
export const LOCALE_CODE = /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/;

export const DEFAULT_POWER: PowerSettings = { currency: {}, multiLanguage: false, languages: {}, localInventory: false };

export function parsePower(v: unknown, targets: string[]): PowerSettings {
  if (!v || typeof v !== "object") return { ...DEFAULT_POWER };
  const s = v as Partial<Record<keyof PowerSettings, unknown>>;
  const currency: PowerSettings["currency"] = {};
  const languages: PowerSettings["languages"] = {};
  for (const c of targets) {
    const cur = (s.currency as Record<string, unknown> | undefined)?.[c];
    if (cur === "local" || cur === "store") currency[c] = cur;
    const lang = (s.languages as Record<string, unknown> | undefined)?.[c];
    if (typeof lang === "string" && LOCALE_CODE.test(lang)) languages[c] = lang;
  }
  return { currency, multiLanguage: s.multiLanguage === true, languages, localInventory: s.localInventory === true };
}

/** Local currency per country (ISO 4217) for the countries Google accepts local prices in. */
export const LOCAL_CURRENCY: Record<string, string> = {
  AE: "AED", AR: "ARS", AT: "EUR", AU: "AUD", BE: "EUR", BR: "BRL", CA: "CAD", CH: "CHF", CL: "CLP",
  CO: "COP", CZ: "CZK", DE: "EUR", DK: "DKK", ES: "EUR", FI: "EUR", FR: "EUR", GB: "GBP", GR: "EUR",
  HK: "HKD", HU: "HUF", ID: "IDR", IE: "EUR", IL: "ILS", IN: "INR", IT: "EUR", JP: "JPY", KR: "KRW",
  MX: "MXN", MY: "MYR", NL: "EUR", NO: "NOK", NZ: "NZD", PE: "PEN", PH: "PHP", PL: "PLN", PT: "EUR",
  RO: "RON", SA: "SAR", SE: "SEK", SG: "SGD", SK: "EUR", TH: "THB", TR: "TRY", TW: "TWD", UA: "UAH",
  US: "USD", VN: "VND", ZA: "ZAR",
};
