#!/usr/bin/env bash
# deploy.sh: publish ONE partner concept to https://www.wintechpartners.com/ws/<slug>.
# Run it only after Steve says yes in chat. It holds a lock so partner sessions deploy one at a time,
# refuses to ship anything but this slug, and verifies every other preview is unchanged afterwards.
# usage: bash tools/deploy.sh <slug> <site_dir>/out/hosted "<deploy message>" [--dry-run]
# Takes 3 to 8 minutes: run it with a 600000 ms timeout or in the background.
set -euo pipefail
SLUG="${1:?slug}"; SRC="${2:?out/hosted folder}"; MSG="${3:?deploy message}"; DRY=0
[ "${4:-}" = "--dry-run" ] && DRY=1

REPO="C:/Users/SteveWinfiel_12vs805/Documents/WinTech Partnersv2"
WORK="C:/Users/SteveWinfiel_12vs805/Documents/WinTech-Site-Builder/partner-sites"
LOCK="$WORK/.deploy-lock"
RAILWAY_JS="C:/Users/SteveWinfiel_12vs805/AppData/Roaming/npm/node_modules/@railway/cli/bin/railway.js"
# The ONLY correct target (the one the Farmhouse deploy used on 2026-10-19). A bare `railway up` from the
# repo root deploys to the Claude-CMS project (link inherited from the home folder) and from app/ it uses
# a stale link. Always pass all three ids.
PROJECT=01dff63a-bafc-4f33-9fec-0b34a72b06d0
SERVICE=32d8835b-0756-4155-a2db-410572f49ca3
ENVIRONMENT=3e2e3641-7a0a-4e76-8445-e6ae7b733346
SITE=https://www.wintechpartners.com
# Every preview to check: the original 8, everything in local-previews.json, and the slug being deployed.
SLUGS=$(printf '%s\n' arcticnetworksolutions avatarmanagedservices farmhousenetworking infotechinnovators jcttek khitservices promas quadracyber "$SLUG" $(node -e "console.log(JSON.parse(require('fs').readFileSync(process.argv[1],'utf8')).join(' '))" "$REPO/app/public/ws/local-previews.json") | sort -u | tr '\n' ' ')

die(){ printf 'STOP: %b\n' "$*" >&2; exit 1; }
ver_of(){ grep -o 'wintech-preview-version" content="[a-f0-9]*' "$1" 2>/dev/null | head -1 | sed 's/.*content="//' || true; }
live_ver(){ curl -s --max-time 20 "$SITE/ws/$1?nc=$RANDOM$RANDOM" | grep -o 'wintech-preview-version" content="[a-f0-9]*' | head -1 | sed 's/.*content="//' || true; }

[[ "$SLUG" =~ ^[a-z0-9-]+$ ]] || die "bad slug $SLUG (lowercase letters, digits and hyphens only)"
[ -f "$SRC/index.html" ] && [ -f "$SRC/site.js" ] || die "$SRC must contain index.html and site.js (run tools/build.py first)"
grep -q 'data-preview="1"' "$SRC/index.html" || die "that is not the hosted build (no data-preview)"
grep -q "/ws/$SLUG/site.js" "$SRC/index.html" || die "that hosted build is not for /ws/$SLUG/"
if grep -q 'wintech-preview-version' "$SRC/index.html"; then die "the build already has a version tag; deploy the untagged build output"; fi
[ "$(grep -c '<head>' "$SRC/index.html")" = 1 ] || die "index.html must contain exactly one <head>"
[ -f "$RAILWAY_JS" ] || die "railway CLI not found at $RAILWAY_JS"

# 1. Lock (mkdir is atomic). Never delete another session's lock; if it looks stale, ask Steve.
mkdir -p "$WORK"
mkdir "$LOCK" 2>/dev/null || die "another session is deploying: $(cat "$LOCK/owner" 2>/dev/null). Wait a few minutes and retry."
echo "$SLUG $(date -u +%FT%TZ)" > "$LOCK/owner"
trap 'rm -rf "$LOCK"' EXIT

# 2. The site builder rewrites preview folders in this checkout; it must not be running.
if curl -s -o /dev/null --max-time 3 http://127.0.0.1:4173/; then die "WinTech-Site-Builder is running on port 4173. Ask Steve before deploying."; fi

# 3. Only preview files may ship: no uncommitted changes to tracked main-site files.
DIRTY=$(git -C "$REPO" status --porcelain -- . ':(exclude)app/public/ws' | grep -v '^??' || true)
[ -z "$DIRTY" ] || die "uncommitted main-site changes would ship with this deploy:\n$DIRTY"

# 4. Live versions BEFORE.
declare -A BEFORE
for s in $SLUGS; do BEFORE[$s]=$(live_ver "$s"); echo "before  $s ${BEFORE[$s]:-none}"; done

