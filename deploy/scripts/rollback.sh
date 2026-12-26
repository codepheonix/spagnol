#!/usr/bin/env bash
# Goes back to the release that ran before this one, and keeps the timer from installing the newer one again.
. "$(dirname "$(readlink -f "$0")")/lib.sh"; need_root
exec 9>"$SHARED/deploy.lock"; flock -w 600 9 || die "a deployment is running"
now="$(current)"; old="$(cat "$SHARED/previous" 2>/dev/null || true)"
[ -n "$old" ] && [ -d "$old" ] && [ "$old" != "$now" ] || die "there is no earlier release to go back to"
say "going back from $(basename "$now") to $(basename "$old")"
dc "$old" up -d --remove-orphans; wait_healthy "$old" 240 web jobs || die "the earlier release is not healthy either; see: igerald logs"
basename "$now" >> "$SHARED/skip"; echo "$now" > "$SHARED/previous"; switch_to "$old"
say "running $(basename "$old"). The database was not changed: migrations only add, so the earlier release works with it."
