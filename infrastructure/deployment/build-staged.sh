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
/usr/bin/bash infrastructure/deployment/offline-install.sh
# Validated first, then atomically replaced in staging only.
/usr/bin/python3 -B infrastructure/deployment/build_config.py
for package in config contracts database ui; do
  /usr/local/bin/pnpm --dir "packages/$package" build
done
/usr/local/bin/pnpm --dir apps/api build
/usr/local/bin/pnpm --dir apps/worker build
# Production environment is shell-sourced, not passed on the command line.
/usr/bin/bash infrastructure/scripts/run-release-env.sh \
  /usr/bin/env NODE_ENV=production /usr/local/bin/pnpm --dir apps/web build