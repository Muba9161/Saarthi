#!/usr/bin/env bash
#
# Install the live-video gateway (MediaMTX) on the Saarthi server.
# Idempotent: safe to re-run.
#
#   bash /opt/saarthi/deploy/video-gateway.sh
#
# Installs a pinned, checksum-verified MediaMTX binary and ffmpeg build, and
# opens the WebRTC media port. deploy.sh installs and restarts
# systemd/saarthi-video.service on every deploy once MediaMTX is here, and
# systemd/saarthi-video-bridge.service once ffmpeg is too. The API only issues
# tickets for the gateway once .env sets VIDEO_PROVIDER=device; see
# "Live video" in README.md.
set -euo pipefail

MEDIAMTX_VERSION="v1.22.1"
# SHA-256 of mediamtx_${MEDIAMTX_VERSION}_linux_amd64.tar.gz, as published in
# that release's checksums.sha256. A download that does not match is refused.
MEDIAMTX_SHA256="654fefeaefacec7af6b439ab918cddef24189111a50a6df23ee29aa0c0c31d13"
BIN="/usr/local/bin/mediamtx"

# ffmpeg for the video bridge (apps/video-bridge), which re-encodes an ESP32-CAM's
# JPEG frames and publishes them to MediaMTX over WHIP. WHIP needs ffmpeg 9 or
# newer built against OpenSSL for its DTLS handshake; Ubuntu's package is 6.1.
# A static build from FFmpeg-Builds, pinned to a month-end release because
# those are kept, and refused unless it matches the checksum published with it.
FFMPEG_RELEASE="autobuild-2026-11-30-12-45"
FFMPEG_ARCHIVE="ffmpeg-n9.1-7-gb19b76de55-linux64-gpl-9.1.tar.xz"
FFMPEG_SHA256="1baa4ab43583a6c9882e7c7e61ed3bf16f8f09254c9a4265d616c30fe1fdf173"
FFMPEG_BIN="/usr/local/bin/ffmpeg"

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

log "ffmpeg for the video bridge (${FFMPEG_ARCHIVE})"
ffmpeg_build="${FFMPEG_ARCHIVE#ffmpeg-}"
ffmpeg_build="${ffmpeg_build%%-linux64*}"
if [[ -x "$FFMPEG_BIN" ]] && "$FFMPEG_BIN" -hide_banner -version 2>/dev/null | head -1 | grep -qF "$ffmpeg_build"; then
  echo "already installed"
else
  ff_tmp="$(mktemp -d)"
  trap 'rm -rf "${tmp:-}" "$ff_tmp"' EXIT
  curl -fsSL -o "$ff_tmp/$FFMPEG_ARCHIVE" \
    "https://github.com/BtbN/FFmpeg-Builds/releases/download/${FFMPEG_RELEASE}/${FFMPEG_ARCHIVE}"
  echo "${FFMPEG_SHA256}  $ff_tmp/$FFMPEG_ARCHIVE" | sha256sum -c --quiet - \
    || fail "Checksum mismatch for $FFMPEG_ARCHIVE. Not installing."
  tar -xJf "$ff_tmp/$FFMPEG_ARCHIVE" -C "$ff_tmp" --strip-components=2 --wildcards '*/bin/ffmpeg'
  install -m 755 "$ff_tmp/ffmpeg" "$FFMPEG_BIN"
fi
"$FFMPEG_BIN" -hide_banner -version | head -1
"$FFMPEG_BIN" -hide_banner -muxers 2>/dev/null | grep -qw whip \
  || fail "$FFMPEG_BIN has no WHIP muxer; the video bridge cannot publish with it."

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
