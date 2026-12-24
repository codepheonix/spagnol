#!/bin/bash
# Test harness for a 6 GB, 2-core machine: only one of {writer model, second reader, render worker} fits in memory at a time.
# It starts whichever the app's own queue is waiting for, and moves the TEST CLOCK forward through the app when the queue is empty.
# It supplies no subject, text, source or decision. Every action is written to run.log.
. /home/claude/demo2/env.sh; U="${DATABASE_URL%%\?*}"; B=$(cat /home/claude/u11/run/brand.id); D=/home/claude/u11/run; LOG=$D/run.log
STEPS=(${STEPS:-24 24 24 216 216 216}); PRODUCE_DAYS=${PRODUCE_DAYS:-3}; DEADLINE=$(( $(date +%s) + ${BUDGET_MIN:-430} * 60 ))
say(){ echo "$(date -u +%FT%TZ) $*" >> $LOG; }
q(){ psql "$U" -Atc "$1" 2>/dev/null; }
mode=none; mp=; wp=
stop_all(){ [ -n "$wp" ] && kill $wp 2>/dev/null; [ -n "$mp" ] && kill $mp 2>/dev/null; sleep 4; [ -n "$mp" ] && kill -9 $mp 2>/dev/null; mp=; wp=; mode=none; }
start(){ stop_all
  case $1 in
    writer) nohup /home/claude/u9/llm.sh > $D/llm.log 2>&1 & mp=$!; for i in $(seq 60); do curl -s -m 3 http://127.0.0.1:11434/v1/models >/dev/null && break; sleep 3; done; nohup /home/claude/u9/worker-write.sh >> $D/worker-write.log 2>&1 & wp=$!;;
    reviewer) nohup /home/claude/u9/llm2.sh > $D/llm2.log 2>&1 & mp=$!; for i in $(seq 60); do curl -s -m 3 http://127.0.0.1:11435/v1/models >/dev/null && break; sleep 3; done; nohup /home/claude/u9/worker-review.sh >> $D/worker-review.log 2>&1 & wp=$!;;
    render) nohup /home/claude/demo4/worker-render.sh >> $D/worker-render.log 2>&1 & wp=$!;;
  esac; mode=$1; say "machine: $1 started"; }
signin(){ node /home/claude/u8/signin.mjs >/dev/null 2>&1; C=$(cat /home/claude/u8/cookie.txt); }
api(){ curl -s -m 60 -X "$1" -H "cookie: $C" -H "origin: http://127.0.0.1:3100" -H "content-type: application/json" "http://127.0.0.1:3100$2" -d "$3"; }
echo $$ > $D/orch.pid
nohup /home/claude/demo3/tick.sh > /dev/null 2>&1 & tp=$!
trap 'stop_all; kill $tp 2>/dev/null; say "harness stopped"' EXIT
step=0; idle=0; lastsign=0
while [ $(date +%s) -lt $DEADLINE ]; do
  W=$(q "select count(*) from \"CreativeJob\" where status in ('queued','running') and kind='write' and payload->>'model' like 'ministral%'")
  R=$(q "select count(*) from \"CreativeJob\" where status in ('queued','running') and kind='write' and payload->>'model' like 'jan%'")
  V=$(q "select count(*) from \"CreativeJob\" where status in ('queued','running') and kind in ('render','design','measure','analyse')")
  J=$(q "select count(*) from \"Job\" where status in ('queued','running') and type in ('campaign_run','editorial_daily','editorial_weekly','discovery_cycle','continuous_follow','research_daily') and \"runAt\" <= now() + interval '2 minutes'")
  A=$(q "select (select count(*) from \"Campaign\" where \"brandId\"='$B' and status in ('planning','writing','producing')) + (select count(*) from \"EditorialRun\" where \"brandId\"='$B' and status not in ('done','failed'))")
  # a model that died is started again
  if [ $mode = writer ] || [ $mode = reviewer ]; then kill -0 $mp 2>/dev/null || { say "machine: the $mode model was not running; starting it again"; mode=none; }; fi
  if [ $mode != none ]; then kill -0 $wp 2>/dev/null || { say "machine: the $mode worker was not running; starting it again"; mode=none; }; fi
  want=none
  case $mode in writer) [ "$W" -gt 0 ] && want=writer;; reviewer) [ "$R" -gt 0 ] && want=reviewer;; render) [ "$V" -gt 0 ] && want=render;; esac
  if [ $want = none ]; then if [ "$W" -gt 0 ]; then want=writer; elif [ "$R" -gt 0 ]; then want=reviewer; elif [ "$V" -gt 0 ]; then want=render; fi; fi
  if [ $want != none ] && [ $want != $mode ]; then start $want; fi
  if [ "$W" = 0 ] && [ "$R" = 0 ] && [ "$V" = 0 ] && [ "${J:-0}" = 0 ] && [ "${A:-0}" = 0 ]; then idle=$((idle+1)); else idle=0; fi
  if [ $idle -ge 6 ]; then idle=0
    if [ $step -ge ${#STEPS[@]} ]; then say "all clock steps done and the queue is empty: run complete"; break; fi
    [ $(( $(date +%s) - lastsign )) -gt 1500 ] && { signin; lastsign=$(date +%s); }
    if [ $step -eq $PRODUCE_DAYS ]; then python3 $D/set.py produce 0 > $D/put.json && api PUT /api/continuous "@$D/put.json" > /dev/null; say "PROTOCOL: production switched off through the app after $PRODUCE_DAYS produced days (declared before the start: one produced subject costs about 70 minutes of this machine)"; fi
    h=${STEPS[$step]}; r=$(api POST /api/continuous/clock "{\"brandId\":\"$B\",\"hours\":$h}"); step=$((step+1)); say "TEST CLOCK +${h}h through the app (step $step of ${#STEPS[@]}): $(echo "$r" | cut -c1-160)"
  fi
  sleep 20
done
say "loop ended (step $step, mode $mode)"
