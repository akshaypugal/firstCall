#!/usr/bin/env bash
# Run ON THE SERVER, from the repo folder (/home/team2admin/gtm-studio), to deploy the latest main.
#   First time: create .env (see README "How to run"), then run:  bash deploy/deploy.sh --install-service
#   Every deploy after that:                                       bash deploy/deploy.sh
set -euo pipefail
cd "$(dirname "$0")/.."

if [ ! -f .env ]; then
  echo "Missing .env. Create it first (see README, 'How to run')." >&2
  exit 1
fi

git fetch --quiet origin main
git checkout --quiet main
git reset --hard --quiet origin/main
git rev-parse --short HEAD > .commit

python3 -m venv .venv
./.venv/bin/pip install --quiet --upgrade pip
./.venv/bin/pip install --quiet -r requirements.txt

if [ "${1:-}" = "--install-service" ]; then
  sudo install -m 644 deploy/gtm-studio.service /etc/systemd/system/gtm-studio.service
  sudo systemctl daemon-reload
  sudo systemctl enable gtm-studio
fi

sudo systemctl restart gtm-studio

port="$(grep -E '^PORT=' .env | cut -d= -f2 | tr -d '"' || true)"
port="${port:-80}"
for _ in $(seq 1 20); do
  if curl -fsS "http://127.0.0.1:${port}/health"; then
    echo
    echo "Deployed commit $(cat .commit)"
    exit 0
  fi
  sleep 1
done
echo "The app did not answer /health. Check: journalctl -u gtm-studio -n 50" >&2
exit 1
