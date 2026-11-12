#!/usr/bin/env bash
# ============================================================
# One-time server setup for Dean's Shipping on Ubuntu 24.04 (EC2)
#
# Run ONCE, from inside the cloned repo, as the normal user with sudo:
#     sudo bash deploy/setup-server.sh              # no domain yet: serves plain HTTP on the server IP
#     sudo bash deploy/setup-server.sh yourdomain.com   # domain already pointing at this server: HTTPS
#
# Connecting the domain later:  sudo bash deploy/set-domain.sh yourdomain.com
#
# What it does:
#   1. Adds 2 GB swap (a 2 GB server needs it to run `next build`)
#   2. Installs Node.js 22, PM2 and Caddy (automatic HTTPS)
#   3. Points Caddy at the app on port 3000 for your domain
#   4. Makes PM2 start the app on reboot
#   5. Installs the 15-minute cron that launches due schedules
# ============================================================
set -euo pipefail

DOMAIN="${1:-}"
APP_USER="${SUDO_USER:-ubuntu}"
APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"

if [ "$(id -u)" -ne 0 ]; then
  echo "Run this with sudo: sudo bash deploy/setup-server.sh [yourdomain.com]"
  exit 1
fi

echo "==> [1/5] Swap"
if [ ! -f /swapfile ]; then
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
else
  echo "Swap already present, skipping."
fi

echo "==> [2/5] Node.js 22, PM2, Caddy"
apt-get update -y
apt-get install -y curl git ca-certificates gnupg debian-keyring debian-archive-keyring apt-transport-https build-essential

curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt-get install -y nodejs
npm install -g pm2

curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
apt-get update -y
apt-get install -y caddy

if [ -z "$DOMAIN" ]; then
  echo "==> [3/5] Caddy config: plain HTTP on the server IP (no domain yet)"
  SITE_ADDRESS=":80"
else
  echo "==> [3/5] Caddy config for $DOMAIN (HTTPS)"
  SITE_ADDRESS="$DOMAIN"
fi
cat > /etc/caddy/Caddyfile <<CADDY
$SITE_ADDRESS {
    encode gzip
    reverse_proxy 127.0.0.1:3000
}
CADDY
systemctl enable caddy
systemctl reload caddy || systemctl restart caddy

echo "==> [4/5] PM2 start on boot"
env PATH="$PATH:/usr/bin" pm2 startup systemd -u "$APP_USER" --hp "/home/$APP_USER"

echo "==> [5/5] Cron (launch schedules every 15 minutes)"
chmod +x "$APP_DIR"/deploy/*.sh
( crontab -u "$APP_USER" -l 2>/dev/null | grep -v 'cron-launch.sh' || true
  echo "*/15 * * * * $APP_DIR/deploy/cron-launch.sh" ) | crontab -u "$APP_USER" -

echo
echo "Server setup finished."
echo "Next: create $APP_DIR/.env (copy deploy/env.production.example), then run: bash deploy/deploy.sh --db"
