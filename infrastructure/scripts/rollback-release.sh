#!/usr/bin/env bash
set -Eeuo pipefail
HERE="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
# Pointer-only primitive, NOT a completed application rollback. Operator must
# restart/validate API -> Worker -> Web against the same restored release.
exec python3 "$HERE/../deployment/release.py" rollback "$@"