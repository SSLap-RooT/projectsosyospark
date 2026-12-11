$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)

& node scripts/firebase-config.mjs
if ($LASTEXITCODE -ne 0) { throw 'Firebase Android configuration failed validation.' }
& corepack pnpm typecheck
if ($LASTEXITCODE -ne 0) { throw 'Native TypeScript check failed.' }
& corepack pnpm test
if ($LASTEXITCODE -ne 0) { throw 'Native unit tests failed.' }

$PreviousCi = $env:CI
try {
  $env:CI = '1'
  & corepack pnpm exec expo prebuild --platform android --no-install
  if ($LASTEXITCODE -ne 0) { throw 'Android project generation failed.' }
  & node scripts/check-generated-android.mjs
  if ($LASTEXITCODE -ne 0) { throw 'Generated Android configuration failed validation.' }
} finally {
  if ($null -eq $PreviousCi) { Remove-Item Env:CI -ErrorAction SilentlyContinue }
  else { $env:CI = $PreviousCi }
}
Write-Host 'Android project generated and configuration checked. No AAB or APK has been built.'
