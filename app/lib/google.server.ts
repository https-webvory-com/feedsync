import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import db from "../db.server";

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
    update: { ...data, ...(keepAccount ? {} : { merchantId: null, merchantName: null }) },
  });
  accessTokens.set(row.shop, { token: tokens.access_token, expires: Date.now() + tokens.expires_in * 1000 });
  return { shop: row.shop };
}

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
    select: { email: true, name: true, picture: true, merchantId: true, merchantName: true },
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
    if (res.status === 401 && /not registered/i.test(message)) throw new GoogleError("not_registered", message);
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
    await merchantApi(shop, `/accounts/v1/accounts/${accountId}/developerRegistration:registerGcp`, {
      method: "POST",
      body: "{}",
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
  await db.googleConnection.update({
    where: { shop },
    data: { merchantId: account.accountId, merchantName: account.accountName || account.accountId },
  });
}
