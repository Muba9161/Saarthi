#!/usr/bin/env bash
#
# Build and release Saarthi. Idempotent; safe to re-run.
#
#   bash deploy.sh            build what is already in /opt/saarthi and release
#   bash deploy.sh --pull     fetch origin/main first, then build and release
#
# The source tree is expected at /opt/saarthi with a populated .env beside the
# root package.json — config/env.ts walks up to the workspace package.json to
# find it, so the API and Vite read the same file.
set -euo pipefail

APP_DIR="/opt/saarthi"
DOMAIN="${SAARTHI_DOMAIN:-vorldxsaarthi.com}"
REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# shellcheck source=lib/nginx.sh
source "$REPO_DIR/deploy/lib/nginx.sh"

log()  { printf '\n\033[1;36m==> %s\033[0m\n' "$*"; }
fail() { printf '\n\033[1;31m!!  %s\033[0m\n' "$*" >&2; exit 1; }

[[ $EUID -eq 0 ]] || fail "Run as root."
cd "$APP_DIR" || fail "$APP_DIR does not exist — run provision.sh first."
[[ -f .env ]] || fail "$APP_DIR/.env is missing. Copy it across before deploying."

if [[ "${1:-}" == "--pull" ]]; then
  log "Fetching origin/main"
  git fetch --prune origin
  git reset --hard origin/main
  # The release may have changed this script too, so the new one takes over.
  exec bash "$APP_DIR/deploy/deploy.sh"
fi
echo "HEAD: $(git log --oneline -1 2>/dev/null || echo 'not a git checkout')"

log "Installing dependencies"
# `npm ci` from the committed lockfile, across all workspaces. Left root-owned
# on purpose: the service runs as 'saarthi' and only needs to read them, so a
# compromised process cannot rewrite its own dependency tree.
npm ci --no-audit --fund=false

log "Generating the Prisma client"
npm run db:generate

log "Building shared -> api -> web -> site"
# Vite's bundle is the memory-hungry step; the swapfile from provision.sh is
# what keeps this from being OOM-killed on a smaller instance.
NODE_OPTIONS="--max-old-space-size=3072" npm run build

[[ -f apps/api/dist/main.js ]]   || fail "API build produced no dist/main.js"
[[ -f apps/web/dist/index.html ]] || fail "Web build produced no dist/index.html"
for page in saarthi vahak; do
  [[ -f "apps/site/dist/$page/index.html" ]] || fail "Site build produced no dist/$page/index.html"
done

# The video bridge runs from its Docker image, built here from this checkout.
# Only where deploy/video-gateway.sh installed the gateway and Docker.
MEDIAMTX_BIN="/usr/local/bin/mediamtx"
bridge_enabled() { [[ -x "$MEDIAMTX_BIN" ]] && command -v docker >/dev/null 2>&1; }
if bridge_enabled; then
  log "Building the video bridge image"
  docker build --pull -q -f apps/video-bridge/Dockerfile -t saarthi-video-bridge "$APP_DIR"
  # The image this replaced, and its build layers, are no longer used.
  docker image prune -f >/dev/null
fi

log "Applying database migrations"
# 'migrate deploy' only ever applies committed migrations — it never generates
# one and never resets, which is why it and not 'migrate dev' belongs here.
npm run db:deploy

log "Seeding reference data (idempotent — roles, plans, entitlements)"
npm run db:seed

# Compress once here rather than on every request. nginx's gzip defaults to
# level 1, which costs roughly 15% more bytes than level 9 on this bundle and
# spends CPU re-deriving the same answer for every visitor. `gzip_static on`
# serves these files directly when the browser accepts gzip, and falls back to
# on-the-fly compression for anything without a .gz beside it.
log "Pre-compressing static assets"
find apps/web/dist apps/site/dist -type f \
  \( -name "*.js" -o -name "*.css" -o -name "*.svg" \
     -o -name "*.json" -o -name "*.html" -o -name "*.webmanifest" \) \
  -size +1k -exec gzip -9 -k -f {} +

