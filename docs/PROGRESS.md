# Project Progress Log

> **Rule:** Whenever work is completed on this project, update this file with what was built, which files were added/changed, and what checks passed. When starting a new session, read docs/START_HERE.md first.

---

## Current Status: Fresh start on screens (2026-12-11)

All screens that existed before the owner and Claude started working together were removed
(backup: `C:\Users\acer\Desktop\feedapp-old-screens-backup-2026-12-11.zip`). Sections 2–5 below
describe that removed work and are kept only as history. The feed engine (`app/lib/`),
webhooks and public feed URL stay; they power the new screens.

### Completed Work

#### 1. Backend & Feed Pipeline (Pre-existing)
- [x] Prisma `Session` & `Feed` models (`prisma/schema.prisma`)
- [x] Shopify Admin GraphQL product & shop info fetcher (`app/lib/products.server.ts`)
- [x] Feed pipeline: mapper, filter, rules engine, health checker (0–100 score), XML serializer (TSV serializer exists in code but has no route/button yet) (`app/lib/feed/*`)
- [x] Feed DB orchestration (`app/lib/feed.server.ts`)
- [x] Public XML feed route (`/feeds/:token.xml` in `app/routes/feeds.$token[.]xml.tsx`)
- [x] Shopify webhooks (`app/routes/webhooks.*.tsx`)

#### 2. Folder Structure & Documentation
- [x] Created clean modular structure: `app/components/`, `app/features/{dashboard,products,rules,settings}/`, `docs/`
- [x] Added `docs/README.md`, `docs/PROGRESS.md`, `docs/UI_GUIDE.md`
- [x] Added `s-app-nav` JSX intrinsic type declaration in `app/globals.d.ts`

#### 3. Reusable UI Components (`app/components/`)
- [x] `MetricCard.tsx` — KPI metric display card
- [x] `ScoreBadge.tsx` — Score badge (`0-100`) with automatic tone (`success` / `warning` / `critical`)
- [x] `CopyField.tsx` — Read-only value box with 1-click clipboard copy & "Copied" feedback
- [x] `EmptyState.tsx` — Consistent empty state block
- [x] `index.ts` — Barrel export

#### 4. Feature Modules (`app/features/`)
- [x] **Dashboard (`app/features/dashboard/`):**
  - `FeedHealthBanner.tsx` — Overall feed readiness banner + KPI grid
  - `IssueSummaryTable.tsx` — Aggregated errors & warnings table with severity badges and fix link
  - `ProductPreviewTable.tsx` — Top items preview with score & stock badges
  - `ConnectGoogleCard.tsx` — Aside card with copyable feed URL & quick setup steps
- [x] **Products Explorer (`app/features/products/`):**
  - `ProductFilterBar.tsx` — Search by title/SKU/ID + filter by status (All / Healthy / Needs Attention / Errors)
  - `ProductItemsTable.tsx` — Full feed items table with price, stock, score badge, and inline issue summary
- [x] **Filters & Rules Builder (`app/features/rules/`):**
  - `FeedFilterForm.tsx` — Interactive form to configure & save product filters (`includeCollections`, `excludeTags`, `excludeVendors`, `minPrice`, `maxPrice`, `excludeOutOfStock`)
  - `RulesListCard.tsx` — Create, view, and delete `FeedRule`s (Condition + Action builder) persisted to `Feed.rulesJson`
- [x] **Settings & Export (`app/features/settings/`):**
  - `FeedUrlCard.tsx` — Public Feed URL with copy button and regenerate token action (no TSV export link yet)
  - `MerchantSetupGuide.tsx` — Step-by-step Google Merchant Center scheduled fetch guide

#### 5. App Routes (`app/routes/`) & Config
- [x] `app.tsx` — Embedded app navigation (`Overview`, `Products`, `Filters & Rules`, `Feed & Setup`)
- [x] `app._index.tsx` — Overview dashboard (`/app`) with DB-cached summary + **Refresh feed** action
- [x] `app.products.tsx` — Products & Feed Items explorer (`/app/products`) with server-side search, status filter, and 50-item pagination (feed is capped at 2,000 products; see below)
- [x] `app/lib/feed.server.ts` & `prisma/schema.prisma` — Added SQLite snapshot caching (`lastProductCount`, `lastReadyPercent`, `lastIssuesJson`, `lastItemsJson`) so UI loads instantly without re-fetching 2,000 products on every page visit
- [x] `app.rules.tsx` — Filters & Rules management (`/app/rules`) with Remix/React Router `action` saving to Prisma
- [x] `app.settings.tsx` — Feed URL, token regeneration, XML/TSV download & setup guide (`/app/settings`)
- [x] `shopify.app.toml` — Scope now `read_products` (see section 6) & `automatically_update_urls_on_dev = true`
- [x] `shopify.web.toml` — Created from `shopify.web.toml.liquid` so `shopify app dev` starts `react-router dev` and creates the live tunnel

### Verification
- `npm run typecheck`: Passed (0 errors)
- `npm run build`: Passed

---

## Next / Future Roadmap
- [ ] **Bulk / Inline Item Fixer:** Allow editing missing brand/GTIN/google_product_category directly or via metafields from `/app/products`
- [ ] **Rule Preview Mode:** Live before/after preview of how a rule affects sample products before saving
- [ ] **Direct Google Merchant API Sync:** OAuth + Content API / Merchant API direct push (beyond scheduled XML fetch)
- [ ] **Multi-Feed / Multi-Country Support:** Allow multiple `Feed` records per shop (different target countries/currencies)
- [ ] **Automated Tests:** Unit tests for `app/lib/feed/*` and UI smoke tests

---

## 6. Review fixes (2026-12-11)
- `shopify.app.toml`: compliance webhooks now point to their real routes (`/webhooks/customers/data_request`, `/webhooks/customers/redact`, `/webhooks/shop/redact`); the old `/webhooks/privacy` URI had no route. Scope reduced to `read_products`. Removed template leftovers (demo metafield, example metaobject, price-change event). Added `products/create|update|delete` webhooks.
- `prisma`: new migration `20261211120000_feed_cache` adds `lastXml`, `lastTruncated`, `isStale`, and also the snapshot columns (`lastProductCount`, `lastReadyPercent`, `lastIssuesJson`, `lastItemsJson`) that were previously added with `db push` only and were missing from migrations.
- Public feed `/feeds/:token.xml`: serves cached XML; regenerates when older than 6h, or when a product webhook marked it stale (at most every 15 min). Concurrent requests share one regeneration; on Shopify errors it falls back to the cached XML. Returns 410 after uninstall (no session).
- `products.server.ts`: typed GraphQL responses (lint fix), GraphQL error check for shop query, dropped `inventoryQuantity` (stock uses `availableForSale`), and reports `truncated` when the 2,000-product / 100-variant cap is hit. Dashboard shows a warning banner when truncated.
- Known follow-ups: Bulk Operations for big catalogs; `ProductVariant.barcode` and `.image` are deprecated in 2026-10; SQLite must be replaced for production; TSV export route.

### Verification
- `npm run typecheck`, `npm run lint`, `npm run build`: passed

---

## 7. Project handbook (2026-12-11)
- Added `docs/START_HERE.md` (read-first handbook), `ROADMAP.md`, `BUILT_FOR_SHOPIFY.md`,
  `FEATURE_RESEARCH.md`, `ENGINEERING.md`, `DECISIONS.md`.
- `CLAUDE.md` now points to `docs/START_HERE.md`.
- Next: owner shares competitor link → Phase 1 design.

---

## 8. Phase 1 — Products page redesign (2026-12-11)
Competitor (Nabu) analysed in `docs/FEATURE_RESEARCH.md`. Owner: design/frontend only for now;
premium, interactive, colourful.
- **Health funnel cards** (`features/products/ProductStatusCards.tsx`): All / Ready / Needs attention /
  Blocked / Excluded with coloured icons and % share; clicking a card filters the table.
- **Index table** (`features/products/ProductIndexTable.tsx`): debounced search, "Filter and sort"
  popover (stock, sort, rows per page), removable filter chips, clear all, thumbnails (CDN-resized),
  title links to the product in Shopify admin, sale price, score, status badge, "What to fix" column,
  page-select checkbox, bulk **Exclude from feed / Include in feed**, pagination, empty states.
- **Query logic** (`features/products/productQuery.ts`): URL-backed view/search/stock/sort/page/pageSize,
  server-side filter, sort and paging (only one page is sent to the browser).
- **Blocklist**: `Filter.excludeProductIds`; `setProductsExcluded` in `lib/feed.server.ts` updates the
  snapshot and stats immediately and clears the cached XML. Excluded items stay visible in the app but
  are left out of the XML.
- `lib/feed.server.ts`: shared `summarize()`; snapshot items now carry `productId`, `image`, `salePrice`,
  `excluded` (old snapshots regenerate automatically). Saving filters/rules now clears cached XML
  (previously the public feed kept old settings for up to 6h) and keeps the blocklist.
- Removed `ProductFilterBar.tsx`, `ProductItemsTable.tsx`. Added `app/lib/format.ts`.
- Verification: typecheck, lint, build passed; Polaris components validated (App Home v1.0).
  Not yet checked visually in a dev store.

### Fix (2026-12-11): empty snapshot on Overview
Dev DB had a feed generated before the snapshot columns existed (`lastItemCount` 39,831 but
`lastItemsJson` empty, `lastProductCount` null), so Overview showed 0 products / 0% ready.
`getCachedFeedSummary` now regenerates when `lastProductCount` is null.
Note: this dev store has ~40k variants; the whole snapshot is parsed on each page load —
move items into a real table before launch (Phase 4), sooner if pages feel slow.

---

## 9. Fresh start on screens (2026-12-11)
Owner: no screens from before our work together; every screen is designed from scratch.
- Removed: Overview (`app._index.tsx` content), `app.rules.tsx`, `app.settings.tsx`,
  `features/dashboard`, `features/rules`, `features/settings`, `components/MetricCard.tsx`,
  `components/CopyField.tsx`. Backup zip on the Desktop (see top of this file).
- `app._index.tsx` now redirects to `/app/products`; nav shows only Products.
- Kept: feed engine, webhooks, public feed, Products screen (built in section 8).
- Until Feed setup is redesigned there is no screen showing the public feed URL, and
  filters/rules can't be edited in the UI (stored settings still apply).
- Verification: typecheck, lint, build passed.

---

## 10. Premium design layer + new Home (2026-12-11)
Owner: premium UI, best UX, interactive, hover animations, colourful, not cluttered.
- `app/styles/app.css` (loaded in `root.tsx`): tone colours, cards with accent strip + hover lift,
  icon tiles, animated ring/bars/meters, hover rows, setup steps, reduced-motion support.
