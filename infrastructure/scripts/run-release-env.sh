#!/usr/bin/env bash
set -Eeuo pipefail
# Deliberately separate from the legacy wrapper used by current services.
# Dedicated service users must never fall back to the shared deployment file.
account=$(/usr/bin/id -un)
case "$account" in
  sosyospark-web|sosyospark-api|sosyospark-worker)
    exec /usr/bin/python3 -IB "$(dirname "$0")/../deployment/runtime_profiles.py" "$@"
    ;;
esac
ENV_FILE=/opt/sosyospark/shared/production.env
[[ -f "$ENV_FILE" && -r "$ENV_FILE" ]] || { echo 'Shared production environment unavailable' >&2; exit 1; }
[[ $(stat -Lc '%a' "$ENV_FILE") == 600 ]] || { echo 'Production environment must be mode 0600' >&2; exit 1; }
[[ $(stat -Lc '%U' "$ENV_FILE") == sosyospark ]] || { echo 'Unexpected production environment owner' >&2; exit 1; }
set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a
exec "$@"