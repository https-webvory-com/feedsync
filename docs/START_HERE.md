# START HERE — FeedSync project handbook

Read this file first in every session, before touching code. It says what the app is,
how we work, where everything lives, and what to do next.

## What we are building

**FeedSync**: an embedded Shopify app that turns a store's products into a Google
Merchant Center feed, checks feed health, and lets merchants fix problems with filters
and rules, all without leaving the Shopify admin.

**Goals, in order:**
1. Live on the Shopify App Store, fast and stable.
2. Earn the **Built for Shopify (BFS)** badge. See [BUILT_FOR_SHOPIFY.md](./BUILT_FOR_SHOPIFY.md).
3. Match the competitor's functionality, then beat it with extra features.
   See [FEATURE_RESEARCH.md](./FEATURE_RESEARCH.md).
4. A premium admin: polished, interactive, easy to understand.

## How we work (rules)

1. **Docs first, docs after.** Read this folder before work; record every completed
   piece of work in [PROGRESS.md](./PROGRESS.md) and every lasting decision in
   [DECISIONS.md](./DECISIONS.md) in the same session.
2. **Phase by phase.** We follow [ROADMAP.md](./ROADMAP.md). Current phase is marked there.
3. **Copy functionality, never the look.** From the competitor we take *what it does*,
   never its layout, wording, screenshots, icons, brand or names.
4. **Premium = Shopify-native, done very well.** BFS rejects custom button colours,
   dark backgrounds, odd fonts and non-admin spacing. Premium comes from clarity, speed,
   helpful empty states, good copy and smooth interactions. See [UI_GUIDE.md](./UI_GUIDE.md).
5. **Speed is a feature.** Every page must meet BFS Web Vitals (LCP ≤ 2.5s, CLS ≤ 0.1,
   INP ≤ 200ms). Rules in [ENGINEERING.md](./ENGINEERING.md).
6. **Every change passes** `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`.
   Add or update tests (`*.test.ts` next to the code) for any feed logic you change.
7. Shopify API work uses the Shopify AI Toolkit (dev MCP): search docs, validate every
   GraphQL operation and Polaris component.

## Document map

| File | What it holds |
| --- | --- |
| [START_HERE.md](./START_HERE.md) | This handbook |
| [ROADMAP.md](./ROADMAP.md) | Phases, current phase, what is next |
| [PROGRESS.md](./PROGRESS.md) | Log of completed work and checks |
| [DECISIONS.md](./DECISIONS.md) | Why we chose what we chose |
| [BUILT_FOR_SHOPIFY.md](./BUILT_FOR_SHOPIFY.md) | BFS + App Store checklist with status |
| [FEATURE_RESEARCH.md](./FEATURE_RESEARCH.md) | Competitor features and our extra ideas |
| [ENGINEERING.md](./ENGINEERING.md) | Folder structure, code standards, performance rules |
| [UI_GUIDE.md](./UI_GUIDE.md) | Design system and page patterns |
| [README.md](./README.md) | Architecture overview |

## Tech stack

React Router v7 · Shopify App Bridge · Polaris web components (`<s-*>`) · Prisma ·
Postgres (local: `docker compose up -d`, then `DATABASE_URL` in `.env`) · Admin GraphQL API 2026-10.

## Commands

| Command | Use |
| --- | --- |
| `npm run dev` | Run the app on a dev store (Shopify CLI tunnel) |
| `npm test` (`npm run test:watch`) | Automated tests (Vitest, 194, ~2s, no Shopify needed) |
| `npm run typecheck` / `npm run lint` / `npm run build` | Required checks |
| `npx prisma migrate dev --name <change>` | Schema change (never use `db push`) |
| `npm run deploy` | Push app config (scopes, webhooks) to Shopify |
| push to `main` | Checks, then deploys the app to the live server ([DEPLOY.md](./DEPLOY.md)) |

## Open questions

- Which competitor app do we follow? (Owner to provide the App Store link.)
- `shopify.app.all-in-one-multipixels.toml` in the root belongs to a different app.
  Keep it here or move it out?