log "Publishing the app and the public websites to ${SITE_ROOT}"
# $SITE_ROOT/web is not written any more: it keeps the last build from before
# the app moved to its own website (see nginx/snippets/main-pages-app.conf).
mkdir -p "$SITE_ROOT/vahak" "$SITE_ROOT/site"
# --delete removes asset hashes from previous builds. index.html is written
# last by rsync's default ordering, but the immutable /assets cache header means
# a stale index would pin browsers to files that no longer exist — so the whole
# tree is replaced in one pass.
rsync -a --delete apps/web/dist/ "$SITE_ROOT/vahak/"
rsync -a --delete apps/site/dist/ "$SITE_ROOT/site/"
chown -R www-data:www-data "$SITE_ROOT"

log "Installing nginx sites and systemd units"
install_nginx_sites
install -m 644 "$REPO_DIR/deploy/systemd/saarthi-api.service" /etc/systemd/system/saarthi-api.service
# The video gateway is optional: only a server where deploy/video-gateway.sh
# installed MediaMTX gets its unit, and the bridge's once Docker is there too.
if [[ -x "$MEDIAMTX_BIN" ]]; then
  install -m 644 "$REPO_DIR/deploy/systemd/saarthi-video.service" /etc/systemd/system/saarthi-video.service
fi
if bridge_enabled; then
  install -m 644 "$REPO_DIR/deploy/systemd/saarthi-video-bridge.service" /etc/systemd/system/saarthi-video-bridge.service
fi
systemctl daemon-reload

# The .env holds every secret the app has. Root writes it, the service reads it.
chown root:saarthi "$APP_DIR/.env"
chmod 640 "$APP_DIR/.env"

log "Restarting the API"
systemctl enable saarthi-api >/dev/null
systemctl restart saarthi-api

log "Waiting for readiness"
for i in $(seq 1 30); do
  if curl -fsS --max-time 3 http://127.0.0.1:4000/health/ready >/dev/null 2>&1; then
    echo "API ready after ${i}s"
    break
  fi
  [[ $i -eq 30 ]] && { journalctl -u saarthi-api -n 40 --no-pager; fail "API did not become ready"; }
  sleep 1
done

# After the API, because the gateway asks it to authorise every connection.
# Restarted so a changed docker/mediamtx.yml or unit takes effect; a stream
# that drops here reconnects the same way it does after the API restarts.
if [[ -x "$MEDIAMTX_BIN" ]]; then
  log "Restarting the video gateway"
  systemctl enable saarthi-video >/dev/null
  systemctl restart saarthi-video
  systemctl is-active --quiet saarthi-video \
    || { journalctl -u saarthi-video -n 40 --no-pager; fail "Video gateway did not start"; }
else
  echo "video gateway not installed (deploy/video-gateway.sh), skipping"
fi

# After the gateway it publishes to. A camera mid-stream is dropped and
# reconnects on its own, as it does when the link to the car blips.
if bridge_enabled; then
  log "Restarting the video bridge"
  systemctl enable saarthi-video-bridge >/dev/null
  systemctl restart saarthi-video-bridge
  for i in $(seq 1 30); do
    if curl -fsS --max-time 3 http://127.0.0.1:8890/health >/dev/null 2>&1; then
      echo "video bridge ready after ${i}s"
      break
    fi
    [[ $i -eq 30 ]] && { journalctl -u saarthi-video-bridge -n 40 --no-pager; fail "Video bridge did not start"; }
    sleep 1
  done
else
  echo "video bridge needs MediaMTX and Docker (deploy/video-gateway.sh), skipping"
fi

log "Reloading nginx"
nginx -t
systemctl reload nginx

log "Deployed"
curl -fsS http://127.0.0.1:4000/health | jq . 2>/dev/null || curl -fsS http://127.0.0.1:4000/health
