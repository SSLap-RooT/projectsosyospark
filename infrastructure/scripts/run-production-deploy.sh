#!/usr/bin/env bash
set -Eeuo pipefail
# This mutable file is never a privilege boundary, even if invoked with sudo.
printf '%s\n' 'Retired launcher. Use sudo /usr/local/sbin/sosyospark-deploy --candidate PATH --commit SHA --preflight-only|--start' >&2
exit 1