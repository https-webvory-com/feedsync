import type { Condition, FeedRule, GoogleItem, ShopifyProduct } from "./types.js";

function getValue(item: GoogleItem, product: ShopifyProduct, field: string): string {
  if (field === "tag") return (product.tags ?? []).join(",");
  if (field === "collection") return (product.collections ?? []).join(",");
  if (field === "vendor") return product.vendor ?? "";
  const v = item[field];
  return Array.isArray(v) ? v.join(",") : (v ?? "");
}

/** "women, ladies" -> ["women", "ladies"] (lowercase, empty parts dropped). */
export function wordList(value: string): string[] {
  return value
    .split(",")
    .map((w) => w.trim().toLowerCase())
    .filter(Boolean);
}

function matches(c: Condition, item: GoogleItem, product: ShopifyProduct): boolean {
  const actual = getValue(item, product, c.field);
  const expected = c.value ?? "";
  const a = actual.toLowerCase();
  const e = expected.toLowerCase();
  switch (c.op) {
    case "equals": return a === e;
    case "not_equals": return a !== e;
    case "contains": return a.includes(e);
    case "not_contains": return !a.includes(e);
    case "any_of": return wordList(expected).some((w) => a.includes(w));
    case "none_of": return !wordList(expected).some((w) => a.includes(w));
    case "starts_with": return a.startsWith(e);
    case "ends_with": return a.endsWith(e);
    case "gt": return parseFloat(actual) > parseFloat(expected);
    case "lt": return parseFloat(actual) < parseFloat(expected);
    case "empty": return actual.trim() === "";
    case "not_empty": return actual.trim() !== "";
  }
}

function template(tpl: string, item: GoogleItem): string {
  return tpl
    .replace(/\{(\w+)\}/g, (_, key) => {
      const v = item[key];
      return Array.isArray(v) ? v.join(" ") : (v ?? "");
    })
    .replace(/\s+/g, " ")
    .trim();
}

/** Fills {tokens} in a rule value, keeping the spacing the merchant typed. */
function fill(value: string, item: GoogleItem): string {
  return value.replace(/\{(\w+)\}/g, (_, key) => {
    const v = item[key];
    return Array.isArray(v) ? v.join(" ") : (v ?? "");
  });
}

/** Joins two pieces with one space, unless one side is empty or already spaced. */
function join(a: string, b: string): string {
  if (!a.trim()) return b.trim();
  if (!b.trim()) return a.trim();
  return `${a.trimEnd()} ${b.trimStart()}`;
}

/**
 * True when the rule's conditions match this item: all of them ("all", the default) or at least one
 * ("any"). An empty condition list matches every item.
 */
export function ruleMatches(rule: FeedRule, item: GoogleItem, product: ShopifyProduct): boolean {
  if (rule.conditions.length === 0) return true;
  const test = (c: Condition) => matches(c, item, product);
  return rule.match === "any" ? rule.conditions.some(test) : rule.conditions.every(test);
}

export function applyRules(items: GoogleItem[], product: ShopifyProduct, rules: FeedRule[]): GoogleItem[] {
  const active = rules.filter((r) => r.enabled !== false);
  if (active.length === 0) return items;
  return items.map((orig) => {
    const item = { ...orig };
    for (const rule of active) {
      if (!ruleMatches(rule, item, product)) continue;
      for (const a of rule.actions) {
        const current = String(item[a.field] ?? "");
        const value = fill(a.value, item);
        if (a.type === "set") item[a.field] = value.trim();
        if (a.type === "fill" && !current.trim()) item[a.field] = value.trim();
        if (a.type === "prefix") item[a.field] = join(value, current);
        if (a.type === "suffix") item[a.field] = join(current, value);
        if (a.type === "template") item[a.field] = template(a.value, item);
      }
    }
    return item;
  });
}
