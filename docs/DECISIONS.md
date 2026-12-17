# Decisions log

Newest first. Each entry: date, decision, why.

- **2026-12-11 — Light styling.** Owner: shadows, radius and interactions stay light and small;
  subtle interactions look better than strong ones. Values in `app/styles/app.css` `:root`.

- **2026-12-11 — Background sync + gzip blobs.** A 40k-variant store made the first page load
  build and save a feed of hundreds of MB inside the request; it failed and left the app blank.
  Feeds now build in the background and are stored compressed. A real job queue comes in Phase 4.

- **2026-12-11 — Own design layer for colour and motion.** Owner wants premium, colourful, animated.
  We add custom CSS (`fs-` classes) around Polaris components for cards, charts and hover motion;
  Polaris buttons, page background, fonts and spacing are untouched to stay BFS-eligible.

- **2026-12-11 — Screens from scratch.** Owner wants no screens from before our work together;
  old Overview/Rules/Settings screens removed (backup zip on Desktop). Feed engine kept.

- **2026-12-11 — Colourful within Polaris tones.** Owner wants a colourful, premium UI; colour
  comes from status tones, icons, charts and illustrations, never custom buttons/backgrounds (BFS 4.1.1).
- **2026-12-11 — Our statuses replace Nabu-style tabs for now.** Ready / Needs attention / Blocked /
  Excluded come from our own checks; Google approval statuses arrive with the Google connection (Phase 2).
- **2026-12-11 — Blocklist lives in `Filter.excludeProductIds`.** Excluded products remain visible
  (so they can be included again) but are not in the XML.

- **2026-12-11 — "Premium" means Shopify-native polish, not a custom theme.**
  BFS 4.1.1 rejects custom primary button colours, dark backgrounds, serif fonts and
  non-admin spacing. We use Polaris web components and win on clarity, speed and flow.
- **2026-12-11 — Follow the competitor's functionality, not its UI.** Avoids copyright
  and trade-dress problems; our layout, copy and visuals are our own.
- **2026-12-11 — Scope is `read_products` only.** App Store review rejects unneeded scopes.
  Stock uses `availableForSale`, so `read_inventory` is not needed.
- **2026-12-11 — Public feed serves cached XML** (regenerate after 6h, or after product
  webhooks, at most every 15 min). Protects Shopify API limits and keeps the URL fast.
- **2026-12-11 — Uninstall keeps the Feed row** (feed URL returns 410); `shop/redact`
  deletes it. Reinstalling restores the merchant's filters and rules.

- **2026-12-11 — Google-only data shows an honest empty state.** KPI cards, approval statuses and
  markets appear in the UI now (parity with Nabu) but open a "Connect Google" modal; no fake numbers.
- **2026-12-11 — Status tabs replace the status cards on Products.** Tabs match the competitor's
  layout, leave room for saved views, and use less vertical space (better LCP/CLS).
- **2026-12-11 — Saved views store a URL query string** (`SavedView.params`). Opening a view is just
  navigation, so views work with every existing filter and need no extra parsing.
- **2026-12-11 — Feedback card never calls `shopify.reviews.request()` on a click.** Shopify forbids
  review prompts tied to a merchant action; the review request will be placed after a success moment.

- **2026-12-11 — Feed settings live in `Feed.settingsJson`, parsed by `parseFeedSettings`.** One JSON
  column keeps migrations rare; the parser fills defaults so old rows never break a sync.
- **2026-12-11 — Our own `Dropdown` instead of `s-select`.** Owner found native selects plain. Built on
  `s-clickable` + `s-popover`, field-styled (8px radius), so it stays admin-like.
- **2026-12-11 — Polaris buttons keep their admin shape.** Owner asked for less rounded buttons; BFS
  requires admin-consistent buttons, so we restyle only our own controls (dropdowns, tabs, cards).
- **2026-12-11 — Sticky product controls sit outside `s-section`.** Polaris cards clip content, which
  disables `position: sticky`. Table column headers are inside Polaris' shadow DOM and can't stick.
- **2026-12-11 — Country badges use the ISO code, not flag emoji.** Windows doesn't draw flag emoji.

- **2026-12-11 — Settings stay calm and short (owner).** Reference-level simplicity beats extra
  colour: text menu, one-line descriptions, no previews or decorative icons in settings.
- **2026-12-11 — Pause = freeze the public XML.** Google keeps fetching the last copy; syncs still
  refresh admin data. A file feed has no "pause" on Google's side, so this is the honest version.
- **2026-12-11 — Feed freshness modes: instant / hourly / daily.** Instant = rebuild 2 min after
  product webhooks (debounced). Google still fetches on its own schedule; instant push needs the
  Google connection (Phase 2).
