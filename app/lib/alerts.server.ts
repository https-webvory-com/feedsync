import { CHANNELS, type FeedSettings } from "./feed";
import type { HealthPoint } from "./history.server";

/**
 * Home alerts: problems worth a merchant's attention, computed from data we already have (feed health
 * history, fetch log, settings). Each has a key that includes when it happened, so dismissing it hides
 * this occurrence only; the next one shows again.
 */

export interface Alert {
  key: string;
  tone: "warning" | "critical" | "info";
  title: string;
  body: string;
  action?: { label: string; to: string; external?: boolean };
}

const DAY = 24 * 60 * 60 * 1000;
const STALE_READ_DAYS = 3;

const fmt = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });

export function computeAlerts(input: {
  history: HealthPoint[];
  fetches: Record<string, string>;
  settings: FeedSettings;
  dismissed: string[];
  now?: number;
}): Alert[] {
  const now = input.now ?? Date.now();
  const out: Alert[] = [];
  const h = input.history;
  const last = h[h.length - 1];
  const prev = h[h.length - 2];

  if (last && prev) {
    const rise = last.blocked - prev.blocked;
    if (rise >= Math.max(10, Math.round(last.items * 0.01))) {
      out.push({
        key: `blocked:${last.day}`,
        tone: "critical",
        title: `${rise.toLocaleString("en-US")} more variants are blocked`,
        body: `Blocked went from ${prev.blocked.toLocaleString("en-US")} on ${fmt(prev.day)} to ${last.blocked.toLocaleString("en-US")}. Google rejects these.`,
        action: { label: "Review blocked", to: "/app/products?view=blocked" },
      });
    }
    const drop = prev.readyPercent - last.readyPercent;
    if (drop >= 5) {
      out.push({
        key: `ready:${last.day}`,
        tone: "warning",
        title: `Ready for Google dropped ${drop} points`,
        body: `From ${prev.readyPercent}% on ${fmt(prev.day)} to ${last.readyPercent}%. Top fixes on this page shows what changed most.`,
        action: { label: "See products", to: "/app/products?sort=issues" },
      });
    }
  }

  const google = input.fetches.google;
  if (google && now - Date.parse(google) > STALE_READ_DAYS * DAY) {
    out.push({
      key: `google-read:${google.slice(0, 10)}`,
      tone: "warning",
      title: "Google hasn't read your feed lately",
      body: `Last read ${fmt(google)}. Check the data source in Merchant Center: the feed URL may have changed or the fetch may be off.`,
      action: { label: "Open Merchant Center", to: "https://merchants.google.com", external: true },
    });
  }

  for (const c of CHANNELS) {
    if (c.id === "google" || !input.settings.channels[c.id].enabled) continue;
    const read = input.fetches[c.id];
    if (read && now - Date.parse(read) > STALE_READ_DAYS * DAY) {
      out.push({
        key: `channel-read:${c.id}:${read.slice(0, 10)}`,
        tone: "info",
        title: `${c.name} hasn't read its feed lately`,
        body: `Last read ${fmt(read)}. Check the scheduled feed in ${c.name}.`,
        action: { label: "Open channel", to: `/app/channels/${c.id}` },
      });
    }
  }

  if (input.settings.paused) {
    out.push({
      key: "paused",
      tone: "info",
      title: "Your feed is paused",
      body: "Google keeps the last copy; product changes are not sent until you resume.",
      action: { label: "Resume feed", to: "/app/settings?page=actions" },
    });
  }

  return out.filter((a) => !input.dismissed.includes(a.key)).slice(0, 3);
}
