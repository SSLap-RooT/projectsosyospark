$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
if (-not $env:SOSYO_UPLOAD_STORE_FILE) { $env:SOSYO_UPLOAD_STORE_FILE = Join-Path $env:USERPROFILE '.sosyospark\upload.jks' }
if (-not $env:SOSYO_UPLOAD_KEY_ALIAS) { $env:SOSYO_UPLOAD_KEY_ALIAS = 'upload' }
if (-not (Test-Path $env:SOSYO_UPLOAD_STORE_FILE)) { throw 'Create or select your upload keystore first.' }

try {
  $StoreSecret = Read-Host 'Upload keystore password' -AsSecureString
  $KeySecret = Read-Host 'Upload key password' -AsSecureString
  $env:SOSYO_UPLOAD_STORE_PASSWORD = [System.Net.NetworkCredential]::new('', $StoreSecret).Password
  $env:SOSYO_UPLOAD_KEY_PASSWORD = [System.Net.NetworkCredential]::new('', $KeySecret).Password
  & node scripts/preflight.mjs --release
  if ($LASTEXITCODE -ne 0) { throw 'Release prerequisites are incomplete; no AAB was created.' }
  & corepack pnpm install --frozen-lockfile
  if ($LASTEXITCODE -ne 0) { throw 'Dependency lock verification failed.' }
  & corepack pnpm typecheck
  if ($LASTEXITCODE -ne 0) { throw 'Native typecheck failed.' }
  & corepack pnpm test
  if ($LASTEXITCODE -ne 0) { throw 'Native unit tests failed.' }
  $env:CI = '1'
  & corepack pnpm exec expo prebuild --platform android --no-install
  if ($LASTEXITCODE -ne 0) { throw 'Android native generation failed.' }
  Push-Location android
  try {
    & .\gradlew.bat --no-daemon --max-workers=2 :app:lintRelease :app:bundleRelease
    if ($LASTEXITCODE -ne 0) { throw 'Android release build failed.' }
  } finally { Pop-Location }
  $Bundle = 'android\app\build\outputs\bundle\release\app-release.aab'
  & jarsigner -verify $Bundle
  if ($LASTEXITCODE -ne 0) { throw 'Bundle signature verification failed.' }
  & node scripts/verify-bundle.mjs $Bundle
  if ($LASTEXITCODE -ne 0) { throw 'Bundle structure or ELF page alignment verification failed.' }
  New-Item -ItemType Directory -Force -Path artifacts | Out-Null
  Copy-Item $Bundle 'artifacts\sosyospark-release.aab'
  Get-FileHash 'artifacts\sosyospark-release.aab' -Algorithm SHA256
  Write-Host 'AAB created. Complete bundletool/APK alignment and real-device checks before uploading.'
} finally {
  Remove-Item Env:SOSYO_UPLOAD_STORE_PASSWORD -ErrorAction SilentlyContinue
  Remove-Item Env:SOSYO_UPLOAD_KEY_PASSWORD -ErrorAction SilentlyContinue
}
