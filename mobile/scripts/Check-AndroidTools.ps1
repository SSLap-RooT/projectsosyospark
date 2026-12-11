$ErrorActionPreference = 'Stop'
$SosyoProjectRoot = Split-Path $PSScriptRoot -Parent

# Read-only diagnostics. No environment variables or system settings are changed.
$SosyoJdkCandidates = @()
if ($env:JAVA_HOME) { $SosyoJdkCandidates += $env:JAVA_HOME }
if ($env:ProgramFiles) { $SosyoJdkCandidates += (Join-Path $env:ProgramFiles 'Android\Android Studio\jbr') }
if ($env:LOCALAPPDATA) { $SosyoJdkCandidates += (Join-Path $env:LOCALAPPDATA 'Programs\Android Studio\jbr') }
$SosyoJavaHome = $null
foreach ($SosyoCandidate in $SosyoJdkCandidates) {
  if (Test-Path (Join-Path $SosyoCandidate 'bin\java.exe')) { $SosyoJavaHome = $SosyoCandidate; break }
}
$SosyoJavaOnPath = Get-Command java -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1

$SosyoSdkCandidates = @()
if ($env:ANDROID_HOME) { $SosyoSdkCandidates += $env:ANDROID_HOME }
if ($env:ANDROID_SDK_ROOT) { $SosyoSdkCandidates += $env:ANDROID_SDK_ROOT }
if ($env:LOCALAPPDATA) { $SosyoSdkCandidates += (Join-Path $env:LOCALAPPDATA 'Android\Sdk') }
$SosyoSdkRoot = $null
foreach ($SosyoCandidate in $SosyoSdkCandidates) {
  if (Test-Path $SosyoCandidate -PathType Container) { $SosyoSdkRoot = $SosyoCandidate; break }
}
$SosyoPlatform = $false
$SosyoAdb = $false
if ($SosyoSdkRoot) {
  $SosyoPlatform = (Test-Path (Join-Path $SosyoSdkRoot 'platforms\android-37.0\android.jar')) -or (Test-Path (Join-Path $SosyoSdkRoot 'platforms\android-37\android.jar'))
  $SosyoAdb = Test-Path (Join-Path $SosyoSdkRoot 'platform-tools\adb.exe')
}

[ordered]@{
  javaFound = [bool]($SosyoJavaHome -or $SosyoJavaOnPath)
  javaHome = $SosyoJavaHome
  javaOnPath = [bool]$SosyoJavaOnPath
  sdkFound = [bool]$SosyoSdkRoot
  sdkPath = $SosyoSdkRoot
  platform37Installed = [bool]$SosyoPlatform
  platformToolsInstalled = [bool]$SosyoAdb
  gradleWrapperFound = [bool](Test-Path (Join-Path $SosyoProjectRoot 'android\gradlew.bat'))
  appBuildPerformed = $false
} | ConvertTo-Json
