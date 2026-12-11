# Feature research

## Competitor to follow: Nabu for Google Shopping Feed (AdNabu)
Link: https://apps.shopify.com/google-shopping-feed-2 · Developer: AdNabu Global, Inc. (since Mar 2020)
Rating **4.7 (535 reviews)** · **Built for Shopify** · claims 100,000+ variants, multi-currency.
Rule: we copy functionality only, never their UI, wording, images or brand.
The owner's store currently uses Nabu, so the owner can share more screens.

### Pricing (from listing, Dec 2026)
| Plan | Price | Key limits |
| --- | --- | --- |
| Explorer | Free to install, free up to 10 orders/mo, then $19.99/mo | 100 products, 1 country, approval sync, MC analytics, Markets |
| Grow | ~₹3,690/mo (14-day trial) | Unlimited products/countries, AI optimisation, bulk edit, import/export, multi-language/currency, 2 marketplaces, 5 Flows, keyword suggestions |
| Advanced | ~₹9,239/mo | AI 20K credits, metafields (30) + metaobject, 4 marketplaces + XML, reviews integration, hourly sync, headless, 5 feed rules, 10 blocklist |
| Plus | ~₹23,111/mo | AI 100K credits, instant sync, unlimited marketplaces/metafields/blocklist, 24/7 support, account manager |

Note: Nabu gates basics (rules, blocklist, metafields) behind high plans. Opportunity: give these on lower plans.

### Products screen (from owner's screenshot)
| Nabu feature | Ours today | Plan |
| --- | --- | --- |
| KPI cards: impressions, clicks, CTR, conversion rate with % change | 🔄 cards shown with "—" + Connect Google (no fake numbers) | Data in Phase 2 |
| Market / language selector (e.g. Switzerland – English) | 🔄 selector with one option "All markets · currency" | More markets in Phase 2 |
| "Sync Shopify" button | ✅ Update feed + live "Synced from Shopify …" | Done |
| "Sync approval statuses" from Google + link to MC issues | 🔄 button opens Connect Google modal; MC issues link works | Statuses in Phase 2 |
| "Update feed" primary action, overflow menu | ✅ Update feed; Copy feed URL, Download XML | Done |
| Status tabs: All, Approved, Approved (warnings), Disapproved, Pending | ✅ tabs with coloured counts (All / Ready / Needs attention / Blocked / Excluded); Google statuses listed under More views | Google statuses Phase 2 |
| Opted in / opted out of Google, Blocklisted | ✅ Excluded tab + bulk exclude/include | Done |
| Custom saved views (+ add view) | ✅ "+" saves filters as a tab (DB `SavedView`, max 20); delete in More views | Done |
| Search by name or SKU, add filter, sort | ✅ name/SKU/GTIN/ID search, Add filter (stock, issue), Sort select | Done |
| Table: checkbox, thumbnail, title link, price, score, status, error text | ✅ + stock column | Done |
| Page size + pagination | ✅ rows per page 25/50/100 + range | Done |
| Feedback prompt (Good/Bad), chat bubble | 🔄 Home feedback card (Good / Bad + note / dismiss, every 90 days); chat pending | Chat in Phase 4 |
| Nav: Analytics, Settings, Marketplaces | 🔄 Settings done; Analytics, Marketplaces later | Phases 2–3 |

### Nabu Settings screen (2026-12-11)
| Nabu setting | Ours | Plan |
| --- | --- | --- |
| Account: Google user + Merchant Center account, Google Ads account | 🔄 cards with "Not connected" + feed URL | OAuth in Phase 2 |
| Billing & plan | ❌ | Before launch (Billing API) |
| Target countries + feed labels | ✅ countries stored/shown; ❌ feed labels | Per-country feeds with Markets sync |
| Language | ✅ | — |
| UTM parameters | ✅ + live link preview | — |
| Image preference | ✅ | — |
| Title source, variant in title, description source | ✅ | — |
| Default for new products (opted in/out) | ✅ | — |
| Checkout link | ✅ | — |
| Feed actions, Shipping, Shopify Market Sync, Sync settings | ❌ | Next settings sections |
| Product customization, Integration, Power tools tabs | ❌ | Later phases |

### Other listing features
Attribute mapping, metafields, AI mapping, custom formulas, custom labels, rules, blocklist,
remarketing tags, local inventory, localized feeds, variant sync, collection targeting, bulk
edit + import/export, scheduled/real-time sync, GTIN management, conversion tracking,
"bulk fix disapproved products", AI title rewrite + fill missing attributes, keyword
suggestions, marketplaces (Facebook, TikTok, Bing + 2000 others) with order sync, Shopify
Flow, review apps (Judge.me, Loox, Okendo, Yotpo), ~20 interface languages.

### Where we can beat Nabu
- Their status tabs only show Google's verdict; ours show **our own health check** before Google sees the feed, with coloured counts that follow search and filters.
- Their error column shows raw Google text; we show **plain-language fix + one-click fix**.
- Rules, blocklist and metafields on **every plan**, not only Advanced/Plus.
- Request fewer permissions (Nabu asks for orders, Markets settings and store owner contact details).

## Market snapshot (Dec 2026, from App Store listings and roundups, mostly vendor claims)
| App | Notable features |
| --- | --- |
| Simprosys Google Shopping Feed | Merchant Center sync for Shopping, free listings, Meta, Pinterest; error-to-fix path |
| AdNabu / Nabu | Built for Shopify; Google, Facebook, Instagram, Bing, TikTok; instant sync |
| Multifeed | Multi-market feeds without separate product data |
| StoreHQ FeedOps | Merchant Center diagnostics (GTIN, mismatches, policy); fixes pushed as supplemental feeds |
| Criterion Product Feeds | AI title and description rewriting |
| Max AI: Google Feed Ascend | Primary, supplemental and local inventory feeds; field editing; AI enrichment; multi-language/currency |
| FeedShine | Feed per country and language; AI optimisation on any field |
| Shopify Google & YouTube (native) | Free; titles limited to SEO or default title, no custom metafield (common merchant complaint) |

Google guidance: titles ≤ 150 characters, most important words in the first 70.

## Table stakes (most competitors have these)
- Google Merchant Center connect (Google sign-in) and automatic product sync
- Error and warning diagnostics with clear fixes
- Per-product overrides (title, description, category, GTIN, gender, age group, etc.)
- Google product category mapping
- Filters and rules
- Multi-country / multi-currency / multi-language feeds
- More channels: Meta, Microsoft, Pinterest, TikTok

## Extra ideas to beat competitors (proposal, owner to choose)
1. **Fix-it inbox:** every issue grouped by type with a one-click fix or bulk fix, not just a list of errors.
2. **Live rule preview:** see before/after for real products while building a rule.
3. **Feed score history:** chart the health score and approved products over time.
4. **AI title and description optimiser** with Google's 70/150-character guidance, reviewed by the merchant before going live.
5. **Metafield-to-attribute mapping** (fills the gap the native Google app leaves).
6. **Change alerts:** email or admin notification when approvals drop or the feed fails.
7. **Disapproval explainer:** plain-language reason and the exact field to change.
8. **Feed versions with undo:** roll back a bad rule change.
9. **Setup in under 3 minutes:** guided onboarding with progress, tested on mobile.
10. **Free plan for small catalogs** to win installs and reviews (BFS needs 50 installs and 5 reviews).
