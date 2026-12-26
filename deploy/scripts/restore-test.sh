#!/usr/bin/env bash
# Proves that a backup can be restored: into a throw-away database with no network, then compares record counts.
# It only reads the production database.
. "$(dirname "$(readlink -f "$0")")/lib.sh"; need_root
file="${1:-$(find "$BACKUPS" -maxdepth 1 -name '*.db.age' | sort | tail -1)}"; [ -s "$file" ] || die "no backup found"
name=igerald-restore-test; gone() { docker stop -t 1 "$name" >/dev/null 2>&1 || true; }
gone; trap gone EXIT
docker run -d --rm --name "$name" --network none --memory 512m -e POSTGRES_HOST_AUTH_METHOD=trust --tmpfs /var/lib/postgresql/data "$PG_IMAGE" >/dev/null
for _ in $(seq 60); do docker exec "$name" pg_isready -q -h 127.0.0.1 -U postgres && break; sleep 1; done
docker exec "$name" psql -qU postgres -c 'create database t'
age -d -i "$SHARED/backup.key" "$file" | docker exec -i "$name" pg_restore -U postgres -d t --no-owner --no-privileges --clean --if-exists --exit-on-error
q="select tablename || ' ' || (xpath('/row/n/text()', query_to_xml(format('select count(*) n from public.%I', tablename), false, true, '')))[1] from pg_tables where schemaname='public' order by 1"
docker exec -i "$name" psql -AtU postgres -d t -c "$q" < /dev/null > "$SHARED/status/restored.txt"
printf '%s' "$q" | pg 'psql "$PGURL" -At -f -' > "$SHARED/status/live.txt"
say "restored $(basename "$file"): $(wc -l < "$SHARED/status/restored.txt") tables, $(awk '{s+=$NF} END {print s}' "$SHARED/status/restored.txt") records"
if diff "$SHARED/status/restored.txt" "$SHARED/status/live.txt"; then say "every table has the same number of records as production now"; else say "(the lines above changed since the backup: < backup, > now)"; fi
