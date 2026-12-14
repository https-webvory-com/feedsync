/**
 * Optional access scopes (shopify.app.toml > optional_scopes). The app works without them; a
 * merchant turns each one on with a button, and can take it back in Shopify admin > Apps.
 * Safe for client code: pages pass these to `shopify.scopes.request`.
 */

/** Settings > Shopify Markets: read the store's markets so each country's feed gets its local price. */
export const MARKETS_SCOPES = ["read_markets"];

/** Analytics > Sales: read the last 60 days of orders to show what the feed sells. */
export const ORDERS_SCOPES = ["read_orders"];

/** Power tools > Multi-language: read Shopify translations and the store's published languages. */
export const TRANSLATIONS_SCOPES = ["read_translations", "read_locales"];

export const hasScopes = (granted: string[], wanted: string[]) => wanted.every((s) => granted.includes(s));
