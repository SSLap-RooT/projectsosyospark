#!/usr/bin/env bash
set -Eeuo pipefail
# Deliberately separate from the legacy wrapper used by current services.
ENV_FILE=/opt/sosyospark/shared/production.env
[[ -f "$ENV_FILE" && -r "$ENV_FILE" ]] || { echo 'Shared production environment unavailable' >&2; exit 1; }
[[ $(stat -Lc '%a' "$ENV_FILE") == 600 ]] || { echo 'Production environment must be mode 0600' >&2; exit 1; }
[[ $(stat -Lc '%U' "$ENV_FILE") == sosyospark ]] || { echo 'Unexpected production environment owner' >&2; exit 1; }
set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a
exec "$@"