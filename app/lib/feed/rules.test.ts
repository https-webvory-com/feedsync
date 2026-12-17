import { describe, expect, it } from "vitest";
import { applyRules, describeConditions, parseRule, ruleMatches, type Condition, type FeedRule } from "./index";
import { item, product } from "../../test/fixtures";

const rule = (over: Partial<FeedRule>): FeedRule => ({ name: "r", conditions: [], actions: [], ...over });
const apply = (rules: FeedRule[], i = item(), p = product()) => applyRules([i], p, rules)[0];

describe("applyRules", () => {
  it("returns the same items when there are no active rules", () => {
    const items = [item()];
    expect(applyRules(items, product(), [])).toBe(items);
    expect(applyRules(items, product(), [rule({ enabled: false, actions: [{ field: "brand", type: "set", value: "X" }] })])).toBe(items);
  });

  it("does not change the original item", () => {
    const original = item();
    apply([rule({ actions: [{ field: "brand", type: "set", value: "X" }] })], original);
    expect(original.brand).toBe("Acme");
  });

  it("sets, prefixes and suffixes a value", () => {
    const out = apply([
      rule({
        actions: [
          { field: "brand", type: "set", value: "Zed" },
          { field: "title", type: "prefix", value: "NEW" },
          { field: "title", type: "suffix", value: "- Free shipping" },
        ],
      }),
    ]);
    expect(out.brand).toBe("Zed");
    expect(out.title.startsWith("NEW Red Evening Dress")).toBe(true);
    expect(out.title.endsWith("- Free shipping")).toBe(true);
  });

  it("fills {tokens} from the item and tidies the spaces in a template", () => {
    const out = apply([rule({ actions: [{ field: "title", type: "template", value: "{brand}  {color} dress {size}" }] })]);
    expect(out.title).toBe("Acme Red dress S");
  });

  it("matches on equals, contains, empty and not_empty (ignoring case)", () => {
    const m = (op: "equals" | "contains" | "empty" | "not_empty", field: string, value?: string) => ruleMatches(rule({ conditions: [{ field, op, value }] }), item(), product());
    expect(m("equals", "brand", "ACME")).toBe(true);
    expect(m("equals", "brand", "Ac")).toBe(false);
    expect(m("contains", "title", "evening")).toBe(true);
    expect(m("empty", "material")).toBe(true);
    expect(m("not_empty", "brand")).toBe(true);
  });

  it("compares numbers with gt and lt", () => {
    const m = (op: "gt" | "lt", value: string) => ruleMatches(rule({ conditions: [{ field: "price", op, value }] }), item(), product());
    expect(m("gt", "20")).toBe(true);
    expect(m("lt", "20")).toBe(false);
  });

  it("matches on the product's tags, collections and vendor", () => {
    const m = (field: string, value: string) => ruleMatches(rule({ conditions: [{ field, op: "contains", value }] }), item(), product());
    expect(m("tag", "evening")).toBe(true);
    expect(m("collection", "new-arrivals")).toBe(true);
    expect(m("vendor", "acme")).toBe(true);
    expect(m("tag", "winter")).toBe(false);
  });

  it("needs every condition, and an empty condition list matches all", () => {
    const actions = [{ field: "brand", type: "set" as const, value: "Zed" }];
    const both = rule({ conditions: [{ field: "brand", op: "equals", value: "Acme" }, { field: "color", op: "equals", value: "Blue" }], actions });
    expect(apply([both]).brand).toBe("Acme");
    expect(apply([rule({ actions })]).brand).toBe("Zed");
  });

  it("applies rules in order, so a later rule sees the earlier result", () => {
    const out = apply([
      rule({ actions: [{ field: "brand", type: "set", value: "Zed" }] }),
      rule({ conditions: [{ field: "brand", op: "equals", value: "Zed" }], actions: [{ field: "color", type: "set", value: "Blue" }] }),
    ]);
    expect(out.color).toBe("Blue");
  });
});

