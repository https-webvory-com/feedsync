#!/usr/bin/env bash
# Runs on the live server, in the app folder, after the new code is pulled (GitHub Actions does both;
# by hand: git pull && bash scripts/deploy.sh). Reads the server's own .env; never prints it.
set -euo pipefail
cd "$(dirname "$0")/.."

echo "==> Deploying $(git rev-parse --short HEAD): $(git log -1 --pretty=%s)"

echo "==> Installing packages"
# Dev packages are needed to build. --legacy-peer-deps: see docs/PROGRESS.md section 55.
npm install --include=dev --legacy-peer-deps --no-audit --no-fund

echo "==> Prisma client"
npx prisma generate

echo "==> Building"
npm run build

echo "==> Database migrations (DATABASE_URL from .env)"
npx prisma migrate deploy

echo "==> Restarting the app"
if [ -n "${RESTART_CMD:-}" ]; then
  bash -c "$RESTART_CMD"
elif command -v pm2 >/dev/null 2>&1 && pm2 describe feedsync >/dev/null 2>&1; then
  pm2 reload feedsync --update-env
elif command -v systemctl >/dev/null 2>&1 && systemctl list-unit-files feedsync.service >/dev/null 2>&1 &&
  systemctl list-unit-files feedsync.service | grep -q feedsync; then
  sudo systemctl restart feedsync
else
  echo "No pm2 process named feedsync. Set SERVER_RESTART_CMD (docs/DEPLOY.md), e.g. 'pm2 reload <name> --update-env'." >&2
  command -v pm2 >/dev/null 2>&1 && pm2 list >&2
  exit 1
fi

echo "==> Done"
