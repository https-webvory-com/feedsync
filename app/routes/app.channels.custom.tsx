import { useEffect, useState } from "react";
import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useFetcher, useLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { useAppBridge } from "@shopify/app-bridge-react";
import { authenticate } from "../shopify.server";
import { getOrCreateFeed } from "../lib/feed.server";
import { deleteCustomFeed, feedUrl, getFeedFetches, publicOrigin, saveCustomFeed, syncFeeds } from "../lib/channels.server";
import { MAX_CUSTOM_FEEDS, feedCountries, parseFeedSettings, type CustomFeed, type FeedFormat } from "../lib/feed";
import { timeAgo } from "../lib/format";
import { showModal } from "../components/BrandButton";
import { IconTile } from "../components/ui";
import { countryName } from "../features/settings/locales";
import {
  ChannelMark,
  ColumnsEditor,
  CountryChips,
  FeedUrlList,
  IdFormatFields,
  UtmFields,
} from "../features/channels/ChannelControls";
import { arrowNav } from "../components/a11y";

const FORM_MODAL = "custom-feed-form";
const URLS_MODAL = "custom-feed-urls";
const DELETE_MODAL = "custom-feed-delete";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const [feed, fetches] = await Promise.all([getOrCreateFeed(session.shop), getFeedFetches(session.shop)]);
  const settings = parseFeedSettings(feed.settingsJson);
  const origin = publicOrigin(request);
  return {
    targets: settings.targetCountries,
    feeds: settings.customFeeds.map((f) => ({
      ...f,
      lastRead: fetches[`custom:${f.id}`] ? timeAgo(new Date(fetches[`custom:${f.id}`])) : null,
      urls: feedCountries(f, settings.targetCountries).map((country) => ({
        country,
        url: feedUrl(origin, feed.token, { kind: "custom", id: f.id }, country, settings.targetCountries, f.format),
      })),
    })),
    feedUpdated: timeAgo(feed.lastGeneratedAt),
    max: MAX_CUSTOM_FEEDS,
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const form = await request.formData();
  const intent = form.get("intent");
  if (intent === "delete") {
    await deleteCustomFeed(session.shop, String(form.get("id") ?? ""));
    return { ok: true, message: "Custom feed deleted" };
  }
  if (intent === "sync") {
    syncFeeds(session.shop);
    return { ok: true, message: "Refreshing your feeds" };
  }
  try {
    return await saveCustomFeed(session.shop, JSON.parse(String(form.get("feed") ?? "null")));
  } catch {
    return { ok: false, message: "Couldn't read the feed" };
  }
};

type Draft = Pick<CustomFeed, "name" | "format" | "countries" | "utm" | "itemId" | "groupId" | "columns"> & { id?: string };

const EMPTY: Draft = {
  name: "",
  format: "xml",
  countries: [],
  utm: { source: "", medium: "", campaign: "" },
  itemId: "same",
  groupId: "same",
  columns: [],
};

const hideModal = (id: string) =>
  (document.getElementById(id) as (HTMLElement & { hideOverlay?: () => void }) | null)?.hideOverlay?.();