describe("rule conditions: OR, word lists and more fields", () => {
  const m = (conditions: Condition[], match?: "all" | "any", i = item(), p = product()) =>
    ruleMatches(rule({ conditions, match }), i, p);

  it("matches all conditions by default and any one with match any", () => {
    const conds: Condition[] = [
      { field: "brand", op: "equals", value: "Acme" },
      { field: "color", op: "equals", value: "Blue" },
    ];
    expect(m(conds)).toBe(false);
    expect(m(conds, "any")).toBe(true);
    expect(m([{ field: "color", op: "equals", value: "Blue" }, { field: "size", op: "equals", value: "XL" }], "any")).toBe(false);
  });

  it("checks a comma list with any of / none of, ignoring case", () => {
    expect(m([{ field: "title", op: "any_of", value: "gown, EVENING ,  " }])).toBe(true);
    expect(m([{ field: "title", op: "any_of", value: "gown, kids" }])).toBe(false);
    expect(m([{ field: "title", op: "none_of", value: "gown, kids" }])).toBe(true);
    expect(m([{ field: "title", op: "none_of", value: "gown, dress" }])).toBe(false);
  });

  it("supports not, starts with and ends with", () => {
    expect(m([{ field: "brand", op: "not_equals", value: "acme" }])).toBe(false);
    expect(m([{ field: "title", op: "not_contains", value: "shirt" }])).toBe(true);
    expect(m([{ field: "title", op: "starts_with", value: "red evening" }])).toBe(true);
    expect(m([{ field: "title", op: "ends_with", value: "occasion" }])).toBe(true);
  });

  it("reads description, Google category and image", () => {
    expect(m([{ field: "description", op: "contains", value: "wedding" }])).toBe(true);
    expect(m([{ field: "google_product_category", op: "equals", value: "2271" }])).toBe(true);
    expect(m([{ field: "image_link", op: "empty" }], "all", item({ image_link: "" }))).toBe(true);
  });
});

describe("fill if empty action", () => {
  it("fills an empty value and never overwrites one", () => {
    const actions = [{ field: "gender", type: "fill" as const, value: "unisex" }];
    expect(apply([rule({ actions })], item({ gender: undefined })).gender).toBe("unisex");
    expect(apply([rule({ actions })], item({ gender: "female" })).gender).toBe("female");
  });

  it("fills gender from words in the description with an OR rule", () => {
    const r = rule({
      match: "any",
      conditions: [
        { field: "title", op: "any_of", value: "men, gents" },
        { field: "description", op: "any_of", value: "wedding" },
      ],
      actions: [{ field: "gender", type: "fill", value: "female" }],
    });
    expect(apply([r], item({ gender: "" })).gender).toBe("female");
  });
});

describe("parseRule", () => {
  it("keeps match any only when there are two or more conditions", () => {
    const base = { name: "x", actions: [{ field: "gender", type: "fill", value: "female" }] };
    const one = parseRule({ ...base, match: "any", conditions: [{ field: "title", op: "any_of", value: "a, b" }] });
    const two = parseRule({
      ...base,
      match: "any",
      conditions: [
        { field: "title", op: "any_of", value: "a" },
        { field: "description", op: "contains", value: "b" },
      ],
    });
    expect(one?.match).toBeUndefined();
    expect(one?.actions[0].type).toBe("fill");
    expect(two?.match).toBe("any");
    expect(describeConditions(two!)).toBe('Title contains any of "a" or Description contains "b"');
  });

  it("drops unknown fields and ops", () => {
    const r = parseRule({
      name: "x",
      conditions: [
        { field: "secret", op: "contains", value: "a" },
        { field: "title", op: "regex", value: "a" },
        { field: "title", op: "contains", value: "a" },
      ],
      actions: [{ field: "gender", type: "set", value: "male" }],
    });
    expect(r?.conditions).toHaveLength(1);
  });
});
