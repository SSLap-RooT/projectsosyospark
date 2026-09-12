#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
COMPOSE_FILE="${ROOT_DIR}/infrastructure/docker/docker-compose.yml"
ENV_FILE="${ROOT_DIR}/.env.local"

docker compose --env-file "${ENV_FILE}" -f "${COMPOSE_FILE}" logs --tail=100 "$@"
