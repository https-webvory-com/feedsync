import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import db from "../db.server";
import { gunzipJson, gzipJson } from "./gzip.server";
import { statusOf, type ApiProduct, type GoogleStatuses } from "./google-status";

export * from "./google-status";

/**
 * Google sign-in (OAuth 2.0, web server flow) and Merchant API v1 for Settings > Account.
 * The refresh token is stored encrypted (AES-256-GCM, GOOGLE_TOKEN_KEY); access tokens live
 * only in memory.
 */

const SCOPES = ["openid", "email", "profile", "https://www.googleapis.com/auth/content"];
const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const REVOKE_URL = "https://oauth2.googleapis.com/revoke";
const USERINFO_URL = "https://openidconnect.googleapis.com/v1/userinfo";
const MERCHANT_API = "https://merchantapi.googleapis.com";
/** A sign-in must finish within this time. */
const STATE_TTL_MS = 10 * 60 * 1000;

function config() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI;
  const key = Buffer.from(process.env.GOOGLE_TOKEN_KEY ?? "", "base64");
  if (!clientId || !clientSecret || !redirectUri || key.length !== 32) {
    throw new GoogleError("not_configured", "Google sign-in isn't set up on this server yet.");
  }
  return { clientId, clientSecret, redirectUri, key };
}

/** True when the server has everything Google sign-in needs (.env). */
export function googleConfigured() {
  try {
    config();
    return true;
  } catch {
    return false;
  }
}

export class GoogleError extends Error {
  constructor(
    readonly code: "not_configured" | "not_connected" | "revoked" | "not_registered" | "api",
    message: string,
  ) {
    super(message);
    this.name = "GoogleError";
  }
}

// ---------------------------------------------------------------------------
// Token encryption
// ---------------------------------------------------------------------------

function encrypt(text: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", config().key, iv);
  const data = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString("base64")).join(".");
}

function decrypt(payload: string) {
  const [iv, tag, data] = payload.split(".").map((p) => Buffer.from(p, "base64"));
  const decipher = createDecipheriv("aes-256-gcm", config().key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}

// ---------------------------------------------------------------------------
// Sign-in
// ---------------------------------------------------------------------------

/** Google's consent URL for this shop. The state ties the callback back to the shop. */
export async function startGoogleSignIn(shop: string) {
  const { clientId, redirectUri } = config();
  const state = randomBytes(24).toString("base64url");
  await db.googleOAuthState.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - STATE_TTL_MS) } } });
  await db.googleOAuthState.create({ data: { state, shop } });
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: SCOPES.join(" "),
    access_type: "offline", // refresh token, so syncs can call Google later
    prompt: "consent select_account", // always return a refresh token; let them pick the account
    include_granted_scopes: "true",
    state,
  });
  return `${AUTH_URL}?${params}`;
}

type TokenResponse = { access_token: string; expires_in: number; refresh_token?: string; scope: string };

async function tokenRequest(body: Record<string, string>): Promise<TokenResponse> {
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(body),
  });
  const json = (await res.json()) as TokenResponse & { error?: string; error_description?: string };
  if (!res.ok) {
    if (json.error === "invalid_grant") {
      // Sign-in: the code expired or was used. Refresh: the merchant removed our access.
      throw body.grant_type === "refresh_token"
        ? new GoogleError("revoked", "Google access was removed. Sign in with Google again.")
        : new GoogleError("api", "This Google sign-in expired. Please try again.");
    }
    throw new GoogleError("api", json.error_description ?? json.error ?? `Google token error (${res.status})`);
  }
  return json;
}