- `app/components/ui.tsx`: `StatCard`, `StatGrid`, `HealthRing`, `StatusBar`, `IconTile`, `Meter`.
- **Home** (`routes/app._index.tsx`, `features/home/`): hero with animated health ring, plain-language
  headline, status bar with clickable legend and one next-best-action button; KPI cards (feed score,
  variants in feed, products synced, last sync); **Top fixes** (top 5 issues, each opens Products
  filtered to it); **Get listed on Google** aside (3 steps, progress, feed URL copy, Merchant Center link);
  refresh with toast; banner when the catalog is truncated.
- Products: status cards now use `StatCard`; new `issue` URL filter with a removable chip.
- Nav: Home, Products.
- Verification: typecheck, lint, build passed; Polaris parts validated (v1.0). Not yet seen in a dev store.

---

## 11. Blank app fix: background sync + compressed storage (2026-12-11)
Symptom: app stayed blank; terminal printed feed XML. Cause: the first page load built the whole
feed (2,000 products / ~40k variants) inside the page request, and saving it failed — Prisma
prints the full query data (the XML) with its error. Nothing was saved, so every load retried.
- Feed is never built in a page request now: `startSync(shop)` in `lib/feed.server.ts` runs in the
  background (one per shop), status in `Feed.syncStatus/syncError/syncStartedAt`.
- Screens: `getFeedSummary(shop)` returns instantly; first sync shows `FirstSyncState`, later syncs
  show `SyncBanner`; pages poll every 3 s while syncing and toast when done (`components/sync.tsx`).
  Refresh buttons start a background sync. Failures show a short message with "Try again".
- Storage: `lastItemsJson`/`lastXml` text columns replaced by gzip blobs `itemsGz`/`xmlGz`
  (migration `20261211130000_compress_snapshot_background_sync`). XML is built per item and
  compressed as a stream (`googleXmlChunks` + `gzipChunks`). Item snapshot cached in memory per shop.
- Public feed serves gzip directly (`Content-Encoding: gzip`), refreshes in the background when old,
  returns 503 + Retry-After only before the first feed exists.
- Product descriptions are computed once per product (shared by its variants).
- Errors are logged as one short line (`errorSummary`), never with query data.
- Load test (synthetic 2,000 products × 20 variants, 5k-char descriptions, 10 images): build 0.7 s,
  compress 7 s, save 0.26 s, load + parse 0.28 s, heap ~165 MB.
- Verification: typecheck, lint, build passed. Owner must restart `npm run dev` (new Prisma client).

---

## 12. Products screen: competitor parity (2026-12-11)
Everything on Nabu's "All products and variants" screen now has a place on ours.
- Header: **Update feed** (primary), **Copy feed URL**, **Download XML**.
- `ProductToolbar`: market select (one option, "All markets · currency"), live sync dot with
  "Synced from Shopify …", **Sync Google statuses** (opens `ConnectGoogleModal`), **Merchant Center issues** link.
- `GooglePerformanceCards`: Impressions, Clicks, CTR, Conversion rate. Shows "—" and a Connect Google
  button until Phase 2; never invented numbers.
- `ViewTabs` (replaces `ProductStatusCards`, deleted): All / Ready / Needs attention / Blocked / Excluded
  with coloured counts; saved views as tabs; **More views** menu (Google statuses → connect modal,
  Delete view); **+** popover saves current filters. Saved views in DB (`SavedView`,
  `lib/savedViews.server.ts`, max 20, name ≤ 40). URL `sv=<id>` marks the open view; paging keeps it,
  any other change drops it.
- Table filter row: search (name, SKU, GTIN, variant ID), **Add filter** popover (stock, issue with
  counts), Sort select; chips for active filters. Footer: rows per page + "Showing x–y of z".
- `sku` (from MPN/variant SKU) added to the item snapshot. Re-sync once to fill it for existing feeds.
- Home: `FeedbackCard` (Good / Bad with note in a modal / dismiss), stored in `Feedback`
  (`lib/feedback.server.ts`), asked at most every 90 days. Does not trigger the Shopify review prompt.
- Migration `20261211140000_feedback_saved_views`.
- CSS: `.fs-tab*`, `.fs-live`, `.fs-feedback`, `.fs-row--static`.
- Verification: typecheck, lint, build passed; Polaris code validated (App Home v1.0). Owner must stop
  dev, run `npx prisma generate`, restart (the engine DLL was locked during generate).

---

## 13. Settings (feed settings) + dropdowns + sticky product controls (2026-12-11)
Client needs a working feed first, so Settings > Feed settings came next (Nabu parity, our own UI).
- Route `app/routes/app.settings.tsx`, nav "Settings". Tabs: **Feed settings**, **Account** (`?tab=account`).
  App Bridge `SaveBar` shows Save/Discard when the draft differs; saving rebuilds the feed in the background.
