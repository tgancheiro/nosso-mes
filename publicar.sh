#!/usr/bin/env bash
# Publica a pasta dist no ramo gh-pages (o endereço público do app).
set -e
cd "$(dirname "$0")"
export PATH="$PATH:/c/Program Files/nodejs"
npm run build
TMP="$(mktemp -d)"
cp -r dist/. "$TMP"
touch "$TMP/.nojekyll"
cd "$TMP"
git init -q -b gh-pages
git config user.name "tgancheiro"
git config user.email "tgancheiro@users.noreply.github.com"
git add -A
git commit -q -m "Publicação $(date +%Y-%m-%d\ %H:%M)"
git push -q -f https://github.com/tgancheiro/nosso-mes.git gh-pages
echo "Publicado."
