#!/usr/bin/env bash
# Called by cron every 15 minutes (installed by setup-server.sh).
# Publishes schedules that are due and creates their voyages.
cd "$(dirname "$0")/.."

SECRET=$(grep -E '^CRON_SECRET=' .env | head -1 | cut -d= -f2- | tr -d "\"' \r")
if [ -z "$SECRET" ]; then
  echo "$(date -u +%FT%TZ) CRON_SECRET missing in .env" >> "$HOME/dean-cron.log"
  exit 1
fi

curl -fsS -m 60 \
  -H "Authorization: Bearer $SECRET" \
  http://127.0.0.1:3000/api/cron/launch-schedules > /dev/null \
  || echo "$(date -u +%FT%TZ) launch-schedules call failed" >> "$HOME/dean-cron.log"
