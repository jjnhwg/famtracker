#!/usr/bin/env bash
# Put the latest `main` from GitHub on the live server, from your Mac.
#
# What it does, in order:
#   1. Checks that what's on GitHub's main matches your local main (the server
#      pulls from GitHub, so anything unpushed would silently be left out).
#   2. Logs in to the server over SSH, pulls main, and rebuilds the containers.
#   3. Waits for https://YOUR_DOMAIN/api/health to answer {"status":"ok"}.
#
# One-time setup: create .env.deploy in the repo root (it's gitignored):
#   DEPLOY_HOST=203.0.113.10                 # your Lightsail static IP
#   DEPLOY_DOMAIN=famcheckin.com             # the domain Caddy serves
#   DEPLOY_KEY=~/Downloads/famtracker.pem    # your SSH key
#
# Usage:  scripts/deploy.sh
set -euo pipefail

cd "$(dirname "$0")/.."

if [[ ! -f .env.deploy ]]; then
  echo "Missing .env.deploy. See the top of scripts/deploy.sh for what goes in it." >&2
  exit 1
fi
# shellcheck disable=SC1091
source .env.deploy
: "${DEPLOY_HOST:?set DEPLOY_HOST in .env.deploy}"
: "${DEPLOY_DOMAIN:?set DEPLOY_DOMAIN in .env.deploy}"
DEPLOY_KEY="${DEPLOY_KEY:-$HOME/Downloads/famtracker.pem}"
DEPLOY_KEY="${DEPLOY_KEY/#\~/$HOME}"

echo "==> Checking that main is pushed"
git fetch -q origin main
if [[ "$(git rev-parse main)" != "$(git rev-parse origin/main)" ]]; then
  echo "Your local main and GitHub's main differ. Push (or pull) first, then rerun." >&2
  exit 1
fi
echo "    deploying $(git log -1 --format='%h %s' origin/main)"

echo "==> Updating the server ($DEPLOY_HOST)"
ssh -i "$DEPLOY_KEY" "ubuntu@$DEPLOY_HOST" 'bash -s' <<'REMOTE'
set -euo pipefail
cd ~/famtracker
git checkout -q main
git pull --ff-only
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
docker image prune -f >/dev/null   # old builds pile up and fill the disk
docker compose -f docker-compose.prod.yml --env-file .env.prod ps
REMOTE

echo "==> Waiting for https://$DEPLOY_DOMAIN/api/health"
for _ in $(seq 1 30); do
  if curl -fsS "https://$DEPLOY_DOMAIN/api/health" 2>/dev/null | grep -q '"ok"'; then
    echo "    Live and healthy."
    exit 0
  fi
  sleep 5
done
echo "Health check didn't pass after 2.5 minutes. Look at: ssh in, then 'prod ps' and 'prod logs'." >&2
exit 1
