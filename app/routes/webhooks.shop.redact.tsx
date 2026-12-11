import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { deleteShopData } from "../lib/feed.server";

// Mandatory compliance webhook (48 hours after uninstall): delete everything we hold for the shop.
export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, topic } = await authenticate.webhook(request);
  console.log(`Received ${topic} for ${shop}`);
  await deleteShopData(shop);
  return new Response();
};
