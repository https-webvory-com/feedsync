import { useEffect, useState } from "react";
import type {
  ActionFunctionArgs,
  HeadersFunction,
  LoaderFunctionArgs,
} from "react-router";
import { useFetcher, useLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { SaveBar, useAppBridge } from "@shopify/app-bridge-react";
import { authenticate } from "../shopify.server";
import { getOrCreateFeed } from "../lib/feed.server";
import {
  feedUrl,
  getFeedFetches,
  saveChannel,
  setChannelEnabled,
  publicOrigin,
} from "../lib/channels.server";
import {
  channelInfo,
  feedCountries,
  parseFeedSettings,
  type ChannelId,
  type ChannelSettings,
} from "../lib/feed";
import { timeAgo } from "../lib/format";
import { SettingsCard } from "../features/settings/SettingsCard";
import {
  ChannelMark,
  CountryChips,
  FeedUrlList,
  IdFormatFields,
  UtmFields,
} from "../features/channels/ChannelControls";

const SAVE_BAR_ID = "channel-save-bar";
const UTM_HELP =
  "https://help.shopify.com/manual/reports-and-analytics/shopify-reports/report-types/default-reports/acquisition-reports";

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const info = channelInfo(params.id ?? "");
  if (!info) throw new Response("Not found", { status: 404 });
  const [feed, fetches] = await Promise.all([
    getOrCreateFeed(session.shop),
    getFeedFetches(session.shop),
  ]);
  const settings = parseFeedSettings(feed.settingsJson);
  const channel = settings.channels[info.id];
  const origin = publicOrigin(request);
  const target = { kind: "channel" as const, id: info.id };

  return {
    info,
    channel,
    targets: settings.targetCountries,
    urls: feedCountries(channel, settings.targetCountries).map((country) => ({
      country,
      url: feedUrl(
        origin,
        feed.token,
        target,
        country,
        settings.targetCountries,
      ),
    })),
    lastRead: fetches[info.id] ? timeAgo(new Date(fetches[info.id])) : null,
  };
};

export const action = async ({ request, params }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const id = params.id ?? "";
  const form = await request.formData();
  if (form.get("intent") === "toggle") {
    const enabled = form.get("enabled") === "true";
    await setChannelEnabled(session.shop, id, enabled);
    return {
      ok: true,
      message: enabled ? "Feed turned on" : "Feed turned off",
    };
  }
  let input: unknown = null;
  try {
    input = JSON.parse(String(form.get("channel") ?? "null"));
  } catch {
    return { ok: false, message: "Couldn't read the changes" };
  }
  return saveChannel(session.shop, id, input);
};

type Draft = Pick<ChannelSettings, "countries" | "utm" | "itemId" | "groupId">;
const pickDraft = (c: ChannelSettings): Draft => ({
  countries: c.countries,
  utm: c.utm,
  itemId: c.itemId,
  groupId: c.groupId,
});

