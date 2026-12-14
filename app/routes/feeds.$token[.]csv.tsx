import type { LoaderFunctionArgs } from "react-router";
import { serveFeed } from "../lib/channels.server";

/** Public CSV feed URL for custom feeds: /feeds/<token>.csv?feed=<id>&country=<code> */
export const loader = ({ request, params }: LoaderFunctionArgs) => serveFeed(request, params.token ?? "", "csv");
