# shellcheck shell=bash
#
# Which websites this server answers for, and installing their nginx files.
# Sourced by deploy.sh and tls.sh, which define DOMAIN, REPO_DIR and fail().

# Products with a website of their own, as the first part of its host name. To
# open another one: add its DNS record, a deploy/nginx/<name>.<domain>.conf
# file and its name here, then run tls.sh and deploy.sh.
PRODUCT_SITES=(vahak)

SITE_ROOT="/var/www/saarthi"
NGINX_SNIPPETS="/etc/nginx/snippets"

has_certificate() { [[ -f "/etc/letsencrypt/live/$1/fullchain.pem" ]]; }

enable_site() {
  install -m 644 "$1" "/etc/nginx/sites-available/$2.conf"
  ln -sfn "/etc/nginx/sites-available/$2.conf" "/etc/nginx/sites-enabled/$2.conf"
}

# The value of one key in the server's .env, without quotes.
env_value() {
  { grep -E "^$1=" "${ENV_FILE:-/opt/saarthi/.env}" 2>/dev/null || true; } \
    | tail -n 1 | cut -d= -f2- | tr -d "\"' \r"
}

# Which pages vorldxsaarthi.com shows: the app as it was last published there,
# or the Saarthi landing page. A server that never published the app there has
# nothing to keep, so it starts with the landing page.
main_pages() {
  if [[ "$(env_value SAARTHI_SITE_SPLIT)" == "true" || ! -f "$SITE_ROOT/web/index.html" ]]; then
    echo landing
  else
    echo app
  fi
}

install_nginx_sites() {
  local snippet pages site host

  # Snippets first: the site files include them, so nginx -t fails without them.
  mkdir -p "$NGINX_SNIPPETS"
  for snippet in "$REPO_DIR"/deploy/nginx/snippets/*.conf; do
    install -m 644 "$snippet" "$NGINX_SNIPPETS/saarthi-$(basename "$snippet")"
  done

  # The TLS site names certificate files, so nginx refuses to load it before
  # they exist. Until then the HTTP-only bootstrap site keeps the ACME challenge
  # reachable, which is what lets the certificate be issued at all.
  if ! has_certificate "$DOMAIN"; then
    echo "$DOMAIN: no certificate yet, installing the HTTP-only bootstrap site"
    enable_site "$REPO_DIR/deploy/nginx/bootstrap.conf" "$DOMAIN"
    return
  fi

  pages="$(main_pages)"
  if [[ "$pages" == "landing" ]] && ! has_certificate "vahak.$DOMAIN"; then
    fail "The landing page sends people to vahak.$DOMAIN, which has no certificate yet. Run deploy/tls.sh first."
  fi
  echo "$DOMAIN: showing the $pages"
  install -m 644 "$REPO_DIR/deploy/nginx/snippets/main-pages-$pages.conf" \
    "$NGINX_SNIPPETS/saarthi-main-pages.conf"
  enable_site "$REPO_DIR/deploy/nginx/$DOMAIN.conf" "$DOMAIN"

  for site in "${PRODUCT_SITES[@]}"; do
    host="$site.$DOMAIN"
    if has_certificate "$host"; then
      echo "$host: installing the site"
      enable_site "$REPO_DIR/deploy/nginx/$host.conf" "$host"
    else
      echo "$host: no certificate yet, skipped. Run deploy/tls.sh to open it."
    fi
  done
}
