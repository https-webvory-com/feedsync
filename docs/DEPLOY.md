# Deploying FeedSync (auto deploy on push to `main`)

Every push to `main` runs `.github/workflows/deploy.yml`:

1. **Check** (GitHub's machine): install, run the Prisma migrations on a fresh Postgres, tests, typecheck,
   lint, build. If anything fails, nothing is deployed.
2. **Deploy** (your server, over SSH): `git fetch` + fast-forward `main`, then `scripts/deploy.sh`:
   `npm install` → `prisma generate` → `npm run build` → `prisma migrate deploy` → restart the app.
3. **Live check**: `https://feedsync.webvory.com/` and `/privacy` must answer 200, or the run fails.

Pull requests run step 1 only. To deploy without a push: Actions tab → "Check and deploy" → Run workflow.

## One-time server setup

The server runs the app from a git clone, with Node 22, its own `.env` and Postgres. No Docker.

1. **The app folder is a git clone of this repo** on branch `main`, and the server can `git fetch` from GitHub
   (for a private repo: add a read-only *deploy key* in GitHub → Settings → Deploy keys, using the server's
   public key). Test it on the server: `cd <app folder> && git fetch origin main`.
2. **No local changes in that folder.** Deploys use `git merge --ff-only`; if someone edited files on the
   server, the deploy stops instead of overwriting them. `.env` is ignored by git and is never touched.
3. **`.env` in the app folder** has at least:
   `SHOPIFY_API_KEY`, `SHOPIFY_API_SECRET`, `SHOPIFY_APP_URL`, `SCOPES`, `NODE_ENV=production`, `PORT`,
   `DATABASE_URL` (the real Postgres), `FREE_SHOPS`, `COMPANY_NAME`, `SUPPORT_EMAIL`, and the `GOOGLE_*` values.
   See `.env.example`.
4. **The app runs under a process manager** so it can be restarted. `scripts/deploy.sh` restarts it with,
   in this order:
   - the `DEPLOY_RESTART_CMD` secret, if set (for example `pm2 reload feedsync --update-env`);
   - otherwise `pm2 reload feedsync`, if a pm2 process named `feedsync` exists;
   - otherwise `sudo systemctl restart feedsync`, if a `feedsync` systemd service exists
     (the deploy user then needs passwordless sudo for that one command).

   First start with pm2, from the app folder: `pm2 start npm --name feedsync -- run start && pm2 save`.
5. **An SSH key for GitHub Actions.** On your own computer: `ssh-keygen -t ed25519 -f feedsync_deploy -N ""`.
   Add the contents of `feedsync_deploy.pub` to `~/.ssh/authorized_keys` of the deploy user on the server.

## GitHub secrets

GitHub → repo → Settings → Secrets and variables → Actions → New repository secret:

| Secret | Value |
| --- | --- |
| `DEPLOY_HOST` | Server IP or host name (now `177.7.59.175`) |
| `DEPLOY_USER` | The SSH user that owns the app folder |
| `DEPLOY_SSH_KEY` | The whole private key file `feedsync_deploy` (including the BEGIN/END lines) |
| `DEPLOY_PATH` | Absolute path of the app folder, e.g. `/var/www/feedsync` |
| `DEPLOY_PORT` | Optional, SSH port if not 22 |
| `DEPLOY_RESTART_CMD` | Optional, how to restart the app (see step 4) |

## Deploying by hand

On the server, in the app folder: `git pull && bash scripts/deploy.sh`.

## When a deploy fails

Open the failed run in the Actions tab; the failing step says what broke.
- **Check** failed: the code has a problem; fix it and push again. Nothing on the server changed.
- **Deploy** failed at `git merge --ff-only`: files were changed on the server; undo them there.
- **Deploy** failed at `prisma migrate deploy`: usually a wrong `DATABASE_URL` in the server's `.env`.
- **Live check** failed: the app did not start; look at `pm2 logs feedsync` (or `journalctl -u feedsync`).
