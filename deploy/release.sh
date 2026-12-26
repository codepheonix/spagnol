#!/usr/bin/env bash
# Builds a release: images, server files and release.json with every checksum. GitHub Actions runs it; it also works on any
# computer with Docker. It never needs a secret.
#   deploy/release.sh app <out>        app image + deploy.tar.gz + release.json
#   deploy/release.sh render <out>     the render worker's image (only when its files changed)
#   deploy/release.sh render-key       the name under which the render image is kept
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")/.."
commit="$(git rev-parse HEAD)"
render_key() { git ls-files -s packages/creative .npmrc pnpm-workspace.yaml | sha256sum | cut -c1-16; }
RK="$(render_key)"
[ "$1" = render-key ] && { echo "$RK"; exit; }
out="${2:?folder}"; mkdir -p "$out"; what="$1"
[ -z "$(git status --porcelain -- apps packages deploy package.json pnpm-lock.yaml)" ] || [ "${DIRTY_OK:-}" = 1 ] || { echo "commit your changes first"; exit 1; }
extra=(); [ -n "${BUILD_ARGS:-}" ] && read -ra extra <<<"$BUILD_ARGS"
# image, dockerfile, key → <name>.tar.zst (in parts under 1.9 GB, the largest file a release may hold)
pack() { # name tag
  docker save "$2" | zstd -q -T0 -10 -o "$out/$1.tar.zst" --force
  sha256sum "$out/$1.tar.zst" | cut -d' ' -f1 > "$out/$1.sha"
  ( cd "$out" && split -b 1900m -d -a 2 "$1.tar.zst" "$1.tar.zst.part" && : > "$1.tar.zst" && unlink "$1.tar.zst" )
}
if [ "$what" = render ]; then
  docker build "${extra[@]}" --label "igerald.key=$RK" -f packages/creative/Dockerfile -t "igerald-render:$RK" .
  pack render "igerald-render:$RK"
  jq -n --arg s "$(cat "$out/render.sha")" --arg p "$(cd "$out" && ls render.tar.zst.part*)" '{sha256:$s, parts:($p|split("\n"))}' > "$out/render.json"
  exit
fi
# deploy.sh reads render.json (from the render release) to know the parts of the render image.
[ -s "$out/render.json" ] || { echo "put render.json of release render-$RK in $out first"; exit 1; }
tag="igerald-app:${commit:0:12}"
docker build "${extra[@]}" --build-arg "GIT_COMMIT=$commit" --label "igerald.key=$commit" -f deploy/Dockerfile -t "$tag" .
pack app "$tag"
tar -C deploy --sort=name --owner=0 --group=0 -czf "$out/deploy.tar.gz" compose.production.yml Caddyfile app.env.example scripts systemd
jq -n --arg c "$commit" --arg at "$(date -u +%FT%TZ)" --arg at2 "$tag" --arg rk "$RK" --slurpfile r "$out/render.json" \
  --arg as "$(cat "$out/app.sha")" --arg ap "$(cd "$out" && ls app.tar.zst.part*)" --arg ds "$(sha256sum "$out/deploy.tar.gz" | cut -d' ' -f1)" '
  {commit:$c, builtAt:$at,
   images:{app:{tag:$at2,key:$c,file:"app.tar.zst"}, render:{tag:("igerald-render:"+$rk),key:$rk,file:"render.tar.zst"}},
   files:{"deploy.tar.gz":{sha256:$ds,parts:["deploy.tar.gz"]},
          "app.tar.zst":{sha256:$as,parts:($ap|split("\n"))},
          "render.tar.zst":($r[0]+{release:("render-"+$rk)})}}' > "$out/release.json"
cat "$out/release.json"
