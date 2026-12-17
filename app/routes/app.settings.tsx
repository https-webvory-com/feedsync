import { useEffect, useRef, useState } from "react";
import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useFetcher, useLoaderData, useLocation, useNavigation, useRevalidator, useSearchParams } from "react-router";
import { SettingsPanelSkeleton } from "../components/skeletons";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { SaveBar, useAppBridge } from "@shopify/app-bridge-react";
import { authenticate } from "../shopify.server";
import { publicOrigin } from "../lib/channels.server";
import {
  clearImports,
  deleteBlocklistRule,
  getImportStats,
  importFile,
  saveBlocklistRule,
  deleteMapping,
  deleteRule,
  getFeedStatus,
  resetProductChanges,
  regenerateFeedToken,
  saveFeedSettings,
  saveMapping,
  saveRule,
  previewRule,
  type RulePreview,
  setFeedPaused,
  setRuleEnabled,
  setRulesEnabled,
  startSync,
  stopSync,
} from "../lib/feed.server";
import {
  fetchAccountShop,
  fetchBlocklistSources,
  fetchMetafieldSources,
  fetchShopDescription,
  fetchShopInfo,
  type MetafieldSource,
} from "../lib/products.server";
import type { FeedSettings } from "../lib/feed/settings";
import { ITEM_ID_FORMATS } from "../lib/feed/integrations";
import { timeAgo } from "../lib/format";
import { ConnectGoogleModal } from "../components/ConnectGoogleModal";
import { GOOGLE_CONNECT_ENABLED } from "../lib/flags";
import { useSyncPolling } from "../components/sync";
import {
  connectFeed,
  disconnectGoogle,
  fetchFeedNow,
  getGoogleConnection,
  googleConfigured,
  GoogleError,
  listMerchantAccounts,
  type MerchantAccount,
  selectMerchantAccount,
  removeFeed,
  startGoogleSignIn,
  syncGoogleStatuses,
  updateFeedUrl,
} from "../lib/google.server";
import { StatCard, StatGrid, type Tone } from "../components/ui";
import {
  AccountSettings,
  AiOptimization,
  BillingSettings,
  BlocklistSettings,
  CurrencySettings,
  ImportExport,
  LanguageSettings,
  LocalInventorySettings,
  type BlocklistSources,
  FeedActions,
  FeedRules,
  FlowSettings,
  HeadlessSettings,
  MetafieldMappings,
  ReviewsSettings,
  FeedSettingsForm,
  MarketsSettings,
  SettingsNav,
  ShippingSettings,
  SyncSettings,
} from "../features/settings";
import { arrowNav } from "../components/a11y";
import { planOf } from "../lib/billing.server";
import { Gated } from "../components/PlanNote";
import { PLANS, cheapestPlanWith, type PlanLimits } from "../lib/plans";
import {
  fetchCountryMarkets,
  loadLocalPrices,
  localPriceSummary,
  marketsGranted,
  type CountryMarket,
} from "../lib/markets.server";
import { MARKETS_SCOPES, TRANSLATIONS_SCOPES } from "../lib/optionalScopes";
import { fetchShopLocales, loadTranslations, translationSummary, translationsGranted } from "../lib/translations.server";

type Tab = "feed" | "account" | "customization" | "integration" | "power";
type Page = "configuration" | "actions" | "shipping" | "markets" | "sync";
type CustomPage = "ai" | "rules" | "metafields";

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: "account", label: "Account", icon: "person" },
  { id: "feed", label: "Feed settings", icon: "file" },
  { id: "customization", label: "Product customization", icon: "product" },
  { id: "integration", label: "Integration", icon: "apps" },
  { id: "power", label: "Power tools", icon: "wrench" },
];

type AccountPage = "account" | "billing";
const ACCOUNT_PAGES: { id: AccountPage; label: string; icon: string; tone: Tone; fields: (keyof FeedSettings)[] }[] = [
  { id: "account", label: "Account", icon: "person", tone: "info", fields: [] },
  { id: "billing", label: "Billing & plan", icon: "credit-card", tone: "success", fields: [] },
];
const isAccountPage = (v: string | null): v is AccountPage => ACCOUNT_PAGES.some((p) => p.id === v);

type PowerPage = "blocklist" | "import" | "currency" | "languages" | "local";
const POWER_PAGES: { id: PowerPage; label: string; icon: string; tone: Tone; fields: (keyof FeedSettings)[] }[] = [
  { id: "blocklist", label: "Blocklist", icon: "disabled", tone: "critical", fields: [] },
  { id: "import", label: "Import / export", icon: "import", tone: "success", fields: [] },
  { id: "currency", label: "Multi-currency", icon: "money", tone: "success", fields: [] },
  { id: "languages", label: "Multi-language", icon: "language", tone: "info", fields: [] },
  { id: "local", label: "Local inventory", icon: "location", tone: "magic", fields: [] },
];
const POWER_KEYS: Partial<Record<PowerPage, (keyof FeedSettings["power"])[]>> = {
  currency: ["currency"],
  languages: ["multiLanguage", "languages"],
  local: ["localInventory"],
};

type IntegrationPage = "headless" | "reviews" | "flow";
const INTEGRATION_PAGES: { id: IntegrationPage; label: string; icon: string; tone: Tone; fields: (keyof FeedSettings)[] }[] = [
  { id: "headless", label: "Headless store", icon: "globe", tone: "info", fields: [] },
  { id: "reviews", label: "Product reviews", icon: "star", tone: "warning", fields: [] },
  { id: "flow", label: "Shopify Flow", icon: "automation", tone: "success", fields: [] },
];
/** Which integration page edited which part of `integrations` (for the unsaved dot). */
const INTEGRATION_KEYS: Record<IntegrationPage, (keyof FeedSettings["integrations"])[]> = {
  headless: ["headlessUrl", "headlessPath"],
  reviews: ["reviewsApp", "itemId", "groupId"],
  flow: ["flowEnabled"],
};

