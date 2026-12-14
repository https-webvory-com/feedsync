import { describe, expect, it } from "vitest";
import {
  LOCALE_CODE,
  applyOverrides,
  blockedCountries,
  csvCell,
  itemsToCsv,
  parseBlocklist,
  parseBlocklistRule,
  parseDelimited,
  parsePower,
  readImport,
} from "./index";
import { item } from "../../test/fixtures";

describe("parseDelimited", () => {
  it("reads CSV with quotes, escaped quotes and new lines inside cells", () => {
    expect(parseDelimited('id,title\n1,"Hello, ""world"""\n2,"two\nlines"\n')).toEqual([
      ["id", "title"],
      ["1", 'Hello, "world"'],
      ["2", "two\nlines"],
    ]);
  });

  it("detects TSV and semicolon files from the header", () => {
    expect(parseDelimited("id\ttitle\n1\tA")).toEqual([["id", "title"], ["1", "A"]]);
    expect(parseDelimited("id;title\n1;A")).toEqual([["id", "title"], ["1", "A"]]);
  });

  it("handles a BOM, Windows line endings and blank lines", () => {
    expect(parseDelimited("﻿id,title\r\n1,A\r\n\r\n2,B")).toEqual([["id", "title"], ["1", "A"], ["2", "B"]]);
  });
});

describe("readImport", () => {
  it("needs an id column", () => {
    expect(readImport("title\nA").error).toMatch(/id column/);
  });

  it("reads editable columns, ignores others and skips empty cells", () => {
    const r = readImport("ID,Title,Brand,Secret,Color\n100,New title,,x,Blue\n101,,Zed,y,\n102,,,,\n");
    expect(r.overrides).toEqual({ "100": { title: "New title", color: "Blue" }, "101": { brand: "Zed" } });
    expect(r.rows).toBe(2);
    expect(r.ignored).toEqual(["secret"]);
    expect(r.columns.sort()).toEqual(["brand", "color", "title"]);
  });

  it("accepts g: prefixed and spaced headers", () => {
    expect(readImport("id,g:brand,age group\n1,Zed,adult").overrides["1"]).toEqual({ brand: "Zed", age_group: "adult" });
  });

  it("caps titles at 150 and descriptions at 5000 characters", () => {
    const r = readImport(`id,title,description\n1,${"t".repeat(200)},${"d".repeat(6000)}`);
    expect(r.overrides["1"].title).toHaveLength(150);
    expect(r.overrides["1"].description).toHaveLength(5000);
  });
});

describe("applyOverrides", () => {
  it("changes only the items it has values for", () => {
    const items = [item({ id: "1" }), item({ id: "2" })];
    const out = applyOverrides(items, { "1": { brand: "Zed" } });
    expect(out[0].brand).toBe("Zed");
    expect(out[1]).toBe(items[1]);
    expect(applyOverrides(items, {})).toBe(items);
  });
});

describe("CSV export", () => {
  it("quotes cells with commas, quotes and new lines", () => {
    expect(csvCell("plain")).toBe("plain");
    expect(csvCell('a,"b"')).toBe('"a,""b"""');
    expect(csvCell("a\nb")).toBe('"a\nb"');
    expect(csvCell(["x", "y"])).toBe('"x,y"');
    expect(csvCell(undefined)).toBe("");
  });

  it("starts with a BOM and the column header", () => {
    const csv = itemsToCsv([item()]);
    expect(csv.startsWith("﻿id,item_group_id,title")).toBe(true);
    expect(csv.split("\r\n")).toHaveLength(3);
  });
});

describe("country blocklist", () => {
  it("needs at least one valid target country", () => {
    expect(parseBlocklistRule({ countries: [] })).toBeNull();
    // The app always passes the store's target countries, so an unknown code never gets in.
    expect(parseBlocklistRule({ countries: ["XXX"] }, ["US"])).toBeNull();
    expect(parseBlocklistRule({ countries: ["1", ""] })).toBeNull();
    expect(parseBlocklistRule({ countries: ["fr"] }, ["US"])).toBeNull();
    expect(parseBlocklistRule({ countries: ["fr", "us"] }, ["US"])?.countries).toEqual(["US"]);
    expect(parseBlocklistRule("nope")).toBeNull();
  });

  it("keeps up to 30 rules", () => {
    expect(parseBlocklist(Array.from({ length: 40 }, () => ({ countries: ["US"] })))).toHaveLength(30);
  });

  it("blocks by collection or product type, or everything when the rule has no filter", () => {
    const rules = parseBlocklist([
      { countries: ["CA"], collections: ["clearance"] },
      { countries: ["FR"], productTypes: ["dresses"] },
      { countries: ["DE"] },
    ]);
    expect(blockedCountries(rules, { collections: ["clearance"], productType: "Shoes" }).sort()).toEqual(["CA", "DE"]);
    expect(blockedCountries(rules, { collections: [], productType: "Dresses" }).sort()).toEqual(["DE", "FR"]);
  });
});

describe("parsePower", () => {
  it("keeps currency and language choices for target countries only", () => {
    const p = parsePower({ currency: { US: "local", CA: "store", FR: "local" }, languages: { CA: "fr-CA", FR: "fr" }, multiLanguage: true }, ["US", "CA"]);
    expect(p.currency).toEqual({ US: "local", CA: "store" });
    expect(p.languages).toEqual({ CA: "fr-CA" });
    expect(p.multiLanguage).toBe(true);
  });

  it("drops invalid values", () => {
    const p = parsePower({ currency: { US: "yen" }, languages: { US: "not a code!" }, multiLanguage: "yes" }, ["US"]);
    expect(p).toMatchObject({ currency: {}, languages: {}, multiLanguage: false });
  });

  it("accepts Shopify locale codes", () => {
    for (const ok of ["fr", "pt-BR", "zh-TW", "fil", "sr-Latn"]) expect(LOCALE_CODE.test(ok)).toBe(true);
    for (const bad of ["", "f", "english", "fr_CA", "fr-"]) expect(LOCALE_CODE.test(bad)).toBe(false);
  });
});
