# Deploying Saarthi

Target: a single Contabo VPS (`31.220.93.223`) serving `vorldxsaarthi.com`.

## Shape

Everything is served from one origin, which is what the app is written for. With
`VITE_API_URL` blank the browser calls relative `/api` and `/ws` paths, so there
is no CORS preflight, no cross-site cookie, and the same build works from a
phone or any other host.

```
                    vorldxsaarthi.com
                           │
                    ┌──────▼──────┐
                    │    nginx    │  :80 → :443, Let's Encrypt
                    └──────┬──────┘
        ┌──────────────────┼──────────────────┐
        │                  │                  │
   /  (SPA)           /api/v1/*          /ws, /ws/device
/var/www/saarthi/web       │                  │
                    ┌──────▼──────────────────▼──────┐
                    │  saarthi-api.service (systemd) │
                    │  node apps/api/dist/main.js    │
                    │  127.0.0.1:4000, user 'saarthi'│
                    └──────┬───────────┬─────────────┘
                           │           │
                  PostgreSQL 17    Redis 7      /var/lib/saarthi/storage
                   (loopback)      (loopback)   (documents + media)
```

The API deliberately does not serve the SPA — see the comment in
`apps/api/src/server/app.ts`. nginx is the static host.

## Files

| Path | Purpose |
|---|---|
| `provision.sh` | One-time server setup: packages, Node, Postgres, Redis, nginx, ufw, swap. Idempotent. |
| `deploy.sh` | Build and release. Idempotent. `--pull` fetches `origin/main` first. |
| `nginx/vorldxsaarthi.com.conf` | TLS termination, SPA, API proxy, WebSocket upgrade, video gateway proxy. |
| `systemd/saarthi-api.service` | Service unit with a hardened sandbox. |
| `video-gateway.sh` | Optional: installs the pinned MediaMTX video gateway and opens its media port. Idempotent. |
| `systemd/saarthi-video.service` | The video gateway's unit, installed by `deploy.sh` once MediaMTX is present. |

## First deploy

```bash
# 1. Provision (once)
SAARTHI_DB_PASSWORD='...' bash /opt/saarthi/deploy/provision.sh

# 2. Put .env at /opt/saarthi/.env  (NODE_ENV=production, DEMO_MODE=false)
#    One origin serves everything, so FRONTEND_URL and API_URL are both
#    https://vorldxsaarthi.com. Emailed links and QR codes are built on
#    FRONTEND_URL; the API refuses to start with it on localhost.
#    Set SMTP_USER / SMTP_PASSWORD / EMAIL_FROM for password-reset email.

# 3. Certificate — needs DNS already pointing here
certbot certonly --webroot -w /var/www/certbot \
  -d vorldxsaarthi.com -d www.vorldxsaarthi.com \
  --agree-tos -m you@example.com --no-eff-email

# 4. Build and release
bash /opt/saarthi/deploy/deploy.sh
```

## Subsequent releases

```bash
bash /opt/saarthi/deploy/deploy.sh --pull
```

## Operating

```bash
systemctl status saarthi-api
journalctl -u saarthi-api -f
curl -s https://vorldxsaarthi.com/health | jq .
```

Readiness is `/health/ready` (checks the database); liveness is `/health/live`.

## Live video

Live camera view runs through MediaMTX, which `saarthi-video.service` runs from
the repository's `docker/mediamtx.yml`. A phone publishes over WHIP and the
dashboard or the owner app watches over WHEP. Both go through nginx at
`/video/`, and MediaMTX asks the API to authorise every connection, so the
fleet's own permissions and access log govern who sees a camera.

The video itself does not pass through nginx. It flows straight to MediaMTX on
port 8189 (UDP, with TCP as a fallback). The server has a public address, so a
phone on mobile data connects out to it and no TURN relay is needed.

```bash
# 1. Install the gateway and open port 8189 (once; re-run to upgrade)
bash /opt/saarthi/deploy/video-gateway.sh

# 2. In /opt/saarthi/.env
VIDEO_PROVIDER=device
VIDEO_GATEWAY_URL=https://vorldxsaarthi.com/video
VIDEO_GATEWAY_SECRET=...   # node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"

# 3. Release: installs and starts saarthi-video, restarts the API with the new settings
bash /opt/saarthi/deploy/deploy.sh

systemctl status saarthi-video
journalctl -u saarthi-video -f
```

Nothing is recorded: recording is off in `docker/mediamtx.yml`.

## Backups

The database is the only thing that cannot be rebuilt from the repository, along
with `/var/lib/saarthi/storage`. Both need a real backup before this carries
production data — `pg_dump` on a timer plus an off-box copy at minimum.

## Known gaps in this deployment

These are properties of the application, not of the server setup:

1. **Email covers account links only; no SMS.** Password-reset and Saarthi Rahi
   set-password emails go out over SMTP once `SMTP_USER` and `SMTP_PASSWORD` are
   set. Without them no reset email is sent, and with `NODE_ENV=production` the
   reset token is not returned in the API response either, so a forgotten
   password needs an operator with database access. Alert notifications are a
   separate path: `NOTIFICATION_PROVIDER=production` has no implementation —
   only `LocalNotificationProvider` exists — so in-app notifications work and
   alert email and SMS are written to an outbox instead of being sent.
2. **Payment gateway.** Cashfree: set `PAYMENT_PROVIDER=cashfree`, `CASHFREE_ENV=production`,
   the live `CASHFREE_APP_ID` / `CASHFREE_SECRET_KEY`, and `CASHFREE_WEBHOOK_URL` (HTTPS URL of
   `/api/v1/webhooks/cashfree`, also registered on the Cashfree dashboard for Payments and
   Subscriptions, webhook version 2026-01-01).
3. **Live video needs the gateway.** Until [Live video](#live-video) is set up,
   `VIDEO_PROVIDER=none`, so live camera view is off and the UI says so.
4. **Demo mode is off**, as production requires. The GPS simulator, mock
   devices and self-service verification approval are unavailable; tracking must
   come from real posts to `POST /api/v1/tracking/locations`.
