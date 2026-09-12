#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
COMPOSE_FILE="${ROOT_DIR}/infrastructure/docker/docker-compose.yml"
ENV_FILE="${ROOT_DIR}/.env.local"

# Stops containers without removing named volumes.
docker compose --env-file "${ENV_FILE}" -f "${COMPOSE_FILE}" down
