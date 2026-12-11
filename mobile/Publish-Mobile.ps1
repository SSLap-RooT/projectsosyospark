param([ValidateSet('Auto', 'Production', 'Candidate')][string]$Target = 'Auto')
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'scripts\windows-release-tools.ps1')
$SosyoOldLocation = Get-Location
$SosyoPrevious = @{}
foreach ($SosyoName in @('JAVA_HOME', 'PATH', 'ANDROID_HOME', 'ANDROID_SDK_ROOT', 'SOSYO_EXPECTED_UPLOAD_CERT_SHA256')) {
    $SosyoPrevious[$SosyoName] = [Environment]::GetEnvironmentVariable($SosyoName, 'Process')
}
$SosyoRequest = $null
$SosyoPlan = $null
$SosyoLock = $null
try {
    Set-Location -LiteralPath $PSScriptRoot
    $SosyoManifest = Join-Path (Split-Path $PSScriptRoot -Parent) 'mobile-source-manifest.json'
    & node scripts/check-source-package.mjs $SosyoManifest
    if ($LASTEXITCODE -ne 0) { throw 'Source verification failed; extract the complete CI package.' }
    Initialize-SosyoAndroid
    $SosyoSource = Get-Content -LiteralPath $SosyoManifest -Raw | ConvertFrom-Json
    $SosyoHome = Join-Path $env:USERPROFILE '.sosyospark'
    New-Item -ItemType Directory -Force -Path $SosyoHome | Out-Null
    $SosyoLock = [IO.File]::Open((Join-Path $SosyoHome 'release.lock'), [IO.FileMode]::OpenOrCreate, [IO.FileAccess]::ReadWrite, [IO.FileShare]::None)
    $SosyoStateFile = Join-Path $SosyoHome 'release-state.json'
    $SosyoState = @{ lastIssuedVersionCode = 0; uploadCertificateSha256 = '' }
    if (Test-Path -LiteralPath $SosyoStateFile) {
        $SosyoSaved = Get-Content -LiteralPath $SosyoStateFile -Raw | ConvertFrom-Json
        $SosyoState.lastIssuedVersionCode = [int]$SosyoSaved.lastIssuedVersionCode
        $SosyoState.uploadCertificateSha256 = [string]$SosyoSaved.uploadCertificateSha256
    }
    $SosyoVersion = Read-Host 'App version (example 0.1.1; Enter = 0.1.0)'
    if (-not $SosyoVersion) { $SosyoVersion = '0.1.0' }
    $SosyoPublished = Read-Host ('Last Play version code (Enter = ' + $SosyoState.lastIssuedVersionCode + '; first upload = 0)')
    if ($SosyoPublished) {
        $SosyoNumber = 0
        if (-not [int]::TryParse($SosyoPublished, [ref]$SosyoNumber) -or $SosyoNumber -lt 0) { throw 'Invalid Play version code.' }
        $SosyoState.lastIssuedVersionCode = [Math]::Max($SosyoState.lastIssuedVersionCode, $SosyoNumber)
    }
    $SosyoArtifacts = Join-Path $PSScriptRoot 'artifacts'
    New-Item -ItemType Directory -Force -Path $SosyoArtifacts | Out-Null
    $SosyoRequest = Join-Path $SosyoArtifacts ('request-' + [guid]::NewGuid().ToString('N') + '.json')
    $SosyoPlan = $SosyoRequest + '.plan.json'
    $SosyoInput = @{ target = $Target; version = $SosyoVersion; lastCode = $SosyoState.lastIssuedVersionCode
        sourceCommit = $SosyoSource.sourceCommit; readiness = (Get-Content release-readiness.json -Raw | ConvertFrom-Json) }
    [IO.File]::WriteAllText($SosyoRequest, ($SosyoInput | ConvertTo-Json -Depth 8), [Text.UTF8Encoding]::new($false))
    & node scripts/release-plan.mjs $SosyoRequest $SosyoPlan
    if ($LASTEXITCODE -ne 0) { throw 'Production requirements incomplete. Use -Target Candidate only for a test AAB.' }
    $SosyoRelease = Get-Content -LiteralPath $SosyoPlan -Raw | ConvertFrom-Json
    if ($SosyoRelease.target -eq 'Candidate') {
        Write-Host 'This creates only a labelled test AAB; it does not approve production.'
        $SosyoContinue = Read-Host 'Continue with test AAB? (Enter/Y = yes, N = cancel)'
        if ($SosyoContinue -match '^[NnHh]') { Write-Host 'Cancelled; no AAB created.'; return }
    }
    if (-not (Test-Path -LiteralPath 'google-services.json')) {
        $SosyoFirebaseCache = Join-Path $SosyoHome 'google-services.json'
        if (Test-Path -LiteralPath $SosyoFirebaseCache) { Copy-Item -LiteralPath $SosyoFirebaseCache -Destination 'google-services.json' }
        else { throw 'Copy the Android google-services.json into mobile, then rerun.' }
    }
    & node scripts/firebase-config.mjs
    if ($LASTEXITCODE -ne 0) { throw 'Firebase Android configuration is invalid.' }
    Copy-Item -LiteralPath 'google-services.json' -Destination (Join-Path $SosyoHome 'google-services.json') -Force
    if (-not $env:SOSYO_UPLOAD_STORE_FILE -and -not (Test-Path -LiteralPath (Join-Path $SosyoHome 'upload.jks'))) {
        Write-Host 'First setup: creating your permanent upload key. Back up the key and password.'
        & (Join-Path $PSScriptRoot 'scripts\Create-Upload-Key.ps1')
    }
    $SosyoState.lastIssuedVersionCode = $SosyoRelease.versionCode
    Write-SosyoJsonAtomic $SosyoStateFile $SosyoState
    $env:SOSYO_EXPECTED_UPLOAD_CERT_SHA256 = $SosyoState.uploadCertificateSha256
    & (Join-Path $PSScriptRoot 'scripts\Build-Aab.ps1') -Target $SosyoRelease.target -PlanFile $SosyoPlan
    $SosyoBuilt = Get-Content -LiteralPath (Join-Path $SosyoArtifacts 'latest-build.json') -Raw | ConvertFrom-Json
    if ($SosyoBuilt.sourceCommit -ne $SosyoSource.sourceCommit -or $SosyoBuilt.versionCode -ne $SosyoRelease.versionCode) {
        throw 'Build receipt does not match this source/version.'
    }
    $SosyoState.uploadCertificateSha256 = $SosyoBuilt.uploadCertificateSha256
    Write-SosyoJsonAtomic $SosyoStateFile $SosyoState
    Write-Host ('Ready artifact: ' + $SosyoBuilt.artifact)
    Write-Host 'Upload the .aab manually in Play Console. Your website was not deployed.'
    Invoke-Item -LiteralPath $SosyoArtifacts
} finally {
    if ($SosyoLock) { $SosyoLock.Dispose() }
    foreach ($SosyoTemporary in @($SosyoRequest, $SosyoPlan)) {
        if ($SosyoTemporary) { Remove-Item -LiteralPath $SosyoTemporary -ErrorAction SilentlyContinue }
    }
    foreach ($SosyoName in $SosyoPrevious.Keys) { [Environment]::SetEnvironmentVariable($SosyoName, $SosyoPrevious[$SosyoName], 'Process') }
    Set-Location -LiteralPath $SosyoOldLocation.Path
}