/** Google redirected back: check the state, swap the code for tokens and save the connection. */
export async function finishGoogleSignIn(state: string, code: string) {
  const row = await db.googleOAuthState.findUnique({ where: { state } });
  if (row) await db.googleOAuthState.delete({ where: { state } });
  if (!row || Date.now() - row.createdAt.getTime() > STATE_TTL_MS) {
    throw new GoogleError("api", "This sign-in link expired. Start again from FeedSync.");
  }
  const { clientId, clientSecret, redirectUri } = config();
  const tokens = await tokenRequest({
    code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: redirectUri,
    grant_type: "authorization_code",
  });
  if (!tokens.scope.split(" ").includes("https://www.googleapis.com/auth/content")) {
    throw new GoogleError("api", "FeedSync needs access to Merchant Center. Tick that box when Google asks.");
  }
  if (!tokens.refresh_token) throw new GoogleError("api", "Google didn't return a long-lived token. Try again.");

  const profile = (await (
    await fetch(USERINFO_URL, { headers: { Authorization: `Bearer ${tokens.access_token}` } })
  ).json()) as { sub: string; email: string; name?: string; picture?: string };

  const data = {
    googleSub: profile.sub,
    email: profile.email,
    name: profile.name ?? profile.email,
    picture: profile.picture ?? null,
    refreshTokenEnc: encrypt(tokens.refresh_token),
    scope: tokens.scope,
  };
  // A different Google user means a different set of Merchant Center accounts: pick again.
  const before = await db.googleConnection.findUnique({ where: { shop: row.shop }, select: { googleSub: true } });
  const keepAccount = before?.googleSub === profile.sub;
  await db.googleConnection.upsert({
    where: { shop: row.shop },
    create: { shop: row.shop, ...data },
    update: { ...data, ...(keepAccount ? {} : FORGET_ACCOUNT) },
  });
  accessTokens.set(row.shop, { token: tokens.access_token, expires: Date.now() + tokens.expires_in * 1000 });
  return { shop: row.shop };
}

/** What is tied to one Merchant Center account: cleared when the account changes. */
const FORGET_ACCOUNT = { merchantId: null, merchantName: null, dataSourceName: null, statusesGz: null, statusesAt: null };

/** Sign out: revoke the token at Google (best effort) and forget it. */
export async function disconnectGoogle(shop: string) {
  const conn = await db.googleConnection.findUnique({ where: { shop } });
  accessTokens.delete(shop);
  if (!conn) return;
  try {
    await fetch(`${REVOKE_URL}?token=${encodeURIComponent(decrypt(conn.refreshTokenEnc))}`, { method: "POST" });
  } catch {
    // Already revoked or key changed: deleting our copy is what matters.
  }
  await db.googleConnection.delete({ where: { shop } });
}

/** What Settings shows (never the token). */
export async function getGoogleConnection(shop: string) {
  return db.googleConnection.findUnique({
    where: { shop },
    select: {
      email: true,
      name: true,
      picture: true,
      merchantId: true,
      merchantName: true,
      dataSourceName: true,
      statusesAt: true,
    },
  });
}

// ---------------------------------------------------------------------------
// Access tokens (memory only, refreshed shortly before they expire)
// ---------------------------------------------------------------------------

const accessTokens = new Map<string, { token: string; expires: number }>();

async function accessToken(shop: string) {
  const cached = accessTokens.get(shop);
  if (cached && cached.expires - Date.now() > 60_000) return cached.token;
  const conn = await db.googleConnection.findUnique({ where: { shop }, select: { refreshTokenEnc: true } });
  if (!conn) throw new GoogleError("not_connected", "Sign in with Google first.");
  const { clientId, clientSecret } = config();
  const tokens = await tokenRequest({
    refresh_token: decrypt(conn.refreshTokenEnc),
    client_id: clientId,
    client_secret: clientSecret,
    grant_type: "refresh_token",
  });
  accessTokens.set(shop, { token: tokens.access_token, expires: Date.now() + tokens.expires_in * 1000 });
  return tokens.access_token;
}