export default function ChannelPage() {
  const d = useLoaderData<typeof loader>();
  const shopify = useAppBridge();
  const saveFetcher = useFetcher<typeof action>();
  const toggleFetcher = useFetcher<typeof action>();
  const saved = pickDraft(d.channel);
  const [draft, setDraft] = useState<Draft>(saved);
  const savedKey = JSON.stringify(saved);
  const dirty = JSON.stringify(draft) !== savedKey;
  const saving = saveFetcher.state !== "idle";
  const isGoogle = d.info.id === ("google" satisfies ChannelId);

  // A fresh loader result (after saving) becomes the new starting point (set during render, not in an effect).
  const [baseKey, setBaseKey] = useState(savedKey);
  if (baseKey !== savedKey) {
    setBaseKey(savedKey);
    setDraft(JSON.parse(savedKey) as Draft);
  }

  useEffect(() => {
    if (saveFetcher.state === "idle" && saveFetcher.data?.message)
      shopify.toast.show(saveFetcher.data.message, {
        isError: !saveFetcher.data.ok,
      });
  }, [saveFetcher.state, saveFetcher.data, shopify]);
  useEffect(() => {
    if (toggleFetcher.state === "idle" && toggleFetcher.data?.message)
      shopify.toast.show(toggleFetcher.data.message);
  }, [toggleFetcher.state, toggleFetcher.data, shopify]);

  const pendingToggle = toggleFetcher.formData?.get("enabled");
  const enabled =
    pendingToggle !== undefined && pendingToggle !== null
      ? pendingToggle === "true"
      : d.channel.enabled;
  const toggle = () =>
    toggleFetcher.submit(
      { intent: "toggle", enabled: String(!enabled) },
      { method: "post" },
    );
  const save = () =>
    saveFetcher.submit(
      { channel: JSON.stringify({ ...d.channel, ...draft }) },
      { method: "post" },
    );
  const set = (patch: Partial<Draft>) =>
    setDraft((prev) => ({ ...prev, ...patch }));

  return (
    <s-page heading={d.info.name} inlineSize="large">
      <s-link slot="breadcrumb-actions" href="/app/channels">
        Channels
      </s-link>
      <SaveBar id={SAVE_BAR_ID} open={dirty}>
        <button
          variant="primary"
          onClick={save}
          loading={saving ? "" : undefined}
        >
          Save
        </button>
        <button onClick={() => setDraft(saved)} disabled={saving}>
          Discard
        </button>
      </SaveBar>

      <s-section accessibilityLabel={`${d.info.name} feed status`}>
        <div className="fs-ch-hero">
          <ChannelMark id={d.info.id} mark={d.info.mark} size="large" />
          <span className="fs-ch-hero__body">
            <span className="fs-ch-hero__title">
              {d.info.name} feed is {enabled ? "on" : "off"}
            </span>
            <s-text color="subdued">
              {d.info.reach} ·{" "}
              {!enabled
                ? "Turn it on to get your feed URL"
                : d.lastRead
                  ? `Last read ${d.lastRead.toLowerCase()}`
                  : "Not read yet"}
            </s-text>
          </span>
          {isGoogle ? (
            <s-badge tone="success">Always on</s-badge>
          ) : (
            <button
              type="button"
              role="switch"
              aria-checked={enabled}
              aria-label={`${d.info.name} feed`}
              className="fs-ch-switch"
              onClick={toggle}
            >
              <span className="fs-switch" aria-hidden="true">
                <span className="fs-switch__knob" />
              </span>
              {enabled ? "On" : "Off"}
            </button>
          )}
        </div>
      </s-section>

      <div className="fs-ch-layout">
        <SettingsCard
          id="setup"
          heading={`Add it to ${d.info.name}`}
          icon="list-bulleted"
          tone="success"
          description="Three steps, about two minutes."
          action={
            <s-button icon="external" href={d.info.setupUrl} target="_blank">
              {d.info.setupLabel}
            </s-button>
          }
        >
          <ol className="fs-ch-steps">
            {d.info.steps.map((step, i) => (
              <li key={step}>
                <span className="fs-ch-steps__n">{i + 1}</span>
                <s-text>{step}</s-text>
              </li>
            ))}
          </ol>
        </SettingsCard>

        <SettingsCard
          id="feed-urls"
          heading="Feed URLs"
          icon="link"
          tone="info"
          description="One URL per country. Pick the countries you sell in on this channel."
        >
          <CountryChips
            targets={d.targets}
            value={draft.countries}
            onChange={(countries) => set({ countries })}
          />
          {dirty && (
            <s-text color="subdued">Save to update the URLs below.</s-text>
          )}
          <FeedUrlList rows={d.urls} disabled={!enabled} />
        </SettingsCard>

        <div className="fs-ch-pair">
          <SettingsCard
            id="utm"
            heading="UTM tracking"
            icon="chart-line"
            tone="magic"
            description="So Shopify reports show sales from this channel."
            learnMore={UTM_HELP}
          >
            <UtmFields value={draft.utm} onChange={(utm) => set({ utm })} />
          </SettingsCard>

          <SettingsCard
            id="ids"
            heading="Product IDs"
            icon="barcode"
            tone="warning"
            description="Match your pixel or reviews app. Changing them restarts item history."
          >
            <IdFormatFields value={draft} onChange={set} />
          </SettingsCard>
        </div>
      </div>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) =>
  boundary.headers(headersArgs);
