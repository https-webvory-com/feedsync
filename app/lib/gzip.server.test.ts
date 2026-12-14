import { describe, expect, it } from "vitest";
import { errorSummary, gunzipChunks, gunzipJson, gzipChunks, gzipJson } from "./gzip.server";

describe("gzip helpers", () => {
  it("round-trips JSON", () => {
    const value = { a: [1, 2, { b: "é ü 日本" }], c: null };
    expect(gunzipJson(gzipJson(value), null)).toEqual(value);
  });

  it("gives the fallback for missing or empty data", () => {
    expect(gunzipJson(null, "x")).toBe("x");
    expect(gunzipJson(undefined, 5)).toBe(5);
    expect(gunzipJson(new Uint8Array(), [])).toEqual([]);
  });

  it("round-trips text chunks, including characters cut across chunks", async () => {
    const text = "Café 日本語 — ".repeat(5000);
    const gz = await gzipChunks((function* () {
      for (let i = 0; i < text.length; i += 1000) yield text.slice(i, i + 1000);
    })());
    let out = "";
    for await (const chunk of gunzipChunks(gz)) out += chunk;
    expect(out).toBe(text);
    expect(gz.length).toBeLessThan(text.length);
  });
});

describe("errorSummary", () => {
  it("makes one short line", () => {
    const e = new Error("line one\n   line two\twith   spaces");
    expect(errorSummary(e)).toBe("Error: line one line two with spaces");
    expect(errorSummary("plain")).toBe("plain");
    const long = errorSummary(new Error("x".repeat(1000)), 50);
    expect(long).toHaveLength(51);
    expect(long.endsWith("…")).toBe(true);
  });
});
