/**
 * Product customization (Settings > Product customization): feed rules and metafield mappings.
 * Pure helpers shared by the server (sync) and the settings screens.
 */
import type { Action, Condition, FeedRule } from "./types.js";

/** Google attributes a rule or a metafield can write. */
export const GOOGLE_ATTRIBUTES = [
  { value: "title", label: "Title" },
  { value: "description", label: "Description" },
  { value: "brand", label: "Brand" },
  { value: "gtin", label: "GTIN" },
  { value: "mpn", label: "MPN" },
  { value: "identifier_exists", label: "Identifier exists" },
  { value: "color", label: "Color" },
  { value: "size", label: "Size" },
  { value: "material", label: "Material" },
  { value: "pattern", label: "Pattern" },
  { value: "gender", label: "Gender" },
  { value: "age_group", label: "Age group" },
  { value: "condition", label: "Condition" },
  { value: "google_product_category", label: "Google product category" },
  { value: "product_type", label: "Product type" },
  { value: "size_type", label: "Size type" },
  { value: "size_system", label: "Size system" },
  { value: "custom_label_0", label: "Custom label 0" },
  { value: "custom_label_1", label: "Custom label 1" },
  { value: "custom_label_2", label: "Custom label 2" },
  { value: "custom_label_3", label: "Custom label 3" },
  { value: "custom_label_4", label: "Custom label 4" },
] as const;

const ATTRIBUTE_SET = new Set<string>(GOOGLE_ATTRIBUTES.map((a) => a.value));
export const attributeLabel = (v: string) => GOOGLE_ATTRIBUTES.find((a) => a.value === v)?.label ?? v;

/** Fields a rule condition can check. */
export const CONDITION_FIELDS = [
  { value: "title", label: "Title" },
  { value: "description", label: "Description" },
  { value: "brand", label: "Brand" },
  { value: "vendor", label: "Vendor" },
  { value: "product_type", label: "Product type" },
  { value: "tag", label: "Tags" },
  { value: "collection", label: "Collection handle" },
  { value: "google_product_category", label: "Google category" },
  { value: "color", label: "Color" },
  { value: "size", label: "Size" },
  { value: "material", label: "Material" },
  { value: "gender", label: "Gender" },
  { value: "age_group", label: "Age group" },
  { value: "gtin", label: "GTIN" },
  { value: "image_link", label: "Image" },
  { value: "price", label: "Price" },
  { value: "availability", label: "Availability" },
] as const;

const CONDITION_SET = new Set<string>(CONDITION_FIELDS.map((f) => f.value));
export const conditionFieldLabel = (v: string) => CONDITION_FIELDS.find((f) => f.value === v)?.label ?? v;

export const CONDITION_OPS: { value: Condition["op"]; label: string; needsValue: boolean }[] = [
  { value: "contains", label: "contains", needsValue: true },
  { value: "any_of", label: "contains any of", needsValue: true },
  { value: "not_contains", label: "does not contain", needsValue: true },
  { value: "none_of", label: "contains none of", needsValue: true },
  { value: "equals", label: "is", needsValue: true },
  { value: "not_equals", label: "is not", needsValue: true },
  { value: "starts_with", label: "starts with", needsValue: true },
  { value: "ends_with", label: "ends with", needsValue: true },
  { value: "gt", label: "is greater than", needsValue: true },
  { value: "lt", label: "is less than", needsValue: true },
  { value: "empty", label: "is empty", needsValue: false },
  { value: "not_empty", label: "is not empty", needsValue: false },
];

export const ACTION_TYPES: { value: Action["type"]; label: string }[] = [
  { value: "fill", label: "Fill if empty" },
  { value: "suffix", label: "Add at the end" },
  { value: "prefix", label: "Add at the start" },
  { value: "set", label: "Replace with" },
];

/** Values a rule can insert, written as {token} in the text. */
export const RULE_TOKENS = ["brand", "color", "size", "material", "product_type", "gender"] as const;

export const MAX_RULES = 50;
export const MAX_CONDITIONS = 10;
/** Ops whose value is a comma-separated word list. */
export const LIST_OPS: readonly Condition["op"][] = ["any_of", "none_of"];
export const MAX_MAPPINGS = 50;

const text = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const newId = () => Math.random().toString(36).slice(2, 10);