- **2026-12-11 — Dropdown list positioned by us, always below.** `s-popover` has no placement
  option and flipped upward; a native `popover="manual"` panel avoids card clipping.

- **2026-12-11 — Same design language everywhere; competitor is a functional reference only.**
  Settings use the dashboard look (icon tiles, stat summary, tone highlights) with short copy.
  Supersedes the "settings stay calm" note.

- **2026-12-11 — Self-hosted SVG flags, not emoji or a flag CDN.** Windows shows no emoji flags; a
  CDN adds a third party. Adding a country to `TARGET_COUNTRY_CODES` needs its SVG copied too.

- **2026-12-11 — Feed labels are stored, not written into the XML.** Google reads the label from the
  Merchant Center data source. We show them now and send them once Google is connected (Phase 2).

- **2026-12-11 — Changing language keeps products and settings.** Unlike the competitor's reset, we
  only change the feed language and tell the merchant to match it in Merchant Center.

- **2026-12-11 — Shopify logo only on our own `.fs-btn`.** Polaris `s-button` takes icons only, and
  page-header slots need `s-button`, so the logo is used on in-card Shopify sync actions only.

- **2026-12-11 — Skeletons after 150 ms, optimistic where data is local.** Page skeletons replace the
  old page during route loads; in-page changes that need no server data (settings pages) switch
  instantly instead of showing a skeleton.

- **2026-12-11 — Metafields and metaobjects on one page.** A metaobject is reached through a
  metafield, so mapping one asks which metaobject field to send. Fewer pages, same power.
- **2026-12-11 — Metaobject access as optional scopes.** Install asks only `read_products`; the
  metaobject scopes are requested in-app when a merchant needs them (least access for BFS).
- **2026-12-11 — AI optimization: review first by default; settings ship before the writer.** The AI
  provider, cost and credits are an owner decision; settings are stored so nothing is lost.

- **2026-12-11 — Integration as self-serve settings, not support tickets.** Headless links and
  review-app ID formats are settings the merchant changes directly; Flow actions are real extensions.
- **2026-12-11 — Default IDs stay variant ID / product ID.** Changing IDs restarts item history in
  Google, so the default never moves; other formats are opt-in with that warning.

- **2026-12-11 — Blocklist hides from ads, not from the feed.** `shopping_ads_excluded_country` keeps
  one feed for all countries; whole-product removal stays in Products (Exclude).
- **2026-12-11 — Import keeps only changed values.** Otherwise one re-imported export would freeze
  every title and price against later Shopify edits. Imported values win over rules and metafields.
- **2026-12-11 — CSV/TSV only, no XLSX.** Excel and Sheets save CSV; skipping an XLSX parser keeps
  the bundle small.

- **2026-12-11 — Bulk Operations above 250 products, paged below.** Bulk has a few seconds of start-up
  cost, so small stores stay on the quicker paged fetch; large ones get the whole catalog with no
  cap. Paged fetch stays as the fallback so a missing bulk permission never breaks a sync.
- **2026-12-11 — Bulk JSONL is streamed, never read whole.** Large catalogs produce 100 MB+ files;
  reading line by line keeps server memory flat.

- **2026-12-11 — Google category from Shopify's own taxonomy mapping.** Official, free, offline (no
  AI or API call per product); stored compact and server-only so the admin bundle doesn't grow.
- **2026-12-11 — Sync progress in memory, not in the database.** It only matters while the sync runs
  in this process; no migration or extra writes. If it's missing the UI shows a moving bar.
- **2026-12-11 — Stop discards the run, never half-saves.** The new feed only replaces the old one at
  the very end, so stopping at any point leaves Google's feed exactly as before.
- **2026-12-11 — The feed XML is never held as one string.** Large catalogs exceed Node's string limit;
  everything that reads it (feed URL, export, import) streams.
- **2026-12-11 — Change-driven syncs: fixed window, 15 min apart.** A full catalog read takes minutes
  on big stores; batching keeps Shopify load and server cost flat while changes still arrive quickly.
- **2026-12-11 — Merchant API v1 only.** Content API for Shopping is sunset; no fallback to it.
- **2026-12-11 — Google tokens encrypted at rest, sign-in in a pop-up.** Google pages can't load in
  the admin iframe; the refresh token is the one long-lived secret we hold for a merchant.
- **2026-12-14 — Google sign-in / Merchant Center work on hold until the app is live.** Owner's call:
  it needs a reachable redirect URL. Code (section 30) stays uncommitted as is; resume only when the
  owner says the app is live. Product statuses from Google (reports:search) wait with it.
