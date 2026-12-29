# Deploying Saarthi

Target: a single Contabo VPS (`31.220.93.223`) serving every VorldX Saarthi
website.

## Shape

| Address | What it is | Built from | Published to |
|---|---|---|---|
| `vorldxsaarthi.com` | The Saarthi landing page | `apps/site` | `/var/www/saarthi/site` |
| `vahak.vorldxsaarthi.com` `/` | The public page of Vahak | `apps/site` | `/var/www/saarthi/site` |
| `vahak.vorldxsaarthi.com` everything else | The app | `apps/web` | `/var/www/saarthi/vahak` |

Both addresses also answer `/api`, `/ws`, `/video`, `/video-bridge` and
`/health`. A browser on Vahak calls the API on its own address, so there is no
CORS preflight and no cross-site cookie. The released Android apps, the ESP32
cameras and the payment webhook keep calling `vorldxsaarthi.com`.

```
   vorldxsaarthi.com          vahak.vorldxsaarthi.com
           │                             │
           └──────────────┬──────────────┘
                   ┌──────▼──────┐
                   │    nginx    │  :80 → :443, Let's Encrypt
                   └──────┬──────┘
       ┌──────────────────┼──────────────────┐
       │                  │                  │
  static pages        /api/v1/*         /ws, /ws/device
 /var/www/saarthi         │                  │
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
| `tls.sh` | Certificates for every address, and their renewal. Idempotent. |
| `lib/nginx.sh` | The list of product websites, and installing their nginx files. Used by both scripts. |
| `nginx/<host>.conf` | One file per website. |
| `nginx/snippets/` | The parts the websites share: the API proxy, TLS policy, headers, and the pages each one serves. Installed as `/etc/nginx/snippets/saarthi-*.conf`. |
| `systemd/saarthi-api.service` | Service unit with a hardened sandbox. |
| `video-gateway.sh` | Optional: installs the pinned MediaMTX video gateway and Docker (for the video bridge), and opens the media port. Idempotent. |
| `systemd/saarthi-video.service` | The video gateway's unit, installed by `deploy.sh` once MediaMTX is present. |
| `systemd/saarthi-video-bridge.service` | The video bridge's unit (ESP32-CAM), run from its Docker image, which `deploy.sh` builds on the server once MediaMTX and Docker are present. |

## First deploy

```bash
# 1. Provision (once)
SAARTHI_DB_PASSWORD='...' bash /opt/saarthi/deploy/provision.sh

# 2. Put .env at /opt/saarthi/.env  (NODE_ENV=production, DEMO_MODE=false)
#    API_URL=https://vorldxsaarthi.com
#    FRONTEND_URL=https://vahak.vorldxsaarthi.com
#    CORS_ORIGINS=https://vahak.vorldxsaarthi.com,https://vorldxsaarthi.com
#    WEBAUTHN_RP_ID=vorldxsaarthi.com
#    Emailed links and QR codes are built on FRONTEND_URL; the API refuses to
#    start with it on localhost.
#    Set SMTP_USER / SMTP_PASSWORD / EMAIL_FROM for password-reset email.

# 3. Build and release
bash /opt/saarthi/deploy/deploy.sh

# 4. Certificates, once the DNS of every address points here
CERTBOT_EMAIL='you@example.com' bash /opt/saarthi/deploy/tls.sh
```

## Moving the app to vahak.vorldxsaarthi.com

For the server that already runs the app on `vorldxsaarthi.com`. The main
address does not change until step 4, and nothing is deleted.

```bash
cd /opt/saarthi

# 1. The new code. Not `deploy.sh --pull` this once: the script already on the
#    server does not know the new files.
git fetch origin && git reset --hard origin/main

# 2. In .env, let the new address call the API and keep passkeys working:
#    CORS_ORIGINS=https://vahak.vorldxsaarthi.com,https://vorldxsaarthi.com
#    WEBAUTHN_RP_ID=vorldxsaarthi.com

# 3. Certificate, then release. Check https://vahak.vorldxsaarthi.com, sign in.
bash deploy/tls.sh
bash deploy/deploy.sh

# 4. When Vahak is right, switch the main address. In .env:
#    SAARTHI_SITE_SPLIT=true
#    FRONTEND_URL=https://vahak.vorldxsaarthi.com
bash deploy/deploy.sh
```

People sign in once more on the new address, because a sign-in belongs to the
address it was made on. Printed QR codes, referral links, live rides and
bookmarks keep working: the main address sends them on.

To go back, remove `SAARTHI_SITE_SPLIT`, put `FRONTEND_URL` back and run
`deploy.sh`. The main address then shows the app from
`/var/www/saarthi/web`, the last build from before the move.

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

Cameras too small for WebRTC, such as the ESP32-CAM, go through the video
bridge (`saarthi-video-bridge.service`, `apps/video-bridge`) instead. The camera
POSTs JPEG frames to `https://vorldxsaarthi.com/video-bridge/...`, nginx passes
the upload through to the bridge on loopback port 8890, and the ffmpeg in the bridge's Docker image
re-encodes it and publishes to MediaMTX over WHIP like any other camera. No
extra port is opened. nginx limits attempts per client address there, because
the bridge asks the API to authorise each one.

```bash
# 1. Install the gateway and Docker, and open port 8189
#    (once; re-run to upgrade)
bash /opt/saarthi/deploy/video-gateway.sh

# 2. In /opt/saarthi/.env
VIDEO_PROVIDER=device
VIDEO_GATEWAY_URL=https://vorldxsaarthi.com/video
VIDEO_GATEWAY_SECRET=...   # node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"

# 3. Release: starts saarthi-video, builds the bridge image on the server and starts
#    saarthi-video-bridge, and restarts the API with the new settings
bash /opt/saarthi/deploy/deploy.sh

systemctl status saarthi-video saarthi-video-bridge
journalctl -u saarthi-video -f
journalctl -u saarthi-video-bridge -f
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