/** Validates a rule from the client. Returns null when it cannot be used. */
export function parseRule(input: unknown): FeedRule | null {
  if (!input || typeof input !== "object") return null;
  const r = input as Partial<FeedRule>;
  const conditions: Condition[] = (Array.isArray(r.conditions) ? r.conditions : [])
    .slice(0, MAX_CONDITIONS)
    .filter((c): c is Condition => !!c && CONDITION_SET.has(c.field) && CONDITION_OPS.some((o) => o.value === c.op))
    .map((c) => {
      const needsValue = CONDITION_OPS.find((o) => o.value === c.op)!.needsValue;
      return { field: c.field, op: c.op, ...(needsValue ? { value: text(c.value, 200).trim() } : {}) };
    })
    .filter((c) => c.value === undefined || c.value !== "");
  const actions: Action[] = (Array.isArray(r.actions) ? r.actions : [])
    .slice(0, 5)
    .filter((a): a is Action => !!a && ATTRIBUTE_SET.has(a.field) && ACTION_TYPES.some((t) => t.value === a.type))
    .map((a) => ({ field: a.field, type: a.type, value: text(a.value, 500) }))
    .filter((a) => a.value.trim() !== "");
  if (actions.length === 0) return null;
  return {
    id: typeof r.id === "string" && /^[a-z0-9]{1,20}$/.test(r.id) ? r.id : newId(),
    name: text(r.name, 80).trim(),
    enabled: r.enabled !== false,
    ...(r.match === "any" && conditions.length > 1 ? { match: "any" as const } : {}),
    conditions,
    actions,
  };
}

export function parseRules(json: string): FeedRule[] {
  try {
    const raw = JSON.parse(json || "[]") as unknown[];
    // Old rules had no id: give them one so they can be edited.
    return Array.isArray(raw) ? raw.map((r) => ({ enabled: true, id: newId(), ...(r as FeedRule) })) : [];
  } catch {
    return [];
  }
}

export function describeConditions(rule: FeedRule): string {
  if (rule.conditions.length === 0) return "All products";
  return rule.conditions
    .map((c) => {
      const op = CONDITION_OPS.find((o) => o.value === c.op)?.label ?? c.op;
      return `${conditionFieldLabel(c.field)} ${op}${c.value !== undefined ? ` "${c.value}"` : ""}`;
    })
    .join(rule.match === "any" ? " or " : " and ");
}

export function describeActions(rule: FeedRule): string {
  return rule.actions
    .map((a) => {
      const field = attributeLabel(a.field);
      if (a.type === "set") return `Set ${field} to "${a.value}"`;
      if (a.type === "fill") return `Fill empty ${field} with "${a.value}"`;
      if (a.type === "template") return `Set ${field} to "${a.value}"`;
      return `Add "${a.value}" ${a.type === "prefix" ? "at the start of" : "at the end of"} ${field}`;
    })
    .join(", ");
}

// ---------------------------------------------------------------------------
// Metafield mappings
// ---------------------------------------------------------------------------

export interface MetafieldMapping {
  id: string;
  owner: "product" | "variant";
  namespace: string;
  key: string;
  /** Definition name, for display. */
  name: string;
  /** For metaobject references: which field of the metaobject holds the value. */
  metaobjectField?: string;
  /** Google attribute the value goes into. */
  attribute: string;
}

const KEY_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

export function parseMapping(input: unknown): MetafieldMapping | null {
  if (!input || typeof input !== "object") return null;
  const m = input as Partial<MetafieldMapping>;
  const namespace = text(m.namespace, 64);
  const key = text(m.key, 64);
  if (!KEY_PATTERN.test(namespace) || !KEY_PATTERN.test(key) || !ATTRIBUTE_SET.has(String(m.attribute))) return null;
  const field = text(m.metaobjectField, 64);
  return {
    id: typeof m.id === "string" && /^[a-z0-9]{1,20}$/.test(m.id) ? m.id : newId(),
    owner: m.owner === "variant" ? "variant" : "product",
    namespace,
    key,
    name: text(m.name, 100) || `${namespace}.${key}`,
    ...(KEY_PATTERN.test(field) ? { metaobjectField: field } : {}),
    attribute: String(m.attribute),
  };
}

export function parseMappings(v: unknown): MetafieldMapping[] {
  if (!Array.isArray(v)) return [];
  return v
    .map(parseMapping)
    .filter((m): m is MetafieldMapping => !!m)
    .slice(0, MAX_MAPPINGS);
}

/** A metafield definition merchants can map (from Shopify). */
export interface MetafieldSource {
  owner: "product" | "variant";
  name: string;
  namespace: string;
  key: string;
  type: string;
  /** For metaobject references: the fields of the referenced metaobject, when known. */
  metaobjectFields?: { key: string; name: string }[];
  metaobjectName?: string;
}

/**
 * Turns a raw metafield value into feed text: lists become "a, b", measurements their value + unit,
 * booleans yes/no; anything else is used as is.
 */
export function metafieldText(raw: string | null | undefined): string {
  if (raw === null || raw === undefined) return "";
  const value = raw.trim();
  if (!value.startsWith("[") && !value.startsWith("{")) return value;
  try {
    const parsed: unknown = JSON.parse(value);
    const one = (v: unknown): string =>
      v && typeof v === "object" && "value" in v
        ? `${(v as { value: unknown }).value}${"unit" in v ? ` ${String((v as { unit: unknown }).unit).toLowerCase()}` : ""}`
        : typeof v === "string" || typeof v === "number"
          ? String(v)
          : "";
    return Array.isArray(parsed) ? parsed.map(one).filter(Boolean).join(", ") : one(parsed) || value;
  } catch {
    return value;
  }
}
