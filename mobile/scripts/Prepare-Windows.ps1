$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)

if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'Install Node.js 22 LTS with Corepack first: https://nodejs.org/' }
if (-not (Get-Command corepack -ErrorAction SilentlyContinue)) { throw 'Corepack is required to use the pinned pnpm version.' }
$Disk = Get-PSDrive -Name (Get-Location).Drive.Name
if ($Disk.Free -lt 10GB) { throw 'At least 10 GB free space is required before installing Android dependencies.' }

# This folder has its own pnpm workspace; the website lockfile is never modified.
& corepack pnpm install
if ($LASTEXITCODE -ne 0) { throw 'Mobile dependency installation failed.' }
& corepack pnpm exec expo install --check
if ($LASTEXITCODE -ne 0) { throw 'Review the Expo / React Native dependency compatibility report.' }
& corepack pnpm typecheck
if ($LASTEXITCODE -ne 0) { throw 'Native TypeScript check failed. Save the error output for review.' }
& corepack pnpm test
if ($LASTEXITCODE -ne 0) { throw 'Native client unit tests failed.' }
Write-Host 'Dependencies and TypeScript verified. The project is still a development candidate; consult release-readiness.json.'
