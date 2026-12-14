import type { LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { exportFeedCsv } from "../lib/feed.server";
import { getPlan } from "../lib/billing.server";
import { cheapestPlanWith, upgradeMessage } from "../lib/plans";

/** Power tools > Export: the feed as a CSV download (fetched by the page with the session token). */
export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const plan = await getPlan(session.shop);
  if (!plan.limits.importExport) {
    return new Response(upgradeMessage("CSV export", cheapestPlanWith((l) => l.importExport)), { status: 402 });
  }
  const { name, gzipBody } = await exportFeedCsv(session.shop);
  // The browser unzips it on the fly (Content-Encoding), so the download is still a plain CSV.
  return new Response(gzipBody, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Encoding": "gzip",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
};
