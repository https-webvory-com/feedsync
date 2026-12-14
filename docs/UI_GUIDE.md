# UI Design & Polaris Web Components Guide

## Design direction (owner, 2026-12-11)
Premium, interactive, colourful — **inside Polaris**, so the BFS badge stays possible.

Colour comes from:
- Status tones on icons and badges: `success` (green), `warning` (yellow), `critical` (red), `info` (blue), `neutral`.
- Every status has one fixed colour + icon everywhere (table below).
- Charts and illustrations (later phases).

Never: custom button colours, coloured page backgrounds, gradients, custom fonts, dark mode
overrides. BFS 4.1.1 rejects these.

Premium comes from: counts that double as filters, instant feedback (toasts, loading
states), removable filter chips, thumbnails, plain-language "what to fix" text,
URL-backed state (shareable, back button works), empty states with a next action.

## Design layer (`app/styles/app.css` + `app/components/ui.tsx`)
Our own colour, depth and motion on top of Polaris. Loaded once in `app/root.tsx`.

| Component | Use |
| --- | --- |
| `StatCard` / `StatGrid` | Colourful KPI card: icon tile, big number, % chip, accent strip that grows on hover, lift + shadow on hover. Link (`to`), toggle (`onClick`) or static. |
| `HealthRing` | Animated donut chart of statuses with a big number in the centre |
| `StatusBar` | Multi-colour bar + clickable legend |
| `IconTile` | Soft colour square behind a Polaris icon; tilts on hover |
| `Meter` | Thin animated progress bar |
| `.fs-row` list | Hoverable rows with slide + chevron (Top fixes) |
| `.fs-step` | Setup steps; done steps pop in green |
| `.fs-tab` (`ViewTabs`) | Products view tabs: coloured count pill, 2px tone underline grows on hover/selected |
| `.fs-live` | Small green dot next to "Synced from Shopify"; blue and blinking while syncing |
| `Dropdown` (`components/Dropdown.tsx`) | Use instead of `s-select` everywhere: field-style trigger, option list with hover + check, search when > 8 options |
| `.fs-sticky` | Pinned control bar (tabs + search + filters) above a table card |
| `SettingsCard` | Settings block: colour icon, heading, one short line, Learn more or one action button, then controls |
| `ChoiceCards` / `SwitchRow` (`features/settings/controls.tsx`) | Radio cards and switch rows with icon; selection takes the option colour |
| `SettingsNav` | Sticky menu of settings pages: colour icons, card-style active item, unsaved dots |
| `ConnectGoogleModal` | Shared "Connect Google" explainer. Every Google-only control opens it (`commandFor="connect-google-modal"`) |

Tones: `success` green · `warning` yellow · `critical` red · `info` blue · `magic` purple · `neutral` grey.
Keep it light (owner, 2026-12-11): radius 8px (6px small), shadows barely visible
(`--fs-shadow`, `--fs-shadow-hover`), hover moves at most 1–2px, scale at most 1.05,
accent strip 2px. Small, quiet interactions over big effects.
Polaris card and banner shadows are lightened through `--p-shadow-container-f4125` and
`--p-shadow-banner-*` in `app.css` (2.0: `-6e076`; 1.x `-f4125` kept). The suffix is tied to the
Polaris build; re-check it (search the Polaris bundle for `--p-shadow-container-`) after a Polaris upgrade.
Hover everywhere: smooth 220 ms transition (`--fs-ease`) and a light shadow (`--fs-shadow-hover`).
Page-level Polaris cards and banners get the hover shadow too (host-element CSS in `app.css`);
large cards never move, small cards lift 1px.
Motion: 150–250 ms hover, 400–900 ms entrance (rise, grow, ring draw), staggered cards;
all motion is off under `prefers-reduced-motion`. Animate only `transform`/`opacity` (no layout shift).
Our own design, never a copy of the competitor (owner, 2026-12-11): every screen uses the
dashboard look (colour icon tiles, stat cards, tone highlights, small hover motion) but keeps text
short — one line per card, no previews, timelines or explainer boxes.
Hover inside cards (owner, 2026-12-11): small inner cards (country, option, switch, dropdown) only
darken their border and tint the background — no shadow, no lift, no coloured side strips.
Sticky: a sticky element must not sit inside `s-section`/`s-stack` (they clip); use plain divs.
Buttons: Polaris `s-button` keeps its admin shape (BFS). Our own controls use 8px radius.
Rules: never restyle Polaris buttons, page background or fonts; every clickable thing needs a
visible focus ring; never rely on hover alone to show information.

