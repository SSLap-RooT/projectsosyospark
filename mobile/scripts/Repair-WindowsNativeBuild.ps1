$SosyoMobileRoot = Split-Path $PSScriptRoot -Parent
# Run from an elevated PowerShell. Changes only Windows long-path support,
# the user Android SDK Ninja binary, and this mobile project's generated files.
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $SosyoMobileRoot

$SosyoGradle = Join-Path $SosyoMobileRoot 'android\app\build.gradle'
# A fresh package may not have generated its Android project yet.
Get-Command node.exe -ErrorAction Stop | Out-Null
Get-Command corepack -ErrorAction Stop | Out-Null

$SosyoSdkRoot = $null
foreach ($SosyoCandidate in @($env:ANDROID_HOME, $env:ANDROID_SDK_ROOT, (Join-Path $env:LOCALAPPDATA 'Android\Sdk'))) {
    if ($SosyoCandidate -and (Test-Path -LiteralPath (Join-Path $SosyoCandidate 'cmake\3.22.1\bin\ninja.exe'))) {
        $SosyoSdkRoot = (Resolve-Path -LiteralPath $SosyoCandidate).Path
        break
    }
}
if (-not $SosyoSdkRoot) { throw 'Android SDK with CMake 3.22.1 not found. No changes made.' }
$env:ANDROID_HOME = $SosyoSdkRoot
if ($env:ANDROID_SDK_ROOT) { $env:ANDROID_SDK_ROOT = $SosyoSdkRoot }
if (-not $env:JAVA_HOME) {
    $SosyoJdk = Join-Path $env:ProgramFiles 'Android\Android Studio\jbr'
    if (Test-Path -LiteralPath (Join-Path $SosyoJdk 'bin\java.exe')) { $env:JAVA_HOME = $SosyoJdk }
}

$SosyoRegistryPath = 'HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem'
$SosyoRegistry = Get-ItemProperty -LiteralPath $SosyoRegistryPath
$SosyoLongPaths = ($SosyoRegistry.LongPathsEnabled -eq 1)
$SosyoIdentity = [Security.Principal.WindowsIdentity]::GetCurrent()
$SosyoPrincipal = [Security.Principal.WindowsPrincipal]::new($SosyoIdentity)
$SosyoIsAdmin = $SosyoPrincipal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $SosyoLongPaths -and -not $SosyoIsAdmin) {
    throw 'Open PowerShell with Run as administrator, then run this script again. Enabling Windows long paths requires administrator rights.'
}

# Fetch a pinned official release, verify the published archive digest,
# and check the executable before modifying the SDK binary.
$SosyoTools = Join-Path $env:LOCALAPPDATA 'SosyoSpark\android-tools\ninja-1.13.2'
New-Item -ItemType Directory -Path $SosyoTools -Force | Out-Null
$SosyoZip = Join-Path $SosyoTools 'ninja-win.zip'
$SosyoExpectedHash = '07fc8261b42b20e71d1720b39068c2e14ffcee6396b76fb7a795fb460b78dc65'
if (-not (Test-Path -LiteralPath $SosyoZip) -or (Get-FileHash -LiteralPath $SosyoZip -Algorithm SHA256).Hash -ne $SosyoExpectedHash) {
    Write-Host 'Downloading official Ninja 1.13.2...'
    Invoke-WebRequest -Uri 'https://github.com/ninja-build/ninja/releases/download/v1.13.2/ninja-win.zip' -OutFile $SosyoZip -UseBasicParsing
}
if ((Get-FileHash -LiteralPath $SosyoZip -Algorithm SHA256).Hash -ne $SosyoExpectedHash) {
    throw 'Ninja archive checksum mismatch. SDK binary was not changed.'
}
Expand-Archive -LiteralPath $SosyoZip -DestinationPath $SosyoTools -Force
$SosyoNewNinja = Join-Path $SosyoTools 'ninja.exe'
$SosyoNewVersion = & $SosyoNewNinja --version
if ($LASTEXITCODE -ne 0 -or "$SosyoNewVersion".Trim() -ne '1.13.2') { throw 'Downloaded Ninja failed its version check.' }