const CUSTOM_PAGES: { id: CustomPage; label: string; icon: string; tone: Tone; fields: (keyof FeedSettings)[] }[] = [
  { id: "ai", label: "AI optimization", icon: "wand", tone: "magic", fields: ["ai"] },
  { id: "rules", label: "Feed rules", icon: "code", tone: "info", fields: [] },
  { id: "metafields", label: "Metafields & metaobjects", icon: "database", tone: "success", fields: [] },
];

const METAOBJECT_SCOPES = ["read_metaobjects", "read_metaobject_definitions"];

const PAGES: { id: Page; label: string; icon: string; tone: Tone; fields: (keyof FeedSettings)[] }[] = [
  {
    id: "configuration",
    label: "Feed configuration",
    icon: "settings",
    tone: "info",
    fields: [
      "targetCountries",
      "apparel",
      "identifierExists",
      "feedLabels",
      "language",
      "utm",
      "imagePosition",
      "titleSource",
      "variantInTitle",
      "descriptionSource",
      "newProducts",
      "checkoutLink",
    ],
  },
  { id: "actions", label: "Feed actions", icon: "bolt", tone: "warning", fields: [] },
  { id: "shipping", label: "Shipping", icon: "delivery", tone: "magic", fields: ["handlingDays"] },
  { id: "markets", label: "Shopify Markets", icon: "globe", tone: "info", fields: [] },
  { id: "sync", label: "Sync settings", icon: "refresh", tone: "success", fields: ["refresh"] },
];

const SAVE_BAR_ID = "feed-settings-save-bar";

const REFRESH_LABEL: Record<FeedSettings["refresh"], string> = {
  on_change: "Instant",
  hourly: "Hourly",
  daily: "Daily",
};

const isPage = (v: string | null): v is Page => PAGES.some((p) => p.id === v);
const isCustomPage = (v: string | null): v is CustomPage => CUSTOM_PAGES.some((p) => p.id === v);
const isIntegrationPage = (v: string | null): v is IntegrationPage => INTEGRATION_PAGES.some((p) => p.id === v);
const isPowerPage = (v: string | null): v is PowerPage => POWER_PAGES.some((p) => p.id === v);
const tabOf = (v: string | null): Tab =>
  v === "account" || v === "customization" || v === "integration" || v === "power" ? v : "feed";

/** Settings > Shopify Markets: access, each target country's market, and local prices in the feed. */
async function marketsInfo(
  admin: Parameters<typeof fetchCountryMarkets>[0],
  scopes: { query: () => Promise<{ granted: string[] }> },
  feed: { id: string; lastGeneratedAt: Date | null },
  settings: FeedSettings,
) {
  const granted = await scopes
    .query()
    .then((s) => marketsGranted(s.granted))
    .catch(() => false);
  if (!granted) return { granted, countries: [] as CountryMarket[], live: {} };
  const [countries, stored] = await Promise.all([
    fetchCountryMarkets(admin, settings.targetCountries).catch(() => [] as CountryMarket[]),
    loadLocalPrices(feed).catch(() => null),
  ]);
  return { granted, countries, live: localPriceSummary(stored) };
}

/** Power tools > Multi-language: access, the store's published languages, translations in the feed. */
async function translationsInfo(
  admin: Parameters<typeof fetchShopLocales>[0],
  scopes: { query: () => Promise<{ granted: string[] }> },
  feed: { id: string; lastGeneratedAt: Date | null },
) {
  const granted = await scopes
    .query()
    .then((s) => translationsGranted(s.granted))
    .catch(() => false);
  if (!granted) return { granted, locales: [], live: {} };
  const [locales, stored] = await Promise.all([
    fetchShopLocales(admin)
      .then((list) => list.map(({ locale, name, primary }) => ({ locale, name, primary })))
      .catch(() => []),
    loadTranslations(feed).catch(() => null),
  ]);
  return { granted, locales, live: translationSummary(stored) };
}

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session, admin, scopes } = await authenticate.admin(request);
  const url = new URL(request.url);
  const status = await getFeedStatus(session.shop);
  // Optional metaobject access is only checked where it is used.
  const metaobjectsAllowed =
    url.searchParams.get("tab") === "customization"
      ? await scopes
          .query()
          .then((s) => METAOBJECT_SCOPES.every((x) => s.granted.includes(x)))
          .catch(() => false)
      : false;
  const tabParam = url.searchParams.get("tab");
  const pageParam = url.searchParams.get("page");
  // Store currency is only shown on Markets and Multi-currency; skip the API call elsewhere.
  const currency =
    pageParam === "markets" || (tabParam === "power" && pageParam === "currency")
      ? await fetchShopInfo(admin)
          .then((i) => i.currency)
          .catch(() => null)
      : null;

  // Shopify Markets (optional read_markets): checked on the two pages that show it.
  const marketsPage = pageParam === "markets" || (tabParam === "power" && pageParam === "currency");
  const markets = marketsPage ? await marketsInfo(admin, scopes, status.feed, status.settings) : null;
  // Multi-language (optional read_translations + read_locales): only on its own page.
  const translations =
    tabParam === "power" && pageParam === "languages" ? await translationsInfo(admin, scopes, status.feed) : null;

  const plan = planOf(session.shop, status.settings.billing);
  return {
    plan: { id: plan.id, name: plan.name, limits: plan.limits },
    settings: status.settings,
    syncing: status.syncing,
    syncProgress: status.syncProgress,
    syncStopped: status.syncStopped,
    syncError: status.syncError,
    lastSynced: timeAgo(status.lastGeneratedAt),
    excludedCount: status.excludedCount,
    rulesCount: status.rulesCount,
    rules: status.rules,
    imports: tabParam === "power" && pageParam === "import" ? await getImportStats(session.shop) : null,
    accountShop: tabParam === "account" ? await fetchAccountShop(admin).catch(() => null) : null,
    google:
      tabParam === "account"
        ? await (async () => {
            const c = await getGoogleConnection(session.shop).catch(() => null);
            return {
              configured: googleConfigured(),
              connection: c && {
                name: c.name,
                email: c.email,
                picture: c.picture,
                merchantId: c.merchantId,
                merchantName: c.merchantName,
                dataSourceName: c.dataSourceName,
                statusesAgo: c.statusesAt ? timeAgo(c.statusesAt) : null,
              },
            };
          })()
        : null,
    metaobjectsAllowed,
    markets,
    translations,
    currency,
    feedUrl: `${publicOrigin(request)}/feeds/${status.feed.token}.xml`,
  };
};

