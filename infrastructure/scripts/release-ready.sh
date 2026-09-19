#!/usr/bin/env bash
# Identical local/CI gate; never sources .env.local or calls a deploy command.
set -Eeuo pipefail
[[ $# == 0 ]] || { echo 'release:ready accepts no bypass flags' >&2; exit 1; }
root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)
if [[ ${GITHUB_ACTIONS:-} == true ]]; then
  [[ ${GITHUB_SHA:-} =~ ^[a-f0-9]{40}$ && $(git -C "$root" rev-parse HEAD) == "$GITHUB_SHA" ]] || {
    echo 'CI_CHECKOUT_IDENTITY_MISMATCH' >&2; exit 1;
  }
  git -C "$root" diff --cached --quiet HEAD -- || {
    echo 'CI_INDEX_DIFFERS_FROM_EXACT_COMMIT' >&2; exit 1;
  }
fi
node=$(command -v node)
pnpm=$(command -v pnpm)
corepack_home=${COREPACK_HOME:-${XDG_CACHE_HOME:-$HOME/.cache}/node/corepack}
privilege=()
[[ $(id -u) == 0 ]] || privilege=(sudo -n)
exec "${privilege[@]}" /usr/bin/env -i PATH=/usr/local/bin:/usr/bin:/bin LANG=C.UTF-8 \
  /usr/bin/python3 -I -B "$root/infrastructure/validation/release_ready.py" \
  --source "$root" --node "$node" --pnpm "$pnpm" --corepack-home "$corepack_home"