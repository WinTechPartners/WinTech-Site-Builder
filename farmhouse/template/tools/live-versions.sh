#!/usr/bin/env bash
# live-versions.sh: one line per partner preview: live version, checkout version, and who serves it.
# "local" = served from the main site's checkout (listed in local-previews.json); "builder" = proxied.
# usage: bash tools/live-versions.sh
WS="C:/Users/SteveWinfiel_12vs805/Documents/WinTech Partnersv2/app/public/ws"
LIST=$(cat "$WS/local-previews.json")
for s in $(printf '%s\n' arcticnetworksolutions avatarmanagedservices farmhousenetworking infotechinnovators jcttek khitservices promas quadracyber $(node -e "console.log(JSON.parse(require('fs').readFileSync(process.argv[1],'utf8')).join(' '))" "$WS/local-previews.json") | sort -u); do
  live=$(curl -s --max-time 20 "https://www.wintechpartners.com/ws/$s?nc=$RANDOM$RANDOM" | grep -o 'wintech-preview-version" content="[a-f0-9]*' | head -1 | sed 's/.*content="//')
  here=$(grep -o 'wintech-preview-version" content="[a-f0-9]*' "$WS/$s/index.html" 2>/dev/null | head -1 | sed 's/.*content="//')
  case "$LIST" in *"\"$s\""*) who=local;; *) who=builder;; esac
  printf '%-24s live=%-20s checkout=%-20s %s\n' "$s" "${live:-none}" "${here:-none}" "$who"
done
