import type { GoogleItem } from "./types.js";
import { sizeTypeList } from "./apparel.js";

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

/**
 * Google Shopping RSS 2.0 feed (g: namespace), one chunk per item, so large catalogs can be
 * compressed as they are built instead of held as one huge string.
 */
export function* googleXmlChunks(items: GoogleItem[], shop: { title: string; link: string }): Generator<string> {
  yield xmlHeader(shop);
  for (const item of items) yield itemXml(item);
  yield XML_FOOTER;
}

export const xmlHeader = (shop: { title: string; link: string }) =>
  [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">`,
    `<channel>`,
    `<title>${esc(shop.title)}</title>`,
    `<link>${esc(shop.link)}</link>`,
    `<description>Product feed</description>`,
    "",
  ].join("\n");

export const XML_FOOTER = "</channel>\n</rss>";

/** One <item> block. */
export function itemXml(item: GoogleItem): string {
  const lines = ["<item>"];
  for (const [key, value] of Object.entries(item)) {
    if (value === undefined || value === "") continue;
    // size_type is kept as "petite,plus" in the item; Google wants one tag per value.
    const values = Array.isArray(value) ? value : key === "size_type" ? sizeTypeList(value) : [value];
    for (const v of values) {
      if (!v) continue;
      // RSS core tags have no g: prefix
      const tag = key === "title" || key === "link" || key === "description" ? key : `g:${key}`;
      lines.push(`<${tag}>${esc(String(v))}</${tag}>`);
    }
  }
  lines.push("</item>", "");
  return lines.join("\n");
}

/** Whole feed as one string (small catalogs, tests). */
export function toGoogleXml(items: GoogleItem[], shop: { title: string; link: string }): string {
  return [...googleXmlChunks(items, shop)].join("");
}

/** Google Merchant Center also accepts TSV. */
export function toTsv(items: GoogleItem[]): string {
  const cols = [...new Set(items.flatMap((i) => Object.keys(i)))];
  const cell = (v: unknown) => (Array.isArray(v) ? v.join(",") : String(v ?? "")).replace(/[\t\r\n]+/g, " ");
  return [cols.join("\t"), ...items.map((i) => cols.map((c) => cell(i[c])).join("\t"))].join("\n");
}
