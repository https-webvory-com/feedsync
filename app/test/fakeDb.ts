/**
 * A tiny in-memory stand-in for the Prisma client, for tests of code that reads and writes the feed
 * row (serving feed URLs). Only the calls those modules make are here. Use it with:
 *
 *   vi.mock("../db.server", async () => ({ default: (await import("../test/fakeDb")).fakeDb }));
 */
import { gzipChunks, gzipJson } from "../lib/gzip.server";
import { googleXmlChunks, type GoogleItem } from "../lib/feed";

type Row = Record<string, unknown> & { id: string; shop: string; token: string };

export const state = { feed: null as Row | null, sessions: 1, activity: [] as Row[] };

let counter = 0;

/** A fresh store with one feed. Each call gets a new feed id, so per-feed caches never leak between tests. */
export async function resetDb(opts: {
  settings?: unknown;
  items?: GoogleItem[] | null;
  localPrices?: unknown;
  translations?: unknown;
  sessions?: number;
} = {}) {
  counter++;
  const xmlGz = opts.items === null ? null : await gzipChunks(googleXmlChunks(opts.items ?? [], { title: "Shop", link: "https://shop.example.com" }));
  state.sessions = opts.sessions ?? 1;
  state.activity = [];
  state.feed = {
    id: `feed${counter}`,
    shop: "test-shop.myshopify.com",
    token: "tok123",
    filterJson: "{}",
    rulesJson: "[]",
    settingsJson: JSON.stringify({ paused: true, ...(opts.settings as object) }),
    lastScore: null,
    lastProductCount: 1,
    lastItemCount: 1,
    lastReadyPercent: null,
    lastIssuesJson: "[]",
    // In the future, so the stored feed is always "fresh" and no background sync starts.
    lastGeneratedAt: new Date(Date.now() + counter * 1000),
    lastTruncated: false,
    isStale: false,
    syncStatus: "idle",
    syncError: null,
    syncStartedAt: null,
    createdAt: new Date(),
    xmlGz,
    itemsGz: null,
    localPricesGz: opts.localPrices ? gzipJson(opts.localPrices) : null,
    translationsGz: opts.translations ? gzipJson(opts.translations) : null,
    overridesGz: null,
  };
  return state.feed;
}

const current = () => state.feed!;
const matches = (where: Record<string, unknown> | undefined) => !where || Object.entries(where).every(([k, v]) => typeof v !== "object" || v === null ? current()[k] === v : true);

export const fakeDb = {
  feed: {
    findUnique: async ({ where }: { where?: Record<string, unknown> } = {}) => (state.feed && matches(where) ? { ...current() } : null),
    upsert: async () => ({ ...current() }),
    update: async ({ data }: { data: Record<string, unknown> }) => Object.assign(current(), data),
    count: async () => (current().xmlGz ? 1 : 0),
  },
  session: { count: async () => state.sessions },
  feedActivity: {
    findFirst: async ({ where }: { where: Record<string, unknown> }) =>
      state.activity.find((a) => Object.entries(where).every(([k, v]) => a[k] === v)) ?? null,
    findMany: async ({ where }: { where: Record<string, unknown> }) =>
      state.activity.filter((a) => Object.entries(where).every(([k, v]) => a[k] === v)),
    create: async ({ data }: { data: Record<string, unknown> }) => {
      const row = { id: `a${state.activity.length + 1}`, createdAt: new Date(), ...data } as unknown as Row;
      state.activity.push(row);
      return row;
    },
    update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) =>
      Object.assign(state.activity.find((a) => a.id === where.id) ?? {}, data),
    deleteMany: async () => ({ count: 0 }),
  },
};