const MESSAGES = {
  save: "Settings saved. Updating your feed",
  sync: "Syncing with Shopify",
  pause: "Feed paused",
  resume: "Feed resumed. Updating it now",
  reset: "Product changes reset. Updating your feed",
  new_url: "New feed URL made. Add it to Google and your channels",
  rule_save: "Rule saved. Updating your feed",
  rule_delete: "Rule deleted. Updating your feed",
  rule_toggle: "Rule updated. Updating your feed",
  rules_toggle: "Feed rules updated. Updating your feed",
  mapping_save: "Metafield saved. Updating your feed",
  mapping_delete: "Metafield removed. Updating your feed",
  blocklist_save: "Blocklist rule saved. Updating your feed",
  blocklist_delete: "Blocklist rule deleted. Updating your feed",
  imports_clear: "Imported values removed. Updating your feed",
  google_select: "Merchant Center account saved",
  google_disconnect: "Google account disconnected",
  google_fetch: "Google is fetching your feed now. Products update in Merchant Center within about an hour",
  google_feed_remove: "Feed removed from Merchant Center",
} as const;

type ActionResult = {
  ok: boolean;
  message?: string;
  preview?: RulePreview;
  sources?: MetafieldSource[];
  description?: string;
  blocklistSources?: BlocklistSources;
  googleUrl?: string;
  merchantAccounts?: MerchantAccount[];
  /** Google can't list accounts until FeedSync is registered: ask for the Merchant Center ID. */
  needsMerchantId?: boolean;
};

export const action = async ({ request }: ActionFunctionArgs): Promise<ActionResult> => {
  const { session, admin, scopes } = await authenticate.admin(request);
  const form = await request.formData();
  const intent = String(form.get("intent"));
  const json = () => JSON.parse(String(form.get("data") ?? "null")) as unknown;
  const id = String(form.get("id") ?? "");
  try {
    if (intent === "google_connect") {
      return { ok: true, googleUrl: await startGoogleSignIn(session.shop) };
    }
    if (intent === "google_accounts") {
      // Before FeedSync's Google Cloud project is registered with Merchant API, Google can't list
      // accounts; the user types the Merchant Center ID and choosing it registers the project.
      const merchantAccounts = await listMerchantAccounts(session.shop).catch((err: unknown) => {
        if (err instanceof GoogleError && err.code === "not_registered") return null;
        throw err;
      });
      if (!merchantAccounts) return { ok: true, merchantAccounts: [], needsMerchantId: true };
      return merchantAccounts.length
        ? { ok: true, merchantAccounts }
        : { ok: false, merchantAccounts, message: "This Google account has no Merchant Center account yet." };
    }
    if (intent === "metafield_sources") {
      const granted = await scopes.query().then((s) => s.granted).catch(() => [] as string[]);
      const sources = await fetchMetafieldSources(admin, METAOBJECT_SCOPES.every((x) => granted.includes(x)));
      return { ok: true, sources, message: `${sources.length} metafields found` };
    }
    if (intent === "blocklist_sources") {
      return { ok: true, blocklistSources: await fetchBlocklistSources(admin) };
    }
    if (intent === "import") {
      const file = form.get("file");
      if (!(file instanceof File)) return { ok: false, message: "Choose a CSV or TSV file" };
      if (file.size > 15 * 1024 * 1024) return { ok: false, message: "Files up to 15 MB" };
      const result = await importFile(session.shop, file.name, await file.text());
      if (!result.ok) return result;
      const skipped = result.ignored.length ? ` Skipped columns: ${result.ignored.slice(0, 3).join(", ")}.` : "";
      return {
        ok: true,
        message: result.rows ? `${result.rows.toLocaleString("en-US")} products updated.${skipped}` : `No changes found in the file.${skipped}`,
      };
    }
    if (intent === "shop_description") {
      const { description } = await fetchShopDescription(admin);
      return description
        ? { ok: true, description }
        : { ok: false, message: "Your store has no description yet. Add one in Online Store > Preferences." };
    }
    if (intent === "rule_preview") {
      return await previewRule(admin, session.shop, json());
    }
    if (intent === "rule_save" || intent === "mapping_save") {
      const result = intent === "rule_save" ? await saveRule(session.shop, json()) : await saveMapping(session.shop, json());
      if (!result.ok) return result;
    } else if (intent === "rule_delete") {
      await deleteRule(session.shop, id);
    } else if (intent === "rule_toggle") {
      await setRuleEnabled(session.shop, id, form.get("enabled") === "true");
    } else if (intent === "rules_toggle") {
      await setRulesEnabled(session.shop, form.get("enabled") === "true");
    } else if (intent === "mapping_delete") {
      await deleteMapping(session.shop, id);
    } else if (intent === "blocklist_save") {
      const result = await saveBlocklistRule(session.shop, json());
      if (!result.ok) return result;
    } else if (intent === "blocklist_delete") {
      await deleteBlocklistRule(session.shop, id);
    } else if (intent === "google_select") {
      await selectMerchantAccount(session.shop, id);
    } else if (intent === "google_disconnect") {
      await disconnectGoogle(session.shop);
    } else if (intent === "google_feed_connect") {
      const status = await getFeedStatus(session.shop);
      const { created } = await connectFeed(session.shop, {
        feedUrl: `${publicOrigin(request)}/feeds/${status.feed.token}.xml`,
        countries: status.settings.targetCountries,
        language: status.settings.language,
      });
      return {
        ok: true,
        message: created
          ? "Feed added to Merchant Center. Google is fetching it now"
          : "Your feed was already in Merchant Center. Google is fetching it now",
      };
    } else if (intent === "google_fetch") {
      await fetchFeedNow(session.shop);
    } else if (intent === "google_feed_remove") {
      await removeFeed(session.shop);
    } else if (intent === "google_statuses") {
      const { count } = await syncGoogleStatuses(session.shop);
      return { ok: true, message: `Google statuses updated for ${count.toLocaleString("en-US")} products` };
    } else if (intent === "imports_clear") {
      await clearImports(session.shop);
    } else if (intent === "save") {
      const saved = await saveFeedSettings(session.shop, JSON.parse(String(form.get("settings") ?? "{}")));
      if (saved.notes.length) return { ok: true, message: `Saved. ${saved.notes.join(" ")}` };
    } else if (intent === "stop_sync") {
      await stopSync(session.shop); // no toast here: the polling toast says "Sync stopped"
    } else if (intent === "sync") {
      startSync(session.shop); // background; the page polls
    } else if (intent === "pause" || intent === "resume") {
      await setFeedPaused(session.shop, intent === "pause");
    } else if (intent === "reset") {
      await resetProductChanges(session.shop);
    } else if (intent === "new_url") {
      await regenerateFeedToken(session.shop);
      // Merchant Center fetches the old URL until it's told the new one.
      const status = await getFeedStatus(session.shop);
      await updateFeedUrl(session.shop, `${publicOrigin(request)}/feeds/${status.feed.token}.xml`).catch((err) =>
        console.error("[settings] Merchant Center feed URL update failed:", err),
      );
    } else {
      return { ok: false, message: "Unknown action" };
    }
  } catch (err) {
    // Google's own explanations (expired access, registration pending…) are worth showing as is.
    if (err instanceof GoogleError) return { ok: false, message: err.message };
    console.error(`[settings] ${intent} failed:`, err);
    return { ok: false, message: "Something went wrong. Try again." };
  }
  return { ok: true, message: MESSAGES[intent as keyof typeof MESSAGES] };
};

