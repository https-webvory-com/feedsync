import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Link, useLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import { getOrCreateFeed } from "../lib/feed.server";
import { getFeedFetches } from "../lib/channels.server";
import { CHANNELS, parseFeedSettings } from "../lib/feed";
import { timeAgo } from "../lib/format";
import { StatCard, StatGrid } from "../components/ui";
import { ChannelMark } from "../features/channels/ChannelControls";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const [feed, fetches] = await Promise.all([getOrCreateFeed(session.shop), getFeedFetches(session.shop)]);
  const settings = parseFeedSettings(feed.settingsJson);
  const lastRead = Object.values(fetches).sort().at(-1) ?? null;

  return {
    channels: CHANNELS.map((c) => ({
      id: c.id,
      name: c.name,
      reach: c.reach,
      mark: c.mark,
      enabled: settings.channels[c.id].enabled,
      countries: settings.channels[c.id].countries.length || 1,
      lastRead: fetches[c.id] ? timeAgo(new Date(fetches[c.id])) : null,
    })),
    customCount: settings.customFeeds.length,
    customLastRead: (() => {
      const times = settings.customFeeds.map((f) => fetches[`custom:${f.id}`]).filter(Boolean).sort();
      return times.length ? timeAgo(new Date(times[times.length - 1])) : null;
    })(),
    itemCount: feed.lastItemCount ?? 0,
    updated: timeAgo(feed.lastGeneratedAt),
    lastRead: lastRead ? timeAgo(new Date(lastRead)) : "Not yet",
  };
};

export default function ChannelsPage() {
  const d = useLoaderData<typeof loader>();
  const onCount = d.channels.filter((c) => c.enabled).length;

  return (
    <s-page heading="Channels" inlineSize="large">
      <s-section accessibilityLabel="Channels summary">
        <StatGrid compact>
          <StatCard label="Channels on" value={`${onCount} of ${d.channels.length}`} hint="Marketplaces getting your feed" icon="globe" tone="info" />
          <StatCard label="Variants per feed" value={d.itemCount} hint="Every channel gets the same products" icon="product" tone="magic" />
          <StatCard label="Feeds updated" value={d.updated} hint="All channel feeds update with the Google feed" icon="refresh" tone="success" />
          <StatCard label="Last read" value={d.lastRead} hint="Last time a platform fetched one of your feeds" icon="clock" tone="neutral" />
        </StatGrid>
      </s-section>

      <s-section heading="Marketplaces">
        <div className="fs-ch-grid fs-stagger">
          {d.channels.map((c) => (
            <Link key={c.id} to={`/app/channels/${c.id}`} className="fs-ch-card">
              <ChannelMark id={c.id} mark={c.mark} />
              <span className="fs-ch-card__body">
                <span className="fs-ch-card__title">
                  {c.name}
                  {c.enabled ? <s-badge tone="success">On</s-badge> : <s-badge>Off</s-badge>}
                </span>
                <span className="fs-ch-card__line">{c.reach}</span>
                <span className="fs-ch-card__meta">
                  {!c.enabled
                    ? "Turn on to get a feed URL"
                    : c.lastRead
                      ? `Read ${c.lastRead.toLowerCase()} · ${c.countries} ${c.countries === 1 ? "country" : "countries"}`
                      : "Not read yet · add the URL in the platform"}
                </span>
              </span>
              <span className="fs-row__chevron">
                <s-icon type="chevron-right" />
              </span>
            </Link>
          ))}
          <Link to="/app/channels/custom" className="fs-ch-card">
            <ChannelMark id="custom" mark="+" />
            <span className="fs-ch-card__body">
              <span className="fs-ch-card__title">
                Custom feeds
                {d.customCount > 0 && <s-badge tone="info">{String(d.customCount)}</s-badge>}
              </span>
              <span className="fs-ch-card__line">XML or CSV for any other platform</span>
              <span className="fs-ch-card__meta">
                {d.customCount === 0
                  ? "Create your first custom feed"
                  : d.customLastRead
                    ? `Read ${d.customLastRead.toLowerCase()}`
                    : "Not read yet"}
              </span>
            </span>
            <span className="fs-row__chevron">
              <s-icon type="chevron-right" />
            </span>
          </Link>
        </div>
      </s-section>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
