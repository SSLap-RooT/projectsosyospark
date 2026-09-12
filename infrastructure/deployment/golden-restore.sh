#!/usr/bin/env bash
set -Eeuo pipefail
set +x
ROOT="$(cd -- "$(dirname -- "$0")" && pwd)"
exec python3 -B "$ROOT/source/infrastructure/deployment/golden_restore.py" "$ROOT" "$@"