/** Fields edited through the save bar (pause, rules switch and mappings have their own actions). */
function editable(s: FeedSettings): FeedSettings {
  return { ...s, optOutSince: undefined, paused: false, rulesEnabled: true, mappings: [], blocklist: [] };
}

export default function SettingsPage() {
  const d = useLoaderData<typeof loader>();
  // Plan limits for the "Included in … plan" notes (the server enforces them too).
  const L = d.plan.limits as PlanLimits;
  const need = (test: (l: PlanLimits) => boolean) => PLANS[cheapestPlanWith(test)].name;
  const fetcher = useFetcher<typeof action>();
  const shopify = useAppBridge();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigation = useNavigation();
  // Switch tab/page right away while the loader runs; the form works from the local draft.
  const pending =
    navigation.state === "loading" && navigation.location.pathname === location.pathname
      ? new URLSearchParams(navigation.location.search)
      : null;
  const params = pending ?? searchParams;
  const tab = tabOf(params.get("tab"));
  const pageParam = params.get("page");
  const page: Page = isPage(pageParam) ? pageParam : "configuration";
  const customPage: CustomPage = isCustomPage(pageParam) ? pageParam : "ai";
  const integrationPage: IntegrationPage = isIntegrationPage(pageParam) ? pageParam : "headless";
  const powerPage: PowerPage = isPowerPage(pageParam) ? pageParam : "blocklist";
  const accountPage: AccountPage = isAccountPage(pageParam) ? pageParam : "account";
  // Markets needs the store currency from Shopify (a slower call), so it waits behind a skeleton.
  const marketsLoading = !!pending && page === "markets";
  useSyncPolling(d.syncing, d.syncError, d.syncStopped);

  const saved = editable(d.settings);
  const [draft, setDraft] = useState<FeedSettings>(saved);
  const savedKey = JSON.stringify(saved);
  // New loader data (after a save) becomes the baseline. Adjusted during render, not in an effect.
  const [baseKey, setBaseKey] = useState(savedKey);
  if (baseKey !== savedKey) {
    setBaseKey(savedKey);
    setDraft(saved);
  }

  const dirty = JSON.stringify(draft) !== savedKey;
  const changed = (fields: (keyof FeedSettings)[]) => fields.some((f) => JSON.stringify(draft[f]) !== JSON.stringify(saved[f]));
  const edited = new Set<string>([...PAGES, ...CUSTOM_PAGES].filter((p) => changed(p.fields)).map((p) => p.id));
  for (const page of POWER_PAGES) {
    if ((POWER_KEYS[page.id] ?? []).some((k) => JSON.stringify(draft.power[k]) !== JSON.stringify(saved.power[k]))) edited.add(page.id);
  }
  for (const page of INTEGRATION_PAGES) {
    if (INTEGRATION_KEYS[page.id].some((k) => draft.integrations[k] !== saved.integrations[k])) edited.add(page.id);
  }
  const intent = fetcher.state !== "idle" ? String(fetcher.formData?.get("intent")) : null;
  const saving = intent === "save";

  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data?.message) {
      shopify.toast.show(fetcher.data.message, { isError: !fetcher.data.ok });
    }
  }, [fetcher.state, fetcher.data, shopify]);

  // Lookups (metafield list, store description) use their own fetcher so they never block saves.
  const lookup = useFetcher<typeof action>();
  const lookupIntent = lookup.state !== "idle" ? String(lookup.formData?.get("intent")) : null;
  const [sources, setSources] = useState<MetafieldSource[] | null>(null);
  const [blockSources, setBlockSources] = useState<BlocklistSources | null>(null);
  const [lookupSeen, setLookupSeen] = useState<ActionResult | undefined>(undefined);
  if (lookup.state === "idle" && lookup.data && lookup.data !== lookupSeen) {
    setLookupSeen(lookup.data);
    if (lookup.data.sources) setSources(lookup.data.sources);
    if (lookup.data.blocklistSources) setBlockSources(lookup.data.blocklistSources);
    if (lookup.data.description !== undefined) setDraft((cur) => ({ ...cur, ai: { ...cur.ai, shopSummary: lookup.data!.description! } }));
  }
  useEffect(() => {
    if (lookup.state === "idle" && lookup.data?.message) {
      shopify.toast.show(lookup.data.message, { isError: !lookup.data.ok });
    }
  }, [lookup.state, lookup.data, shopify]);

  const revalidator = useRevalidator();

  // Google sign-in runs in a pop-up (Google can't be shown inside the admin's frame). The window
  // is opened on the click itself, so pop-up blockers allow it, then pointed at Google's URL.
  const google = useFetcher<typeof action>();
  const googleIntent = google.state !== "idle" ? String(google.formData?.get("intent")) : null;
  const googlePopup = useRef<Window | null>(null);
  const [merchantAccounts, setMerchantAccounts] = useState<MerchantAccount[] | null>(null);
  const [needsMerchantId, setNeedsMerchantId] = useState(false);
  const [googleSeen, setGoogleSeen] = useState<ActionResult | undefined>(undefined);
  if (google.state === "idle" && google.data && google.data !== googleSeen) {
    setGoogleSeen(google.data);
    if (google.data.merchantAccounts) {
      setMerchantAccounts(google.data.merchantAccounts);
      setNeedsMerchantId(Boolean(google.data.needsMerchantId));
    }
  }
  const connectGoogle = () => {
    const popup = window.open("", "feedsync-google", "popup,width=520,height=680");
    if (!popup) {
      shopify.toast.show("Allow pop-ups for this page to sign in with Google", { isError: true });
      return;
    }
    popup.document.title = "Opening Google…";
    popup.document.body.textContent = "Opening Google…";
    googlePopup.current = popup;
    google.submit({ intent: "google_connect" }, { method: "post" });
  };
  const loadMerchantAccounts = () => google.submit({ intent: "google_accounts" }, { method: "post" });
  useEffect(() => {
    if (google.state !== "idle" || !google.data) return;
    const popup = googlePopup.current;
    if (google.data.googleUrl && popup && !popup.closed) {
      popup.location.href = google.data.googleUrl;
    } else if (popup && !google.data.ok) {
      popup.close();
    }
    if (google.data.googleUrl) googlePopup.current = null;
    if (google.data.message) shopify.toast.show(google.data.message, { isError: !google.data.ok });
  }, [google.state, google.data, shopify]);
  // The pop-up reports back from /google/callback: reload, then list the Merchant Center accounts.
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      const data = e.data as { type?: string; ok?: boolean; message?: string } | null;
      if (data?.type !== "feedsync:google") return;
      shopify.toast.show(data.message ?? "Google sign-in finished", { isError: !data.ok });
      revalidator.revalidate();
      if (data.ok) setMerchantAccounts(null);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [revalidator, shopify]);

  const [exporting, setExporting] = useState(false);
  // App Bridge adds the session token to same-origin fetches, so the CSV route is authenticated.
  const exportCsv = async () => {
    setExporting(true);
    try {
      const res = await fetch("/app/export");
      if (res.status === 402) {
        shopify.toast.show(await res.text(), { isError: true });
        return;
      }
      if (!res.ok) throw new Error(String(res.status));
      const name = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? "feedsync-products.csv";
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      a.click();
      URL.revokeObjectURL(url);
      shopify.toast.show("Export downloaded");
      revalidator.revalidate();
    } catch {
      shopify.toast.show("Couldn't export. Try again.", { isError: true });
    } finally {
      setExporting(false);
    }
  };
  const importCsv = (file: File) => {
    const form = new FormData();
    form.set("intent", "import");
    form.set("file", file);
    fetcher.submit(form, { method: "post", encType: "multipart/form-data" });
  };
  const allowMetaobjects = async () => {
    try {
      const res = await shopify.scopes.request(METAOBJECT_SCOPES);
      if (res.result === "granted-all") {
        shopify.toast.show("Metaobjects allowed");
        setSources(null);
        revalidator.revalidate();
      }
    } catch {
      shopify.toast.show("Couldn't ask for permission. Try again.", { isError: true });
    }
  };

  // Shopify Markets is an optional scope: Shopify asks the merchant, then the feed rebuilds with local prices.
  const [connectingMarkets, setConnectingMarkets] = useState(false);
  const connectMarkets = async () => {
    setConnectingMarkets(true);
    try {
      const res = await shopify.scopes.request(MARKETS_SCOPES);
      if (res.result === "granted-all") {
        shopify.toast.show("Markets connected. Updating your feed");
        fetcher.submit({ intent: "sync" }, { method: "post" });
      }
    } catch {
      shopify.toast.show("Couldn't ask for permission. Try again.", { isError: true });
    } finally {
      setConnectingMarkets(false);
    }
  };

  // Translations are optional scopes too: after Shopify asks, the feed rebuilds in each country's language.
  const [connectingTranslations, setConnectingTranslations] = useState(false);
  const connectTranslations = async () => {
    setConnectingTranslations(true);
    try {
      const res = await shopify.scopes.request(TRANSLATIONS_SCOPES);
      if (res.result === "granted-all") {
        shopify.toast.show("Translations connected. Updating your feed");
        fetcher.submit({ intent: "sync" }, { method: "post" });
      }
    } catch {
      shopify.toast.show("Couldn't ask for permission. Try again.", { isError: true });
    } finally {
      setConnectingTranslations(false);
    }
  };

  const send = (data: Record<string, string>) => fetcher.submit(data, { method: "post" });
  const save = () => send({ intent: "save", settings: JSON.stringify(draft) });
  const discard = () => setDraft(JSON.parse(savedKey) as FeedSettings);
  const change = (patch: Partial<FeedSettings>) => setDraft((cur) => ({ ...cur, ...patch }));
  const go = (params: Record<string, string>) => setSearchParams(params, { preventScrollReset: true });


  const sentId = String(fetcher.formData?.get("id") ?? "");
  const rulePending =
    intent === "rules_toggle" ? "toggle-all" : intent === "rule_save" ? "save" : intent === "rule_toggle" ? sentId : intent === "rule_delete" ? `delete:${sentId}` : null;
  const mappingPending = intent === "mapping_save" ? "save" : intent === "mapping_delete" ? `delete:${sentId}` : null;
  const blocklistPending = intent === "blocklist_save" ? "save" : intent === "blocklist_delete" ? `delete:${sentId}` : null;
  // Switches show the new state right away.
  const rulesEnabled = intent === "rules_toggle" ? fetcher.formData?.get("enabled") === "true" : d.settings.rulesEnabled;
  const rules = d.rules.map((r) => (intent === "rule_toggle" && r.id === sentId ? { ...r, enabled: fetcher.formData?.get("enabled") === "true" } : r));

  const actionPending =
    intent === "sync" || intent === "stop_sync" || intent === "pause" || intent === "resume" || intent === "reset" || intent === "new_url"
      ? intent
      : null;

  return (
    <s-page heading="Settings" inlineSize="large">
      <SaveBar id={SAVE_BAR_ID} open={dirty}>
        <button variant="primary" onClick={save} loading={saving ? "" : undefined}>
          Save
        </button>
        <button onClick={discard} disabled={saving}>
          Discard
        </button>
      </SaveBar>
      {GOOGLE_CONNECT_ENABLED && <ConnectGoogleModal />}

      {/* Plain divs (not s-stack) so the tabs and menu can stick while the page scrolls. */}
      <div className="fs-settings-page">
        <div className="fs-settings-tabs">
          <div className="fs-tabs fs-tabs--page" role="tablist" tabIndex={-1} onKeyDown={arrowNav} aria-label="Settings">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                className="fs-tab fs-tone-info"
                onClick={() => go(t.id === "feed" ? {} : { tab: t.id })}
              >
                <s-icon type={t.icon as "file"} />
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {tab === "feed" && (
          <StatGrid compact>
            <StatCard
              label="Feed status"
              value={d.syncing ? "Syncing" : d.settings.paused ? "Paused" : "Live"}
              hint={d.settings.paused ? "Google gets the last copy" : "Google gets your latest products"}
              icon={d.settings.paused ? "pause-circle" : "check-circle"}
              tone={d.settings.paused ? "warning" : "success"}
              onClick={() => go({ page: "actions" })}
              selected={page === "actions"}
            />
            <StatCard
              label="Target countries"
              value={d.settings.targetCountries.length}
              hint={d.settings.targetCountries.slice(0, 3).join(", ") + (d.settings.targetCountries.length > 3 ? "…" : "")}
              icon="globe"
              tone="info"
              onClick={() => go({})}
              selected={page === "configuration"}
            />
            <StatCard
              label="Product updates"
              value={REFRESH_LABEL[d.settings.refresh]}
              hint="How fast changes reach the feed"
              icon="refresh"
              tone="magic"
              onClick={() => go({ page: "sync" })}
              selected={page === "sync"}
            />
            <StatCard
              label="Last sync"
              value={d.lastSynced}
              hint={d.excludedCount ? `${d.excludedCount.toLocaleString("en-US")} products excluded` : "All products included"}
              icon="clock"
              tone="neutral"
              onClick={() => go({ page: "actions" })}
            />
          </StatGrid>
        )}

        {tab === "customization" && (
          <StatGrid compact>
            <StatCard
              label="AI optimization"
              value={draft.ai.enabled ? "On" : "Off"}
              hint={`${draft.ai.fields.length} fields · ${draft.ai.mode === "review" ? "you review first" : "automatic"}`}
              icon="wand"
              tone="magic"
              onClick={() => go({ tab: "customization" })}
              selected={customPage === "ai"}
            />
            <StatCard
              label="Feed rules"
              value={rules.filter((r) => r.enabled !== false).length}
              hint={rulesEnabled ? `active of ${rules.length}` : "Rules are off"}
              icon="code"
              tone="info"
              onClick={() => go({ tab: "customization", page: "rules" })}
              selected={customPage === "rules"}
            />
            <StatCard
              label="Metafields mapped"
              value={d.settings.mappings.length}
              hint="Sent to Google attributes"
              icon="database"
              tone="success"
              onClick={() => go({ tab: "customization", page: "metafields" })}
              selected={customPage === "metafields"}
            />
          </StatGrid>
        )}

        {tab === "integration" && (
          <StatGrid compact>
            <StatCard
              label="Product links"
              value={draft.integrations.headlessUrl ? "Headless" : "Shopify store"}
              hint={draft.integrations.headlessUrl ? draft.integrations.headlessUrl.replace("https://", "") : "Default storefront"}
              icon="globe"
              tone="info"
              onClick={() => go({ tab: "integration" })}
              selected={integrationPage === "headless"}
            />
            <StatCard
              label="Item IDs"
              value={ITEM_ID_FORMATS.find((f) => f.value === draft.integrations.itemId)?.label ?? ""}
              hint="Used to match reviews"
              icon="star"
              tone="warning"
              onClick={() => go({ tab: "integration", page: "reviews" })}
              selected={integrationPage === "reviews"}
            />
            <StatCard
              label="Shopify Flow"
              value={draft.integrations.flowEnabled ? "On" : "Off"}
              hint="Include / exclude actions"
              icon="automation"
              tone="success"
              onClick={() => go({ tab: "integration", page: "flow" })}
              selected={integrationPage === "flow"}
            />
          </StatGrid>
        )}

        {tab === "account" && (
          <StatGrid compact>
            <StatCard
              label="Store"
              value={d.accountShop?.name ?? "—"}
              hint={d.accountShop?.domain}
              icon="store"
              tone="success"
              onClick={() => go({ tab: "account" })}
              selected={accountPage === "account"}
            />
            {GOOGLE_CONNECT_ENABLED && (
              <StatCard
                label="Merchant Center"
                value={d.google?.connection?.merchantName ?? (d.google?.connection ? "Signed in" : "Not connected")}
                hint={d.google?.connection?.email}
                icon="store-online"
                tone="info"
                onClick={() => go({ tab: "account" })}
              />
            )}
            <StatCard
              label="Plan"
              value={d.plan.name}
              hint={d.plan.id === "owner" ? "Every feature, no charge" : undefined}
              icon="credit-card"
              tone="warning"
              onClick={() => go({ tab: "account", page: "billing" })}
              selected={accountPage === "billing"}
            />
          </StatGrid>
        )}

        {tab === "power" && (
          <StatGrid compact>
            <StatCard
              label="Blocklist rules"
              value={d.settings.blocklist.length}
              icon="disabled"
              tone="critical"
              onClick={() => go({ tab: "power" })}
              selected={powerPage === "blocklist"}
            />
            <StatCard
              label="Imported products"
              value={d.imports ? d.imports.importedItems : "—"}
              hint="Products with values from a file"
              icon="import"
              tone="success"
              onClick={() => go({ tab: "power", page: "import" })}
              selected={powerPage === "import"}
            />
            <StatCard
              label="Countries"
              value={d.settings.targetCountries.length}
              hint="Currency and language per country"
              icon="globe"
              tone="info"
              onClick={() => go({ tab: "power", page: "currency" })}
              selected={powerPage === "currency" || powerPage === "languages"}
            />
            <StatCard
              label="Local inventory"
              value={draft.power.localInventory ? "On" : "Off"}
              icon="location"
              tone="magic"
              onClick={() => go({ tab: "power", page: "local" })}
              selected={powerPage === "local"}
            />
          </StatGrid>
        )}

        {tab === "power" ? (
          <div className="fs-settings">
            <SettingsNav
              items={POWER_PAGES}
              active={powerPage}
              edited={edited}
              onSelect={(id) => go(id === "blocklist" ? { tab: "power" } : { tab: "power", page: id })}
            />
            {powerPage === "blocklist" && (
              <Gated ok={L.blocklist} plan={need((l) => l.blocklist)} what="The blocklist">
              <BlocklistSettings
                rules={d.settings.blocklist}
                targets={d.settings.targetCountries}
                sources={blockSources}
                loadingSources={lookupIntent === "blocklist_sources"}
                pending={blocklistPending}
                onLoadSources={() => lookup.submit({ intent: "blocklist_sources" }, { method: "post" })}
                onSave={(rule) => send({ intent: "blocklist_save", data: JSON.stringify(rule) })}
                onDelete={(id) => send({ intent: "blocklist_delete", id })}
              />
              </Gated>
            )}
            {powerPage === "import" &&
              (d.imports ? (
                <Gated ok={L.importExport} plan={need((l) => l.importExport)} what="CSV import and export">
                <ImportExport
                  importedItems={d.imports.importedItems}
                  activity={d.imports.activity.map((a) => ({ ...a, createdAt: new Date(a.createdAt).toISOString() }))}
                  importing={intent === "import"}
                  exporting={exporting}
                  clearing={intent === "imports_clear"}
                  onImport={importCsv}
                  onExport={exportCsv}
                  onClear={() => send({ intent: "imports_clear" })}
                />
                </Gated>
              ) : (
                <SettingsPanelSkeleton />
              ))}
            {powerPage === "currency" &&
              (pending ? (
                <SettingsPanelSkeleton />
              ) : (
                <CurrencySettings
                  value={draft}
                  onChange={change}
                  storeCurrency={d.currency}
                  marketsConnected={d.markets?.granted ?? false}
                  connecting={connectingMarkets}
                  onConnect={connectMarkets}
                />
              ))}
            {powerPage === "languages" &&
              (pending ? (
                <SettingsPanelSkeleton />
              ) : (
                <LanguageSettings
                  value={draft}
                  onChange={change}
                  translations={d.translations}
                  connecting={connectingTranslations}
                  onConnect={connectTranslations}
                />
              ))}
            {powerPage === "local" && <LocalInventorySettings value={draft} onChange={change} />}
          </div>
        ) : tab === "integration" ? (
          <div className="fs-settings">
            <SettingsNav
              items={INTEGRATION_PAGES}
              active={integrationPage}
              edited={edited}
              onSelect={(id) => go(id === "headless" ? { tab: "integration" } : { tab: "integration", page: id })}
            />
            {integrationPage === "headless" && (
              <Gated ok={L.integrations} plan={need((l) => l.integrations)} what="Headless store links">
                <HeadlessSettings value={draft} onChange={change} />
              </Gated>
            )}
            {integrationPage === "reviews" && (
              <Gated ok={L.integrations} plan={need((l) => l.integrations)} what="ID formats and product reviews">
                <ReviewsSettings value={draft} onChange={change} />
              </Gated>
            )}
            {integrationPage === "flow" && (
              <Gated ok={L.flow} plan={need((l) => l.flow)} what="Shopify Flow">
                <FlowSettings value={draft} onChange={change} />
              </Gated>
            )}
          </div>
        ) : tab === "customization" ? (
          <div className="fs-settings">
            <SettingsNav
              items={CUSTOM_PAGES}
              active={customPage}
              edited={edited}
              onSelect={(id) => go(id === "ai" ? { tab: "customization" } : { tab: "customization", page: id })}
            />
            {customPage === "ai" && (
              <AiOptimization
                value={draft}
                onChange={change}
                loadingDescription={lookupIntent === "shop_description"}
                onUseStoreDescription={() => lookup.submit({ intent: "shop_description" }, { method: "post" })}
              />
            )}
            {customPage === "rules" && (
              <FeedRules
                rules={rules}
                enabled={rulesEnabled}
                pending={rulePending}
                onToggleAll={(on) => send({ intent: "rules_toggle", enabled: String(on) })}
                onToggle={(id, on) => send({ intent: "rule_toggle", id, enabled: String(on) })}
                onSave={(rule) => send({ intent: "rule_save", data: JSON.stringify(rule) })}
                onDelete={(id) => send({ intent: "rule_delete", id })}
              />
            )}
            {customPage === "metafields" && (
              <Gated ok={L.metafields} plan={need((l) => l.metafields)} what="Metafields">
              <MetafieldMappings
                mappings={d.settings.mappings}
                sources={sources}
                loadingSources={lookupIntent === "metafield_sources"}
                metaobjectsAllowed={d.metaobjectsAllowed}
                pending={mappingPending}
                onLoadSources={() => lookup.submit({ intent: "metafield_sources" }, { method: "post" })}
                onAllowMetaobjects={allowMetaobjects}
                onSave={(m) => send({ intent: "mapping_save", data: JSON.stringify(m) })}
                onDelete={(id) => send({ intent: "mapping_delete", id })}
              />
              </Gated>
            )}
          </div>
        ) : tab === "account" ? (
          <div className="fs-settings">
            <SettingsNav
              items={ACCOUNT_PAGES}
              active={accountPage}
              edited={edited}
              onSelect={(id) => go(id === "account" ? { tab: "account" } : { tab: "account", page: id })}
            />
            {accountPage === "account" &&
              (pending ? (
                <SettingsPanelSkeleton />
              ) : (
                <AccountSettings
                  shop={d.accountShop}
                  feedUrl={d.feedUrl}
                  google={
                    d.google && {
                      configured: d.google.configured,
                      connection: d.google.connection,
                      accounts: merchantAccounts,
                      needsMerchantId,
                      pending:
                        googleIntent === "google_connect" || googleIntent === "google_accounts"
                          ? googleIntent
                          : intent === "google_select" ||
                              intent === "google_disconnect" ||
                              intent === "google_feed_connect" ||
                              intent === "google_fetch" ||
                              intent === "google_feed_remove" ||
                              intent === "google_statuses"
                            ? intent
                            : null,
                      onConnect: connectGoogle,
                      onLoadAccounts: loadMerchantAccounts,
                      onSelect: (id) => send({ intent: "google_select", id }),
                      onDisconnect: () => send({ intent: "google_disconnect" }),
                      onFeed: (feedIntent) => send({ intent: feedIntent }),
                    }
                  }
                />
              ))}
            {accountPage === "billing" && <BillingSettings planName={d.plan.name} owner={d.plan.id === "owner"} />}
          </div>
        ) : (
          <div className="fs-settings">
            <SettingsNav
              items={PAGES}
              active={page}
              edited={edited}
              onSelect={(id) => go(id === "configuration" ? {} : { page: id })}
            />
            {page === "configuration" && <FeedSettingsForm value={draft} onChange={change} />}
            {page === "actions" && (
              <FeedActions
                syncing={d.syncing}
                progress={d.syncProgress}
                lastSynced={d.lastSynced}
                paused={d.settings.paused}
                excludedCount={d.excludedCount}
                rulesCount={d.rulesCount}
                pending={actionPending}
                onSync={() => send({ intent: "sync" })}
                onStop={() => send({ intent: "stop_sync" })}
                onPause={(paused) => send({ intent: paused ? "pause" : "resume" })}
                onReset={() => send({ intent: "reset" })}
                feedUrl={d.feedUrl}
                onNewUrl={() => send({ intent: "new_url" })}
              />
            )}
            {page === "shipping" && <ShippingSettings value={draft} onChange={change} />}
            {page === "markets" && marketsLoading && <SettingsPanelSkeleton />}
            {page === "markets" && !marketsLoading && (
              <MarketsSettings
                feedUrl={d.feedUrl}
                currency={d.currency}
                settings={draft}
                markets={d.markets}
                connecting={connectingMarkets}
                onConnect={connectMarkets}
              />
            )}
            {page === "sync" && (
              <Gated ok={L.refresh !== "daily"} plan={need((l) => l.refresh !== "daily")} what="Hourly and instant updates">
                <SyncSettings value={draft} onChange={change} />
              </Gated>
            )}
          </div>
        )}
      </div>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
