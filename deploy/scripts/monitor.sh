#!/usr/bin/env bash
# Every five minutes: what the server looks like, for the app's Health page and its notifications.
. "$(dirname "$(readlink -f "$0")")/lib.sh"; need_root
out="$SHARED/status/status.json"; dom="$(site_domain)"
disk=$(df --output=pcent "$BASE_DIR" | tail -1 | tr -dc 0-9); mem=$(free | awk '/^Mem:/ {printf "%d", ($2-$7)*100/$2}'); load=$(cut -d' ' -f1 /proc/loadavg)
cont="$(docker ps -a --filter label=com.docker.compose.project=igerald --filter label=com.docker.compose.oneoff=False --format '{{.Label "com.docker.compose.service"}} {{.ID}}' \
  | while read -r s id; do echo "$s $(docker inspect -f '{{if .State.Running}}{{if .State.Health}}{{.State.Health.Status}}{{else}}running{{end}}{{else}}stopped{{end}}' "$id")"; done \
  | jq -Rn '[inputs | split(" ") | {key: .[0], value: .[1]}] | from_entries')"
end="$(echo | timeout 8 openssl s_client -connect 127.0.0.1:443 -servername "$dom" 2>/dev/null | openssl x509 -noout -enddate 2>/dev/null | cut -d= -f2 || true)"
cert=null; [ -z "$end" ] || cert=$(( ($(date -d "$end" +%s) - $(date +%s)) / 86400 ))
bak=null; [ ! -s "$SHARED/status/last-backup" ] || bak=$(( ($(date +%s) - $(cat "$SHARED/status/last-backup")) / 3600 ))
jq -n --arg at "$(date -u +%FT%TZ)" --argjson d "$disk" --argjson m "$mem" --argjson l "$load" --argjson c "$(nproc)" --argjson k "$cont" --argjson t "$cert" --argjson b "$bak" --arg r "$(basename "$(current)" | cut -c1-7)" \
  '{at:$at,diskUsedPct:$d,memUsedPct:$m,load1:$l,cpus:$c,containers:$k,certDaysLeft:$t,backupHours:$b,release:$r}' > "$out.new"
chmod 644 "$out.new"; mv "$out.new" "$out"
