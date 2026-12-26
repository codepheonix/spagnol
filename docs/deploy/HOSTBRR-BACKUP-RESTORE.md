# Backups and restoring

**What:** every night at 02:40 UTC the database, the media and the settings, each encrypted (age) in
`/opt/igerald-social/backups`. Also before every migration. Kept: 7 days of daily copies (2 of media), 30 days of others.
Every Sunday the newest copy is restored into a throw-away database and compared with production.

```
igerald backup           now
igerald restore-test     prove the newest backup restores (reads production, changes nothing)
```

## This is not disaster recovery yet
The database itself lives at Supabase, not on this server. But the media files, the backups and the key that opens them are
all on this one server. If it is lost, they are lost. Two things only the owner can do:
1. Keep a copy of `/opt/igerald-social/shared/backup.key` and `shared/app.env` in a password manager.
2. Choose a place outside the server for the backup files (they are encrypted; any storage will do).

## Restoring the database
Into an **empty** database (a new Supabase project). The script refuses one that has tables.
```
TARGET_URL='postgresql://…' /opt/igerald-social/current/scripts/restore.sh /opt/igerald-social/backups/<file>.db.age
```
Then put the new address in `shared/app.env` and run `igerald restart`.
Media: `/opt/igerald-social/current/scripts/restore.sh --media <file>.media.age` adds what is missing and overwrites nothing.
