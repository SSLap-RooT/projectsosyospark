#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ENV_FILE="${ROOT_DIR}/.env.local"

if [[ -f "${ENV_FILE}" ]]; then
  set -a
  # shellcheck disable=SC1090
  source "${ENV_FILE}"
  set +a
else
  echo "Missing ${ENV_FILE}" >&2
  exit 1
fi

API_HOST="${API_HOST:-127.0.0.1}"
API_PORT="${API_PORT:-4000}"
BASE="http://${API_HOST}:${API_PORT}"

echo "Checking ${BASE}/api/v1/health/live"
curl -fsS "${BASE}/api/v1/health/live" | sed 's/"[^"]*password[^"]*"/"[REDACTED]"/gi' || true
echo
curl -fsS -o /tmp/sosyospark-live.json -w "live_http=%{http_code}\n" "${BASE}/api/v1/health/live"

echo "Checking ${BASE}/api/v1/health/ready"
curl -fsS -o /tmp/sosyospark-ready.json -w "ready_http=%{http_code}\n" "${BASE}/api/v1/health/ready"
python3 - <<'PY'
import json
from pathlib import Path
ready = json.loads(Path('/tmp/sosyospark-ready.json').read_text())
print(json.dumps({
  'status': ready.get('status'),
  'service': ready.get('service'),
  'checks': [
    {'name': c.get('name'), 'status': c.get('status'), 'latencyMs': c.get('latencyMs')}
    for c in ready.get('checks', [])
  ]
}, indent=2))
PY
