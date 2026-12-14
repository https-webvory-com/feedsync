import { describe, expect, it } from "vitest";
import { itemXml, itemsFromXml, itemsFromXmlChunks, toGoogleXml, toTsv } from "./index";
import { item } from "../../test/fixtures";

const shop = { title: "Shop & Co", link: "https://shop.example.com" };

describe("feed XML", () => {
  it("writes a Google Shopping RSS feed", () => {
    const xml = toGoogleXml([item()], shop);
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(xml).toContain('xmlns:g="http://base.google.com/ns/1.0"');
    expect(xml).toContain("<title>Shop &amp; Co</title>");
    expect(xml.trim().endsWith("</rss>")).toBe(true);
  });

  it("uses plain tags for title, link and description and g: for the rest", () => {
    const xml = itemXml(item());
    expect(xml).toContain("<title>Red Evening Dress");
    expect(xml).toContain("<link>https://shop.example.com/products/red-evening-dress</link>");
    expect(xml).toContain("<g:id>100</g:id>");
    expect(xml).toContain("<g:price>29.99 USD</g:price>");
  });

  it("escapes special characters and skips empty values", () => {
    const xml = itemXml(item({ title: `5" <Dress> & 'Co'`, brand: "", material: undefined }));
    expect(xml).toContain("5&quot; &lt;Dress&gt; &amp; &apos;Co&apos;");
    expect(xml).not.toContain("g:brand");
    expect(xml).not.toContain("g:material");
  });

  it("repeats a tag for each value of a list", () => {
    const xml = itemXml(item({ additional_image_link: ["https://a/1.jpg", "https://a/2.jpg"] }));
    expect(xml.match(/<g:additional_image_link>/g)).toHaveLength(2);
  });

  it("reads items back exactly (round trip)", () => {
    const original = item({ title: `A & B "quoted" <tag>`, additional_image_link: ["https://a/1.jpg", "https://a/2.jpg"] });
    const [back] = itemsFromXml(toGoogleXml([original], shop));
    expect(back.title).toBe(original.title);
    expect(back.additional_image_link).toEqual(original.additional_image_link);
    expect(back.id).toBe("100");
  });

  it("reads items from chunks cut in the middle of a tag", async () => {
    const xml = toGoogleXml([item({ id: "1" }), item({ id: "2" }), item({ id: "3" })], shop);
    async function* chunks() {
      for (let i = 0; i < xml.length; i += 7) yield xml.slice(i, i + 7);
    }
    const ids: string[] = [];
    for await (const i of itemsFromXmlChunks(chunks())) ids.push(i.id);
    expect(ids).toEqual(["1", "2", "3"]);
  });

  it("writes TSV with one column per field and no tabs or new lines in cells", () => {
    const tsv = toTsv([item({ title: "a\tb\nc" })]).split("\n");
    expect(tsv[0].split("\t")).toContain("title");
    expect(tsv).toHaveLength(2);
    expect(tsv[1]).toContain("a b c");
  });
});
