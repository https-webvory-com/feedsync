import { useEffect } from "react";
import type {
  ActionFunctionArgs,
  HeadersFunction,
  LoaderFunctionArgs,
} from "react-router";
import {
  useFetcher,
  useLoaderData,
  useNavigation,
  useSearchParams,
} from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { useAppBridge } from "@shopify/app-bridge-react";
import { useCopy } from "../components/CopyButton";
import { authenticate } from "../shopify.server";
import { publicOrigin } from "../lib/channels.server";
import {
  getFeedSummary,
  setProductsExcluded,
  startSync,
  stopSync,
} from "../lib/feed.server";
import {
  createSavedView,
  deleteSavedView,
  listSavedViews,
} from "../lib/savedViews.server";
import { FirstSyncState, SyncBanner, useSyncPolling } from "../components/sync";
import { ConnectGoogleModal } from "../components/ConnectGoogleModal";
import { GOOGLE_CONNECT_ENABLED } from "../lib/flags";
import { timeAgo } from "../lib/format";
import {
  GooglePerformanceCards,
  ProductIndexTable,
  ProductToolbar,
  ViewTabs,
  parseProductQuery,
  queryItems,
  toSearchParams,
  type ProductQuery,
  type SavedViewTab,
} from "../features/products";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const url = new URL(request.url);
  const [summary, savedViews] = await Promise.all([
    getFeedSummary(session.shop),
    listSavedViews(session.shop),
  ]);
  const query = parseProductQuery(url.searchParams);
  const sv = url.searchParams.get("sv");
  // Prices are stored as "981.00 CHF"; the feed uses one currency.
  const firstPrice = summary.compactItems[0]?.price ?? "";

  return {
    hasSnapshot: summary.hasSnapshot,
    syncing: summary.syncing,
    syncProgress: summary.syncProgress,
    syncStopped: summary.syncStopped,
    syncError: summary.syncError,
    query,
    savedViews,
    activeSavedViewId: savedViews.some((v) => v.id === sv) ? sv : null,
    issueOptions: summary.issues.map(({ code, message, count }) => ({
      code,
      message,
      count,
    })),
    currency: firstPrice.split(" ")[1] ?? null,
    feedUrl: `${publicOrigin(request)}/feeds/${summary.feed.token}.xml`,
    lastSynced: timeAgo(summary.feed.lastGeneratedAt),
    ...queryItems(summary.compactItems, query),
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const form = await request.formData();
  const intent = form.get("intent");

  if (intent === "refresh") {
    startSync(session.shop); // runs in the background; the page polls for the result
    return { ok: true, message: "Refreshing your feed" };
  }

  if (intent === "stop_sync") {
    await stopSync(session.shop);
    return { ok: true, message: "" }; // the polling toast says "Sync stopped"
  }

  if (intent === "exclude" || intent === "include") {
    const ids = form
      .getAll("productId")
      .map(String)
      .filter((id) => /^\d+$/.test(id));
    if (ids.length === 0) return { ok: false, message: "No products selected" };
    await setProductsExcluded(session.shop, ids, intent === "exclude");
    const noun = ids.length === 1 ? "product" : "products";
    return {
      ok: true,
      message:
        intent === "exclude"
          ? `${ids.length} ${noun} excluded from feed`
          : `${ids.length} ${noun} back in feed`,
    };
  }

  if (intent === "save_view") {
    const result = await createSavedView(
      session.shop,
      String(form.get("name") ?? ""),
      String(form.get("params") ?? ""),
    );
    return { ...result, savedViewId: result.ok ? result.id : undefined };
  }

  if (intent === "delete_view") {
    return deleteSavedView(session.shop, String(form.get("id") ?? ""));
  }

  return { ok: false, message: "Unknown action" };
};

