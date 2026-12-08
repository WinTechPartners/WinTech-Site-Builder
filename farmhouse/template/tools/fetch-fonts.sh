#!/usr/bin/env bash
# fetch-fonts.sh: download one self-hosted Latin woff2 (plus its OFL license) from Fontsource on jsdelivr.
# usage: bash tools/fetch-fonts.sh <fontsource-id> <file-name> <fonts-dir> [italic|<static-weight>]
#   bash tools/fetch-fonts.sh space-grotesk body src/fonts            variable font, normal style
#   bash tools/fetch-fonts.sh fraunces display-italic src/fonts italic variable font, italic style
#   bash tools/fetch-fonts.sh archivo-black display src/fonts 400      static font (no variable build)
# The id is the Google Fonts name, lowercased, spaces to hyphens. Prints the @font-face line to paste.
set -euo pipefail
ID="${1:?fontsource id}"; NAME="${2:?file name}"; DIR="${3:?fonts dir}"; MODE="${4:-normal}"
mkdir -p "$DIR"
if [[ "$MODE" =~ ^[0-9]+$ ]]; then PKG="@fontsource/$ID"; FILE="$ID-latin-$MODE-normal.woff2"; W="$MODE"; STYLE=normal
else PKG="@fontsource-variable/$ID"; FILE="$ID-latin-wght-$MODE.woff2"; W="100 900"; STYLE="$MODE"; fi
VER=$(curl -sf "https://data.jsdelivr.com/v1/packages/npm/$PKG/resolved" | sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' | head -1)
[ -n "$VER" ] || { echo "package $PKG not found on jsdelivr; try the static form with a weight, or check the id on fontsource.org"; exit 1; }
curl -sfL "https://cdn.jsdelivr.net/npm/$PKG@$VER/files/$FILE" -o "$DIR/$NAME.woff2" || { echo "no file $FILE in $PKG@$VER"; exit 1; }
[ "$(head -c 4 "$DIR/$NAME.woff2")" = "wOF2" ] || { echo "$DIR/$NAME.woff2 is not a woff2 file"; rm -f "$DIR/$NAME.woff2"; exit 1; }
curl -sfL "https://cdn.jsdelivr.net/npm/$PKG@$VER/LICENSE" -o "$DIR/$NAME-OFL.txt" || echo "warning: no LICENSE file found; record the font license yourself"
echo "saved $DIR/$NAME.woff2 ($(wc -c < "$DIR/$NAME.woff2") bytes) from $PKG@$VER"
echo "@font-face{font-family:\"$ID\";src:url({{P}}fonts/$NAME.woff2) format(\"woff2\");font-weight:$W;font-style:$STYLE;font-display:swap}"
