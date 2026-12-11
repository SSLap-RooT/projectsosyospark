$ErrorActionPreference = 'Stop'
if (-not (Get-Command keytool -ErrorAction SilentlyContinue)) { throw 'Add your JDK bin folder to PATH first.' }
$Directory = Join-Path $env:USERPROFILE '.sosyospark'
$Keystore = Join-Path $Directory 'upload.jks'
if (Test-Path $Keystore) { throw 'An upload keystore already exists. Preserve it; do not overwrite it.' }
New-Item -ItemType Directory -Force -Path $Directory | Out-Null
& keytool -genkeypair -keystore $Keystore -alias upload -keyalg RSA -keysize 3072 -validity 10000
if ($LASTEXITCODE -ne 0) { throw 'Upload key creation failed.' }
Write-Host 'Keep a secure backup of the keystore and its passwords. Do not add them to the source archive.'