## Page width
Every screen uses `<s-page inlineSize="large">` (full width; owner's preference 2026-12-11).

## Status system
| Status | Colour (tone) | Icon | Meaning |
| --- | --- | --- | --- |
| Ready | success | `check-circle` | No errors, score ≥ 80 |
| Needs attention | warning | `alert-triangle` | No errors, score < 80 |
| Blocked | critical | `alert-circle` | Has errors Google rejects |
| Excluded | neutral | `hide` | On the merchant's blocklist |

Source of truth: `app/features/products/productQuery.ts` (`STATUS_META`, `itemStatus`).

Google-only data (performance, approval statuses, markets) is never faked: show "—" or a
disabled-looking option and open `ConnectGoogleModal` until the Google connection exists.

## Polaris version
**Polaris 2** (since 2026-12-14): `app/polaris.ts` holds the URL (`polaris-2.js`, latest 2.x), used by
`shopifyApp({ polarisUrl })` (preload header), `AppProvider polarisUrl` and the login page; keep all
three the same. Types: `@shopify/polaris-types` 2.0.0. Polaris 2 looks the same as 1.x in today's admin
and takes the new look (Inter-style ShopifyInter font, pill buttons, headings above cards) in the
updated admin. Check both appearances (dev store with feature preview `new_admin_design`).
Private `--p-*` variables change suffix per release (1.x `-f4125`, 2.0 `-6e076`).

FeedSync uses **Shopify Polaris Web Components (`<s-*>`)** provided by `@shopify/shopify-app-react-router` and typed via `@shopify/polaris-types`.

## Core Layout Pattern

Every page route uses `<s-page heading="...">` with:
- Optional `<s-button slot="primary-action" ...>` or `<s-button slot="secondary-actions" ...>`
- Main content using `<s-section heading="...">`
- Optional right-hand aside using `<s-section slot="aside" heading="...">`
- Responsive multi-column grids using `<s-grid gridTemplateColumns="repeat(auto-fit, minmax(180px, 1fr))" gap="base">`

## Score Tone Convention

| Score Range | Tone | Meaning |
| --- | --- | --- |
| `>= 80` | `success` | Ready for Google Merchant Center |
| `50 - 79` | `warning` | Needs optimization (missing optional/recommended fields) |
| `< 50` | `critical` | Has critical errors or multiple missing attributes |

## Navigation (`app/routes/app.tsx`)

Screens are designed from scratch, one at a time (ROADMAP Phase 1).
- `/app` — **Home** ✅ setup guide (`.fs-ob-*`, steps tick themselves off), health ring hero, KPI cards, Top fixes
- `/app/products` — **Products** ✅ new design (colourful status cards)
- `/app/channels` — **Channels** ✅ marketplace cards (`.fs-ch-*`: letter-mark tiles, country chips,
  URL rows), channel page with save bar and sticky setup steps, custom feeds list with modals
- `/app/products/:id` — **Product detail** ✅ ring + status bar header, What to fix rows, variant list +
  Google preview + attribute table (`.fs-pd-*`)
- `/app/help` — **Help** ✅ search + topic chips, collapsible topics (`.fs-help-*`), answers with
  steps and an in-app link, Ask us modal. Nav order: Home, Products, Analytics, Channels, Settings, Help
- `/app/analytics` — **Analytics** ✅ Google performance (locked until connected) + feed insights cards
  (`.fs-an-*` styles: inner cards with border-only hover, price bars with hover/focus readout)
- Rules, Feed setup — to be designed

## Small rules (2026-12-11)
- Dropdown panels: thin, light scrollbar (`scrollbar-width: thin`, `#d4d4d4` thumb).
- Brand-logo buttons (`ShopifySyncButton`, `.fs-btn`) look like Polaris secondary buttons, 8px radius.
- Loading: use the page skeleton (`components/skeletons.tsx`), shaped like the real layout. A new
  page with a slow loader gets its own skeleton in `skeletonFor()`. No spinners for page loads.
- No sideways jump between short and long pages: `html { scrollbar-gutter: stable; }` keeps the
  scrollbar's space reserved. Long text in option cards wraps (`overflow-wrap: anywhere`).
- Summary cards on Settings use `<StatGrid compact>`: one row (40px icon, label over a 20px value,
  about 80px tall); the hint shows as a tooltip. Dashboard pages (Home, Products) keep full cards.
- Long work (sync): show `SyncProgressBar` (`components/sync.tsx`): step on the left, percent on the
  right, 8px blue→purple fill that eases and shines. Never a bare spinner for anything over a few seconds.
