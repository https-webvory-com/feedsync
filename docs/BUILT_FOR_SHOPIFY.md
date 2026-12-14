# Built for Shopify (BFS) checklist

Source: [Built for Shopify requirements](https://shopify.dev/docs/apps/launch/built-for-shopify/requirements),
[App Store requirements](https://shopify.dev/docs/apps/launch/shopify-app-store/app-store-requirements),
[App Design Guidelines](https://shopify.dev/docs/apps/design). Re-check the source before
applying: Shopify changes these (see its BFS changelog).

Status: ✅ met · 🔄 partly · ❌ not yet · 📈 needs live traffic

## 1. Prerequisites
| Req | What it asks | Status |
| --- | --- | --- |
| 1.1.1 | Meets all App Store requirements | ❌ (Phase 4) |
| 1.1.2 | Partner account in good standing | ✅ assumed |
| 1.2.1 | 50+ net installs from active shops on paid plans | 📈 |
| 1.2.2 | 5+ reviews | 📈 |
| 1.2.3 | Minimum recent app rating | 📈 |

## 2. Performance (admin), 75th percentile, 100+ calls in 28 days
| Req | Target | Status |
| --- | --- | --- |
| 2.1.1 | LCP ≤ 2.5 s | 📈 (design for it: see ENGINEERING.md) |
| 2.1.2 | CLS ≤ 0.1 | 📈 |
| 2.1.3 | INP ≤ 200 ms | 📈 |
| — | Latest App Bridge loaded (needed for Web Vitals collection) | ✅ via `AppProvider` |
| 2.2 | Storefront: no Lighthouse drop > 10 pts | ✅ (app adds nothing to storefront) |

## 3. Integration with Shopify admin
| Item | Status |
| --- | --- |
| Embedded, latest App Bridge, primary workflows inside admin | ✅ |
| Sign-up with Shopify credentials only (no separate account) | ✅ |
| Simplified monitoring / reporting on the homepage | 🔄 (feed health exists; redesign in Phase 1) |
| Third-party connection settings (Google) kept inside the app | ❌ (Phase 2: Google connect) |

## 4. Design
| Item | Status |
| --- | --- |
| Looks and behaves like the admin: Polaris components, admin buttons, cards, spacing, font, background | 🔄 |
| No flicker / layout shift while loading | ❌ (skeletons in Phase 1) |
| Every sub-page has a back button to its parent | ❌ |
| WCAG 2.1 AA contrast | 🔄 |
| Mobile-friendly, works in Shopify mobile app | ❌ not tested |
| Homepage: status, metrics, clear CTAs, onboarding | 🔄 |
| Contextual save bar for forms | ❌ |
| No pop-ups or nagging on open; no misleading or high-pressure UI | ✅ |

## App Store basics (must pass before BFS)
| Item | Status |
| --- | --- |
| Mandatory privacy webhooks, working | ✅ |
| Minimal scopes (`read_products`; `read_markets`, `read_orders`, `read_translations` + `read_locales` optional, asked by button) | ✅ |
| Protected customer data level 1 requested in Dev Dashboard (orders, for Analytics > Sales) | ⬜ |
| No API deprecated within 90 days (`ProductVariant.barcode` / `.image` replaced by `barcodes` / `media`, 2026-12-14) | ✅ |
| Billing through Shopify | ❌ |
| Privacy policy page `/privacy` (needs `COMPANY_NAME` + `SUPPORT_EMAIL` set on the live server; enter the URL in the Dev Dashboard) | 🟡 |
| Support contact + help docs (in-app Help page exists) | 🟡 |
| No dead-end "Coming soon" Google buttons (`GOOGLE_CONNECT_ENABLED = false`) | ✅ |
| Landing page (`/`) has real copy, no template text | ✅ |
| Review screencast in English, test instructions | ❌ |
