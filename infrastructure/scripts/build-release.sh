#!/usr/bin/env bash
set -Eeuo pipefail
HERE="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
[[ $# -ge 1 && $# -le 2 ]] || { echo 'Usage: bash build-release.sh RELEASE_APP [--execute]' >&2; exit 1; }
APP=$1
[[ ${2:---dry-run} =~ ^(--execute|--dry-run)$ ]] || exit 1
python3 - "$HERE/../deployment" "$APP" <<'PY'
import sys
import os
sys.dont_write_bytecode = True
sys.path.insert(0, sys.argv[1])
from release import BASE, release
p = release(BASE, sys.argv[2])
if (p.parent / 'validated.json').exists() or (p.parent / 'build.started').exists():
    raise SystemExit('Release already built/attempted; create a fresh release')
for name in ['current', 'previous']:
    if (BASE / name).is_symlink() and (BASE / name).resolve() == p:
        raise SystemExit('Cannot build current or rollback release')
if any(x.is_symlink() for x in p.rglob('*')):
    raise SystemExit('Unbuilt snapshot must not contain symlinks')
if any((p / x).exists() for x in ['node_modules', 'apps/api/dist', 'apps/worker/dist', 'apps/web/.next']):
    raise SystemExit('Build requires a fresh source snapshot')
PY
if [[ ${2:---dry-run} != --execute ]]; then
  echo 'DRY-RUN: offline frozen install; config -> contracts -> database -> ui -> API -> Worker -> Web; seal'
  exit 0
fi
[[ $EUID == 0 ]] || { echo 'Resource-limited build launcher requires root' >&2; exit 1; }
[[ $(stat -c '%U' "$APP") == sosyospark ]] || exit 1
[[ -d /opt/sosyospark/.local/share/pnpm/store ]] || exit 1
[[ -f /sys/fs/cgroup/cgroup.controllers ]] || exit 1
for controller in cpu memory io; do grep -qw "$controller" /sys/fs/cgroup/cgroup.controllers || exit 1; done
python3 -B "$HERE/../deployment/resources.py"
exec 9>/opt/sosyospark/releases/.build.lock
flock -n 9 || { echo 'Another staged build is running' >&2; exit 1; }
python3 -B "$HERE/../deployment/resources.py"
[[ ! -e "$APP/../build.started" ]] || exit 1
(set -o noclobber; printf '%s\n' "$(date -u +%FT%TZ)" > "$APP/../build.started")
systemd-run --quiet --wait --pipe --collect \
  --unit="sosyospark-build-$(basename "$(dirname "$APP")")" \
  --property=User=sosyospark --property=Group=sosyospark \
  --property="WorkingDirectory=$APP" --property=CPUQuota=100% \
  --property=MemoryHigh=1792M --property=MemoryMax=2048M \
  --property=MemorySwapMax=0 --property=OOMPolicy=kill \
  --property=Nice=15 --property=IOSchedulingClass=idle \
  --property=KillMode=control-group --property=RuntimeMaxSec=3600 \
  --property=ProtectSystem=strict --property=ProtectHome=true \
  --property=PrivateTmp=true --property=NoNewPrivileges=true \
  --property="ReadWritePaths=$APP /opt/sosyospark/.local/share/pnpm/store" \
  --setenv=COREPACK_ENABLE_NETWORK=0 --setenv=COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
  --setenv=NODE_OPTIONS=--max-old-space-size=1024 \
  --setenv=NEXT_TELEMETRY_DISABLED=1 --setenv=CI=1 \
  /usr/bin/bash "$HERE/../deployment/build-staged.sh" "$APP"
python3 "$HERE/../deployment/release.py" seal "$APP" --execute
