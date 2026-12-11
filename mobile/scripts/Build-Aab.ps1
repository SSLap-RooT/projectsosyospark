param([ValidateSet('Production', 'Candidate')][string]$Target = 'Production', [Parameter(Mandatory=$true)][string]$PlanFile)
$ErrorActionPreference = 'Stop'
$SosyoMobileRoot = Split-Path $PSScriptRoot -Parent
. (Join-Path $PSScriptRoot 'windows-release-tools.ps1')
$SosyoOldLocation = Get-Location
$SosyoPrevious = @{}
foreach ($SosyoName in @('JAVA_HOME', 'PATH', 'ANDROID_HOME', 'ANDROID_SDK_ROOT', 'CI', 'SOSYO_APP_VERSION',
    'SOSYO_ANDROID_VERSION_CODE', 'SOSYO_UPLOAD_STORE_FILE', 'SOSYO_UPLOAD_KEY_ALIAS',
    'SOSYO_UPLOAD_STORE_PASSWORD', 'SOSYO_UPLOAD_KEY_PASSWORD')) {
    $SosyoPrevious[$SosyoName] = [Environment]::GetEnvironmentVariable($SosyoName, 'Process')
}
$SosyoWork = $null
try {
    Set-Location -LiteralPath $SosyoMobileRoot
    Initialize-SosyoAndroid
    $SosyoPlan = Get-Content -LiteralPath $PlanFile -Raw | ConvertFrom-Json
    if ($SosyoPlan.target -ne $Target -or $SosyoPlan.artifactName -notmatch '^sosyospark-[0-9.]+-[0-9]+-(production|candidate)\.aab$') {
        throw 'Release plan target or artifact name is invalid.'
    }
    $env:SOSYO_APP_VERSION = $SosyoPlan.version
    $env:SOSYO_ANDROID_VERSION_CODE = [string]$SosyoPlan.versionCode
    if (-not $env:SOSYO_UPLOAD_STORE_FILE) { $env:SOSYO_UPLOAD_STORE_FILE = Join-Path $env:USERPROFILE '.sosyospark\upload.jks' }
    if (-not $env:SOSYO_UPLOAD_KEY_ALIAS) { $env:SOSYO_UPLOAD_KEY_ALIAS = 'upload' }
    if (-not (Test-Path -LiteralPath $env:SOSYO_UPLOAD_STORE_FILE)) { throw 'Upload key missing; run Publish-Mobile.ps1 first.' }
    $SosyoStoreSecret = Read-Host 'Upload keystore password' -AsSecureString
    $env:SOSYO_UPLOAD_STORE_PASSWORD = [Net.NetworkCredential]::new('', $SosyoStoreSecret).Password
    $SosyoKeySecret = Read-Host 'Key password (Enter = same password)' -AsSecureString
    $env:SOSYO_UPLOAD_KEY_PASSWORD = [Net.NetworkCredential]::new('', $SosyoKeySecret).Password
    if (-not $env:SOSYO_UPLOAD_KEY_PASSWORD) { $env:SOSYO_UPLOAD_KEY_PASSWORD = $env:SOSYO_UPLOAD_STORE_PASSWORD }
    & corepack pnpm install --frozen-lockfile
    if ($LASTEXITCODE -ne 0) { throw 'Frozen mobile dependency installation failed.' }
    $SosyoPreflight = @('scripts/preflight.mjs', '--release')
    if ($Target -eq 'Candidate') { $SosyoPreflight += '--candidate' }
    & node @SosyoPreflight
    if ($LASTEXITCODE -ne 0) { throw 'Build requirements incomplete; no AAB created.' }
    & corepack pnpm typecheck
    if ($LASTEXITCODE -ne 0) { throw 'Native typecheck failed.' }
    & corepack pnpm test
    if ($LASTEXITCODE -ne 0) { throw 'Native tests failed.' }
    $SosyoBundletool = Get-SosyoBundletool $SosyoMobileRoot
    $SosyoArtifacts = Join-Path $SosyoMobileRoot 'artifacts'
    New-Item -ItemType Directory -Force -Path $SosyoArtifacts | Out-Null
    $SosyoWork = Join-Path $SosyoArtifacts ('work-' + [guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Path $SosyoWork | Out-Null
    $SosyoCertificate = Get-SosyoUploadCertificate $env:SOSYO_UPLOAD_STORE_FILE $env:SOSYO_UPLOAD_KEY_ALIAS (Join-Path $SosyoWork 'upload.cer')
    if ($env:SOSYO_EXPECTED_UPLOAD_CERT_SHA256 -and $env:SOSYO_EXPECTED_UPLOAD_CERT_SHA256 -ne $SosyoCertificate) {
        throw 'Upload key differs from previous releases. Select the original key.'
    }
    $SosyoSigningHome = Join-Path $env:USERPROFILE '.sosyospark'
    New-Item -ItemType Directory -Force -Path $SosyoSigningHome | Out-Null
    Assert-SosyoUploadIdentity $SosyoCertificate (Join-Path $SosyoSigningHome 'upload-certificate.sha256')
    $env:CI = '1'
    & corepack pnpm exec expo prebuild --platform android --no-install
    if ($LASTEXITCODE -ne 0) { throw 'Android generation failed.' }
    & node scripts/check-generated-android.mjs
    if ($LASTEXITCODE -ne 0) { throw 'Generated Firebase/signing configuration is invalid.' }
    Write-SosyoLocalProperties $SosyoMobileRoot
    Push-Location android
    try {
        & .\gradlew.bat --no-daemon --max-workers=2 :app:lintRelease :app:bundleRelease
        if ($LASTEXITCODE -ne 0) { throw 'Android release compilation failed.' }
    } finally { Pop-Location }
    $SosyoBundle = Join-Path $SosyoMobileRoot 'android\app\build\outputs\bundle\release\app-release.aab'
    Test-SosyoUploadSignature $SosyoBundle $env:SOSYO_UPLOAD_STORE_FILE $SosyoCertificate
    & node scripts/verify-bundle.mjs $SosyoBundle
    if ($LASTEXITCODE -ne 0) { throw 'AAB structure or native ELF 16 KB alignment failed.' }
    Test-SosyoBundle $SosyoBundle $SosyoBundletool $SosyoPlan $SosyoWork
    $SosyoDestination = Join-Path $SosyoArtifacts $SosyoPlan.artifactName
    if (Test-Path -LiteralPath $SosyoDestination) { throw 'Artifact exists; create a new version instead of overwriting.' }
    Copy-Item -LiteralPath $SosyoBundle -Destination $SosyoDestination
    $SosyoResult = [ordered]@{
        schemaVersion = 1; sourceCommit = $SosyoPlan.sourceCommit; target = $Target
        version = $SosyoPlan.version; versionCode = $SosyoPlan.versionCode
        artifact = $SosyoDestination; sha256 = (Get-FileHash -LiteralPath $SosyoDestination -Algorithm SHA256).Hash.ToLowerInvariant()
        uploadCertificateSha256 = $SosyoCertificate; bundletoolValidated = $true
        elfLoadAlignment16KbVerified = $true; generatedApkZipAlignmentVerified = $true
        googlePlayApproved = $false; realDeviceTestPerformed = $false; runtime16KbTestPerformed = $false; serverDeploymentPerformed = $false
        unfinishedRequirements = @($SosyoPlan.unfinished)
    }
    $SosyoJson = $SosyoResult | ConvertTo-Json -Depth 8
    [IO.File]::WriteAllText(($SosyoDestination + '.json'), $SosyoJson, [Text.UTF8Encoding]::new($false))
    [IO.File]::WriteAllText((Join-Path $SosyoArtifacts 'latest-build.json'), $SosyoJson, [Text.UTF8Encoding]::new($false))
    Write-Host "AAB_CREATED: $SosyoDestination"
    if ($Target -eq 'Candidate') { Write-Host 'TEST CANDIDATE ONLY. Production acceptance is incomplete; this is not Play approval.' }
} finally {
    if ($SosyoWork -and (Test-Path -LiteralPath $SosyoWork)) { Remove-Item -LiteralPath $SosyoWork -Recurse -Force }
    foreach ($SosyoName in $SosyoPrevious.Keys) { [Environment]::SetEnvironmentVariable($SosyoName, $SosyoPrevious[$SosyoName], 'Process') }
    Set-Location -LiteralPath $SosyoOldLocation.Path
}
