#!/usr/bin/env bash
set -Eeuo pipefail
[[ $# -le 1 && ${1:---dry-run} =~ ^(--dry-run|--execute)$ ]] || exit 1
ENV=/opt/sosyospark/app/.env.local
SHARED=/opt/sosyospark/shared
[[ $(stat -Lc '%a:%U' "$ENV") == 600:sosyospark && ! -L "$ENV" ]] || { echo 'Unsafe legacy env' >&2; exit 1; }
[[ $(realpath -m "$SHARED") == "$SHARED" ]] || exit 1
if [[ ${1:---dry-run} != --execute ]]; then echo 'DRY-RUN: provision shared symlink, no secret copy'; exit 0; fi
[[ $EUID == 0 ]] || exit 1
if [[ ! -d "$SHARED" ]]; then install -d -o root -g sosyospark -m 0750 "$SHARED"; fi
[[ ! -e "$SHARED/production.env" && ! -L "$SHARED/production.env" ]] || exit 1
ln -s "$ENV" "$SHARED/production.env"