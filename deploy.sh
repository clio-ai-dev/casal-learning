#!/bin/bash
# Rebuild the catalog and push to GitHub Pages if anything changed. Safe to run from cron.
set -euo pipefail
export PATH="$HOME/.venvs/openclaw/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin"
cd "$(dirname "$0")"
source "$HOME/.openclaw/workspace/.secrets.env"
python3 build_catalog.py
git add -A
if git diff --cached --quiet; then echo "no changes $(date -u +%FT%TZ)"; exit 0; fi
git -c user.name="Clio" -c user.email="clio-ai-dev@users.noreply.github.com" commit -qm "Update catalog $(date -u +%F)"
git push -q "https://x-access-token:${CLIO_GITHUB_TOKEN}@github.com/clio-ai-dev/casal-learning.git" HEAD:main
# publish to the clioai.dev home page
SITE="$HOME/repos/clio-ai-dev.github.io"
git -C "$SITE" pull -q --rebase "https://x-access-token:${CLIO_GITHUB_TOKEN}@github.com/clio-ai-dev/clio-ai-dev.github.io.git" main
cp docs/app.js docs/catalog.json "$SITE/"
V=$(md5 -q docs/app.js | cut -c1-8)
sed "s#src=\"app.js[^\"]*\"#src=\"app.js?v=$V\"#" docs/index.html > "$SITE/index.html"
git -C "$SITE" add index.html app.js catalog.json
if ! git -C "$SITE" diff --cached --quiet; then
  git -C "$SITE" -c user.name="Clio" -c user.email="clio-ai-dev@users.noreply.github.com" commit -qm "Update Casal Learning catalog $(date -u +%F)"
  git -C "$SITE" push -q "https://x-access-token:${CLIO_GITHUB_TOKEN}@github.com/clio-ai-dev/clio-ai-dev.github.io.git" HEAD:main
fi
echo "deployed $(date -u +%FT%TZ)"
