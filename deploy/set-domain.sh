#!/usr/bin/env bash
# ============================================================
# Connect your domain to an already-running server.
# Do this AFTER the domain's A record points at the server's IP.
#     sudo bash deploy/set-domain.sh yourdomain.com
# Then rebuild so the new URL is picked up:
#     bash deploy/deploy.sh
# ============================================================
set -euo pipefail

DOMAIN="${1:?Usage: sudo bash deploy/set-domain.sh yourdomain.com}"
APP_USER="${SUDO_USER:-ubuntu}"
APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"

if [ "$(id -u)" -ne 0 ]; then
  echo "Run this with sudo: sudo bash deploy/set-domain.sh $DOMAIN"
  exit 1
fi

cat > /etc/caddy/Caddyfile <<CADDY
$DOMAIN {
    encode gzip
    reverse_proxy 127.0.0.1:3000
}
CADDY
systemctl reload caddy || systemctl restart caddy

# Update the public URLs in .env (as the normal user so file ownership stays correct)
sudo -u "$APP_USER" sed -i \
  -e "s|^NEXT_PUBLIC_SITE_URL=.*|NEXT_PUBLIC_SITE_URL=https://$DOMAIN|" \
  -e "s|^NEXT_PUBLIC_APP_URL=.*|NEXT_PUBLIC_APP_URL=https://$DOMAIN|" \
  "$APP_DIR/.env"

echo
echo "Caddy now serves https://$DOMAIN and .env URLs are updated."
echo "Now run:  bash deploy/deploy.sh      (rebuilds with the new URL)"
echo
echo "Then finish these (all need the domain):"
echo "  1. Stripe  -> add webhook https://$DOMAIN/api/stripe/webhook (event: checkout.session.completed),"
echo "                put the whsec_ in .env as STRIPE_WEBHOOK_SECRET, then: pm2 restart dean-shipping"
echo "  2. Firebase -> Authentication -> Settings -> Authorized domains -> add $DOMAIN"
echo "  3. SES      -> verify the domain (DKIM records) and update EMAIL_FROM in .env"
