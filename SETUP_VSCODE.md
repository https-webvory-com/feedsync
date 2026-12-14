# VS Code par setup (Windows)

Ye project **feedsync** Shopify app hai. Ye Google Shopping feed banati hai aur Shopify dev store par chalti hai.

## Pehle se chahiye
- Node.js 22.15 ya usse upar (abhi 22.12 par kaam karta hai, par upgrade kar lo)
- VS Code
- Shopify Partner account, aur uska dev store (collection-filter-pro)
- Git (optional)

## Step 1: Folder kholo
1. Ye zip file extract karo (jaise `C:\dev\feedsync`).
2. VS Code kholo → **File → Open Folder** → `feedapp` folder chuno.

## Step 2: Terminal kholo
VS Code me **Terminal → New Terminal** (Ctrl + `).
Terminal PowerShell hona chahiye.

## Step 3: Dependencies install karo
```powershell
npm install
```

## Step 4: Database banao
App ab **Postgres** use karti hai. Docker Desktop chalu karke:
```powershell
docker compose up -d
```
Phir `.env` me ye line daalo:
```
DATABASE_URL=postgresql://feedsync:feedsync@localhost:5432/feedsync
```
Phir tables banao:
```powershell
npx prisma migrate deploy
```

## Step 5: Shopify me login aur app chalao
```powershell
npx shopify app dev
```
Ye karega:
1. Browser me Shopify login maangega. Apne Partner account se login karo.
2. Organization poochega: **⭐All in One MultiPixels⭐** chuno.
3. App poochega: **No, connect to existing app** → **feedsync** chuno.
4. Store poochega: **Collection-Filter-Pro** chuno.
5. Terminal me `Using URL:` line dekho. `trycloudflare.com` wala URL hona chahiye.

## Step 6: App install karo
1. Terminal me Preview URL copy karo (`https://admin.shopify.com/store/...`).
2. Browser me kholo, **Install** dabao.
3. Shopify Admin me app **Google feed** naam se khulegi.

## Dhyan dene wali baatein
- `shopify.app.toml` ko chhedne se pehle `npx shopify app dev` ek baar chala lena. CLI isme feedsync ki settings bharta hai.
- `application_url` me jo URL hai, wo har run par badal sakta hai. CLI use khud update karta hai, isliye haath se mat badlo.
- Dev server band karne ke liye terminal me **Ctrl + C**.
- Scopes sirf `read_products` hain. Agar CLI kuch aur likhe to `shopify.app.toml` check karo.

## Files ka kaam
| Path | Kaam |
|---|---|
| `app/lib/feed/` | Feed engine (mapping, rules, health score, XML) |
| `app/lib/products.server.ts` | Shopify se products fetch |
| `app/routes/app._index.tsx` | Dashboard |
| `app/routes/feeds.$token[.]xml.tsx` | Google ke liye public feed URL |
| `app/routes/webhooks.*.tsx` | Shopify webhooks (compliance aur uninstall) |
| `prisma/schema.prisma` | Database tables |

## Common error
- **404 Admin me:** dev server band karke `npx shopify app dev` dobara chalao, aur check karo ki `Using URL` tunnel wala hai.
- **`Another shopify app dev is already running`:** `taskkill /PID <number> /F` chalao, PID error me likha hoga.
- **`Valid URL is required`:** `shopify.app.toml` me `application_url` ko valid `https://` URL do.
