param([switch]$CheckOnly)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
if (-not (Test-Path -LiteralPath '.\package.json')) { throw 'Keep this script in the mobile folder.' }

$SosyoSdkRoot = $null
foreach ($SosyoCandidate in @($env:ANDROID_HOME, $env:ANDROID_SDK_ROOT, (Join-Path $env:LOCALAPPDATA 'Android\Sdk'))) {
    if ($SosyoCandidate -and (Test-Path -LiteralPath (Join-Path $SosyoCandidate 'platforms\android-37.0\android.jar'))) {
        $SosyoSdkRoot = (Resolve-Path -LiteralPath $SosyoCandidate).Path
        break
    }
}
if (-not $CheckOnly -and -not $SosyoSdkRoot) { throw 'Android SDK platform 37.0 was not found.' }
if ($SosyoSdkRoot) {
    $env:ANDROID_HOME = $SosyoSdkRoot
    if ($env:ANDROID_SDK_ROOT) { $env:ANDROID_SDK_ROOT = $SosyoSdkRoot }
}
if (-not $env:JAVA_HOME) {
    $SosyoJdk = Join-Path $env:ProgramFiles 'Android\Android Studio\jbr'
    if (Test-Path -LiteralPath (Join-Path $SosyoJdk 'bin\java.exe')) { $env:JAVA_HOME = $SosyoJdk }
}

corepack pnpm install --frozen-lockfile
if ($LASTEXITCODE -ne 0) { throw 'Mobile dependency installation failed.' }
corepack pnpm typecheck
if ($LASTEXITCODE -ne 0) { throw 'Native TypeScript failed. Android generation was not started.' }
corepack pnpm test
if ($LASTEXITCODE -ne 0) { throw 'Native tests failed. Android generation was not started.' }
if ($CheckOnly) { Write-Host 'NATIVE_CHECKS_PASSED. No Android build or server change performed.'; exit 0 }

node scripts/firebase-config.mjs
if ($LASTEXITCODE -ne 0) { throw 'Firebase client configuration failed validation.' }
corepack pnpm exec expo prebuild --platform android --no-install
if ($LASTEXITCODE -ne 0) { throw 'Android generation failed.' }
node scripts/check-generated-android.mjs
if ($LASTEXITCODE -ne 0) { throw 'Generated Android configuration failed validation.' }

$SosyoPropertiesPath = Join-Path $PSScriptRoot 'android\local.properties'
$SosyoProperties = ''
if (Test-Path -LiteralPath $SosyoPropertiesPath) { $SosyoProperties = [IO.File]::ReadAllText($SosyoPropertiesPath) }
$SosyoProperties = [regex]::Replace($SosyoProperties, '(?m)^[ \t]*sdk\.dir[ \t]*[=:][^\r\n]*', '')
$SosyoProperties = $SosyoProperties.TrimEnd() + "`r`nsdk.dir=" + $SosyoSdkRoot.Replace('\', '/') + "`r`n"
[IO.File]::WriteAllText($SosyoPropertiesPath, $SosyoProperties, [Text.UTF8Encoding]::new($false))

corepack pnpm exec expo run:android --device
if ($LASTEXITCODE -ne 0) { throw 'Android development build failed. Share the What went wrong section.' }
