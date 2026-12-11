import type { LoaderFunctionArgs } from "react-router";
import db from "../db.server";
import { getFeedXmlGz, getOrCreateFeed } from "../lib/feed.server";
import { gunzipStream } from "../lib/gzip.server";

/** Public feed URL for Google Merchant Center scheduled fetch: /feeds/<token>.xml */
export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const row = await db.feed.findUnique({ where: { token: params.token ?? "" }, select: { shop: true } });
  if (!row) return new Response("Not found", { status: 404 });

  // After uninstall the shop has no session; stop serving its catalog.
  const hasSession = (await db.session.count({ where: { shop: row.shop } })) > 0;
  if (!hasSession) return new Response("Feed no longer available", { status: 410 });

  const xmlGz = await getFeedXmlGz(await getOrCreateFeed(row.shop));
  if (!xmlGz) {
    return new Response("Feed is being prepared, try again in a few minutes", {
      status: 503,
      headers: { "Retry-After": "300" },
    });
  }

  const headers = new Headers({
    "Content-Type": "application/xml; charset=utf-8",
    "Cache-Control": "public, max-age=900",
    Vary: "Accept-Encoding",
  });
  if (/\bgzip\b/.test(request.headers.get("Accept-Encoding") ?? "")) {
    headers.set("Content-Encoding", "gzip");
    return new Response(new Uint8Array(xmlGz), { headers });
  }
  // Unzipped as it is sent: large feeds are bigger than Node's largest string.
  return new Response(gunzipStream(xmlGz), { headers });
};