- **2026-12-14 — Analytics shows our own feed data now, Google data later.** Google metrics need the
  Merchant Center connection (on hold), so those cards show "—" with a connect prompt; the page is
  still useful today through feed insights computed from the snapshot (no extra API calls).
- **2026-12-14 — Feature ideas reuse the Feedback table** (`rating = "idea"`). No new model or
  migration; ideas are excluded from the "should we ask for feedback" check.
- **2026-12-14 — Channel feeds are rewritten on the fly from the Google feed, not stored.** One sync
  serves every marketplace; storage stays one copy; channel feeds can never be staler than Google's.
  Cost: big catalogs take seconds per fetch, which is fine for daily scheduled fetches.
- **2026-12-14 — No orders-per-channel count yet.** It needs the `read_orders` scope (BFS asks for
  minimal scopes); per-channel UTM tags let Shopify's own reports show the sales meanwhile.
- **2026-12-14 — Google channel is always on.** Its plain URL is the one merchants already gave Merchant
  Center; pausing stays in Settings.
- **2026-12-14 — Platform logos from Simple Icons (CC0), self-hosted.** Logos only name the platform a
  feed is for. Microsoft Bing has no free logo, so it uses a letter mark rather than a copied asset.
- **2026-12-14 — Help answers live in code (`features/help/faq.ts`) and say only what the app does
  today.** Kept next to the features so they change together; no external help center yet.
- **2026-12-14 — Product detail reads the product live from Shopify.** One small query is quicker than
  scanning a large stored feed, and the page shows what the next sync sends (rules and settings changed
  since the last sync already apply).
- **2026-12-14 — One secret per shop for every feed URL.** Regenerating replaces Google, channel and
  custom feed URLs together; simpler to explain and no URL is left behind on the old secret.
- **2026-12-14 — Variant barcode and image come from a second, parallel bulk query.** Bulk queries
  can't nest connections under variants; running both at once kept sync time down (197 s vs 264 s).
- **2026-12-14 — Rule preview uses a 50-product live sample, not the whole catalog.** Fast enough to
  update while typing (~50 ms after the first call) and says plainly that it is a sample.
- **2026-12-14 — Move to Polaris 2 now.** Stable since 2026-10-22, no component or prop changes from
  1.1 (visual release only), required for Built for Shopify by 2027-05-01, and it gives the app the new
  admin look automatically. One URL in `app/polaris.ts` for server preload, AppProvider and login.
- **2026-12-14 — Hand edits share the imported-values store.** One precedence rule for merchants
  ("your values win"), one place to clear them, no migration.
- **2026-12-14 — Health is checked on the final values for edited / imported variants.** Otherwise a
  fix made in FeedSync would never clear the problem it fixes.
- **2026-12-14 — Health history and alerts without a new table.** One FeedActivity row per day is
  enough for a 90-day chart; alerts are computed on page load from history, fetch log and settings.
- **2026-12-14 — Plans ~20–25% under Nabu, rules on every plan, 14-day trials.** A new app needs trust;
  price, a useful Free plan and no-risk trials do that. Prices and limits live in `lib/plans.ts` only.
- **2026-12-14 — Billing API (code-defined plans), not Managed Pricing.** Works and is testable now with
  test charges; plans stay in code next to the limits they unlock.
- **2026-12-14 — Owner stores via FREE_SHOPS env, not code.** Store domains stay out of the repo and can
  change without a deploy of code.
- **2026-12-14 — Limits are enforced on the server (sync, saves, feed URLs), the UI only explains them.**
- **2026-12-14 — Markets and orders access are optional, one button each.** Merchants who don't need
  them never see a bigger permission list at install; review sees a clear reason for each scope.
- **2026-12-14 — Local prices from Shopify (`contextualPricing`), not our own exchange rates.** The feed
  price must match the store page exactly, including Markets rounding and fixed prices. Capped at 10
  countries per sync to keep the Bulk Operation small. A local price always goes with the market's URL.
- **2026-12-14 — Sales keep totals only (SalesSnapshot), last 60 days.** Enough for the insights, no
  customer data to protect, and no `read_all_orders` request. Feed attribution is `srsltid` + feed UTM
  tags + shopping medium: what Shopify records, without Google sign-in.
- **2026-12-14 — Copy confirms on the button, not with a toast.** The owner asked for it; the
  confirmation appears where the merchant is looking.
- **2026-12-14 — One fixed display locale (en-US) for numbers and dates.** The admin UI is English, and
  server and browser must render the same text or React re-renders the whole page on load. Enforced by lint.
