#!/usr/bin/env bash
#
# Issue the Let's Encrypt certificates, one for the main address and one for
# each product website in lib/nginx.sh, and switch nginx to the TLS sites.
# Idempotent; safe to re-run, and a certificate that is still good is kept.
#
#   CERTBOT_EMAIL='you@example.com' bash tls.sh
#
# The email is only needed the first time, to register with Let's Encrypt.
#
# Run this only once DNS for every address points at this server — the ACME HTTP-01
# challenge is answered by this machine, so an A record pointing anywhere else
# fails, and repeated failures count against Let's Encrypt's rate limits.
set -euo pipefail

DOMAIN="${SAARTHI_DOMAIN:-vorldxsaarthi.com}"
REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# shellcheck source=lib/nginx.sh
source "$REPO_DIR/deploy/lib/nginx.sh"

log()  { printf '\n\033[1;36m==> %s\033[0m\n' "$*"; }
fail() { printf '\n\033[1;31m!!  %s\033[0m\n' "$*" >&2; exit 1; }

[[ $EUID -eq 0 ]] || fail "Run as root."

CERTBOT_ACCOUNT=(--agree-tos --no-eff-email --non-interactive)
if [[ -n "${CERTBOT_EMAIL:-}" ]]; then
  CERTBOT_ACCOUNT+=(-m "$CERTBOT_EMAIL")
elif [[ -z "$(ls -A /etc/letsencrypt/accounts 2>/dev/null)" ]]; then
  fail "CERTBOT_EMAIL must be set the first time: Let's Encrypt sends expiry warnings there."
fi

HOSTS=("$DOMAIN" "www.$DOMAIN")
for site in "${PRODUCT_SITES[@]}"; do HOSTS+=("$site.$DOMAIN"); done

log "Checking DNS before asking Let's Encrypt for anything"
# The public IP as the internet sees it, not as the interface reports it: on a
# NATed host those differ, and it is the public one the ACME server connects to.
SERVER_IP="$(curl -fsS --max-time 10 https://api.ipify.org)"
echo "this server : $SERVER_IP"
for host in "${HOSTS[@]}"; do
  resolved="$(getent ahostsv4 "$host" | awk '{print $1}' | sort -u | tr '\n' ' ' | sed 's/ $//')"
  echo "$host -> ${resolved:-<unresolved>}"
  [[ "$resolved" == *"$SERVER_IP"* ]] \
    || fail "$host does not resolve to $SERVER_IP yet. Wait for DNS to propagate — issuing now would burn a rate-limit slot."
done

log "Confirming the ACME challenge path is reachable"
mkdir -p /var/www/certbot/.well-known/acme-challenge
token="preflight-$(date +%s)"
echo "$token" > "/var/www/certbot/.well-known/acme-challenge/$token"
unreachable=()
for host in "${HOSTS[@]}"; do
  got="$(curl -fsS -L --max-time 10 "http://${host}/.well-known/acme-challenge/${token}" || true)"
  [[ "$got" == "$token" ]] || unreachable+=("$host")
done
rm -f "/var/www/certbot/.well-known/acme-challenge/$token"
[[ ${#unreachable[@]} -eq 0 ]] \
  || fail "The challenge path is not served over HTTP on: ${unreachable[*]}. Check that nginx is up and its sites are enabled."
echo "challenge path OK"

request_certificate() {
  local name="$1" host domains=()
  for host in "$@"; do domains+=(-d "$host"); done
  log "Requesting the certificate for $*"
  certbot certonly --webroot -w /var/www/certbot \
    --cert-name "$name" "${domains[@]}" \
    "${CERTBOT_ACCOUNT[@]}" --keep-until-expiring
  has_certificate "$name" || fail "certbot reported success but no certificate for $name is present"
}

request_certificate "$DOMAIN" "www.$DOMAIN"
for site in "${PRODUCT_SITES[@]}"; do request_certificate "$site.$DOMAIN"; done

log "Switching nginx to the TLS sites"
install_nginx_sites
nginx -t
systemctl reload nginx

log "Wiring renewal to reload nginx"
# certbot's systemd timer renews, but nginx keeps serving the old certificate
# until it is told to reload. This hook is what closes that gap.
mkdir -p /etc/letsencrypt/renewal-hooks/deploy
cat > /etc/letsencrypt/renewal-hooks/deploy/reload-nginx.sh <<'HOOK'
#!/bin/sh
systemctl reload nginx
HOOK
chmod +x /etc/letsencrypt/renewal-hooks/deploy/reload-nginx.sh
systemctl enable --now certbot.timer 2>/dev/null || true
certbot renew --dry-run

log "TLS live"
for host in "$DOMAIN" "${PRODUCT_SITES[@]/%/.$DOMAIN}"; do
  # %{host} is not available in older curl builds, so the name is interpolated
  # by the shell instead.
  curl -fsS -o /dev/null -w "https://${host} -> HTTP %{http_code}\n" "https://${host}/health/live" || true
  openssl s_client -connect "${host}:443" -servername "$host" </dev/null 2>/dev/null \
    | openssl x509 -noout -subject -issuer -dates
  echo
done
