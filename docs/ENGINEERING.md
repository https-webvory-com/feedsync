# Engineering standards

## Folder structure (target)

```text
app/
├── routes/              # Thin: loader, action, compose feature components. No business logic.
├── features/<name>/     # One folder per area (dashboard, products, rules, settings, onboarding…)
│   ├── *.tsx            # UI for that area
│   ├── *.server.ts      # Server code used only by that area's routes
│   └── index.ts         # Public exports of the feature
├── components/          # Shared, domain-free UI (MetricCard, CopyField, EmptyState…)
├── lib/
│   ├── feed/            # Pure feed logic: no I/O, easy to test
│   ├── shopify/         # Admin GraphQL queries and fetchers (*.server.ts)
│   └── *.server.ts      # Other server services (db access, jobs)
├── db.server.ts
└── shopify.server.ts
docs/                    # Project handbook (read START_HERE.md first)
prisma/                  # Schema + migrations
```

Rules:
- A file does one thing; name says what. Components `PascalCase.tsx`, modules `camelCase.ts`.
- Anything touching secrets, DB or Admin API ends in `.server.ts`.
- New areas go in `features/`, not in `routes/`.
- Moves to this structure happen while we touch an area, not as a big-bang refactor.

## Performance rules (BFS: LCP ≤ 2.5s, CLS ≤ 0.1, INP ≤ 200ms)
1. **Loaders read the database, not Shopify.** Shopify data is synced into the DB
   (webhooks + background jobs); pages render from the DB.
2. **Never generate a feed inside a page request.** Use `startSync(shop)` (background, one per
   shop); pages read `getFeedSummary(shop)` and poll with `useSyncPolling` while syncing.
   Large data is stored gzip-compressed (`itemsGz`, `xmlGz`) and never logged.
3. **Paginate on the server.** Never send thousands of rows to the browser.
4. **No layout shift:** reserve space with skeletons; show cached numbers immediately.
5. **Small client bundle:** Polaris web components only; no UI kits, no chart library unless
   needed (then load it lazily on that page).
6. **Fast interactions:** optimistic UI for toggles and saves; debounce search inputs.
7. Large catalogs use the Bulk Operations API.

## Code standards
- TypeScript strict; no `any`. Type every GraphQL response.
- Validate every GraphQL operation and Polaris component with the Shopify dev MCP.
- Prisma schema changes only through `prisma migrate dev` (never `db push`).
- Handle errors: user-facing message in the UI, details in server logs.
- Checks before finishing any work: `npm run typecheck && npm run lint && npm run build`.
