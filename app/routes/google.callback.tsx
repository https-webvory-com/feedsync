import type { LoaderFunctionArgs } from "react-router";
import db from "../db.server";
import { finishGoogleSignIn, GoogleError } from "../lib/google.server";

/**
 * Google redirects here after sign-in (GOOGLE_REDIRECT_URI). This page runs in the pop-up that
 * Settings opened: it tells the app the result and closes itself. Outside Shopify admin, so it
 * is trusted only through the one-time `state` created for the shop.
 */
export const loader = async ({ request }: LoaderFunctionArgs) => {
  const url = new URL(request.url);
  const state = url.searchParams.get("state") ?? "";
  const code = url.searchParams.get("code");
  const denied = url.searchParams.get("error");

  let ok = false;
  let message = "Google sign-in was cancelled.";
  if (code && state && !denied) {
    try {
      await finishGoogleSignIn(state, code);
      ok = true;
      message = "Google account connected. You can close this window.";
    } catch (err) {
      message = err instanceof GoogleError ? err.message : "Google sign-in failed. Please try again.";
      if (!(err instanceof GoogleError)) console.error("[google] sign-in failed", err);
    }
  } else if (state) {
    // Cancelled on Google's screen: drop the unused state.
    await db.googleOAuthState.deleteMany({ where: { state } });
  }
  return new Response(page(ok, message), {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  });
};

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Only the app's own page (the opener) may read the result. */
function appOrigin() {
  try {
    return new URL(process.env.SHOPIFY_APP_URL ?? "").origin;
  } catch {
    return "*"; // the message carries no secret: the app just reloads its data
  }
}

function page(ok: boolean, message: string) {
  const result = JSON.stringify({ type: "feedsync:google", ok, message });
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>FeedSync · Google</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{font:14px/1.5 Inter,-apple-system,"Segoe UI",sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;background:#f1f1f1;color:#303030}
main{background:#fff;border:1px solid #e3e3e3;border-radius:8px;padding:24px 28px;max-width:360px;text-align:center}
b{display:block;font-size:15px;margin-bottom:6px}</style></head>
<body><main><b>${ok ? "Connected" : "Not connected"}</b>${esc(message)}</main>
<script>
try { if (window.opener) window.opener.postMessage(${result.replace(/</g, "\\u003c")}, ${JSON.stringify(appOrigin())}); } catch (e) {}
setTimeout(function () { window.close(); }, ${ok ? 600 : 4000});
</script></body></html>`;
}
