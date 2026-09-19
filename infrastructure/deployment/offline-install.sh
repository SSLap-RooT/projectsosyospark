#!/usr/bin/env bash
# Shared by disposable host preflight and staged build. Caller owns isolation.
set -Eeuo pipefail
[[ $(/usr/local/bin/pnpm --version) == 9.15.9 ]] || { echo 'CONFIG_PRECONDITION_FAILED' >&2; exit 1; }
exec /usr/local/bin/pnpm install --offline --frozen-lockfile --ignore-scripts \
  --package-import-method=copy --child-concurrency=1 --network-concurrency=1 \
  --store-dir=/opt/sosyospark/.local/share/pnpm/store \
  --filter '@sosyospark/api...' --filter '@sosyospark/worker...' --filter '@sosyospark/web...'