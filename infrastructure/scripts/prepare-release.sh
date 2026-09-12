#!/usr/bin/env bash
set -Eeuo pipefail
SOURCE=/opt/sosyospark/app
ROOT=/opt/sosyospark/releases
ID="$(date -u +%Y%m%dT%H%M%SZ)-$(python3 -c 'import secrets; print(secrets.token_hex(6))')"
DEST="$ROOT/$ID/app"
[[ $# -le 1 && ${1:---dry-run} =~ ^(--dry-run|--execute)$ ]] || { echo 'Usage: bash prepare-release.sh [--dry-run|--execute]' >&2; exit 1; }
[[ $(realpath -m "$ROOT") == "$ROOT" && ! -L "$SOURCE" ]] || { echo 'Unsafe source/release root' >&2; exit 1; }
[[ -f "$SOURCE/pnpm-lock.yaml" && -f "$SOURCE/pnpm-workspace.yaml" ]] || exit 1
if [[ ${1:---dry-run} == --dry-run ]]; then
  printf 'DRY-RUN: snapshot %s -> %s; no install/build/switch\n' "$SOURCE" "$DEST"
  exit 0
fi
[[ $(id -un) == sosyospark ]] || { echo 'Prepare as sosyospark, not root' >&2; exit 1; }
[[ -d "$ROOT" && -w "$ROOT" ]] || { echo 'Release root must be provisioned first' >&2; exit 1; }
umask 027
mkdir -- "$ROOT/$ID"
mkdir -- "$DEST"
# No --delete, hardlinks or dereferencing. Refuse source symlinks rather than
# accidentally importing secret links or links back into live runtime trees.
rsync -rpt --no-links \
  --exclude='/reference-ui' --exclude='.git' --exclude='node_modules' --exclude='.next' --exclude='dist' \
  --exclude='.turbo' --exclude='.env*' --exclude='.npmrc' \
  --exclude='coverage' --exclude='playwright-report' --exclude='test-results' \
  --exclude='*.log' --exclude='*.tsbuildinfo' --exclude='*.dump' \
  --exclude='backups' --exclude='tmp' --exclude='.cache' --exclude='__pycache__' \
  "$SOURCE/" "$DEST/"
# Only the reviewed non-secret workspace settings, never registry credentials.
printf '%s\n' 'auto-install-peers=true' 'strict-peer-dependencies=false' \
  'shamefully-hoist=false' 'fund=false' 'audit=false' \
  'prefer-workspace-packages=true' 'link-workspace-packages=true' > "$DEST/.npmrc"
cmp -- "$SOURCE/pnpm-lock.yaml" "$DEST/pnpm-lock.yaml"
printf '%s\n' "$DEST"