# 5. Every preview already served from this checkout must match what is live right now.
WS="$REPO/app/public/ws"
for s in $(node -e "console.log(JSON.parse(require('fs').readFileSync(process.argv[1],'utf8')).join(' '))" "$WS/local-previews.json"); do
  [ "$s" = "$SLUG" ] && continue
  lv=$(ver_of "$WS/$s/index.html")
  [ "$lv" = "${BEFORE[$s]}" ] || die "checkout copy of $s ($lv) differs from live (${BEFORE[$s]}); deploying would change it"
done

if [ $DRY = 1 ]; then T=$(mktemp -d); cp -r "$WS" "$T/ws"; WS="$T/ws"; echo "DRY RUN on a scratch copy: $WS"; fi

# 6. Back up, copy, tag, list, recompute deployment.json.
TS=$(date +%Y%m%d-%H%M%S)
if [ $DRY = 0 ]; then
  mkdir -p "$WORK/backups"
  [ -d "$WS/$SLUG" ] && cp -r "$WS/$SLUG" "$WORK/backups/$SLUG-$TS" && echo "backup  $WORK/backups/$SLUG-$TS"
  cp "$WS/local-previews.json" "$WORK/backups/local-previews-$TS.json"
fi
rm -rf "${WS:?}/${SLUG:?}"; cp -r "$SRC" "$WS/$SLUG"
H=$(sha256sum "$WS/$SLUG/index.html" | cut -c1-20)
sed -i "s|<head>|<head><meta name=\"wintech-preview-version\" content=\"$H\">|" "$WS/$SLUG/index.html"
[ "$(ver_of "$WS/$SLUG/index.html")" = "$H" ] || die "version tag was not written"
node -e "const fs=require('fs'),[f,s]=process.argv.slice(1),a=JSON.parse(fs.readFileSync(f,'utf8'));if(!a.includes(s))a.push(s);fs.writeFileSync(f,JSON.stringify(a))" "$WS/local-previews.json" "$SLUG"
V=$(cd "$WS" && find . -type f ! -name deployment.json -print0 | sort -z | xargs -0 cat | sha256sum | cut -c1-64)
printf '{"version":"%s"}' "$V" > "$WS/deployment.json"
echo "tagged  $SLUG $H"
echo "list    $(cat "$WS/local-previews.json")"

if [ $DRY = 1 ]; then
  echo "DRY RUN OK. A real run would now upload with:"
  echo "  cd \"$REPO\" && node \"$RAILWAY_JS\" up --detach --project $PROJECT --service $SERVICE --environment $ENVIRONMENT --message \"$MSG\""
  rm -rf "$T"; exit 0
fi

# 7. Upload the checkout (Railway builds app/ and serves it).
( cd "$REPO" && node "$RAILWAY_JS" up --detach --project "$PROJECT" --service "$SERVICE" --environment "$ENVIRONMENT" --message "$MSG" ) 2>&1 | tail -5

# 8. Wait for the new version (a build usually takes 2 to 4 minutes).
v=""
for i in $(seq 1 32); do v=$(live_ver "$SLUG"); [ "$v" = "$H" ] && break; sleep 15; done
[ "$v" = "$H" ] || die "version $H not live after 8 minutes (live: ${v:-none}). Check the Railway build log. Rollback steps are in the playbook."
echo "live    $SLUG $H"

# 9. Verify nothing else moved, the main site is up, and every file of this concept is served.
BAD=0
for s in $SLUGS; do
  [ "$s" = "$SLUG" ] && continue
  a=$(live_ver "$s")
  if [ "$a" = "${BEFORE[$s]}" ]; then echo "same    $s $a"; else echo "CHANGED $s ${BEFORE[$s]} -> $a"; BAD=1; fi
done
for u in / /ws/list; do c=$(curl -s -o /dev/null -w '%{http_code}' "$SITE$u"); echo "http    $u $c"; [ "$c" = 200 ] || BAD=1; done
while IFS= read -r f; do
  u="$f"
  # Multi-page: <page>.html at the root is the copy serve.json rewrites /ws/<slug>/<page> to; a direct request 301s
  # (clean URLs), so check the page URL instead. Folder pages (<page>/index.html) are checked by their URL too.
  if [[ "$f" != */* && "$f" == *.html && -f "$WS/$SLUG/${f%.html}/index.html" ]]; then u="${f%.html}"; fi
  c=$(curl -s -o /dev/null -w '%{http_code}' "$SITE/ws/$SLUG/$u"); [ "$c" = 200 ] || { echo "asset   $u $c"; BAD=1; }
done < <(cd "$WS/$SLUG" && { find . -type f ! -name index.html; find . -mindepth 2 -name index.html -exec dirname {} \; ; } | sed 's|^\./||')
[ $BAD = 0 ] || die "verification failed (see above). Rollback steps are in the playbook."
echo "DONE    $SITE/ws/$SLUG is live (version $H); all other previews unchanged"
