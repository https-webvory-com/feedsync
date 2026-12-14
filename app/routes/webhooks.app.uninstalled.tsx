import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { stopShopWork } from "../lib/feed.server";
import { disconnectGoogle } from "../lib/google.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, session, topic } = await authenticate.webhook(request);

  console.log(`Received ${topic} webhook for ${shop}`);

  // Webhook requests can trigger multiple times and after an app has already been uninstalled.
  // If this webhook already ran, the session may have been deleted previously.
  if (session) {
    await db.session.deleteMany({ where: { shop } });
  }
  // No session from here on: stop a running or scheduled sync. Feed data stays until shop/redact.
  stopShopWork(shop);
  // Uninstalled: give the merchant's Google access back (revoke the token, forget it).
  await disconnectGoogle(shop).catch(() => undefined);

  return new Response();
};
