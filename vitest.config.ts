import { defineConfig } from "vitest/config";

/**
 * Automated tests (`npm test`). Separate from vite.config.ts so the React Router plugin stays out of
 * the way. Tests live next to the code as `*.test.ts`. They need no Shopify store and no network:
 * Shopify and the database are faked where a module touches them.
 */
export default defineConfig({
  test: {
    include: ["app/**/*.test.ts"],
    environment: "node",
    // shopify.server.ts reads these when a module imports it; the values are never used to call Shopify.
    env: {
      SHOPIFY_API_KEY: "test-key",
      SHOPIFY_API_SECRET: "test-secret",
      SHOPIFY_APP_URL: "https://example.test",
      SCOPES: "read_products",
      FREE_SHOPS: "",
    },
  },
});
