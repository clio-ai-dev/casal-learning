#!/bin/bash
# Rebuild the catalog and push to GitHub Pages if anything changed. Safe to run from cron.
set -euo pipefail
export PATH="/usr/local/bin:/usr/bin:/bin:$HOME/.npm-global/bin"
cd "$(dirname "$0")"
source "$HOME/.openclaw/workspace/.secrets.env"
python3 build_catalog.py
git add -A
if git diff --cached --quiet; then echo "no changes $(date -u +%FT%TZ)"; exit 0; fi
git -c user.name="Clio" -c user.email="clio-ai-dev@users.noreply.github.com" commit -qm "Update catalog $(date -u +%F)"
git push -q "https://x-access-token:${CLIO_GITHUB_TOKEN}@github.com/clio-ai-dev/casal-learning.git" HEAD:main
echo "deployed $(date -u +%FT%TZ)"
