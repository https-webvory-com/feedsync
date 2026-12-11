import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { onProductsChanged } from "../lib/feed.server";

// products/create, products/update, products/delete: mark the feed stale and, if the merchant
// keeps the feed in step with product changes, rebuild it shortly after (debounced).
export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop } = await authenticate.webhook(request);
  await onProductsChanged(shop);
  return new Response(null, { status: 200 });
};
