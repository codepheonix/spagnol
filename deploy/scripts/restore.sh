#!/usr/bin/env bash
# Puts a backup into an EMPTY database (a new project, or a server you prepared). It refuses a database that holds tables.
#   sudo TARGET_URL='postgresql://…' restore.sh /opt/igerald-social/backups/<file>.db.age
#   sudo restore.sh --media <file>.media.age      adds missing files; existing files are left alone
. "$(dirname "$(readlink -f "$0")")/lib.sh"; need_root
key="$SHARED/backup.key"
if [ "${1:-}" = --media ]; then age -d -i "$key" "${2:?file}" | tar -C "$BASE_DIR/storage" -x --skip-old-files; chown -R 1000:1000 "$BASE_DIR/storage/media"; say "media restored"; exit; fi
: "${TARGET_URL:?set TARGET_URL to the empty database}"; file="${1:?backup file}"; export TARGET_URL
t() { docker run --rm -i --network host -e TARGET_URL "$PG_IMAGE" sh -c "$1"; }
n="$(echo "select count(*) from pg_tables where schemaname = 'public'" | t 'psql "$TARGET_URL" -At -f -')"
[ "$n" = 0 ] || die "that database already has $n tables; restore only into an empty one"
age -d -i "$key" "$file" | t 'pg_restore -d "$TARGET_URL" --no-owner --no-privileges --clean --if-exists --exit-on-error'
say "restored. Next: put the new address in $SHARED/app.env (DATABASE_URL, DIRECT_URL), then: igerald restart"
