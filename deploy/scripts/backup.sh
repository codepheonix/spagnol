#!/usr/bin/env bash
# Database, media and settings, each encrypted with age before it touches the backup folder.
# A copy on this server alone is not disaster recovery: see docs/deploy/HOSTBRR-BACKUP-RESTORE.md.
. "$(dirname "$(readlink -f "$0")")/lib.sh"; need_root
label="${1:-daily}"; [[ "$label" =~ ^(daily|before-migration|manual)$ ]] || die "label: daily, before-migration or manual"
at="$(date -u +%Y%m%dT%H%M%SZ)"; to="$(cat "$SHARED/backup.recipient")"; db="$BACKUPS/$at-$label.db.age"
pg 'pg_dump "$PGURL" --schema=public --no-owner --no-privileges --format=custom --compress=9' < /dev/null | age -r "$to" -o "$db.part"
[ "$(stat -c %s "$db.part")" -gt 20000 ] || die "the dump is too small to be real"
mv "$db.part" "$db"; say "database: $(basename "$db") ($(du -h "$db" | cut -f1))"
files=(app.env site.env); [ -s "$SHARED/render.env" ] && files+=(render.env)
tar -C "$SHARED" -cz "${files[@]}" | age -r "$to" -o "$BACKUPS/$at-$label.settings.age"
if [ "$label" != before-migration ]; then
  size=$(du -sm "$BASE_DIR/storage/media" | cut -f1); free=$(df --output=avail -m "$BACKUPS" | tail -1)
  if [ "$size" -lt $(( free / 3 )) ]; then tar -C "$BASE_DIR/storage" -c media | age -r "$to" -o "$BACKUPS/$at-$label.media.age"; say "media: ${size} MB"
  else say "media (${size} MB) not copied: not enough room on this disk"; fi
fi
# Seven days of daily copies (two of media), thirty of the others.
find /opt/igerald-social/backups -maxdepth 1 -type f -name '*-daily.*.age' -mtime +7 -delete
find /opt/igerald-social/backups -maxdepth 1 -type f -name '*-daily.media.age' -mtime +2 -delete
find /opt/igerald-social/backups -maxdepth 1 -type f \( -name '*-before-migration.*.age' -o -name '*-manual.*.age' \) -mtime +30 -delete
find /opt/igerald-social/backups -maxdepth 1 -type f -name '*.part' -mmin +120 -delete
date +%s > "$SHARED/status/last-backup"
