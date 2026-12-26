#!/usr/bin/env bash
# First installation, step by step, from the hosting company's console. Every step is short to type and safe to repeat.
#   bash s prepare <commit>    find the database's address, download this commit, run bootstrap.sh
#   bash s check               does the new database sign-in work? how many records are there?
#   bash s install <release>   hold all publishing, back up, test the backup, install that release
#   bash s timers              switch on automatic deployments, backups and checks
set -euo pipefail
DOMAIN=social.igerald.it REF=eamgpborracceihulwdj REGION=eu-central-1 REPO=codepheonix/spagnol LOG=/root/igerald-setup.log
B=/opt/igerald-social; [ "$(id -u)" = 0 ] || { echo "run as root"; exit 1; }
probe() { python3 -I - "$REF" "$REGION" <<'PY'
import socket, struct, sys
ref, region = sys.argv[1:]
b = ("user\0postgres.%s\0database\0postgres\0\0" % ref).encode()
for i in (0, 1, 2):
    h = "aws-%d-%s.pooler.supabase.com" % (i, region)
    try:
        s = socket.create_connection((h, 5432), 8); s.sendall(struct.pack("!II", len(b) + 8, 196608) + b); r = s.recv(300)
    except OSError: continue
    if r[:1] == b"R": print(h); break
PY
}
case "${1:-}" in
  prepare)
    commit="${2:?commit}"; [[ "$commit" =~ ^[0-9a-f]{40}$|^feature/ai-content-growth-engine$ ]] || { echo "not a commit"; exit 2; }
    host="$(probe)"; [ -n "$host" ] || { echo "the database's address was not found"; exit 1; }; echo "database address: $host"
    mkdir -p /root/igerald-src; curl -fsSL "https://codeload.github.com/$REPO/tar.gz/$commit" | tar -xz -C /root/igerald-src --strip-components=1 --wildcards '*/deploy'
    bash /root/igerald-src/deploy/bootstrap.sh "$DOMAIN" "$host" "$REF" 2>&1 | tee "$LOG" | grep -E '^==|VERIFIER|rror|STOP' ;;
  check)
    . /root/igerald-src/deploy/scripts/lib.sh
    echo "select current_user, session_user, (select count(*) from \"User\") users, (select count(*) from \"Brand\") workspaces, (select count(*) from \"Post\") posts, (select count(*) from \"SocialAccount\") accounts" | pg 'psql "$PGURL" -f -' ;;
  install)
    . /root/igerald-src/deploy/scripts/lib.sh
    # Before anything of ours runs: no public post may leave until the owner allows it.
    echo "insert into \"SystemSetting\"(key, value, \"updatedAt\") values ('publishing.hold', jsonb_build_object('at', now(), 'why', 'Moving to the new server'), now()) on conflict (key) do nothing; select key, value from \"SystemSetting\" where key = 'publishing.hold'" | pg 'psql "$PGURL" -At -f -'
    bash /root/igerald-src/deploy/scripts/backup.sh manual; bash /root/igerald-src/deploy/scripts/restore-test.sh
    bash /root/igerald-src/deploy/scripts/deploy.sh --tag "${2:?release}" ;;
  timers) systemctl enable --now igerald-deploy.timer igerald-backup.timer igerald-monitor.timer igerald-restoretest.timer; systemctl list-timers 'igerald-*' --no-pager ;;
  *) echo "prepare | check | install | timers" ;;
esac
