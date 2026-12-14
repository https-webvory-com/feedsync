import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Outlet, useLoaderData, useLocation, useNavigation, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { AppProvider } from "@shopify/shopify-app-react-router/react";

import { authenticate } from "../shopify.server";
import { POLARIS_URL } from "../polaris";
import { refreshPlan } from "../lib/billing.server";
import { skeletonFor, useDelayedFlag } from "../components/skeletons";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session, billing, admin } = await authenticate.admin(request);
  // Keep the plan cache fresh (asks Shopify at most every 10 minutes).
  await refreshPlan(session.shop, billing, admin);

  // eslint-disable-next-line no-undef
  return { apiKey: process.env.SHOPIFY_API_KEY || "" };
};

export default function App() {
  const { apiKey } = useLoaderData<typeof loader>();
  const location = useLocation();
  const navigation = useNavigation();
  // Moving to another page: show that page's skeleton until its data is ready.
  const next = navigation.state === "loading" ? navigation.location : undefined;
  const changingPage = !!next && next.pathname !== location.pathname;
  const showSkeleton = useDelayedFlag(changingPage, next?.key ?? "");
  const skeleton = showSkeleton && next ? skeletonFor(next.pathname) : null;

  return (
    <AppProvider apiKey={apiKey} polarisUrl={POLARIS_URL}>
      <s-app-nav>
        {/* rel="home": not listed in the menu; the app name opens Home (owner, 2026-12-14). */}
        {/* App Bridge s-app-nav: rel="home" (SAppNavLinkAttributes); Polaris' s-link type lacks it. */}
        <s-link href="/app" {...{ rel: "home" }}>
          Home
        </s-link>
        <s-link href="/app/products">Products</s-link>
        <s-link href="/app/analytics">Analytics</s-link>
        <s-link href="/app/channels">Channels</s-link>
        <s-link href="/app/settings">Settings</s-link>
        <s-link href="/app/plans">Plans</s-link>
        <s-link href="/app/help">Help</s-link>
      </s-app-nav>
      {skeleton ?? <Outlet />}
    </AppProvider>
  );
}

// Shopify needs React Router to catch some thrown responses, so that their headers are included in the response.
// Anything else (a bug, a failed loader) gets a calm error card instead of the framework's raw error page.
export function ErrorBoundary() {
  const error = useRouteError();
  const name = (error as { constructor?: { name?: string } } | null)?.constructor?.name;
  if (name === "ErrorResponse" || name === "ErrorResponseImpl") return boundary.error(error);
  console.error(error);
  return <AppError detail={import.meta.env.DEV && error instanceof Error ? error.message : undefined} />;
}

/** Plain HTML + app.css: the boundary renders outside AppProvider, where Polaris isn't loaded. */
function AppError({ detail }: { detail?: string }) {
  return (
    <div className="fs-error" role="alert">
      <span className="fs-error__icon" aria-hidden="true">!</span>
      <h1 className="fs-error__title">This page couldn&apos;t load</h1>
      <p className="fs-error__text">
        Your feed is not affected: Google still gets it as usual. Reload to try again.
      </p>
      {detail && <code className="fs-error__detail">{detail}</code>}
      <button type="button" className="fs-btn" onClick={() => window.location.reload()}>
        Reload page
      </button>
    </div>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
