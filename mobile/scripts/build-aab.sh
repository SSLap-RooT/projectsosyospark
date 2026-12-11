#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
node scripts/preflight.mjs --release
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
CI=1 pnpm exec expo prebuild --platform android --no-install
cd android
./gradlew --no-daemon --max-workers=2 :app:lintRelease :app:bundleRelease
cd ..
mkdir -p artifacts
node scripts/verify-bundle.mjs android/app/build/outputs/bundle/release/app-release.aab
cp android/app/build/outputs/bundle/release/app-release.aab artifacts/sosyospark-release.aab
jarsigner -verify artifacts/sosyospark-release.aab
sha256sum artifacts/sosyospark-release.aab
