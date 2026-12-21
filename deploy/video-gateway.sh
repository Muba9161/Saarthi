#!/usr/bin/env bash
#
# Install the live-video gateway (MediaMTX) on the Saarthi server.
# Idempotent: safe to re-run.
#
#   bash /opt/saarthi/deploy/video-gateway.sh
#
# Installs a pinned, checksum-verified MediaMTX binary and Docker, and opens
# the WebRTC media port. deploy.sh installs and restarts
# systemd/saarthi-video.service on every deploy once MediaMTX is here, and
# builds the video bridge's image and runs systemd/saarthi-video-bridge.service
# once Docker is too. The API only issues tickets for the gateway once .env
# sets VIDEO_PROVIDER=device; see "Live video" in README.md.
set -euo pipefail

MEDIAMTX_VERSION="v1.22.1"
# SHA-256 of mediamtx_${MEDIAMTX_VERSION}_linux_amd64.tar.gz, as published in
# that release's checksums.sha256. A download that does not match is refused.
MEDIAMTX_SHA256="654fefeaefacec7af6b439ab918cddef24189111a50a6df23ee29aa0c0c31d13"
BIN="/usr/local/bin/mediamtx"

log()  { printf '\n\033[1;36m==> %s\033[0m\n' "$*"; }
fail() { printf '\n\033[1;31m!!  %s\033[0m\n' "$*" >&2; exit 1; }

[[ $EUID -eq 0 ]] || fail "Run as root."
[[ "$(uname -m)" == x86_64 ]] || fail "Only the linux amd64 build is pinned here."

log "MediaMTX ${MEDIAMTX_VERSION}"
if [[ -x "$BIN" ]] && [[ "$("$BIN" --version 2>/dev/null)" == "$MEDIAMTX_VERSION" ]]; then
  echo "already installed"
else
  tmp="$(mktemp -d)"
  trap 'rm -rf "$tmp"' EXIT
  archive="mediamtx_${MEDIAMTX_VERSION}_linux_amd64.tar.gz"
  curl -fsSL -o "$tmp/$archive" \
    "https://github.com/bluenviron/mediamtx/releases/download/${MEDIAMTX_VERSION}/${archive}"
  echo "${MEDIAMTX_SHA256}  $tmp/$archive" | sha256sum -c --quiet - \
    || fail "Checksum mismatch for $archive. Not installing."
  tar -xzf "$tmp/$archive" -C "$tmp" mediamtx
  install -m 755 "$tmp/mediamtx" "$BIN"
fi
echo "$("$BIN" --version) at $BIN"

log "Docker, for the video bridge"
# The video bridge (apps/video-bridge) re-encodes an ESP32-CAM's JPEG frames
# and publishes them to MediaMTX over WHIP. That needs ffmpeg 9 built with
# OpenSSL, which Ubuntu does not ship (24.04 has 6.1), so the bridge runs in
# the image apps/video-bridge/Dockerfile builds, the same one docker-compose's
# `video` profile runs locally. Ubuntu's own packages; buildx is what reads
# the Dockerfile's own .dockerignore, so the build context stays small.
if command -v docker >/dev/null 2>&1 && docker buildx version >/dev/null 2>&1; then
  echo "already installed"
else
  apt-get update -qq
  DEBIAN_FRONTEND=noninteractive apt-get install -y -qq docker.io docker-buildx >/dev/null
fi
systemctl enable --now docker >/dev/null
docker --version

log "Firewall: WebRTC media"
# Signalling (WHIP/WHEP) arrives through nginx on 443. The media itself cannot:
# it flows straight to MediaMTX on 8189, over UDP, with TCP as the fallback for
# networks that drop UDP. The server's own public address is what MediaMTX
# offers, so a phone on mobile data connects out to it and no TURN relay is
# needed.
ufw allow 8189/udp comment 'Saarthi video: WebRTC media' >/dev/null
ufw allow 8189/tcp comment 'Saarthi video: WebRTC media over TCP' >/dev/null
ufw status | grep 8189

log "Video gateway installed. Next: set VIDEO_* in .env, then run deploy.sh."
