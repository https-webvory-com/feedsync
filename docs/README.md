# FeedSync — Shopify Google Feed App

FeedSync is an embedded Shopify app built with **React Router v7**, **Prisma (Postgres)**, **Shopify App Bridge**, and **Polaris Web Components (`<s-*>`)**. It transforms Shopify products/variants into a Google Merchant Center XML/TSV feed, scores feed health (0–100), and lets merchants filter products and apply optimization rules.

> **For future sessions:** Start with [`docs/START_HERE.md`](./START_HERE.md). It links every other doc.

---

## Folder Structure (current)

```text
app/
├── routes/
│   ├── app.tsx                 # Embedded app shell + <s-app-nav>
│   ├── app._index.tsx          # /app — Home dashboard (new design)
│   ├── app.products.tsx        # /app/products — Products screen (new design)
│   ├── feeds.$token[.]xml.tsx  # Public XML feed for Google Merchant Center
│   └── webhooks.*.tsx          # Shopify webhooks
├── features/
│   ├── home/                   # Home: hero, top fixes, setup guide
│   └── products/               # Products screen: status cards, index table, query logic
├── components/                 # Shared UI: ui.tsx (StatCard, HealthRing, StatusBar, Meter, IconTile), EmptyState, ScoreBadge
├── styles/app.css              # Design layer: colours, hover, animation
├── lib/
│   ├── feed/                   # Feed engine: map, filter, rules, health, XML (pure)
│   ├── feed.server.ts          # Feed generation, snapshot, cache, blocklist
│   ├── products.server.ts      # Admin GraphQL fetchers
│   └── format.ts               # Price and thumbnail helpers
├── db.server.ts · shopify.server.ts · root.tsx
docs/                           # Project handbook — start with START_HERE.md
prisma/                         # Schema + migrations
```

Target structure and rules: [ENGINEERING.md](./ENGINEERING.md).