- Feed settings (`features/settings/FeedSettingsForm.tsx`, left section nav with anchors):
  target countries (cards, remove, searchable add), content language, UTM parameters (+ live link
  preview), main image position (1–10; a variant's own image still wins), title source
  (product / SEO) + "add variant options to titles", description source (product / SEO), new products
  (auto-add / keep out until included), checkout link (`checkout_link_template`, in-stock only).
- Engine: `lib/feed/settings.ts` (`FeedSettings`, defaults, `parseFeedSettings` sanitises anything);
  `mapper.ts` applies them; products query adds `createdAt` and `seo { title description }`;
  `feed.server.ts` adds `getFeedSettings`, `saveFeedSettings`, and the opt-out logic
  (`excludeNewProducts`, remembers handled ids in `Filter.newProductsSeen`). Column `Feed.settingsJson`,
  migration `20261211150000_feed_settings`.
- Target countries and language are stored and shown; Google applies them per data source in
  Merchant Center (a file feed carries no country). Per-country feeds come with Markets sync.
- Account tab: feed URL with copy + Merchant Center link; Merchant Center and Google Ads cards
  ("Not connected", open the connect modal).
- New `components/Dropdown.tsx` replaces every `s-select` (Products filters/sort/rows, market,
  language, add country): field-style trigger, styled option list, check mark, search for long lists.
- Products: tabs + search + filters moved into a sticky bar (`.fs-sticky`) above the table card;
  Stock and Issue are now their own dropdowns (the "Add filter" popover is gone).
- Verified: typecheck, lint, build; Polaris code + products query validated; mapper tested with settings.
  Not yet seen in the browser. Prisma client must be regenerated (dev stopped) before running.

---

## 14. Settings redesign: colourful, easier, sticky (2026-12-11)
Owner: settings looked boring; wants easy to understand, small interactions, colour; tabs and
section menu sticky.
- Sticky: settings tabs (`.fs-settings-tabs`) and section menu (`SettingsNav`, `.fs-subnav`, top 64px);
  the page uses plain divs instead of `s-stack` so sticky works. "Unsaved changes" pill in the tab bar.
- `SettingsNav`: icon per section in its tone, highlights the section in view (IntersectionObserver),
  smooth scroll on click, orange dot on sections with unsaved changes (`SECTION_FIELDS`).
- `SettingsCard`: colour icon tile, hover shadow + tone strip on the left.
- `controls.tsx`: `ChoiceCards` (option cards with icon, example text, "Recommended", animated check)
  replace radios; `SwitchCard` (switch with On/Off) replaces checkboxes.
- Main image: 10 coloured tiles to pick from (was a number field).
- UTM: "Use recommended values" (google / cpc / google_shopping) and Clear; on/off pill.
- New products got its own card. Countries: "Add country" is a dashed tile in the grid.
- `GooglePreview`: sticky live mock of a Google listing (title, image, description, link with UTM,
  checkout) built from the unsaved draft; changed parts flash. Sample product, labelled as such.
  Hidden below 1180px width.
- Verified: typecheck, lint, build; new icons validated (v1.0). Not yet seen in the browser.

---

## 15. Settings: all Nabu feed pages, simplified look (2026-12-11)
Owner: section 14 had too much content. Settings now follow the reference: simple text menu,
short cards (heading + one line + control), no icon tiles, no live preview.
- Layout: tabs Account | Feed settings (sticky). Feed settings has a sticky left menu of pages
  (`?page=`): Feed configuration, Feed actions, Shipping, Shopify Markets, Sync settings.
  Orange dot on a page with unsaved changes. Save bar for drafts; actions apply at once.
- Feed configuration: countries, language, UTM, main image (dropdown), title/description/new
  products (compact option cards), variant in title + checkout link (switch rows).
- Feed actions (`FeedActions`): Sync now (background sync + polling); Pause/Resume feed
  (`setFeedPaused`: Google keeps the frozen XML, admin screens still update); Reset product changes
  (`resetProductChanges`: clears blocklist + rules, confirm modal).
- Shipping: target countries marked "Not synced" + "Copy shipping from Shopify" (connect modal);
  order handling time min/max days → `min_handling_time` / `max_handling_time` in the feed.
- Shopify Markets: "Coming soon" card + Open Markets; data feed URL with copy.
- Sync settings: Instant (rebuild ~2 min after product webhooks, debounced) / Hourly / Daily
  (`REFRESH_RULES`, `onProductsChanged`).
- Removed: `GooglePreview`, icon-tile settings cards, image tiles. `controls.tsx` now has
  `ChoiceCards` (radio cards) and `SwitchRow`.
- `Dropdown` rewritten: list always opens below the button (native top-layer popover, positioned by
  JS, shrinks and scrolls when space is short), Esc/arrow keys, outside click closes.
- Verified: typecheck, lint, build; Polaris code validated (v1.0); handling-time mapping tested.

---

## 16. Settings: our own design, dashboard style (2026-12-11)
Owner: don't copy the reference; understand it and make ours better, with the same look as the
Home/Products dashboard. Balance kept: dashboard colour and motion, but short text (no previews).
- Top of Feed settings: `StatGrid` summary (Feed status Live/Paused, Target countries, Product
  updates mode, Last sync); each card opens its settings page.
- Left menu: colour icon per page, card-style active item with tone strip, unsaved dot.
- `SettingsCard` has a colour `IconTile` again; tone strip slides in on hover, icon tilts.
- `ChoiceCards` options have icon + tone; selected card takes the option's colour. `SwitchRow` is a
  bordered row with icon that takes its tone when on. Country codes rotate tones.
- Verified: typecheck, lint, build; icons validated (v1.0).

---

## 17. Country flags (2026-12-11)
- Round flag SVGs for the 69 target countries in `public/flags/` (from `country-flag-icons` 1x1,
  MIT, licence in `public/flags/LICENSE.txt`; 136 KB total, lazy-loaded, self-hosted).
- `features/settings/CountryFlag.tsx` (falls back to the ISO code badge); flags in country cards
  (Target countries, Shipping) and in the "Add country" dropdown (`DropdownOption.image`).
- Verified: typecheck, lint, build; `/flags/US.svg` served as image/svg+xml through the dev tunnel.

- 2026-12-11: removed the hover tone strip on settings cards and the hover shadows/lift on inner
  cards (country, options, switches, dropdown); hover = darker border + light grey background.

---

## 18. Feed labels, language change, thin scrollbars, Shopify sync button (2026-12-11)
- Feed labels: `settings.feedLabels` (country → label; default = country code; `A-Z 0-9 _ -`, max 20),
  helpers `cleanFeedLabel` / `feedLabelFor` in `lib/feed/settings.ts`. `FeedLabelsModal.tsx` edits
  them per country with inline errors; the Countries card shows "Label XX" and "View N more" after two full rows (columns measured);
  Shopify Markets page lists each country's label.
- Language: `LanguageModal.tsx` – pick a language, see what stays (products, settings) and what to
  do in Merchant Center, then "Change to X". Nothing is deleted.
- All dropdown panels: thin light scrollbar. Main-image dropdown has no search.
- Feed actions: "Sync Shopify" button with the Shopify bag (`components/ShopifySyncButton.tsx`,
  logo `public/brand/shopify-bag.svg`, CSS `.fs-btn`), spinner while syncing.
- Verified: Polaris modal/text-field code validated (v1.0); typecheck, lint, build; button rendered.

---

## 19. Loading skeletons (2026-12-11)
- `components/skeletons.tsx`: `Sk` shimmer block plus page skeletons shaped like the real pages
  (`HomeSkeleton`, `ProductsSkeleton`, `SettingsSkeleton`, `SettingsPanelSkeleton`, `SkTableRows`).
- `routes/app.tsx`: while another page's loader runs, that page's skeleton replaces the old page.
- Products table: filter, sort, search or page change shows skeleton rows instead of stale rows.
- Settings: tab/sub-page switches render instantly from the local draft; only Shopify Markets (store
  currency from Shopify) shows a panel skeleton while it loads.
- `useDelayedFlag`: skeletons appear only after 150 ms, so fast loads never flash. Reduced motion
  turns the shimmer off. CSS `.fs-sk*`.
- Verified: typecheck, lint, build; the three page skeletons were rendered and checked.

---

## 20. Settings: Product customization tab (2026-12-11)
- New tab with stat summary (AI on/off, active rules, metafields mapped) and three pages:
  - **AI optimization** (`AiOptimization.tsx`, saved with the save bar in `settings.ai`): on/off,
    fields (CheckCards), which products (needs work / score below N / all), countries, approval mode
    (review first or automatic), keep up to date, words AI never uses (`WordChips`), store summary
    with "Use store description" (`shop.description`). Marked "Early access": the AI writer itself
    is not built yet (provider and credits to decide).
  - **Feed rules** (`FeedRules.tsx`): master switch, rule list with per-rule switch, edit, delete
    (confirm), three quick-start templates, rule modal with If (conditions) / Then (actions) and
    `{brand}`-style tokens. Engine `lib/feed/rules.ts` now fills tokens, adds spaces, skips off rules.
  - **Metafields & metaobjects** (`MetafieldMappings.tsx`): map product or variant metafields (from
    definitions, or typed namespace + key) to Google attributes; metaobject references pick a field.
    Metaobjects use **optional scopes** (`read_metaobjects`, `read_metaobject_definitions`) asked via
    App Bridge `shopify.scopes.request` only when needed. Sync fetches only mapped metafields
    (aliased in the product query; smaller pages when mappings exist).
- Rules and mappings save right away (own actions) and rebuild the feed; AI settings save without
  a rebuild. Shared model in `lib/feed/customization.ts`.
- Settings content now uses the full page width (menu 220px + content).
- Verified: GraphQL and Polaris validated; typecheck, lint, build; 15 logic checks passed.

---

## 21. Settings: Integration tab (2026-12-11)
- Settings `integrations` (`lib/feed/integrations.ts`), saved with the save bar; stat summary on top.
- **Headless store**: switch + storefront address + product path (`{handle}` `{product_id}`
  `{variant_id}`), example link. Feed links use it (`productLink` in the mapper; UTM still added).
- **Product reviews**: pick the reviews app (Judge.me, Reviews.io, Stamped, Loox, Okendo, Yotpo) and
  the matching item / group ID formats are set; or choose formats directly (variant ID, Shopify
  Google channel `shopify_US_…`, product_variant, SKU, barcode; group: product ID, Shopify, SKU).
  `formatFeedIds` changes only the XML; missing or repeated SKUs/barcodes fall back to variant ID.
- **Shopify Flow**: two Flow action extensions (`extensions/flow-include-in-google`,
  `extensions/flow-exclude-from-google`) call `routes/flow.$action.tsx` (`authenticate.flow`),
  which includes / excludes the product. On/off switch in settings.
- Verified: Polaris validated (icon `flow` → `automation`); typecheck, lint, build; 11 checks passed.
- 2026-12-11: fixed the layout shifting sideways when switching tabs (scrollbar gutter reserved)
  and long ID examples spilling out of option cards.

---

## 22. Settings: Power tools tab (2026-12-11)
- **Blocklist** (works): rules = countries + collections and/or product types (both empty = all
  products). Matching products get `shopping_ads_excluded_country` (they stay in the feed). Saved
  right away in `settings.blocklist`; collections and types loaded from Shopify (`fetchBlocklistSources`).
- **Import / export** (works): Export CSV = exactly what Google gets (read from the stored XML,
  `routes/app.export.tsx`, downloaded with App Bridge's authenticated fetch). Import CSV/TSV
  (`s-drop-zone`): `id` column + any Google attribute; empty cells change nothing; only values that
  differ from the feed are kept (re-importing an untouched export changes nothing). Stored gzip in
  `Feed.overridesGz`, applied last (wins over rules and metafields). "Remove imported values".
  Activity of the last 7 days (`FeedActivity`). Migration `20261211160000_power_tools`.
- **Multi-currency / Multi-language / Local inventory** (preferences, "Coming soon"): saved in
  `settings.power`; applied when per-country feeds arrive with Shopify Markets sync.
- Logic in `lib/feed/powertools.ts`. Verified: GraphQL + Polaris validated; typecheck, lint, build;
  14 checks (blocklist matching, CSV quotes/new lines, TSV, import rules, XML ↔ CSV round trip).
- Needs `npx prisma generate` with dev stopped (new column + model).

---

## 23. Settings: Account tab redesign (2026-12-11)
- Same layout as the other tabs: compact summary (Store, Merchant Center, Google Ads, Plan), left menu
  (Account, Billing & plan), cards.
- **Your store**: `s-avatar` with the store's initials, name, plan badge, email and domain
  (`fetchAccountShop`: `shop { name email primaryDomain plan }`), Shopify logo.
- **Google Merchant Center / Google Ads**: Google account row (photo + name + email once signed in;
  empty avatar until then) with a **"Sign in with Google"** button (Google "G" logo,
  `public/brand/google-g.svg`), account field and "Copy shipping settings" (enabled after sign-in).
  Sign-in opens the Connect Google modal until Phase 2 OAuth exists.
- Feed URL card kept ("Add your feed by hand"). Billing & plan: "Free · Early access".
- `components/BrandButton.tsx` (Shopify / Google logo buttons, `showModal`); ShopifySyncButton uses it.

---

## 24. Backend: full catalog with Bulk Operations + image dedupe (2026-12-11)
- **No more 2,000-product cap.** `fetchProducts` counts active products first: up to 250 it uses the
  quick paged fetch; above that a **Bulk Operation** (`bulkOperationRunQuery` → poll
  `bulkOperation(id)` every 1–5 s, at most 12 min → stream the JSONL line by line → rebuild products
  from `__parentId`, child type read from the GID). No variant cap, no rate-limit cost, mapped
  metafields kept. If bulk can't run, the old paged fetch (2,000 cap) is the fallback, so a sync
  never fails because of it.
- **Needs (one time, owner):** Dev Dashboard → Apps → FeedSync → Settings → Access requests →
  **Enable bulk queries**. Without it Shopify answers "Access denied" and the fallback is used.
  Access lapses if no bulk query runs for 31 days (our daily sync keeps it alive).
- Test store: 12,499 active products; paged fallback = 2,000 products / 39,831 variants in 69 s.
  After enabling bulk queries: **12,499 products / 213,575 variants in 264 s**, not truncated,
  ~200 MB heap. The feed is now ~5x bigger: watch sync time and memory on the first full sync.
- **Duplicate image removed:** additional images skip the main image and repeats, compared without
  protocol and `?v=` query. The stored XML had the main image as the first additional image in
  3,353 of 3,990 checked items; the next sync drops them. Images capped at 11 per product (Google limit).
- Verified: GraphQL validated (2026-10); typecheck, lint; 6 checks (JSONL in odd chunks, children,
  metafields, dedupe); live run against the store.

---

## 25. Google product category, image message, sync progress bar (2026-12-11)
- **google_product_category filled automatically** from the product's Shopify category
  (`category { id }` in both product queries). Mapping = Shopify's open taxonomy
  (`Shopify/product-taxonomy`, MIT, shopify/2026-11 → google/2021-09-21): 14,528 categories stored as
  5,611 entries (a child inherits its parent's Google ID), 96 KB, server-only
  (`lib/google-categories.data.server.ts`, regenerate with `node scripts/google-categories.mjs`).
  Metafield mappings, rules and imports still override it. Test store: 12,168 of 12,499 products
  have a category (mostly Dresses → 2271). Test: all 14,528 lookups match the source.
- **"Main image missing" checked:** not a bug. Those 99 products have no media in Shopify. The issue
  now reads "No product image in Shopify" so the merchant knows where to fix it.
- **Sync progress bar** on Home, Products (first sync + refresh) and Settings > Feed actions:
  step + percent ("Reading products from Shopify · 5,812 of 12,499", "Downloading products",
  "Checking products for Google", "Saving your feed"). Percent comes from the bulk run's
  `rootObjectCount` / product count, then parsed products; fill eases between 3 s polls with a light
  shine (off with reduced motion). Kept in memory beside `inFlight`; without it the bar just moves.
- **First full sync on the test store:** 12,499 products, 213,575 variants, 98% ready, score 82.

## 26. Stop a running sync + slim refresh strip (2026-12-11)
- **Stop:** Home and Products (Stop on the strip) and Settings > Feed actions ("Stop sync" replaces
  the sync button while it runs). `stopSync(shop)` aborts the run: the bulk export is cancelled at
  Shopify (`bulkOperationCancel`), the download stops, and nothing is saved, so the feed Google reads
  stays as it was. Status `stopped` → toast "Sync stopped. Your feed is unchanged." No paged fallback
  after a stop. Not offered on the first sync (there is no feed to keep yet).
- Sync state (`inFlight`, progress, stop handles) lives on `globalThis` so a dev reload still sees a
  running sync (the bar showed no percent before because of this).
- **Slim strip** (`SyncStrip`) replaces the tall "Refreshing your feed" card: one row (spinner,
  title, step, percent, Stop) over a 6px bar, ~64px instead of ~165px. First sync keeps the large state.
- Verified: typecheck, lint, Polaris validated; abort test (cancel sent, AbortError, no fallback).
- Fix (same day): Stop took up to 5 s (bulk poll sleep) and the button stayed clickable, so it
  needed 2–3 clicks. Now the poll sleep wakes on stop (stops in ~15 ms in the test), the strip
  switches to "Stopping… your current feed stays as it is" with a grey bar and no button, and late
  progress updates can't undo it. Stop is a small bordered button with a red stop square.

---

## 27. Big feed check + BFS audit (2026-12-11)
Test store after the full sync: 213,575 items, XML **659.5 MB** (15.4 MB gzip), snapshot 4.2 MB gzip.
- **Over Node's ~512 MB string limit, so three paths would crash; now all stream** (`gunzipChunks`,
  `gunzipStream`, `gzipStream` in `gzip.server.ts`, `itemsFromXmlChunks` in powertools):
  - Feed URL without gzip: streamed (659.5 MB in 1.7 s, 187 MB RSS). Gzip clients get the stored bytes.
  - Export CSV: item by item, sent gzip (`Content-Encoding`), 213,575 rows in 12 s, 12 MB download.
  - Import: streams the feed and keeps only the imported ids.
- **Admin speed:** Home counts without sorting (`countItems`): 536 → 19 ms. Products: sort keys
  computed once per item (no `localeCompare` in the comparator): 620 → 167 ms first load; last 6
  filtered lists cached per snapshot (paging 0 ms). Snapshot memory 200 → 121 MB by sharing identical
  issue lists (29 distinct lists for 213k items). Item cache capped at 600k items instead of 20 shops.
- **GDPR shop/redact** now deletes every table (FeedActivity, SavedView, Feedback, Feed, Session) in
  one transaction (`deleteShopData`). Uninstall stops a running or scheduled sync (`stopShopWork`).
- **Instant sync fixed:** the debounce timer was reset by every change (a store editing all day never
  synced) and changes during a sync were lost for up to 6 h. Now one timer per burst (2 min, not
  pushed back), at least 15 min between rebuilds, and a change during a sync keeps the feed stale and
  schedules the next run.
- **Error page:** non-Shopify errors showed the framework's raw error screen. Now a calm card
  ("This page couldn't load… your feed is not affected", Reload), plain HTML as Polaris isn't loaded there.
- Checked OK: uninstall/scopes/products/GDPR webhooks subscribed; feed URL 410 after uninstall;
  skeletons + scrollbar gutter (CLS); category data not in the client bundle.
- Verified: typecheck, lint, build; old tests pass; stream and speed tests on the real 213k feed.

---

## 28. Google connection setup (owner, 2026-12-11)
- Google Cloud project created by the owner; OAuth client type **Web application**.
- Redirect URI: `https://feedsync.webvory.com/google/callback` (domain not live yet; production host
  will be feedsync.webvory.com). A fixed dev URL (ngrok static domain) is still to be added.
- `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` live in `.env` (git-ignored). Never put them in docs or code.
- To do: rotate the client secret before launch (it was shared in a chat once).
- `.env` filled: Google client ID/secret, `GOOGLE_REDIRECT_URI`, `GOOGLE_TOKEN_KEY` (random 32 bytes,
  encrypts stored Google tokens; must be the same on the live host). Shopify values are commented out:
  the CLI sets them in dev, the live host sets them. `.env.example` lists every variable (no values)
  and is not git-ignored.

---

## 29. Code on GitHub (2026-12-11)
- Repo: https://github.com/https-webvory-com/feedsync (branch `main`), first commit on top of the
  repo's README commit (no force push). 219 files; checked before commit: no `.env`, no SQLite
  database (it holds shop access tokens), no keys. `shopify.app.all-in-one-multipixels.toml` (another
  app's config) left out via `.git/info/exclude`.
- Open points: `.github/` still has the Shopify template's workflows (CLA, issue bots) that may run
  and fail on this repo; `package-lock.json` is git-ignored (commit it for repeatable deploys).

---

## 30. Google sign-in + Merchant Center account (2026-12-11)
- `lib/google.server.ts`: OAuth web flow (scopes openid, email, profile, `auth/content`; offline +
  consent so a refresh token always comes back), refresh token stored **AES-256-GCM encrypted**
  (`GOOGLE_TOKEN_KEY`), access tokens in memory only, revoke on disconnect.
- Merchant API **v1** (Content API for Shopping was sunset 2026-08-18): `GET accounts/v1/accounts`
  lists the user's Merchant Center accounts; choosing one reads it, and if Google says the Cloud
  project isn't registered yet, calls `developerRegistration:registerGcp` once (needs an admin of
  that account; the owner's first sign-in does it) and asks to retry after ~5 min if still pending.
- Flow: Settings > Account > "Sign in with Google" opens a pop-up on the click (no pop-up block),
  server returns Google's URL with a one-time `state` (`GoogleOAuthState`, 10 min) → Google →
  `/google/callback` (`routes/google.callback.tsx`) saves `GoogleConnection` and posts a message to
  the app, which reloads and offers "Choose account" (Dropdown) / Change / Disconnect.
- Migration `20261211170000_google_connection`. GDPR shop/redact deletes both tables; uninstall
  revokes the Google token.
- Verified: typecheck, lint, Polaris; 9 checks (auth URL, state saved / single use / replay refused,
  Google's real token endpoint answers a fake code with our "expired" message, not-connected error).
- Not yet tested end to end: needs a reachable `GOOGLE_REDIRECT_URI` (live domain or ngrok).
- Next: product statuses from `reports/v1 ... reports:search` (product_view) on Home/Products.

---

## 31. Google work on hold (2026-12-14)
- Owner put Google sign-in + Merchant Center (section 30) and Google product statuses on hold until
  feedsync.webvory.com is live. Live check 2026-12-14: DNS points to 177.7.59.175, but HTTP gives 502
  and HTTPS serves another site's certificate (fc.dtlamarketing.com), so the app is not running there.

---

## 32. Analytics page (2026-12-14)
New nav item **Analytics** (`/app/analytics`, `routes/app.analytics.tsx`, `features/analytics/`). Competitor's
analytics page used for what it shows only; layout and copy are ours (dashboard look).
- **Google performance** (needs Google, so no numbers yet, never faked): period (7/30/90 days) and
  country (target countries, flags) dropdowns kept in the URL; KPI cards Impressions, Clicks, CTR,
  Conversions show "—"; Trend card and Top products card each have an Impressions / Clicks /
  Conversions switch and a "Connect Google" prompt over a faint placeholder. When Google is live, fill
  these from Merchant API `reports:search` using the period and country filters.
- **Your feed** (real data, `feedInsights()` in `features/analytics/insights.ts`, one pass, cached per snapshot):
  - Product details: % of variants with image, description, brand, GTIN/MPN, Google category, color,
    size, gender, age group; weakest first; a row opens Products filtered by that issue.
  - Top problems: Errors / Warnings / From Google (locked) tabs; rows open Products filtered.
  - Prices and stock: price-range bars (round steps, up to 8 ranges + "and up" above the 95th
    percentile; hover or keyboard focus reads out the count), stock bar linking to Products, on-sale
    count with average discount, typical (median) price.
  - Brands: top 5 by variants with share, link to variants with no brand.
- **What's new** (3 static lines in `NewsCard.tsx`, update on each release) and **Suggest a feature**
  (modal → `Feedback` row with rating `idea`; ideas don't silence the Home feedback prompt).
- Skeleton `AnalyticsSkeleton` in `components/skeletons.tsx`.
- Test store snapshot: 213,575 variants in 163–181 ms first time, then cached. Shows gender and age
  group missing on 213,350 variants, 95% have a Google category, 211,466 variants out of stock.
- Verified: typecheck, lint, build; insights run against the real snapshot and sample prices.
  Polaris validation via the Shopify dev MCP not done (server failed to connect this session);
  only components already used elsewhere in the app. Visual check in the dev store still to do.
- Fix (same day, owner: blank gaps between cards): "Your feed" is now two columns that end level
  (left: Product details + Brands; right: Top problems + Prices and stock); the last card in each
  column grows and the price chart takes the spare height. Rows compacted, labels wrap instead of
  cutting off. Price axis shows each range's lower edge ("200", "1.6k+"); the readout names the
  busiest range until a bar is hovered. Top problems shows 5 rows. Verified: typecheck, lint, build.

---

## 33. Channels (marketplaces) + custom feeds (2026-12-14)
New nav item **Channels**. Competitor's Marketplaces / channel settings / Custom feeds screens used for
what they do only; layout, wording and logos are ours (letter marks on tone tiles, no third-party logos).
- `/app/channels` (`routes/app.channels._index.tsx`): summary cards (channels on, variants per feed,
  feeds updated, last read by a platform) and a card per marketplace: Google, Facebook & Instagram,
  Microsoft Bing, Pinterest, TikTok, Snapchat, X, plus Custom feeds. Each shows On/Off and when the
  platform last read its feed.
- `/app/channels/:id` (`routes/app.channels.$id.tsx`): on/off switch (Google always on), country chips
  (one URL per country, from the target countries), feed URLs with copy + download, UTM tracking,
  item ID / group ID format ("Same as Google" default, variant, Shopify style, product+variant, SKU,
  barcode), and setup steps with a link to the platform. Contextual save bar.
- `/app/channels/custom` (`routes/app.channels.custom.tsx`): up to 20 named custom feeds, XML or CSV,
  each with countries, UTM and IDs; add / edit in a modal, Feed URLs modal (copy, download, Sync now),
  delete with confirm.
- **How the feeds work** (`lib/channels.server.ts`): every channel and custom feed is the stored Google
  feed rewritten item by item while it is sent (UTM tags on the link, ID format), gzip when the client
  accepts it. Nothing extra is stored and every feed is as fresh as the Google one. A channel left
  on "Same as Google" with empty UTM gets the stored bytes directly. Original Shopify IDs for ID
  rewriting come from the snapshot (reverse of `formatFeedIds`, cached per snapshot).
- URLs: `/feeds/<token>.xml` (Google, unchanged), `?channel=<id>`, `?feed=<custom id>`, `&country=<code>`,
  `&download=1`; `/feeds/<token>.csv?feed=<id>` for CSV (`routes/feeds.$token[.]csv.tsx`). Off channel →
  410, unknown feed or country → 404.
- **Last read:** each fetch is logged as `FeedActivity` type `fetch`, name = channel id or `custom:<id>`
  (one row per feed, updated at most every 10 min). Power tools' history now lists only import/export.
- Settings: `channels` (per channel) and `customFeeds` in `Feed.settingsJson` (`lib/feed/channels.ts`),
  kept by the Settings save bar like mappings and blocklist. No migration.
- `lib/feed/xml.ts` split into `xmlHeader`, `itemXml`, `XML_FOOTER` (same output).
- Not done: orders per channel (needs `read_orders` scope; Shopify's UTM reports cover it for now),
  custom field mapping (rename/choose columns) for custom feeds, per-channel currency or language.
- Verified: typecheck, lint, build; live requests on the dev server: Google URL 200, channel off 410,
  Meta with Shopify-style IDs + UTM tags, CSV custom feed, bad country 404 (test settings restored and
  test fetch rows removed afterwards). Visual check in the dev store still to do.
- Fix (same day, owner): real platform logos on channel tiles and the channel page. Google, Meta,
  Pinterest, TikTok, Snapchat and X from Simple Icons 16.41.0 (CC0), self-hosted in `public/logos/`
  with brand colours (`LICENSE.txt` there); Snapchat on its yellow tile. Microsoft Bing has no free
  logo (Microsoft had it removed from Simple Icons), so it keeps a teal "b" mark; custom feeds keep "+".
  Channel page: setup steps moved to a full-width card under the header (3 steps side by side), the
  other cards run full width below, so there is no blank right column. Verified: typecheck, lint, build.

- Fix 2 (same day, owner: channel page looked broken): cards shrank to their content (a leftover
  `align-items: start`); now every card is full width. Product IDs use two dropdowns (Item ID, Group ID,
  each option with an example) instead of nine option cards, with an "Example" preview of the IDs;
  UTM fields show a live preview of the product link. UTM and Product IDs sit side by side at equal
  height (stack on narrow screens). Custom feed modal uses the same controls. Verified: typecheck, lint, build.

- Check (same day, owner asked if everything works): 20 end-to-end checks against the real server
  functions and the dev server, all pass: channel on/off (410 when off), save (UTM, IDs, countries),
  feed carries the new IDs and UTM tags, download link, Google can't be turned off, unknown channel
  refused, custom feed create / edit (CSV → XML) / empty-name refused / delete (URL then 404), CSV URL
  only on .csv, fetch logged for "last read". Settings restored and test rows removed afterwards.
  Not testable from the terminal: clicks in the admin (copy to clipboard, save bar, modals).
- Fix: feed URLs were built from the request origin, which is plain http behind the tunnel/proxy.
  `publicOrigin()` (lib/channels.server.ts) uses SHOPIFY_APP_URL and forces https; used on Home,
  Products, Settings, Channels and Custom feeds.

---

## 34. Help page (2026-12-14)
New nav item **Help** (last, after Settings): `routes/app.help.tsx`, content in `features/help/faq.ts`.
- 49 answers in 9 topics: Getting started, Products and feed health, Fixing common problems, Feed
  settings, Rules/metafields/AI, Channels and custom feeds, Analytics, Google Merchant Center, Account
  data and billing. Every answer is checked against the code (statuses and score maths, sync timing,
  value precedence Shopify → metafields → rules → import, brand = Vendor, color/size from options).
  Features not live yet are described as such (AI early access, multi-currency/language saved only,
  Google connection coming soon, no orders per channel).
- Search across questions, answers and steps (all words must match, result count), topic chips, topics
  open/close, answers open inline with numbered steps and a link to the screen they describe;
  "no results" state with Ask us.
- "Still stuck?" card: Ask us (modal → `Feedback` row rating `question`, not counted as a feedback
  answer) and Suggest a feature.
- Rule: when a feature changes, update its answer in `faq.ts` in the same change.
- Open: no support email or chat yet (owner to decide); questions are only stored in the Feedback table.
- Verified: typecheck, lint, build. Visual check in the dev store still to do.
- Redesign (same day, owner: top looked crowded): centred hero (icon, "How can we help?", one line,
  search), "Browse by topic" tiles (icon, title, answer count; click to select, again to clear),
  one answers panel below: Popular questions by default (6 picked in `POPULAR`), the chosen topic, or
  search results with a topic tag; one answer open at a time; Clear search / Back to popular. Topic
  chips and the per-topic accordions are gone, so topics appear once. Verified: typecheck, lint, build.

---

## 35. Product detail page (2026-12-14)
`/app/products/<product id>` (`routes/app.products_.$productId.tsx`; the `_` keeps it out of the
Products layout). Product names on Products now open it; "Edit in Shopify" is on the page.
- Data: `getProductDetail()` (feed.server.ts) reads the product fresh from Shopify
  (`fetchProductById`, same fields and mapped metafields as a sync) and runs it through the same
  pipeline: filters, rules (when on), ID format, imported values. So the page shows what the next sync
  sends, not the last snapshot. Tested on the dev store: 0.9 s, 6 variants, score and issues equal to
  the snapshot; unknown product → 404.
- Header: health ring (ready %), headline ("2 of 6 variants are blocked" / "can rank higher" / ready),
  thumbnail, vendor · type · variants · average score, status bar, collections. Banners for a
  non-active product and for an excluded one. Actions: Edit in Shopify, Exclude / Include.
- What to fix: each problem once, errors first, "N of M variants", a one-line fix
  (`features/products/issueHelp.ts`) and a link to the setting that fixes it.
- Variants: list on the left (status dot, color / size, price, score; sticky, scrolls) and on the right
  a Google listing preview plus every attribute Google gets; key attributes first, "Show all", problem
  rows highlighted with the fix as a tooltip. One-variant products skip the list.
- Skeleton `ProductDetailSkeleton`. Help: new answer "How do I see everything about one product?".
- Verified: typecheck, lint, build; live run against the dev store. Visual check in the admin still to do.

---

## 36. New feed URL (regenerate) (2026-12-14)
- Settings > Feed actions > **New feed URL** card (current URL shown, "Make new URL" with a confirm
  modal that says every feed gets a new URL and the old ones stop at once).
- `regenerateFeedToken()` (feed.server.ts): random 24-character URL-safe token (`randomBytes(18)`,
  base64url) and, in the same transaction, clears the "last read" rows so Channels shows which platforms
  still need the new URL. Settings action intent `new_url`.
- Help: new answer "My feed URL was shared by mistake. How do I make a new one?".
- Verified: typecheck, lint, build; live test on the dev server: old URL 200 → after regenerate 404,
  new URL 200, fetch rows cleared; the original dev token was put back afterwards.

---

## 37. Deprecated API fields removed (2026-12-14)
- The store's Admin API (2026-10, introspection) listed exactly two deprecated fields we used:
  `ProductVariant.barcode` (use `barcodes`) and `ProductVariant.image` (use `media`). Every other field
  in every query was checked: none deprecated.
- Paged and single-product queries read `barcodes(first: 1)` and `media(first: 1)` (MediaImage url).
  Cost of a full paged page stays under the 1,000 limit (716 without metafields, 526 with 5 mappings).
- Bulk sync: a Bulk Operation can't nest connections under variants, so a second bulk query
  (`productVariants { barcodes, media }`) runs side by side with the products one (Shopify accepted two
  at once) and is merged by variant ID (`variantExtrasFromJsonl`). Polling moved into `runBulk()`.
- Verified on the dev store: 352 variants give identical barcode and image values with old and new
  fields; full bulk sync 12,499 products / 213,575 variants in 197 s (was 264 s), 4,414 barcodes = the
  snapshot's 4,414 GTINs; JSONL unit check; typecheck, lint, build.

## 38. Product page: big photo (2026-12-14)
- Owner: image was small and cropped. Header is now photo | details | health ring. The photo is 260 ×
  320 px, whole image shown (`object-fit: contain`), opens full size in a new tab; a strip of up to 8
  product photos switches it. Google preview image 120 × 150, also uncropped. Skeleton matches.
- Verified: typecheck, lint, build.

---

## 39. Feed rules: live preview (2026-12-14)
- Rule editor (Settings > Product customization > Feed rules) has a **Preview** block under If/Then.
  600 ms after the rule stops changing (and every value is filled in) it runs the rule on a sample and
  shows: "N of M products match", matched variants, variants that change, warnings (titles over 150
  characters, values that become empty), and up to 8 examples (photo, product, attribute, before
  struck through → after highlighted). Old result dims while the next one loads.
- Server: `previewRule()` (feed.server.ts), settings action intent `rule_preview`. Sample = first page
  of active products (`fetchProductSample`, up to 50) cached 5 min per shop. The draft runs after the
  other active rules (or in its own place when editing), conditions tested on the values it really
  sees (`ruleMatches`, exported from rules.ts).
- Tested on the dev store: brand suffix 50/50 products, 657 variants; price < 500 label 45/50; tag
  "women" → gender 2/50; long title warning; empty value refused. First preview 1.5 s, then ~50 ms.
- Help: the feed rules answer mentions the preview. Verified: typecheck, lint, build.

---

## 40. Commit (2026-12-14)
- Commit `9892a8d` pushed to `main` on GitHub: sections 30–39 (Google sign-in, Analytics, Channels, Help,
  product page, feed URL regenerate, deprecated API fix, rule preview). Checked before commit: no `.env`,
  no SQLite database, no keys in the diff.

---

## 41. Home setup guide (onboarding) (2026-12-14)
- `features/home/OnboardingGuide.tsx` replaces the old "Get listed on Google" aside card (removed).
  Full-width card at the top of Home: "Set up FeedSync", "N of 5 done · about 10 minutes", progress
  meter, hide (×). Steps, one open at a time (the first one left):
  1. Bring in your products: done when variants are synced (Sync now button).
  2. Fix blocked variants: done when none are blocked (Review blocked variants).
  3. Add your feed to Google Merchant Center: 3 short steps, feed URL, Copy, Open Merchant Center,
     "I've added it"; ticks itself off when Google first fetches the feed (fetch log).
  4. Check countries and language: Open feed settings, "Looks good".
  5. Reach more shoppers (optional): done when any channel or custom feed is on, or Skip.
  Done steps show a green check with what happened ("Google read your feed 3 h ago"); hand-marked steps
  can be marked not done. All done → "You're all set". Hidden → "Setup guide" button at the top of Home.
- State in `settings.onboarding` (`done` hand-marked steps, `hidden`), kept by the Settings save bar;
  `updateOnboarding()`; Home action intents `guide_mark`, `guide_hidden` (own fetcher, so Refresh feed
  doesn't spin).
- Help: "How do I get my products on Google?" points to the guide.
- Verified: typecheck, lint, build; save logic tested on the dev DB (mark / unmark / bad step ignored /
  hide / survives a settings save), settings restored.
- Redesign (same day, owner: Home content was pushed too far down): the guide is now one compact strip
  (~80 px): title + "N of 5 done" + meter, five step chips in a row (done = green check, next = bold),
  and the next step's action as the main button (e.g. "Fix 3,015 blocked", "Add feed to Google") with ×.
  A chip opens that step's details in a panel underneath; closed by default. Verified: typecheck, lint, build.

---

## 42. Accessibility pass (WCAG 2.1 AA) (2026-12-14)
- **Keyboard:** our own tab lists and radio groups (Settings tabs, Products views, Analytics metric
  switch, Top problems tabs, segmented controls, choice cards, currency radios, custom feed format)
  now move with arrow keys, Home and End (`arrowNav` in `components/a11y.ts`; container `tabIndex=-1`).
- **Roles fixed:** setup guide chips are disclosure buttons (`aria-expanded`), not tabs; the product
  page variant list is a group of `aria-pressed` buttons with "name, status, score" labels (status was
  colour-only), not a listbox without keyboard support. Screen-reader text for guide chips
  (", done" / ", next step"), class `.fs-visually-hidden`.
- **Focus:** global focus ring for every button / link / switch of ours (classes with their own ring
  keep it); no ring on the keyboard containers themselves.
- **Contrast:** 20 custom text/background pairs measured, all pass AA (lowest: subdued text 5.3:1 on
  the selected variant row; Bing mark 3.9:1 as large text). Decorative ghost rows excluded.
- Already in place and checked: `lang="en"`, alt text on images, labelled fields, `aria-live` on
  search results, rule preview and chart readout, all motion off under reduced motion.
- Not covered here (needs a person with a screen reader / the mobile app): a full manual run.
- Verified: typecheck, lint (jsx-a11y), build.

---

## 43. Polaris 2 (2026-12-14)
- Sources: shopify.dev "Update your app for Polaris 2", changelog "Polaris 2.0 is now stable"
  (2026-10-22), web components versioning. Polaris 2.0 removes or renames nothing; it is a visual
  release that adopts the updated admin look. Built for Shopify deadline: 2027-05-01.
- Changes: `app/polaris.ts` (`polaris-2.js`) used by `shopifyApp({ polarisUrl })`, `AppProvider
  polarisUrl` and the login page script; `@shopify/polaris-types` 1.0.1 → 2.0.0 (exact). Private shadow
  variables updated to the 2.0 suffix `-6e076` (1.x names kept). Already on
  `@shopify/shopify-app-react-router` 3.0.2 and Node 22, so no framework upgrade was needed.
- Verified: typecheck with 2.0 types (no component or prop errors), lint, build; dev server sends
  `polaris-2.js` in the preload Link header and the login page loads it.
- Still to do (owner): look at the app in the updated admin (dev store with feature preview
  `new_admin_design`) and in today's admin.

## 44. Commit (2026-12-14)
- Commit `77eb591` pushed to `main`: sections 41–43 (setup guide, accessibility pass, Polaris 2). Checked:
  `.env` and the SQLite database stay ignored, no keys in the diff.

## 45. User and testing guide (2026-12-14)
- Claude doc "FeedSync user and testing guide": https://claude.ai/artifact/5STXrLHxVbYK1idw4kgAHt
  (what the app does, setup, key ideas, every page, 23 manual tests with a Result column, what is not live).
  Update it when features change.
- Claude doc "FeedSync step-by-step testing guide" (short, owner asked for simple): https://claude.ai/artifact/DBMmNQ4DzJj22SpDCbg2XS
  25 tests in 6 short tables (What to do · What you should see · Result Pass/Fail).

---

## 46. Product page: photo slider + Edit for Google (2026-12-14)
- Photo strip: no visible scrollbar, round ‹ › buttons only when more photos are hidden, mouse wheel
  scrolls sideways, the chosen photo scrolls into view; arrows and a "2 / 6" counter on the big photo.
- **Edit for Google** (`features/products/EditForGoogle.tsx`): on the product page, edit title,
  description, brand, GTIN, MPN, Google category, product type, condition, color, size, material,
  pattern, gender, age group and custom labels 0–4 for this variant or all variants. Key fields first,
  "Show all 19 fields"; character counts for title (150) and description (5,000); gender / age group /
  condition as dropdowns with Google's values. Edited values show an "Edited" tag (in the form and the
  attribute table); "Use Shopify value" takes one back; a value equal to Shopify's or emptied clears the edit.
- Server: `saveProductEdits()` stores edits with imported values (`overridesGz`, same precedence: they
  win over Shopify, metafields and rules), validates fields and choice values, keeps the stored feed
  serving and rebuilds in the background. `EDITABLE_FIELDS` in `lib/feed/editable.ts` (shared).
- **Health now counts edits and imports:** a sync re-checks every variant with an edit or imported
  value on its final values (so adding a gender by hand clears "missing gender"); the product page does
  the same. Before, scores ignored imported values.
- Tested on the dev store: product with missing gender/age group, score 88 → edit all 6 variants →
  each 100 with no issues and "Edited"; invalid gender refused; nothing-changed refused; clearing one
  variant restores only that one. Overrides and sync status restored after the test.
- Help: new answer "Can I change one product's values for Google?"; precedence answer updated.
- Verified: typecheck, lint, build.

---

## 47. Feed health history, Home alerts, custom feed columns, light shadows (2026-12-14)
- **History** (`lib/history.server.ts`): one record per day after each sync (FeedActivity type
  `health`, JSON: score, ready %, ready / attention / blocked / excluded, items; 120 days). Analytics
  seeds today's point from the snapshot on first visit. Checked on the dev store: counts equal Home's
  (209,679 ready, 881 attention, 3,015 blocked, score 87, 98%); a second save the same day updates, not adds.
- **Analytics > Feed health over time** (`HealthHistoryCard`): 30 / 90 days; Ready % and feed score lines
  on one 0–100 axis that zooms to the data; change since the start for ready, score, blocked (green /
  red); crosshair readout on hover; end labels + legend; hidden list for screen readers. Colours
  validated with the dataviz checker (info blue / magic purple: CVD ΔE 10.3, pass).
- **Home > Needs your attention** (`lib/alerts.server.ts`, `AlertsCard`): blocked up by ≥10 and ≥1% since
  the previous day, Ready down ≥5 points, Google or an enabled channel not reading for 3+ days, feed
  paused. Max 3, each with its next step and ×; dismissing hides that occurrence only
  (`onboarding.dismissedAlerts`). Rules unit-tested on sample data.
- **Custom feed columns**: "Standard columns" or "My own columns" (value + name, reorder, remove, add,
  "Start with common columns", first-line preview). Names cleaned for CSV / XML (`product name` →
  `product_name`), duplicates dropped, max 40. CSV: header + rows; XML: `<products><product>` with a
  tag per column. Tested on the dev server (CSV and XML), settings restored.
- **Shadows**: Polaris 2 sets its card shadow inside each component, so the light values are now set on
  `s-section`, `s-banner`, `s-box` themselves (2.0 and 1.x names); our own card shadows lighter.
- Help: answers for custom feed columns and feed health / alerts.
- Verified: typecheck, lint, build.

## 48. Commit (2026-12-14)
- Pushed to `main`: sections 45–47 (testing guide link, Edit for Google, health history, alerts, custom
  columns, light shadows). `.env` and the SQLite database stay ignored; no keys in the diff.

## 49. App Store listing + privacy policy drafts (2026-12-14)
- Listing draft (Claude doc): https://claude.ai/artifact/T3sXMZqam1jnF9k1puDWbP — name, subtitle, introduction,
  details (all within limits), 8 features, 6 screenshots with captions, search terms, pricing placeholder,
  reviewer testing steps, open items (live server, billing, privacy URL, support email, Google sign-in hidden or working).
- Privacy policy draft (Claude doc): https://claude.ai/artifact/4hmRMGFu6iANhwTBvsWbZr — written from the real
  schema and code (what is stored, no customer data, sharing via feed URLs, deletion on uninstall / shop redact).
  [Brackets] = company name, address, hosting provider and region, support email, log retention.

---

## 50. Billing and plans (2026-12-14)
Owner: price a bit under Nabu (new app, trust), a pricing page, features by plan, own stores free.
- Nabu (Dec 2026, App Store + LetsMetrix): Explorer free (100 products, 1 country), Grow $39.90/mo,
  Advanced $99.90/mo, Plus $249.90/mo; yearly ~17–20% off; 14-day trials.
- **Ours** (`lib/plans.ts`, the one place to change prices/limits): Free (100 products, 1 country,
  3 rules, Google only, daily), Grow $29.99/mo or $299/yr (unlimited products/countries/rules,
  metafields, import/export, blocklist, 2 marketplaces, 1 custom feed, daily), Advanced $79.99 / $799
  (4 marketplaces, 5 custom feeds + own columns, hourly, headless / ID formats / reviews, Flow), Plus
  $199.99 / $1,999 (unlimited, instant updates, priority support). 14-day trial on paid plans.
- **Billing** (`lib/billing.server.ts`): Shopify Billing API (`shopifyApp({ billing: BILLING_CONFIG })`,
  6 subscriptions "Grow Monthly" … "Plus Yearly"). Plan cached in `settings.billing`, refreshed from
  Shopify on admin pages at most every 10 min (forced on Plans). Development stores and
  `BILLING_TEST=true` get test charges.
- **Owner stores free:** `FREE_SHOPS` env (comma-separated myshopify domains) → plan "Owner", every
  feature, never billed. `.env` has the dev store for now; the owner adds the 5 store domains.
- **Limits enforced on the server:** sync (first N products, countries, rules, metafields, blocklist,
  integrations dropped when not in the plan), feed freshness and change-driven syncs (plan's refresh),
  settings save (countries, refresh, integrations capped with a note), rules / metafields / blocklist /
  import / export / Flow, channels (enable refused over the limit; feed URLs of channels or custom feeds
  over the limit answer 402), custom feeds and columns.
- **UI:** Plans page (`/app/plans`, nav "Plans"): current plan + usage, monthly / yearly (2 months free),
  four plan cards (Advanced marked "Most popular"), trial / upgrade / switch buttons, switch-to-Free
  with confirm; owner banner. Home: plan strip (plan, usage, Upgrade; product-cap warning). Settings >
  Account shows the real plan. "Plan and up" banners on locked Settings pages. Upgrade toasts everywhere.
- **Nav:** Home is the app's home link (`rel="home"`): the app name opens it, no separate Home item.
- Tested on the dev DB: Free plan refuses a marketplace, a 4th rule, a custom feed and metafields, and
  caps 3 countries + instant to 1 country + daily with notes; owner store allows all. Settings and
  rules restored. Not testable from the terminal: Shopify's charge approval page (needs a store that
  is not in FREE_SHOPS, with test charges).
- Help answers updated (cost, update frequency, product limit). Verified: typecheck, lint, build.
- Home plan strip redesign (owner: the "Owner" badge looked like a big button): one slim card that opens
  Plans; icon, "<Plan> plan" + small tag, one line; owner: three check chips (unlimited products, all
  marketplaces, instant updates); other plans: usage with thin meters; "Upgrade" / "See plans" + chevron.
  Hover: tinted background and tone outline, icon tilt, chevron slides; keyboard focus ring.
- Setup guide steps redesign (owner: round pills looked poor): a connected stepper; 24 px dots joined by a
  2 px line that turns green up to the last done step; done = green dot with check, next = dark dot with a
  soft pulse and bold label, others = light grey with number; hover tints the step and grows the dot;
  the open step is tinted blue. Narrow screens show the stepper on its own row with only the next / open label.

## 51. Commit (2026-12-14)
- Pushed to `main`: section 50 (billing, plans, plan card, stepper). `.env` (with FREE_SHOPS) and the
  SQLite database stay ignored; no keys or store domains in the diff.

## 52. Optional Markets and Orders access, copy confirmation (2026-12-14)
- **Optional scopes** (`shopify.app.toml` `optional_scopes`, `lib/optionalScopes.ts`): `read_markets` and
  `read_orders` join the metaobject scopes. Nothing changes until the merchant presses the button;
  Shopify's own permission dialog asks (`shopify.scopes.request`). Access can be removed in admin > Apps.
- **Local prices (Shopify Markets)**: Settings > Shopify Markets has "Connect Markets". Once connected,
  each sync reads every target country's currency and store URL (`marketsResolvedValues`) and, for up to
  10 countries with another currency, every variant's local price (`contextualPricing`, one Bulk
  Operation with an alias per country). Stored as `Feed.localPricesGz` (migration
  `optional_markets_orders`). The country feed (`?country=CA`) gets the local price / sale price and a
  link to the market's subfolder or domain, so price and landing page match. Variants whose price was set
  by a rule, an edit or an import keep that price and link. Countries set to "store" in Power tools >
  Multi-currency keep the store price. A Markets error never fails the sync.
  The Google feed now answers `?country=` for every target country (it was only the channel's chosen
  countries). The Markets page lists each country's price status and copies its feed URL; Multi-currency
  lost its "Coming soon" badge and shows "Connect Markets" until connected.
- **Analytics > Sales (orders)**: "Show sales data" asks for `read_orders`. A background Bulk Operation reads
  the last 60 days (Shopify's limit without read_all_orders), skipping test and cancelled orders, and
  stores totals only in `SalesSnapshot` (per day: orders, sales, feed sales, per channel; per variant:
  quantity and sales for 7 / 30 / 60 days). No customer data is read or kept. Refreshes in the background
  when older than 6 hours; Refresh button; the page polls while it reads. Shows sales, orders, sales from
  shopping feeds (share), feed orders, a daily stacked bar chart (feeds vs other, hover tooltip, hidden
  list for screen readers), sales by channel, and best sellers with their feed status (Ready / Needs
  attention / Blocked / Excluded / Not in feed) linking to the product page, plus a warning when best
  sellers can't show on Google. Feed attribution: `srsltid` on the landing page (Google Shopping / free
  listings), the feed's or a channel's UTM tags, or a shopping utm_medium. Shop redact deletes the snapshot.
- **Copy buttons confirm in place** (owner request): `components/CopyButton.tsx` turns green with a check and
  "Copied" for 2 seconds, no toast (Settings, Markets, Account, Channels feed URLs, Home setup guide). The
  Products page header button (must be `s-button`) switches to a check icon and "Copied".
- Tested without Shopify: 25 checks on attribution, order JSONL parsing, 7/30/60-day totals, best-seller
  feed status, price text, market links; served country feeds on the dev DB (US keeps store price, CA gets
  local price + sale price + market link, an item without a local price keeps price and link). Found and
  fixed: the local price was set after the item was copied; the CA URL answered 404. Dev DB restored.
- **Not tested live yet**: the dev store token had expired (refreshes when `npm run dev` runs), so the
  `marketsResolvedValues` query, the contextualPricing bulk query with aliases and the orders bulk query
  have not run against Shopify. Run them on the dev store before release.
- **Before release**: Dev Dashboard > Settings > Access requests > Protected customer data: request
  level 1 (customer data, no fields) for orders. Without it the orders query is denied and the Sales card
  says so. Update the privacy policy (optional order totals).
- Verified: typecheck, lint, build.

## 53. Home "blink" on load fixed (2026-12-14)
- Owner: Home flashed two or three times on every load. Cause: numbers were formatted with the default
  locale (`toLocaleString()`). The server (Node) wrote "213,575", the owner's browser (Indian format)
  "2,13,575". React found different text while hydrating, threw the server page away and rendered it again,
  so every entry animation (stat cards rising, bars and rings growing) played a second time.
- Checked with a temporary request log: one document request per load, no second request (the extra load
  seen earlier was Vite's one-time reload right after `npm run dev` starts; dev only).
- Fix: every number and date in the app uses a fixed locale (`"en-US"`, 51 places, `formatPrice` default,
  Plans renewal date). New lint rule (`.eslintrc.cjs`, `no-restricted-syntax`) refuses `toLocaleString()` /
  `toLocaleDateString()` / `toLocaleTimeString()` without a locale or with `undefined`.
- Verified: lint (the rule catches both bad forms), typecheck, build. Debug log removed.

## 54. Multi-language feed (2026-12-14)
- Power tools > Multi-language now works (no more "Coming soon"). Optional scopes `read_translations` +
  `read_locales`, asked by "Connect translations" (`TRANSLATIONS_SCOPES`). Once connected, the language list
  per country is the store's own published languages (main language marked), and each country shows its
  status (Main language / N products translated / After next sync / Not published in your store).
- On every sync with Multi-language on: published languages and their store URLs (`shopLocales`), then every
  active product's translations in up to 5 languages (one Bulk Operation, `translations(locale:)` alias per
  language). Stored per product as `Feed.translationsGz` (migration `feed_translations`).
- Serving a country feed (`?country=FR`): title and description in that country's language, the variant part
  of a title kept ("Robe rouge - Red / M"), link to the language's store URL (`/fr/`). Works together with
  Shopify Markets local prices (CA: French + CAD). Text changed by a rule, an edit or an import is not
  replaced (description matched by hash). Title source / description source (product or SEO) respected.
  A translations error never fails the sync. Language codes like `pt-BR` / `fr-CA` are accepted.
- Settings > Shopify Markets shows each country's language when Multi-language is on.
- Not translated yet: variant option values in titles (e.g. "Red / M"), product type.
- Tested without Shopify: 12 checks (text, variant part, rule/edit untouched, SEO source, languages wanted,
  language URL, locale codes) and served feeds on the dev DB (US English; FR French + /fr link; CA French +
  CAD + /fr-ca link; an item without a local price keeps its price and link). Dev DB restored.
- Not tested live yet (dev store token expired again): `shopLocales` and the translations bulk query.
- Verified: typecheck, lint, build.

## 55. Automated tests (2026-12-14)
- Vitest added (`npm test`, `npm run test:watch`): 14 files, 194 tests, about 2 seconds, no Shopify or network.
- Covered: mapper, rules, XML/CSV output, health score, integrations, settings parsing, power tools, channels,
  plans, gzip, sales attribution, Markets local prices, translations, and `serveFeed` (token, uninstall,
  gzip, 503 while building, per-country language/price/link, plan limits for marketplaces and custom feeds,
  custom CSV columns, owner stores, fetch log) against an in-memory fake DB (`app/test/fakeDb.ts`).
- Shared factories in `app/test/fixtures.ts`. Test env values are in `vitest.config.ts`.
- Windows note: VS Code opens terminals with a lowercase drive (`c:\`), Node/Vite use `C:\`, so Vitest loaded
  twice and every test failed with "failed to find the current suite". `scripts/test.mjs` starts Vitest from the
  capital-C path, so always run tests with `npm test`, not `npx vitest`.
- `npm install` needs `--legacy-peer-deps` here (npm "edgesOut" error); `package-lock.json` is gitignored.
- Not covered: live Shopify queries (Markets, translations, orders) and billing approval; those need a dev store.
- Verified: test, typecheck, lint, build.

## 56. Review-readiness: hide Google sign-in, privacy policy, landing page (2026-12-14)
- `app/lib/flags.ts` > `GOOGLE_CONNECT_ENABLED = false`. While false, all "Connect Google" entry points are gone:
  Settings > Account Google Merchant Center + Google Ads cards, Analytics Google performance + "From Google" problems tab,
  Products Google performance cards, "Sync Google statuses", the Google status views and the Shipping "Copy shipping
  from Shopify" button / "Not synced" badges. The code stays; flip the flag when Google sign-in ships.
- New public page `/privacy` (`app/routes/privacy.tsx`): what is read (products; optional Markets, translations, order
  totals), what is kept, who sees it, deletion on uninstall / shop redact, rights, contact. Company name and contact
  email come from `COMPANY_NAME` and `SUPPORT_EMAIL` (`.env.example`); without an email it points to the App Store listing.
- Landing page `/` no longer has the Shopify template text; real FeedSync copy and a privacy link.
- Verified: typecheck, lint, build, `/privacy` and `/` return 200 on the built server.

## 57. Postgres instead of SQLite (2026-12-14)
- `prisma/schema.prisma`: `provider = "postgresql"`, `url = env("DATABASE_URL")`.
- The 10 SQLite migrations are replaced by one Postgres baseline, `20261214120000_init` (all 8 tables). No live
  merchant data existed, so nothing was migrated; the old dev data stays in `prisma/dev.sqlite` (ignored, unused).
- Local dev: `docker-compose.yml` runs Postgres 16 (`docker compose up -d`), with
  `DATABASE_URL=postgresql://feedsync:feedsync@localhost:5432/feedsync` (`.env.example`, SETUP_VSCODE.md).
- Live: set the real `DATABASE_URL` in the server's `.env`; `npm run setup` (`prisma migrate deploy`) creates the tables.
- Verified: `prisma validate`, `prisma generate`, typecheck, lint, 194 tests, build.
- Not verified yet: the migration on a real Postgres (Docker Desktop was not running). First run is on the server,
  or locally once Docker is up.

## 58. Auto deploy on push to main (2026-12-14)
- `.github/workflows/deploy.yml`: on every push to `main`, GitHub installs, runs the migrations on a fresh
  Postgres 16, tests, typecheck, lint and build; if all pass it SSHes into the server, fast-forwards `main` and
  runs `scripts/deploy.sh` (install, `prisma generate`, build, `prisma migrate deploy`, restart via
  `DEPLOY_RESTART_CMD`, pm2 `feedsync` or systemd `feedsync`), then checks `/` and `/privacy` answer 200.
  Pull requests run the checks only.
- The Shopify template's workflows (CI matrix, JavaScript branch, CLA, issue labels) are removed: they were for
  the template repo and would fail here.
- `.gitattributes`: `*.sh` always LF so the script runs on Linux.
- Setup for the server person: docs/DEPLOY.md (deploy key, SSH key, GitHub secrets, pm2/systemd).
- Verified: workflow YAML parses, `bash -n scripts/deploy.sh`. Not run yet: needs the GitHub secrets.
- Update (same day): the workflow now follows the Ecomreview pipeline: secrets `SERVER_HOST`, `SERVER_USER`,
  `SERVER_SSH_KEY` (+ optional `SERVER_RESTART_CMD`), `appleboy/ssh-action@v1.2.2`, a "verify only" manual run,
  and the release is refused unless the server's clean `main` fast-forwards to the exact verified commit.
  App folder `/root/feedsync`. Verify still runs the migrations on Postgres 16, tests and lint.

## 59. Live check + system design page (2026-12-15)
- Live site `feedsync.webvory.com` answers 200 but serves the old template build (`/privacy` 404).
  Cause: Deploy run #5 `deploy` job failed with "missing server host". The repo has `DEPLOY_HOST`,
  `DEPLOY_USER`, `DEPLOY_PATH` but the workflow reads `SERVER_HOST`, `SERVER_USER`, `SERVER_SSH_KEY`,
  and no SSH key secret exists. Verify job passes (194 tests). Fix: add the three `SERVER_*` secrets, re-run.
- System design page for the owner and team (Hinglish): architecture drawing, product journey, feed engine,
  deploy pipeline, DB tables, webhooks: https://claude.ai/artifact/Lhvb2x5rj3Dpu7QDr3qr17 (private to owner).

## 60. Go-live check after Google approval (2026-12-16)
- Owner: Google approval received. Live site `feedsync.webvory.com` now answers 502 on `/` and `/privacy`
  (was 200 with the old build on 2026-12-15): the app process on the server is down.
- Correction: the auto deploy has NOT reached the server. Server checkout is `3ff9b85` and its `origin/main` ref is
  also `3ff9b85`, so the `da99e8a` deploy never ran its `git fetch` there (SSH step failed: `SERVER_*` secrets
  likely missing). `/privacy` works because `3ff9b85` was pulled by hand. Server also has a hand edit in
  `package.json` (`allowScripts`), which the deploy's clean-checkout check would refuse.
- Real cause of the 502s: server `.env` `DATABASE_URL` was the template (`user@host`), then a password with `@#`;
  the app crash-loops under systemd `feedsync.service` (port 3040, not pm2). Fix in progress with the owner.
  But about 1 in 3 requests answer 502 from nginx, steadily, even with no deploy running. Likely nginx
  `proxy_pass http://localhost:<port>` hitting IPv6 `::1` while the app listens on IPv4 only, or a second
  dead upstream / crashing pm2 instance. Needs a look on the server (`nginx -T`, `pm2 list`, `ss -ltnp`).
  The privacy page shows "App Store listing" for contact: `SUPPORT_EMAIL` (and likely `COMPANY_NAME`) not set in the server `.env`.
- Still open before App Store submission: working deploy (`SERVER_*` secrets), server `.env`, protected
  customer data request, App Store listing + screencast, then turn on `GOOGLE_CONNECT_ENABLED` and test Google sign-in live.
- App connected to the live domain: `shopify.app.toml` `application_url = https://feedsync.webvory.com`, redirect
  URLs `/auth/callback`, `/auth/shopify/callback`, `/api/auth/callback`. Released to Shopify as version `feedsync-5`
  (rollback: `shopify app release --version=feedsync-4`). Live `/` and `/auth/login` answer 200.
- Install on a dev store is a click in the browser by the owner (link in the session notes); not done yet.
- Deploy run for `4c1146d` (2026-12-16): verify passed; deploy failed at SSH with `ssh.ParsePrivateKey: ssh: no key found`.
  `SERVER_HOST` is set (handshake reached); `SERVER_SSH_KEY` is empty or not a private key. Fix the secret, re-run.
- Run for `e277152`: SSH works now; the server pulled, installed and built the new code, then stopped at
  `prisma migrate deploy` with P1013 (DATABASE_URL password contains `@`/`#`). Only the server `.env` fix is left.
- Server `.env` DATABASE_URL fixed (generated hex password, 127.0.0.1); migrations applied; site answers 200 steadily.
- Installed on the dev store: Home shows "Building your Google feed". Fix: the progress total read "of 10,000"
  because `productsCount` stops at 10,000 by default; now `limit: null` (real count). Verified: typecheck, lint, 194 tests.
- Google connect check (2026-12-16): sign-in code is complete (Settings > Merchant Center card: pop-up OAuth,
  `/google/callback` answers 200 on live, tokens AES-encrypted, Merchant API account list + pick). Not built:
  Google Ads, product statuses, performance; their buttons open a "Coming soon" modal. Server `.env` blocks it:
  `GOOGLE_CLIENT_ID` is only ".apps.googleusercontent.com"; client secret and token key were pasted in chat → rotate.
- Settings > Account summary cards: Plan was hard-coded "Free / Early access" (owner stores showed Free); now the
  real plan name. Merchant Center card shows only with `GOOGLE_CONNECT_ENABLED`, and reads the real connection.
  Google Ads card removed (not built). Verified: typecheck, lint, 194 tests.

## 61. Full project explainer doc (2026-12-17)
- Wrote a Hinglish explainer of the whole app as a Claude Doc (owner's link: https://claude.ai/artifact/MPMMku3phyJBzcxeaGhxvw):
  overview, data-flow diagram, every admin tab, backend (sync, feed engine, health score, rules, public feed URL,
  webhooks, optional scopes), database tables, plans and limits, deploy diagram, roadmap diagram and open items.
- Docs found out of date while writing (not fixed yet): DEPLOY.md says pm2 (server uses systemd `feedsync.service`);
  restart secret named `DEPLOY_RESTART_CMD` in §58 vs `SERVER_RESTART_CMD` in the workflow; BUILT_FOR_SHOPIFY.md
  still marks billing ❌; ROADMAP Phase 4 hosting line is stale. No code changed.

## 62. Apparel attributes for a healthy Google feed (2026-12-17)
- Client asked for Google's apparel attributes. Checked their list against Google's spec: right except
  `condition` (optional for new items), `identifier_exists` (recommended, not required) and `size_system` "IN"
  (not a Google value). Built what Google actually asks for:
  - New `app/lib/feed/apparel.ts`: allowed values (gender, age_group, size_system, size_type), apparel detection
    (Google category first, then type/title words), defaults, value clean-up, identifier_exists auto.
  - Settings > Feed configuration: new "Clothing attributes" card (gender, age group, size system, up to 2 size
    types) and "Product identifiers" switch (identifier_exists = no when no GTIN and no MPN; on by default).
  - Health check: missing gender / age group / color / size are errors when a target country is US, GB, DE, FR, JP
    or BR (warnings elsewhere). New checks: bad_gender, bad_age_group, bad_size (lists), bad_color (> 3),
    bad_size_system, bad_size_type, identifier_conflict, bad_identifier_exists. Help text for each.
  - Edit for Google: size system (dropdown), size type, identifier exists. Rules, metafields and CSV import can set
    identifier_exists. Product page shows size system, size type, identifier exists.
  - XML: each size type is its own `<g:size_type>` tag.
- Effect on live stores: clothing without gender or age group now shows as Blocked for US-targeted feeds until the
  merchant sets the Clothing attributes card (one save fixes all). Scores drop until then.
- Verified: 207 tests (13 new), typecheck, lint, build. Not yet checked in the dev store.

## 63. Bulk edit and stronger feed rules (2026-12-17)
- Matches the competitor's bulk edit and rule conditions, and goes past them:
  - **Bulk edit (Products):** select rows, then "Edit for Google" sets up to 10 fields at once (gender, age group,
    color, size, labels, ...) or removes earlier edits so the variants follow Shopify again. "Select all N that
    match" changes every variant matching the search, view and filters, not just the page (up to 50,000).
    Same validation as Edit for Google (shared `parseEdits` / `writeEdits` in `feed.server.ts`); new
    `BulkEditModal.tsx`, `filterItems` in `productQuery.ts`, `bulk_edit` intent in `app.products.tsx`.
  - **Feed rules:** conditions can be "All match (AND)" or "Any matches (OR)"; up to 10 conditions.
    New condition fields: description, Google category, material, gender, age group, GTIN, image.
    New operators: contains any of / none of (comma word list), does not contain, is not, starts with, ends with.
    New action "Fill if empty" (never overwrites). Two new starter templates: gender from title/description
    words, kids' age group from tag or collection.
- Verified: 217 tests (10 new), typecheck, lint, build. Not yet checked in the dev store. Not committed.

## 64. Google Merchant Center: switched on and completed (2026-12-17)
- `GOOGLE_CONNECT_ENABLED = true`. Merchant API v1 shapes checked against Google's reference pages (datasources_v1,
  products_v1, reports_v1, ReportingContextEnum).
- **Feed in Merchant Center** (Settings > Account > "Your feed in Google", `connectFeed` in `google.server.ts`):
  one click adds our XML URL as a primary product data source (`FREQUENCY_DAILY`, 03:00 UTC, feed label = first
  target country, content language = feed language), reusing one that already fetches the URL, then asks Google to
  fetch now (`dataSources:fetch`). "Fetch now", "Remove from Merchant Center" (with confirm). A new feed URL patches
  the data source's `fetchUri`.
- **Google statuses**: `syncGoogleStatuses` reads `products/v1 .../products` (1000 a page, up to 200k), keeps per
  offer id: approved / approved with warnings / pending / disapproved + Google's issues (`google-status.ts`, pure,
  tested). Stored gzipped on `GoogleConnection` (migration `20261217120000_google_feed_status`). Products: Google
  badge under our status, "Sync Google statuses" button, Google status filter in More views (+ "Not in Google yet"),
  works with bulk edit "select all". Feed items now remember the id Google got (`googleId`) when the ID format
  setting changes it, so statuses land on the right row.
- **Performance**: `getGooglePerformance` (reports `product_performance_view`: daily totals, previous period, per
  offer), cached 1 h; loaded after the page via `/app/google-performance`. Products KPI cards and Analytics (KPIs
  with change, daily trend chart, top 5 products with titles) show real numbers. Conversions are free listings only.
- Analytics > Top problems > "From Google": Google's issues ranked, linking to Google's help.
- Removed dead ends: Google Ads card, "Copy shipping settings" checkbox, shipping "Not synced" / "Copy shipping
  from Shopify" (not built). Connect Google modal now links to Settings instead of "Coming soon".
- Server without Google keys: Account shows a "being set up" banner instead of a sign-in loop.
- Verified: 222 tests (5 new), typecheck, lint, build. Not tested against a real Merchant Center account yet.
- **Owner steps before it works live:** enable Merchant API in Google Cloud; rotate the client secret; on the server
  set `GOOGLE_CLIENT_ID` (full value), `GOOGLE_CLIENT_SECRET`, `GOOGLE_TOKEN_KEY` (new 32-byte base64),
  `GOOGLE_REDIRECT_URI=https://feedsync.webvory.com/google/callback`, restart; OAuth consent screen: add test users
  until Google verifies the app (the content scope may need verification). First sign-in by an admin of the
  Merchant Center account registers the Cloud project (`registerGcp`).
- Unconfirmed in Google's docs, watch on first live run: MCQL `customer_country_code` (country filter) and whether
  `fileName` is needed for fetch data sources (we send "feedsync.xml").

## 65. Google first connection: Merchant Center ID field (2026-12-17)
- 926dd92 went live by a manual server deploy (`git pull && bash scripts/deploy.sh`); GitHub's deploy job times
  out on SSH (Hostinger firewall or `SERVER_HOST` secret to check).
- Live test: Google sign-in works (test user added). "Choose account" failed: Google can't list accounts until the
  Cloud project is registered with a Merchant Center account. Now the app asks for the Merchant Center ID instead;
  choosing it calls `registerGcp` (with the signed-in email as `developerEmail`) and retries. Registration is
  matched on the error text, not only status 401.
- Verified: 222 tests, typecheck, lint, build.