export default function CustomFeedsPage() {
  const d = useLoaderData<typeof loader>();
  const shopify = useAppBridge();
  const fetcher = useFetcher<typeof action>();
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [viewing, setViewing] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const busy = fetcher.state !== "idle";
  const viewed = d.feeds.find((f) => f.id === viewing);
  const deleted = d.feeds.find((f) => f.id === deleting);
  const set = (patch: Partial<Draft>) => setDraft((prev) => ({ ...prev, ...patch }));

  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data?.message) {
      shopify.toast.show(fetcher.data.message, { isError: !fetcher.data.ok });
      if (fetcher.data.ok) hideModal(FORM_MODAL);
    }
  }, [fetcher.state, fetcher.data, shopify]);

  const openForm = (feed?: Draft) => {
    setDraft(feed ? { ...feed } : EMPTY);
    showModal(FORM_MODAL);
  };
  const submit = () => {
    if (!draft.name.trim()) {
      shopify.toast.show("Give the feed a name", { isError: true });
      return;
    }
    fetcher.submit({ intent: "save", feed: JSON.stringify(draft) }, { method: "post" });
  };

  const full = d.feeds.length >= d.max;

  return (
    <s-page heading="Custom feeds" inlineSize="large">
      <s-link slot="breadcrumb-actions" href="/app/channels">
        Channels
      </s-link>
      <s-button slot="primary-action" variant="primary" icon="plus" disabled={full} onClick={() => openForm()}>
        Add custom feed
      </s-button>

      <s-section accessibilityLabel="Custom feeds">
        {d.feeds.length === 0 ? (
          <div className="fs-ch-empty">
            <ChannelMark id="custom" mark="+" size="large" />
            <s-heading>Feeds for any other platform</s-heading>
            <s-text color="subdued">Affiliate networks, price comparison sites, marketplaces: give each its own XML or CSV feed.</s-text>
            <s-button variant="primary" icon="plus" onClick={() => openForm()}>
              Add custom feed
            </s-button>
          </div>
        ) : (
          <div className="fs-list">
            {d.feeds.map((f) => (
              <div key={f.id} className="fs-row fs-row--static fs-ch-feed">
                <IconTile icon={f.format === "csv" ? "file" : "code"} tone={f.format === "csv" ? "success" : "info"} />
                <span className="fs-row__body">
                  <span className="fs-ch-card__title">
                    {f.name}
                    <s-badge tone={f.format === "csv" ? "success" : "info"}>{f.format.toUpperCase()}</s-badge>
                  </span>
                  <span className="fs-ch-card__meta">
                    {f.urls.map((u) => countryName(u.country)).join(", ")} ·{" "}
                    {f.lastRead ? `read ${f.lastRead.toLowerCase()}` : "not read yet"} · edited {timeAgo(new Date(f.updatedAt)).toLowerCase()}
                  </span>
                </span>
                <s-stack direction="inline" gap="small-200">
                  <s-button
                    icon="link"
                    onClick={() => {
                      setViewing(f.id);
                      showModal(URLS_MODAL);
                    }}
                  >
                    Feed URLs
                  </s-button>
                  <s-button
                    icon="edit"
                    variant="tertiary"
                    accessibilityLabel={`Edit ${f.name}`}
                    onClick={() =>
                      openForm({ id: f.id, name: f.name, format: f.format, countries: f.countries, utm: f.utm, itemId: f.itemId, groupId: f.groupId, columns: f.columns })
                    }
                  />
                  <s-button
                    icon="delete"
                    variant="tertiary"
                    tone="critical"
                    accessibilityLabel={`Delete ${f.name}`}
                    onClick={() => {
                      setDeleting(f.id);
                      showModal(DELETE_MODAL);
                    }}
                  />
                </s-stack>
              </div>
            ))}
          </div>
        )}
      </s-section>
      {full && <s-text color="subdued">You can have up to {d.max} custom feeds.</s-text>}

      <s-modal id={FORM_MODAL} heading={draft.id ? "Edit custom feed" : "Add custom feed"} size="large">
        <s-stack direction="block" gap="base">
          <s-grid gridTemplateColumns="minmax(0, 1fr) auto" gap="base" alignItems="end">
            <s-text-field
              label="Feed name"
              placeholder="For example: Awin, PriceRunner"
              maxLength={60}
              value={draft.name}
              onInput={(e) => set({ name: e.currentTarget.value })}
            />
            <div className="fs-segmented" role="radiogroup" tabIndex={-1} onKeyDown={arrowNav} aria-label="File format">
              {(["xml", "csv"] as FeedFormat[]).map((fmt) => (
                <button key={fmt} type="button" role="radio" aria-checked={draft.format === fmt} onClick={() => set({ format: fmt })}>
                  {fmt.toUpperCase()}
                </button>
              ))}
            </div>
          </s-grid>
          <s-text type="strong">Countries</s-text>
          <CountryChips targets={d.targets} value={draft.countries} onChange={(countries) => set({ countries })} />
          <s-text type="strong">Columns</s-text>
          <ColumnsEditor value={draft.columns} onChange={(columns) => set({ columns })} />
          <s-text type="strong">UTM tracking</s-text>
          <UtmFields value={draft.utm} onChange={(utm) => set({ utm })} />
          <IdFormatFields value={draft} onChange={set} />
        </s-stack>
        <s-button slot="primary-action" variant="primary" loading={busy} onClick={submit}>
          {draft.id ? "Save" : "Create feed"}
        </s-button>
        <s-button slot="secondary-actions" commandFor={FORM_MODAL} command="--hide">
          Cancel
        </s-button>
      </s-modal>

      <s-modal id={URLS_MODAL} heading={viewed ? `${viewed.name} feed URLs` : "Feed URLs"}>
        <s-stack direction="block" gap="base">
          <s-text color="subdued">Add a URL as a scheduled feed in the platform. Updated {d.feedUpdated.toLowerCase()}.</s-text>
          {viewed && <FeedUrlList rows={viewed.urls} />}
        </s-stack>
        <s-button
          slot="primary-action"
          icon="refresh"
          loading={busy && fetcher.formData?.get("intent") === "sync"}
          onClick={() => fetcher.submit({ intent: "sync" }, { method: "post" })}
        >
          Sync now
        </s-button>
        <s-button slot="secondary-actions" commandFor={URLS_MODAL} command="--hide">
          Close
        </s-button>
      </s-modal>

      <s-modal id={DELETE_MODAL} heading="Delete this custom feed?">
        <s-text>
          {deleted ? `“${deleted.name}”` : "This feed"} stops working right away. Platforms reading its URL will get an error.
        </s-text>
        <s-button
          slot="primary-action"
          variant="primary"
          tone="critical"
          commandFor={DELETE_MODAL}
          command="--hide"
          onClick={() => deleting && fetcher.submit({ intent: "delete", id: deleting }, { method: "post" })}
        >
          Delete feed
        </s-button>
        <s-button slot="secondary-actions" commandFor={DELETE_MODAL} command="--hide">
          Cancel
        </s-button>
      </s-modal>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
