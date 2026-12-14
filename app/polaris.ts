/**
 * Polaris web components bundle, shared by the server (preload Link header, shopify.server.ts) and the
 * page (AppProvider, login). Both must use the same URL or the browser preloads one bundle and runs
 * another. `polaris-2.js` follows the latest 2.x; Polaris 2 matches the Shopify admin's new look
 * (Built for Shopify deadline 2027-05-01). See docs/DECISIONS.md.
 */
export const POLARIS_URL = "https://cdn.shopify.com/shopifycloud/polaris-2.js";
