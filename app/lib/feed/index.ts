import { checkItem } from "./health.js";
import { mapProduct } from "./mapper.js";
import { applyRules } from "./rules.js";
import { applyIdentifierExists, normalizeApparel, requiresApparel } from "./apparel.js";
import { DEFAULT_FEED_SETTINGS } from "./settings.js";
import type { FeedContext, FeedRule, Filter, GoogleItem, ShopifyProduct } from "./types.js";

export * from "./types.js";
export * from "./settings.js";
export * from "./customization.js";
export * from "./integrations.js";
export * from "./powertools.js";
export * from "./channels.js";
export * from "./editable.js";
export * from "./apparel.js";
export { mapProduct, lastId, stripHtml } from "./mapper.js";
export { applyRules, ruleMatches } from "./rules.js";
export { checkItem, READY_SCORE } from "./health.js";
export { googleXmlChunks, toGoogleXml, toTsv, xmlHeader, itemXml, XML_FOOTER } from "./xml.js";

/** Full pipeline: products -> filtered variants -> rules -> health-checked items. */
export function buildFeed(
  products: ShopifyProduct[],
  ctx: FeedContext,
  opts: { filter?: Filter; rules?: FeedRule[] } = {},
) {
  const settings = ctx.settings ?? DEFAULT_FEED_SETTINGS;
  const items: GoogleItem[] = [];
  for (const p of products) {
    const mapped = mapProduct(p, ctx, opts.filter);
    // After rules: clean values into Google's words, then identifier_exists for items with no GTIN or MPN.
    for (const item of applyRules(mapped, p, opts.rules ?? [])) {
      items.push(applyIdentifierExists(normalizeApparel(item), settings.identifierExists));
    }
  }
  const apparelRequired = requiresApparel(settings.targetCountries);
  const checked = items.map((item) => ({ item, ...checkItem(item, { apparelRequired }) }));
  const avg = checked.length ? Math.round(checked.reduce((s, c) => s + c.score, 0) / checked.length) : 0;
  return { items, checked, feedScore: avg };
}