$SosyoNinja = Join-Path $SosyoSdkRoot 'cmake\3.22.1\bin\ninja.exe'
$SosyoOldVersion = & $SosyoNinja --version
if ($LASTEXITCODE -ne 0) { throw 'Could not read the current Ninja version.' }
Write-Host "Current SDK Ninja: $SosyoOldVersion"
if (-not $SosyoLongPaths) {
    $SosyoRegistryBackup = Join-Path $SosyoTools 'windows-long-paths-before.json'
    if (-not (Test-Path -LiteralPath $SosyoRegistryBackup)) {
        [ordered]@{ key = $SosyoRegistryPath; name = 'LongPathsEnabled'; existed = ($null -ne $SosyoRegistry.PSObject.Properties['LongPathsEnabled']); value = $SosyoRegistry.LongPathsEnabled } | ConvertTo-Json | Set-Content -LiteralPath $SosyoRegistryBackup -Encoding ASCII
    }
    New-ItemProperty -LiteralPath $SosyoRegistryPath -Name 'LongPathsEnabled' -PropertyType DWord -Value 1 -Force | Out-Null
}
Write-Host 'Windows long-path support: enabled'

# Stop Gradle before replacing its native build tool or discarding native caches.
if (Test-Path -LiteralPath (Join-Path $SosyoMobileRoot 'android\gradlew.bat')) {
    & (Join-Path $SosyoMobileRoot 'android\gradlew.bat') --stop
    if ($LASTEXITCODE -ne 0) { throw 'Could not stop Gradle. Close Android Studio and try again.' }
}
$SosyoNinjaBackup = "$SosyoNinja.before-sosyospark-fix"
if (-not (Test-Path -LiteralPath $SosyoNinjaBackup)) { Copy-Item -LiteralPath $SosyoNinja -Destination $SosyoNinjaBackup }
Copy-Item -LiteralPath $SosyoNewNinja -Destination $SosyoNinja -Force
Write-Host 'SDK Ninja updated to 1.13.2; original binary backed up.'

# Generated Android files will be configured by the build command.

# Verify that this exact SDK Ninja can create an output beyond MAX_PATH.
# This runs no Android compiler and prevents another blind Android retry.
$SosyoProbe = Join-Path $SosyoTools 'long-path-test'
$SosyoProbeScript = @'
const fs = require('node:fs');
const path = require('node:path');
const base = process.argv[2];
if (!base || path.basename(path.resolve(base)) !== 'long-path-test') {
  throw new Error('Expected the long-path-test directory as the script argument.');
}
fs.rmSync(base, {recursive:true, force:true});
fs.mkdirSync(base, {recursive:true});
const output = Array(14).fill('sosyospark_path_probe').join('/') + '/ok.txt';
const command = '"' + process.execPath.replace(/\\/g, '/') + '" -e "require(\'node:fs\').writeFileSync(process.argv[1], \'ok\')" "$out"';
fs.writeFileSync(path.join(base, 'build.ninja'), 'rule probe\n  command = ' + command + '\nbuild ' + output + ': probe\n');
console.log('Testing Ninja output path length: ' + path.join(base, output).length);
'@
$SosyoProbeScriptFile = Join-Path $SosyoTools 'prepare-long-path-test-v2.cjs'
[IO.File]::WriteAllText($SosyoProbeScriptFile, $SosyoProbeScript, [Text.UTF8Encoding]::new($false))
node $SosyoProbeScriptFile $SosyoProbe
if ($LASTEXITCODE -ne 0) { throw 'Could not prepare the long-path test.' }
if (-not (Test-Path -LiteralPath (Join-Path $SosyoProbe 'build.ninja'))) {
    throw 'The generated Ninja test file is missing. Android build was not started.'
}
& $SosyoNinja -C $SosyoProbe
if ($LASTEXITCODE -ne 0) {
    throw 'Ninja long-path test failed. Restart Windows and run this script again. If it still fails, share the test output; Android build was not started.'
}
Write-Host 'NINJA_LONG_PATH_TEST_PASSED'

node -e "const fs=require('node:fs'); for(const p of ['android/.cxx','android/build','android/app/.cxx','android/app/build','node_modules/expo-modules-core/android/.cxx','node_modules/expo-modules-core/android/build','node_modules/react-native-safe-area-context/android/.cxx','node_modules/react-native-safe-area-context/android/build']) fs.rmSync(p,{recursive:true,force:true});"
if ($LASTEXITCODE -ne 0) { throw 'Native build cache cleanup failed.' }
Write-Host 'WINDOWS_NATIVE_TOOLS_REPAIRED. Rerun Publish-Mobile.ps1; no app was built.'
