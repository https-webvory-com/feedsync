import { describe, expect, it } from "vitest";
import type { CachedFeedItem } from "../../lib/feed/types";
import { filterItems, parseProductQuery, queryItems } from "./productQuery";

const row = (id: string, over: Partial<CachedFeedItem> = {}): CachedFeedItem => ({
  id,
  productId: `p${id}`,
  title: `Dress ${id}`,
  price: "10.00 USD",
  availability: "in_stock",
  score: 100,
  issues: [],
  ...over,
});

describe("filterItems (bulk edit on every matching variant)", () => {
  const items = [
    ...Array.from({ length: 60 }, (_, i) => row(String(i), { issues: [{ code: "missing_gender", message: "", severity: "warning" } as never] })),
    row("x", { title: "Men's shirt" }),
  ];

  it("returns all pages, not just the one on screen", () => {
    const query = parseProductQuery(new URLSearchParams("issue=missing_gender&pageSize=25"));
    expect(queryItems(items, query).rows).toHaveLength(25);
    expect(filterItems(items, query)).toHaveLength(60);
  });

  it("follows the search", () => {
    expect(filterItems(items, parseProductQuery(new URLSearchParams("q=shirt"))).map((i) => i.id)).toEqual(["x"]);
  });
});
