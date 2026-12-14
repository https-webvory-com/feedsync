import { describe, expect, it } from "vitest";
import { READY_SCORE, checkItem } from "./health";
import { item } from "../../test/fixtures";

const codes = (i: ReturnType<typeof item>) => checkItem(i).issues.map((x) => x.code);

describe("checkItem", () => {
  it("scores a complete item 100 with no issues", () => {
    const r = checkItem(item());
    expect(r.issues).toEqual([]);
    expect(r.score).toBe(100);
  });

  it.each([
    ["missing_title", { title: "" }],
    ["missing_description", { description: "" }],
    ["missing_image", { image_link: "" }],
    ["bad_price", { price: "29.99" }],
    ["bad_price", { price: "29.99 usd" }],
    ["bad_link", { link: "http://shop.example.com/p" }],
  ])("blocks the item: %s", (code, over) => {
    const r = checkItem(item(over));
    expect(r.issues.find((i) => i.code === code)?.severity).toBe("error");
    expect(r.score).toBeLessThanOrEqual(75);
  });

  it("takes 25 points per error and 6 per warning", () => {
    expect(checkItem(item({ image_link: "" })).score).toBe(75);
    expect(checkItem(item({ brand: undefined })).score).toBe(94);
    expect(checkItem(item({ image_link: "", brand: undefined })).score).toBe(69);
  });

  it("never goes below 0", () => {
    const r = checkItem(item({ title: "", description: "", image_link: "", price: "x", link: "x", brand: undefined }));
    expect(r.score).toBe(0);
  });

  it("warns about short and long titles", () => {
    expect(codes(item({ title: "Red dress" }))).toContain("title_too_short");
    expect(codes(item({ title: "x".repeat(151) }))).toContain("title_too_long");
  });

  it("asks for an identifier only when both GTIN and MPN are missing", () => {
    expect(codes(item({ gtin: undefined }))).not.toContain("missing_identifier");
    expect(codes(item({ gtin: undefined, mpn: undefined }))).toContain("missing_identifier");
  });

  it("asks for apparel details only on apparel", () => {
    const bare = { color: undefined, size: undefined, gender: undefined, age_group: undefined };
    expect(codes(item({ ...bare, product_type: "Dresses" }))).toEqual(
      expect.arrayContaining(["missing_color", "missing_size", "missing_gender", "missing_age_group"]),
    );
    expect(codes(item({ ...bare, title: "Ceramic mug for coffee lovers and tea fans alike", product_type: "Mugs" }))).not.toContain(
      "missing_color",
    );
  });

  it("counts an item as ready from READY_SCORE", () => {
    expect(READY_SCORE).toBe(80);
    expect(checkItem(item({ brand: undefined, google_product_category: undefined })).score).toBeGreaterThanOrEqual(READY_SCORE);
  });
});
