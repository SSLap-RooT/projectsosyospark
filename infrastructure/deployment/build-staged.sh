#!/usr/bin/env bash
set -Eeuo pipefail
# Internal helper, requires the launcher's write-restricted systemd cgroup.
[[ $(id -un) == sosyospark && -n ${INVOCATION_ID:-} ]] || exit 1
[[ $# == 1 && $1 == /opt/sosyospark/releases/*/app && $(realpath "$1") == "$1" ]] || exit 1
[[ ! -e "$1/../validated.json" && -f "$1/../build.started" ]] || exit 1
for pointer in /opt/sosyospark/current /opt/sosyospark/previous; do
  [[ ! -L "$pointer" || $(realpath "$pointer") != "$1" ]] || exit 1
done
grep -q '/sosyospark-build-' /proc/self/cgroup || exit 1
cd -- "$1"
[[ $(/usr/local/bin/pnpm --version) == 9.15.9 ]] || { echo 'Pinned pnpm 9.15.9 required' >&2; exit 1; }
/usr/local/bin/pnpm install --offline --frozen-lockfile --ignore-scripts \
  --package-import-method=copy --child-concurrency=1 --network-concurrency=1 \
  --store-dir=/opt/sosyospark/.local/share/pnpm/store \
  --filter '@sosyospark/api...' --filter '@sosyospark/worker...' --filter '@sosyospark/web...'
# Staging-only config edit; original/live config is never written.
python3 - <<'PY'
from pathlib import Path
p = Path('apps/web/next.config.ts')
s = p.read_text()
needle = 'const nextConfig: NextConfig = {'
if s.count(needle) != 1 or 'experimental:' in s:
    raise SystemExit('Next config changed; review single-worker injection')
p.write_text(s.replace(needle, needle + '\n  experimental: { cpus: 1, workerThreads: false },'))
PY
for package in config contracts database ui; do
  /usr/local/bin/pnpm --dir "packages/$package" build
done
/usr/local/bin/pnpm --dir apps/api build
/usr/local/bin/pnpm --dir apps/worker build
# Production environment is shell-sourced, not passed on the command line.
/usr/bin/bash infrastructure/scripts/run-release-env.sh \
  /usr/bin/env NODE_ENV=production /usr/local/bin/pnpm --dir apps/web build