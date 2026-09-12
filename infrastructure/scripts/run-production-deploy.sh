#!/usr/bin/env bash
set -Eeuo pipefail
# Never source production credentials in the launcher.
exec /usr/bin/python3 -B /opt/sosyospark/app/infrastructure/deployment/detached.py "$@"