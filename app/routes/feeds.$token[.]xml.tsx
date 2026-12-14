import type { LoaderFunctionArgs } from "react-router";
import { serveFeed } from "../lib/channels.server";

/**
 * Public feed URL: /feeds/<token>.xml is the Google feed (scheduled fetch in Merchant Center).
 * ?channel=<id> serves another marketplace, ?feed=<id> a custom feed, &country=<code> a country.
 */
export const loader = ({ request, params }: LoaderFunctionArgs) => serveFeed(request, params.token ?? "", "xml");
