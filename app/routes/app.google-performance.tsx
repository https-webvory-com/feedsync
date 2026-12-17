import type { LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { GoogleError, getGoogleConnection, getGooglePerformance, type GooglePerformance } from "../lib/google.server";
import { getFeedSummary } from "../lib/feed.server";

export interface TopProduct {
  offerId: string;
  title: string;
  image?: string;
  productId?: string;
}

export type GooglePerformanceResult =
  | { ok: true; data: GooglePerformance; products: TopProduct[] }
  | { ok: false; connected: boolean; message: string };

/**
 * Google performance for the Products and Analytics cards, loaded after the page so Merchant
 * Center's report never slows the page down. ?days=7|30|90&country=US
 */
export const loader = async ({ request }: LoaderFunctionArgs): Promise<GooglePerformanceResult> => {
  const { session } = await authenticate.admin(request);
  const url = new URL(request.url);
  const days = [7, 30, 90].includes(Number(url.searchParams.get("days"))) ? Number(url.searchParams.get("days")) : 30;
  const country = url.searchParams.get("country") ?? undefined;

  const conn = await getGoogleConnection(session.shop).catch(() => null);
  if (!conn?.merchantId) return { ok: false, connected: false, message: "Connect Google Merchant Center to see these numbers." };
  try {
    const [data, summary] = await Promise.all([getGooglePerformance(session.shop, days, country), getFeedSummary(session.shop)]);
    const byGoogleId = new Map(summary.compactItems.map((i) => [i.googleId ?? i.id, i]));
    const products = data.top.map(({ offerId }) => {
      const item = byGoogleId.get(offerId);
      return { offerId, title: item?.title ?? offerId, image: item?.image, productId: item?.productId };
    });
    return { ok: true, data, products };
  } catch (err) {
    if (err instanceof GoogleError) return { ok: false, connected: true, message: err.message };
    console.error("[google-performance] failed:", err);
    return { ok: false, connected: true, message: "Couldn't read performance from Google. Try again later." };
  }
};
