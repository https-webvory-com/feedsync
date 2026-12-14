# Roadmap

Status: ✅ done · 🔄 in progress · ⏳ next · ⬜ later

**Current phase: Phase 1 — Premium admin design (frontend only, owner's call 2026-12-11)**

## Phase 0 — Foundation ✅
- ✅ Feed pipeline: map, filter, rules, health score, XML
- ✅ (Removed 2026-12-11) Old screens; all screens are redesigned from scratch in Phase 1
- ✅ Review fixes: privacy webhooks, minimal scopes, cached public feed, migrations
- ✅ Project handbook (`docs/`)

## Phase 1 — Premium admin design 🔄
Goal: an admin that feels like a first-class part of Shopify. Follows [UI_GUIDE.md](./UI_GUIDE.md).
- ✅ Competitor (Nabu) analysed → FEATURE_RESEARCH.md
- ⬜ Information architecture: final nav, pages, and what each page answers
- ✅ Onboarding: Home setup guide, 5 steps that tick themselves off from real data, progress, hide (2026-12-14)
- ✅ Design layer: colours, hover, animation (app/styles/app.css, components/ui.tsx)
- ✅ Home: health ring, next best action, KPI cards, Top fixes, setup guide with feed URL
- ✅ Products: health funnel cards, index table, filters, sort, bulk exclude/include
- ⏳ Products: visual check in dev store
- ✅ Product detail page: health, what to fix, variants with Google preview and all attributes (2026-12-14)
- ✅ Analytics: Google performance (locked until Google), product details coverage, top problems,
  prices and stock, brands, what's new, suggest a feature (2026-12-14)
- ✅ Channels: Google, Meta, Bing, Pinterest, TikTok, Snapchat, X feeds + custom XML/CSV feeds,
  per-channel countries, UTM and IDs, last read (2026-12-14). Next: custom field mapping, orders count
- ✅ Help: searchable FAQ (49 answers, 9 topics) with links into the app, Ask us (2026-12-14).
  Next: support email / chat, help videos
- ✅ Polaris 2: moved (stable since 2026-10-22; BFS deadline 2027-05-01) (2026-12-14). Visual check in the new admin open
- ✅ Rules: live preview on a sample of products (match counts, before → after, warnings) (2026-12-14)
- ✅ Feed URL: copy (Home, Channels), regenerate (Settings > Feed actions) and Merchant Center steps (2026-12-14)
- ⬜ Settings: contextual save bar (App Bridge) on every form
- ⬜ Loading skeletons, empty states, toasts, error states on every page
- ⬜ Mobile check of every page (Shopify mobile app)
- ✅ Accessibility pass (WCAG 2.1 AA): keyboard, roles, focus, contrast (2026-12-14); manual screen-reader run still open

## Phase 2 — Competitor parity ⬜
Features the competitor has that we lack. Filled in from FEATURE_RESEARCH.md.
Likely candidates: Google Merchant Center connection via Google sign-in and Content API,
per-product field overrides, Google product category mapping, multi-country / currency feeds,
Meta / Microsoft / Pinterest feeds, scheduled sync.

## Phase 3 — Beyond the competitor ⬜
Picked from the "extra ideas" in FEATURE_RESEARCH.md.

## Phase 4 — Go live ⬜
- ⬜ Hosting with a persistent server (Fly.io, Render, Railway or Google Cloud Run)
- ✅ Postgres instead of SQLite (2026-12-14)
- ⬜ Move large JSON snapshots to proper tables
- ⬜ Background jobs for feed generation; Bulk Operations API for large catalogs
- ⬜ Error tracking and logs; uptime check on the public feed URL
- ✅ Billing: Free / Grow / Advanced / Plus via Shopify Billing API, 14-day trials, owner stores free (2026-12-14)
- ⬜ Privacy policy, support page, help docs, App Store listing (screenshots, video)
- ⬜ App Store review submission

## Phase 5 — Built for Shopify ⬜
After launch: reach 50 net installs on paid plans, 5+ reviews, rating threshold,
28 days of Web Vitals data, then apply. Checklist in [BUILT_FOR_SHOPIFY.md](./BUILT_FOR_SHOPIFY.md).