- **2026-12-14 — Multi-language from the store's own Shopify translations, applied per country feed.** No
  machine translation: merchants control the wording, and the landing page (/fr/) shows the same text Google
  sees. Text stored per product (not per variant) to keep large catalogs small; capped at 5 languages.
- **2026-12-14 — Vitest for automated tests, with a fake DB instead of a real one.** Fast (2s), runs anywhere,
  and the feed logic (what Google sees) is the part that must never silently break. `npm test` goes through
  `scripts/test.mjs` because of the Windows drive-letter case issue. Live Shopify calls stay manual.
- **2026-12-14 — Google connect hidden behind one flag for review.** Reviewers reject dead-end "Coming soon"
  buttons. One constant (`GOOGLE_CONNECT_ENABLED`) hides every entry point and keeps the code for later.
- **2026-12-14 — Privacy policy served by the app at `/privacy`.** One place to edit, always matches the app's
  real data use. Contact details come from env vars so no made-up address is ever published.
- **2026-12-14 — Postgres for dev and live, one baseline migration.** SQLite migrations do not run on Postgres,
  and there was no live data to keep, so history was replaced by a single `init` migration. Dev uses the same
  database engine as live (Docker) so a query that works locally works on the server.
- **2026-12-14 — Deploy by GitHub Actions + SSH + a script in the repo, no Docker.** The server already runs the
  app from a git clone with its own `.env`. The deploy steps live in `scripts/deploy.sh`, so a manual deploy and
  the pipeline do exactly the same thing. Migrations are checked on a real Postgres before anything ships.
- **2026-12-16 — `automatically_update_urls_on_dev = false`.** The app has one Shopify config, now pointing at the
  live domain. With `true`, every `npm run dev` would swap the live URL for a tunnel and break installed stores.
  For local work, use a separate dev app config (`shopify app config link`) later.
- **2026-12-17 — Clothing attributes follow Google's spec, strict only where Google is.** A client asked for a
  "healthy" apparel feed. gender, age_group, color and size are errors (item blocked) only when a target country
  is one where Google requires them (US, GB, DE, FR, JP, BR); elsewhere they stay warnings, because Google only
  recommends them there. The Google category wins over the title when deciding what is apparel.
- **2026-12-17 — Clothing defaults fill gaps, never overwrite.** Settings > Feed configuration sets gender, age
  group, size system and size type for apparel items with no value from Shopify or a metafield. Rules run after and
  can change them; hand edits and imports win over everything. size_system offers only Google's 11 values (no "IN").
- **2026-12-17 — identifier_exists = "no" automatically when a variant has no GTIN and no MPN.** Google recommends it
  for such products. On by default; it never fires while the SKU fills MPN. A GTIN or MPN added by hand removes it.
  Can be turned off, set per variant in Edit for Google, by rule, metafield or import.
- **2026-12-17 — Values are cleaned into Google's words, unknown ones are flagged, not guessed.** "Women's" becomes
  female, "GB" becomes UK, "Red, White" becomes Red/White, "N/A" sizes are dropped. Anything else stays as typed so
  the health check shows it. item_group_id is still sent for single-variant products (Google says to skip it there);
  left as is because the app keys products on it internally.
- **2026-12-17 — Bulk edit replaces values; "fill only empty" lives in rules.** Bulk edit writes the same per-variant
  overrides as Edit for Google (it wins over Shopify, rules and defaults), so it is the tool for "set these products to
  X". Filling only empty values needs the value each variant has after mapping, so that is a rule action
  ("Fill if empty") applied on every sync, which also covers products added later.
- **2026-12-17 — Rules combine conditions with one AND or one OR, not nested groups.** Covers the competitor's
  AND/OR with a simpler screen; "contains any of" handles most OR needs inside one condition. Old rules have no
  `match` and stay AND.
- **2026-12-17 — Google gets the feed as a scheduled-fetch data source, not per-product pushes.** Merchant Center
  fetches our XML URL daily, so the feed, rules, edits and health fixes reach Google exactly as built, with no
  per-product quota or retry logic. "Fetch now" covers big changes (Google suggests at most ~once a day; more often
  means the Products API). Per-product push stays a later option for instant updates.
- **2026-12-17 — Google statuses are read on demand and stored; performance is cached in memory for an hour.**
  Statuses feed the table filter and bulk edit, so they live in the database; performance is display-only and
  loaded after the page so a slow Google report never slows the admin.
- **2026-12-17 — Changing target country or language after sending does not move the Merchant Center data
  source.** Google makes feed label and content language immutable; to change them, remove the feed and send it
  again.