async function merchantApi<T>(shop: string, path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${MERCHANT_API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${await accessToken(shop)}`,
      "Content-Type": "application/json",
      ...init.headers,
    },
  });
  const json = (await res.json().catch(() => ({}))) as T & { error?: { message?: string; status?: string } };
  if (!res.ok) {
    const message = json.error?.message ?? `Merchant API error (${res.status})`;
    // The Google Cloud project must be registered with a Merchant Center account once.
    if (/not registered/i.test(message)) throw new GoogleError("not_registered", message);
    throw new GoogleError("api", message);
  }
  return json;
}

// ---------------------------------------------------------------------------
// Merchant Center accounts
// ---------------------------------------------------------------------------

export interface MerchantAccount {
  id: string;
  name: string;
}

/** Merchant Center accounts the signed-in Google user can open. */
export async function listMerchantAccounts(shop: string): Promise<MerchantAccount[]> {
  const out: MerchantAccount[] = [];
  let pageToken: string | undefined;
  do {
    const query = new URLSearchParams({ pageSize: "500", ...(pageToken ? { pageToken } : {}) });
    const page = await merchantApi<{
      accounts?: { accountId: string; accountName: string; testAccount?: boolean }[];
      nextPageToken?: string;
    }>(shop, `/accounts/v1/accounts?${query}`);
    for (const a of page.accounts ?? []) out.push({ id: a.accountId, name: a.accountName || a.accountId });
    pageToken = page.nextPageToken;
  } while (pageToken && out.length < 5000);
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Use this Merchant Center account. If our Google Cloud project isn't registered with Merchant API
 * yet (a one-time step per project), register it with this account and try again; that works when
 * the signed-in user is an admin of it, which is true for the app owner's own first sign-in.
 */
export async function selectMerchantAccount(shop: string, accountId: string) {
  if (!/^\d{1,20}$/.test(accountId)) throw new GoogleError("api", "Unknown Merchant Center account.");
  const read = () => merchantApi<{ accountId: string; accountName: string }>(shop, `/accounts/v1/accounts/${accountId}`);
  let account: { accountId: string; accountName: string };
  try {
    account = await read();
  } catch (err) {
    if (!(err instanceof GoogleError && err.code === "not_registered")) throw err;
    const conn = await db.googleConnection.findUnique({ where: { shop }, select: { email: true } });
    await merchantApi(shop, `/accounts/v1/accounts/${accountId}/developerRegistration:registerGcp`, {
      method: "POST",
      body: JSON.stringify(conn?.email ? { developerEmail: conn.email } : {}),
    });
    try {
      account = await read();
    } catch (retryErr) {
      if (retryErr instanceof GoogleError && retryErr.code === "not_registered") {
        throw new GoogleError("api", "FeedSync was just registered with Merchant Center. Google needs about 5 minutes; try again then.");
      }
      throw retryErr;
    }
  }
  const before = await db.googleConnection.findUnique({ where: { shop }, select: { merchantId: true } });
  await db.googleConnection.update({
    where: { shop },
    data: {
      ...(before?.merchantId === account.accountId ? {} : FORGET_ACCOUNT),
      merchantId: account.accountId,
      merchantName: account.accountName || account.accountId,
    },
  });
}

async function merchantAccount(shop: string) {
  const conn = await db.googleConnection.findUnique({ where: { shop }, select: { merchantId: true, dataSourceName: true } });
  if (!conn) throw new GoogleError("not_connected", "Sign in with Google first.");
  if (!conn.merchantId) throw new GoogleError("not_connected", "Choose a Merchant Center account first.");
  return { merchantId: conn.merchantId, dataSourceName: conn.dataSourceName };
}

// ---------------------------------------------------------------------------
// Feed in Merchant Center (Merchant API v1 data sources)
// ---------------------------------------------------------------------------

interface DataSource {
  name: string;
  displayName?: string;
  fileInput?: { fetchSettings?: { fetchUri?: string; enabled?: boolean } };
  primaryProductDataSource?: { feedLabel?: string; contentLanguage?: string; countries?: string[] };
}

export interface FeedTarget {
  /** Public XML feed URL Google fetches. */
  feedUrl: string;
  /** Target countries (ISO 3166-1 alpha-2). The first one is the feed label. */
  countries: string[];
  /** ISO 639-1 content language. */
  language: string;
}

/** Feed label: at most 20 characters, A-Z, 0-9 and dashes (Merchant API). */
const feedLabelFor = (countries: string[]) => (countries[0] ?? "US").toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 20) || "US";

/**
 * Adds our feed URL to the merchant's Merchant Center account as a primary product data source
 * that Google fetches every day, then asks Google to fetch it now. Reuses a data source that
 * already fetches this URL (so connecting twice never makes a duplicate).
 */
export async function connectFeed(shop: string, target: FeedTarget): Promise<{ created: boolean }> {
  const { merchantId } = await merchantAccount(shop);
  const parent = `accounts/${merchantId}`;

  let existing: DataSource | undefined;
  let pageToken: string | undefined;
  do {
    const query = new URLSearchParams({ pageSize: "1000", ...(pageToken ? { pageToken } : {}) });
    const page = await merchantApi<{ dataSources?: DataSource[]; nextPageToken?: string }>(
      shop,
      `/datasources/v1/${parent}/dataSources?${query}`,
    );
    existing = page.dataSources?.find((d) => d.fileInput?.fetchSettings?.fetchUri === target.feedUrl);
    pageToken = existing ? undefined : page.nextPageToken;
  } while (pageToken);

  let source = existing;
  if (!source) {
    source = await merchantApi<DataSource>(shop, `/datasources/v1/${parent}/dataSources`, {
      method: "POST",
      body: JSON.stringify({
        displayName: "FeedSync",
        primaryProductDataSource: {
          feedLabel: feedLabelFor(target.countries),
          contentLanguage: (target.language || "en").slice(0, 2).toLowerCase(),
          ...(target.countries.length ? { countries: target.countries } : {}),
        },
        fileInput: {
          fileName: "feedsync.xml",
          fetchSettings: {
            enabled: true,
            frequency: "FREQUENCY_DAILY",
            timeOfDay: { hours: 3 },
            fetchUri: target.feedUrl,
          },
        },
      }),
    });
  }
  await db.googleConnection.update({ where: { shop }, data: { dataSourceName: source.name } });
  await fetchFeedNow(shop).catch(() => undefined); // the daily schedule still runs if this fails
  return { created: !existing };
}

/** Asks Google to fetch the feed right away (Google suggests at most about once a day). */
export async function fetchFeedNow(shop: string) {
  const { dataSourceName } = await merchantAccount(shop);
  if (!dataSourceName) throw new GoogleError("api", "Send your feed to Merchant Center first.");
  await merchantApi(shop, `/datasources/v1/${dataSourceName}:fetch`, { method: "POST", body: "{}" });
}

/** The feed got a new URL: point our data source at it (no-op when the feed isn't in Merchant Center). */
export async function updateFeedUrl(shop: string, feedUrl: string) {
  const conn = await db.googleConnection.findUnique({ where: { shop }, select: { dataSourceName: true } });
  if (!conn?.dataSourceName) return;
  await merchantApi(shop, `/datasources/v1/${conn.dataSourceName}?updateMask=fileInput.fetchSettings.fetchUri`, {
    method: "PATCH",
    body: JSON.stringify({ name: conn.dataSourceName, fileInput: { fetchSettings: { fetchUri: feedUrl } } }),
  });
}

/** Stops Google fetching our feed: deletes our data source (its products leave Merchant Center). */
export async function removeFeed(shop: string) {
  const { dataSourceName } = await merchantAccount(shop);
  if (dataSourceName) {
    try {
      await merchantApi(shop, `/datasources/v1/${dataSourceName}`, { method: "DELETE" });
    } catch (err) {
      // Already deleted in Merchant Center: forgetting it is all that's left.
      if (!(err instanceof GoogleError && /not found/i.test(err.message))) throw err;
    }
  }
  await db.googleConnection.update({ where: { shop }, data: { dataSourceName: null, statusesGz: null, statusesAt: null } });
}

// ---------------------------------------------------------------------------
// Product statuses (Merchant API v1 products)
// ---------------------------------------------------------------------------

/** Most products read in one status sync. */
const MAX_STATUS_PRODUCTS = 200_000;

/** Reads every product's status from Merchant Center and stores it for the admin screens. */
export async function syncGoogleStatuses(shop: string): Promise<{ count: number }> {
  const { merchantId } = await merchantAccount(shop);
  const statuses: GoogleStatuses = {};
  let count = 0;
  let pageToken: string | undefined;
  do {
    const query = new URLSearchParams({ pageSize: "1000", ...(pageToken ? { pageToken } : {}) });
    const page = await merchantApi<{ products?: ApiProduct[]; nextPageToken?: string }>(
      shop,
      `/products/v1/accounts/${merchantId}/products?${query}`,
    );
    for (const p of page.products ?? []) {
      if (!p.offerId) continue;
      statuses[p.offerId] = statusOf(p.productStatus);
      count++;
    }
    pageToken = page.nextPageToken;
  } while (pageToken && count < MAX_STATUS_PRODUCTS);
  await db.googleConnection.update({ where: { shop }, data: { statusesGz: gzipJson(statuses), statusesAt: new Date() } });
  return { count };
}

/** Stored statuses (empty when never synced). */
export async function readGoogleStatuses(shop: string): Promise<{ statuses: GoogleStatuses; at: Date | null }> {
  const row = await db.googleConnection.findUnique({ where: { shop }, select: { statusesGz: true, statusesAt: true } });
  return { statuses: gunzipJson<GoogleStatuses>(row?.statusesGz, {}), at: row?.statusesAt ?? null };
}

// ---------------------------------------------------------------------------
// Performance (Merchant API v1 reports, product_performance_view)
// ---------------------------------------------------------------------------

export interface PerformanceTotals {
  impressions: number;
  clicks: number;
  conversions: number;
}

export interface GooglePerformance {
  days: number;
  totals: PerformanceTotals;
  previous: PerformanceTotals;
  /** One point per day with data, oldest first ("YYYY-MM-DD"). */
  daily: ({ date: string } & PerformanceTotals)[];
  /** Products with the most clicks, then impressions. */
  top: ({ offerId: string } & PerformanceTotals)[];
}

const isoDay = (d: Date) => d.toISOString().slice(0, 10);
const zero = (): PerformanceTotals => ({ impressions: 0, clicks: 0, conversions: 0 });
const num = (v: unknown) => (typeof v === "number" ? v : typeof v === "string" ? Number(v) || 0 : 0);

interface PerfRow {
  productPerformanceView?: {
    offerId?: string;
    date?: { year?: number; month?: number; day?: number };
    impressions?: string | number;
    clicks?: string | number;
    conversions?: number;
    customerCountryCode?: string;
  };
}

async function report(shop: string, merchantId: string, query: string, max = 100_000): Promise<PerfRow[]> {
  const rows: PerfRow[] = [];
  let pageToken: string | undefined;
  do {
    const page = await merchantApi<{ results?: PerfRow[]; nextPageToken?: string }>(
      shop,
      `/reports/v1/accounts/${merchantId}/reports:search`,
      { method: "POST", body: JSON.stringify({ query, pageSize: 10_000, ...(pageToken ? { pageToken } : {}) }) },
    );
    rows.push(...(page.results ?? []));
    pageToken = page.nextPageToken;
  } while (pageToken && rows.length < max);
  return rows;
}

const perfCache = new Map<string, { at: number; data: GooglePerformance }>();
const PERF_TTL_MS = 60 * 60 * 1000;

/**
 * Impressions, clicks and conversions for the last `days` days (and the same span before, for the
 * change), by day and for the top products. Cached for an hour per shop, period and country.
 */
export async function getGooglePerformance(shop: string, days: number, country?: string): Promise<GooglePerformance> {
  const { merchantId } = await merchantAccount(shop);
  const cc = country && /^[A-Z]{2}$/.test(country) ? country : undefined;
  const key = `${shop}|${merchantId}|${days}|${cc ?? ""}`;
  const hit = perfCache.get(key);
  if (hit && Date.now() - hit.at < PERF_TTL_MS) return hit.data;

  const end = new Date(Date.now() - 24 * 3600 * 1000); // yesterday: today's data is incomplete
  const start = new Date(end.getTime() - (days - 1) * 24 * 3600 * 1000);
  const prevEnd = new Date(start.getTime() - 24 * 3600 * 1000);
  const prevStart = new Date(prevEnd.getTime() - (days - 1) * 24 * 3600 * 1000);
  const where = (a: Date, b: Date) =>
    `WHERE date BETWEEN '${isoDay(a)}' AND '${isoDay(b)}'${cc ? ` AND customer_country_code = '${cc}'` : ""}`;

  const [dailyRows, prevRows, offerRows] = await Promise.all([
    report(shop, merchantId, `SELECT date, impressions, clicks, conversions FROM product_performance_view ${where(start, end)}`),
    report(shop, merchantId, `SELECT date, impressions, clicks, conversions FROM product_performance_view ${where(prevStart, prevEnd)}`),
    report(shop, merchantId, `SELECT offer_id, impressions, clicks, conversions FROM product_performance_view ${where(start, end)}`),
  ]);

  const add = (t: PerformanceTotals, v: NonNullable<PerfRow["productPerformanceView"]>) => {
    t.impressions += num(v.impressions);
    t.clicks += num(v.clicks);
    t.conversions += num(v.conversions);
  };
  const totals = zero();
  const byDay = new Map<string, PerformanceTotals>();
  for (const r of dailyRows) {
    const v = r.productPerformanceView;
    if (!v) continue;
    add(totals, v);
    const d = v.date;
    if (!d?.year) continue;
    const date = `${d.year}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")}`;
    const t = byDay.get(date) ?? zero();
    add(t, v);
    byDay.set(date, t);
  }
  const previous = zero();
  for (const r of prevRows) if (r.productPerformanceView) add(previous, r.productPerformanceView);
  // Rows may come per offer or per offer and day: add them up per offer either way.
  const byOffer = new Map<string, PerformanceTotals>();
  for (const r of offerRows) {
    const v = r.productPerformanceView;
    if (!v?.offerId) continue;
    const t = byOffer.get(v.offerId) ?? zero();
    add(t, v);
    byOffer.set(v.offerId, t);
  }

  const data: GooglePerformance = {
    days,
    totals,
    previous,
    daily: [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, t]) => ({ date, ...t })),
    top: [...byOffer.entries()]
      .map(([offerId, t]) => ({ offerId, ...t }))
      .sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions)
      .slice(0, 50),
  };
  perfCache.set(key, { at: Date.now(), data });
  return data;
}