export default function ProductsPage() {
  const d = useLoaderData<typeof loader>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigation = useNavigation();
  const fetcher = useFetcher<typeof action>();
  const shopify = useAppBridge();

  const intent = fetcher.formData?.get("intent");
  const refreshing =
    (fetcher.state !== "idle" && intent === "refresh") || d.syncing;
  const refresh = () =>
    fetcher.submit({ intent: "refresh" }, { method: "post" });
  const stop = () => fetcher.submit({ intent: "stop_sync" }, { method: "post" });
  const stopping = fetcher.state !== "idle" && intent === "stop_sync";
  useSyncPolling(d.syncing, d.syncError, d.syncStopped);
  const bulkPending =
    fetcher.state !== "idle" && (intent === "exclude" || intent === "include");

  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data?.message) {
      shopify.toast.show(fetcher.data.message, { isError: !fetcher.data.ok });
    }
  }, [fetcher.state, fetcher.data, shopify]);

  // Open a view right after saving it.
  const savedViewId =
    fetcher.data && "savedViewId" in fetcher.data
      ? fetcher.data.savedViewId
      : undefined;
  useEffect(() => {
    if (fetcher.state !== "idle" || !savedViewId) return;
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.set("sv", savedViewId);
        return next;
      },
      { preventScrollReset: true },
    );
  }, [fetcher.state, savedViewId, setSearchParams]);

  const updateQuery = (patch: Partial<ProductQuery>) => {
    const next = toSearchParams({ ...d.query, ...patch });
    // Paging stays inside a saved view; any other change makes it a new, unsaved view.
    const onlyPaging = Object.keys(patch).every((key) => key === "page");
    if (onlyPaging && d.activeSavedViewId) next.set("sv", d.activeSavedViewId);
    setSearchParams(next, { preventScrollReset: true });
  };

  const openSavedView = (view: SavedViewTab) => {
    const next = new URLSearchParams(view.params);
    next.set("sv", view.id);
    setSearchParams(next, { preventScrollReset: true });
  };

  const saveView = (name: string) => {
    const params = new URLSearchParams(searchParams);
    params.delete("sv");
    fetcher.submit(
      { intent: "save_view", name, params: params.toString() },
      { method: "post" },
    );
  };

  const deleteView = (id: string) => {
    fetcher.submit({ intent: "delete_view", id }, { method: "post" });
    setSearchParams(toSearchParams(d.query), { preventScrollReset: true });
  };

  // Header buttons must be s-button, so the confirmation is the icon and label.
  const { copied, copy } = useCopy();

  const viewPending =
    fetcher.state !== "idle" &&
    (intent === "save_view" || intent === "delete_view");

  const setExcluded = (productIds: string[], excluded: boolean) => {
    const form = new FormData();
    form.set("intent", excluded ? "exclude" : "include");
    for (const id of productIds) form.append("productId", id);
    fetcher.submit(form, { method: "post" });
  };

  return (
    <s-page heading="Products" inlineSize="large">
      <s-button
        slot="primary-action"
        variant="primary"
        icon="refresh"
        loading={refreshing}
        onClick={refresh}
      >
        Update feed
      </s-button>
      <s-button slot="secondary-actions" icon={copied ? "check" : "clipboard"} onClick={() => copy(d.feedUrl)}>
        {copied ? "Copied" : "Copy feed URL"}
      </s-button>
      <s-button
        slot="secondary-actions"
        icon="export"
        href={d.feedUrl}
        target="_blank"
      >
        Download XML
      </s-button>
      {GOOGLE_CONNECT_ENABLED && <ConnectGoogleModal />}

      {!d.hasSnapshot && !d.syncError && <FirstSyncState progress={d.syncProgress} />}
      <SyncBanner
        syncing={d.syncing && d.hasSnapshot}
        progress={d.syncProgress}
        onStop={stop}
        stopping={stopping}
        syncError={d.syncError}
        onRetry={refresh}
      />

      {d.hasSnapshot && (
        <s-stack direction="block" gap="base">
          <ProductToolbar
            currency={d.currency}
            lastSynced={d.lastSynced}
            syncing={d.syncing}
          />

          {GOOGLE_CONNECT_ENABLED && <GooglePerformanceCards />}

          <ProductIndexTable
            rows={d.rows}
            query={d.query}
            page={d.page}
            totalPages={d.totalPages}
            filteredCount={d.filteredCount}
            rangeStart={d.rangeStart}
            rangeEnd={d.rangeEnd}
            loading={navigation.state === "loading"}
            bulkPending={bulkPending}
            onQueryChange={updateQuery}
            onClearFilters={() =>
              setSearchParams(new URLSearchParams(), {
                preventScrollReset: true,
              })
            }
            onSetExcluded={setExcluded}
            issueOptions={d.issueOptions}
            tabs={
              <ViewTabs
                view={d.query.view}
                counts={d.counts}
                savedViews={d.savedViews}
                activeSavedViewId={d.activeSavedViewId}
                pending={viewPending}
                onSelectView={(view) => updateQuery({ view, page: 1 })}
                onOpenSavedView={openSavedView}
                onSaveView={saveView}
                onDeleteView={deleteView}
              />
            }
          />
        </s-stack>
      )}
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) =>
  boundary.headers(headersArgs);
