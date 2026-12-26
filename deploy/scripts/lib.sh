# Shared by every script here. Source it; do not run it.
# Rule for this folder: files are only ever removed below a path written out in full (/opt/igerald-social/…),
# so an empty variable can never widen what is removed.
set -euo pipefail
umask 077
export BASE_DIR=/opt/igerald-social
SHARED="$BASE_DIR/shared"; RELEASES="$BASE_DIR/releases"; BACKUPS="$BASE_DIR/backups"
REPO="${IGERALD_REPO:-codepheonix/spagnol}"
PG_IMAGE="postgres:17-alpine"
TSX=/app/apps/worker/node_modules/.bin/tsx
say() { printf '%s %s\n' "$(date -u +%FT%TZ)" "$*"; }
die() { say "STOPPED: $*" >&2; exit 1; }
need_root() { [ "$(id -u)" = 0 ] || die "run this with sudo"; }
site_domain() { sed -n 's/^SITE_DOMAIN=//p' "$SHARED/site.env"; }
current() { readlink -f "$BASE_DIR/current" 2>/dev/null || true; }
# Compose for one release directory. The render worker joins once it has a token.
dc() {
  local rel="$1"; shift
  local p=(); [ -s "$SHARED/render.env" ] && p=(--profile render)
  docker compose --project-directory "$rel" -f "$rel/compose.production.yml" --env-file "$SHARED/site.env" --env-file "$rel/release.env" "${p[@]}" "$@"
}
# Postgres tools in a throw-away container. The address travels in the environment, not in the process list.
pg() { PGURL="$(sed -n 's/^DIRECT_URL=//p' "$SHARED/app.env")" docker run --rm -i --network host -e PGURL "$PG_IMAGE" sh -c "$1"; }
admin() { dc "$(current)" run --rm --no-deps -T jobs "$TSX" /app/apps/worker/src/admin.ts "$@"; }
wait_healthy() { # release, seconds, services…
  local rel="$1" until s id st
  until=$(( $(date +%s) + $2 )); shift 2
  for s in "$@"; do
    while :; do
      id="$(dc "$rel" ps -q "$s" | head -1)"; st=missing
      [ -n "$id" ] && st="$(docker inspect -f '{{.State.Health.Status}}' "$id" 2>/dev/null || echo missing)"
      [ "$st" = healthy ] && break
      [ "$(date +%s)" -lt "$until" ] || { say "$s is $st"; return 1; }
      sleep 3
    done
  done
}
switch_to() { ln -sfn "$1" "$BASE_DIR/current.new"; mv -Tf "$BASE_DIR/current.new" "$BASE_DIR/current"; }
