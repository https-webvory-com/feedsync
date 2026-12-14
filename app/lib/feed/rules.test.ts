import { describe, expect, it } from "vitest";
import { applyRules, ruleMatches, type FeedRule } from "./index";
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
