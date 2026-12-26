#!/usr/bin/env bash
# Installs a verified release and goes back by itself when it does not come up healthy.
#   deploy.sh                      the latest release from the main branch (the timer runs this)
#   deploy.sh --tag candidate-x    one particular release
#   deploy.sh --hold | --resume    stop / allow automatic deployments
. "$(dirname "$(readlink -f "$0")")/lib.sh"; need_root
TAG=latest
case "${1:-}" in
  --tag) TAG="${2:?tag}"; [[ "$TAG" =~ ^[A-Za-z0-9._-]+$ ]] || die "not a release name";;
  --hold) touch "$SHARED/deploy.hold"; say "Automatic deployments are off."; exit;;
  --resume) mv -f "$SHARED/deploy.hold" "$SHARED/deploy.hold.last" 2>/dev/null || true; say "Automatic deployments are on."; exit;;
esac
exec 9>"$SHARED/deploy.lock"; flock -n 9 || { say "another deployment is running"; exit 0; }
[ "$TAG" = latest ] && [ -e "$SHARED/deploy.hold" ] && exit 0
if [ "$TAG" = latest ]; then url="https://github.com/$REPO/releases/latest/download"; else url="https://github.com/$REPO/releases/download/$TAG"; fi

# Downloads land in one fixed folder, emptied before and after.
IN=/opt/igerald-social/deployment/incoming
empty_incoming() { find /opt/igerald-social/deployment/incoming -mindepth 1 -delete; }
mkdir -p "$IN"; empty_incoming; trap empty_incoming EXIT
fetch() { curl -fsSL --proto '=https' --proto-redir '=https' --retry 4 --retry-delay 5 "${2:-$url}/$1"; }   # file, another release's address
fetch release.json > "$IN/release.json" 2>/dev/null || { [ "$TAG" = latest ] && exit 0; die "release $TAG not found"; }
f() { jq -er "$1" "$IN/release.json"; }
commit="$(f .commit)"; [[ "$commit" =~ ^[0-9a-f]{40}$ ]] || die "release.json is not valid"
old="$(current)"; new="$RELEASES/$commit"
[ "$old" = "$new" ] && [ "${FORCE:-}" != 1 ] && exit 0
[ "$TAG" = latest ] && grep -qx "$commit" "$SHARED/skip" 2>/dev/null && exit 0          # it failed here before, or was rolled back
free_gb=$(( $(df --output=avail -k "$BASE_DIR" | tail -1) / 1048576 )); [ "$free_gb" -ge 6 ] || die "only ${free_gb} GB free: not enough room for a release"
say "deploying $commit ($TAG)"
# A file larger than a release may hold arrives in parts, joined here and checked as a whole.
get() {
  local name="$1" part from="$url" rel; : > "$IN/$name"
  rel="$(f ".files[\"$name\"].release // \"\"" || true)"; [[ -z "$rel" || "$rel" =~ ^render-[0-9a-f]+$ ]] || die "release.json is not valid"
  [ -z "$rel" ] || from="https://github.com/$REPO/releases/download/$rel"
  for part in $(f ".files[\"$name\"].parts[]"); do fetch "$part" "$from" >> "$IN/$name" || die "$part could not be downloaded"; done
  echo "$(f ".files[\"$name\"].sha256")  $IN/$name" | sha256sum -c --quiet - || die "$name does not match its checksum"
}
key_of() { docker image inspect -f '{{index .Config.Labels "igerald.key"}}' "$1" 2>/dev/null || true; }
get deploy.tar.gz
for kind in app render; do
  img="$(f ".images.$kind.tag")"; [[ "$img" =~ ^igerald-(app|render):[0-9a-f]+$ ]] || die "unexpected image name"
  want="$(f ".images.$kind.key")"; [ "$(key_of "$img")" = "$want" ] && continue
  file="$(f ".images.$kind.file")"; get "$file"; zstd -dc "$IN/$file" | docker load -q; : > "$IN/$file"
  [ "$(key_of "$img")" = "$want" ] || die "$img is not the image that was announced"
done
mkdir -p "$new"; tar -xzf "$IN/deploy.tar.gz" -C "$new" --no-same-owner --overwrite; cp "$IN/release.json" "$new/"
printf 'APP_IMAGE=%s\nRENDER_IMAGE=%s\n' "$(f .images.app.tag)" "$(f .images.render.tag)" > "$new/release.env"
chmod 755 "$new" "$new/scripts"; chmod 644 "$new/Caddyfile"

# Migrations: only additive ones run by themselves. One that removes something needs a person: ALLOW_DESTRUCTIVE=1.
P=/app/packages/db/node_modules/.bin/prisma; M=/app/packages/db/prisma; S="--schema $M/schema.prisma"
status="$(dc "$new" run --rm --no-deps -T jobs sh -c "$P migrate status $S" 2>&1 < /dev/null || true)"
if grep -q "have not yet been applied" <<<"$status"; then
  pending="$(grep -E '^[0-9]{14}_[a-z0-9_]+$' <<<"$status")"; say "pending migrations:"; echo "$pending"
  risky="$(for m in $pending; do dc "$new" run --rm --no-deps -T jobs cat "$M/migrations/$m/migration.sql" < /dev/null | grep -inE '^\s*(drop\s+(table|schema|type)|truncate|delete\s+from)|drop\s+column' | sed "s/^/$m: /" || true; done)"
  [ -z "$risky" ] || [ "${ALLOW_DESTRUCTIVE:-}" = 1 ] || die "a migration removes data; it needs a person: $risky"
  "$new/scripts/backup.sh" before-migration || die "the backup before the migration failed; nothing was changed"
  dc "$new" run --rm --no-deps -T jobs sh -c "$P migrate deploy $S" < /dev/null || die "a migration failed; the running release was not changed"
elif ! grep -q "up to date" <<<"$status"; then sed -E 's#postgres(ql)?://[^ ]*#(address hidden)#g' <<<"$status"; die "the database could not be checked"; fi

services=(web jobs); [ -s "$SHARED/render.env" ] && services+=(render)
if dc "$new" up -d --remove-orphans && wait_healthy "$new" 240 "${services[@]}"; then
  [ -n "$old" ] && [ "$old" != "$new" ] && echo "$old" > "$SHARED/previous"
  switch_to "$new"; say "release $commit is running"
  # The running release and the one before it stay; older ones go.
  prev="$(basename "$(cat "$SHARED/previous" 2>/dev/null || echo none)")"
  for id in $(find "$RELEASES" -mindepth 1 -maxdepth 1 -type d -printf '%f\n' | grep -E '^[0-9a-f]{40}$'); do
    [ "$id" = "$commit" ] || [ "$id" = "$prev" ] || find "/opt/igerald-social/releases/$id" -delete
  done
  used="$(cat "$RELEASES"/*/release.env | cut -d= -f2 | sort -u)"
  docker image ls --format '{{.Repository}}:{{.Tag}}' | grep -E '^igerald-(app|render):' | while read -r i; do grep -qxF "$i" <<<"$used" || docker image rm "$i" >/dev/null 2>&1 || true; done
else
  say "release $commit did not become healthy; its last lines:"; dc "$new" logs --tail 30 web jobs 2>&1 | tail -60
  echo "$commit" >> "$SHARED/skip"
  if [ -n "$old" ]; then dc "$old" up -d --remove-orphans && wait_healthy "$old" 240 web jobs && say "went back to $(basename "$old")"; fi
  exit 1
fi
