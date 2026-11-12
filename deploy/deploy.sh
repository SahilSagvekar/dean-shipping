#!/usr/bin/env bash
# ============================================================
# Deploy / update the app.  Run from anywhere on the server:
#     bash deploy/deploy.sh          # normal update
#     bash deploy/deploy.sh --db     # also sync the database schema (first deploy, or after schema changes)
# ============================================================
set -euo pipefail
cd "$(dirname "$0")/.."

if [ ! -f .env ]; then
  echo "Missing .env in $(pwd). Copy deploy/env.production.example to .env and fill it in."
  exit 1
fi

echo "==> Pulling latest code"
git pull --ff-only

echo "==> Installing dependencies"
npm ci --no-audit --no-fund
npx prisma generate

if [ "${1:-}" = "--db" ]; then
  echo "==> Syncing database schema (prisma db push)"
  npx prisma db push
fi

echo "==> Building"
NODE_OPTIONS=--max-old-space-size=1536 npm run build

echo "==> (Re)starting app"
pm2 startOrReload deploy/ecosystem.config.js --update-env
pm2 save

echo "Done. Check status with: pm2 status   |   logs: pm2 logs dean-shipping"
