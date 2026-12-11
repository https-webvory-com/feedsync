import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { getFeedSettings, setProductsExcluded } from "../lib/feed.server";

/**
 * Shopify Flow actions "Include in Google feed" / "Exclude from Google feed"
 * (extensions/flow-*-google). Flow signs each request; authenticate.flow checks it.
 * Turned off in Settings > Integration > Shopify Flow: the request succeeds but changes nothing.
 */
export const action = async ({ request, params }: ActionFunctionArgs) => {
  const { session, payload } = await authenticate.flow(request);
  const exclude = params.action === "exclude";
  if (!exclude && params.action !== "include") return new Response("Unknown action", { status: 404 });

  const settings = await getFeedSettings(session.shop);
  if (!settings.integrations.flowEnabled) return new Response(null, { status: 200 });

  const productId = String((payload as { properties?: { product_id?: unknown } }).properties?.product_id ?? "");
  const id = productId.split("/").pop() ?? "";
  if (!/^\d+$/.test(id)) return new Response("Missing product", { status: 400 });

  await setProductsExcluded(session.shop, [id], exclude);
  return new Response(null, { status: 200 });
};
