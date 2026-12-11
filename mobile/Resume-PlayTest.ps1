# Resume the already checked 2feea89 test package after its two Android lint errors.
# Only generated Android configuration is repaired; source hashes remain enforced.
$ErrorActionPreference = 'Stop'
$SosyoOldLocation = Get-Location
$SosyoPrevious = @{}
foreach ($SosyoName in @('JAVA_HOME', 'PATH', 'ANDROID_HOME', 'ANDROID_SDK_ROOT', 'CI',
    'SOSYO_APP_VERSION', 'SOSYO_ANDROID_VERSION_CODE', 'SOSYO_UPLOAD_STORE_FILE',
    'SOSYO_UPLOAD_KEY_ALIAS', 'SOSYO_UPLOAD_STORE_PASSWORD', 'SOSYO_UPLOAD_KEY_PASSWORD')) {
    $SosyoPrevious[$SosyoName] = [Environment]::GetEnvironmentVariable($SosyoName, 'Process')
}
$SosyoLock = $null
$SosyoWork = $null
try {
    Set-Location -LiteralPath $PSScriptRoot
    . (Join-Path $PSScriptRoot 'scripts\windows-release-tools.ps1')
    . (Join-Path $PSScriptRoot 'scripts\android-build-repair.ps1')
    $SosyoManifestFile = Join-Path (Split-Path $PSScriptRoot -Parent) 'mobile-source-manifest.json'
    & node scripts/check-source-package.mjs $SosyoManifestFile
    if ($LASTEXITCODE -ne 0) { throw 'Existing source integrity check failed; do not modify the source manifest.' }
    $SosyoSource = Get-Content -LiteralPath $SosyoManifestFile -Raw | ConvertFrom-Json
    if ($SosyoSource.sourceCommit -ne '2feea896dfd0328dad70ddc349f8cad08e972a88') {
        throw 'This resume tool is for the original 2feea89 package. Use Publish-Mobile.ps1 with newer packages.'
    }
    Initialize-SosyoAndroid
    $SosyoHome = Join-Path $env:USERPROFILE '.sosyospark'
    $SosyoLock = [IO.File]::Open((Join-Path $SosyoHome 'release.lock'), [IO.FileMode]::OpenOrCreate, [IO.FileAccess]::ReadWrite, [IO.FileShare]::None)
    $SosyoStateFile = Join-Path $SosyoHome 'release-state.json'
    $SosyoState = Get-Content -LiteralPath $SosyoStateFile -Raw | ConvertFrom-Json
    $SosyoGradleFile = Join-Path $PSScriptRoot 'android\app\build.gradle'
    $SosyoGradle = [IO.File]::ReadAllText($SosyoGradleFile)
    $SosyoCodePattern = [regex]'(?m)^([ \t]*versionCode[ \t]+)(\d+)([ \t]*\r?)$'
    $SosyoCode = $SosyoCodePattern.Matches($SosyoGradle)
    $SosyoVersion = [regex]::Matches($SosyoGradle, 'versionName\s+"(\d+\.\d+\.\d+)"')
    if ($SosyoCode.Count -ne 1 -or $SosyoVersion.Count -ne 1) { throw 'Generated Android version settings are unexpected.' }
    & node scripts/check-generated-android.mjs
    if ($LASTEXITCODE -ne 0) { throw 'Existing Android Firebase/signing configuration is invalid.' }
    $SosyoArtifacts = Join-Path $PSScriptRoot 'artifacts'
    $SosyoWork = Join-Path $SosyoArtifacts ('resume-' + [guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Force -Path $SosyoWork | Out-Null
    $SosyoRequestFile = Join-Path $SosyoWork 'request.json'
    $SosyoPlanFile = Join-Path $SosyoWork 'plan.json'
    $SosyoReadiness = Get-Content -LiteralPath 'release-readiness.json' -Raw | ConvertFrom-Json
    $SosyoRequest = @{ target = 'Candidate'; version = $SosyoVersion[0].Groups[1].Value
        lastCode = [Math]::Max([int]$SosyoState.lastIssuedVersionCode, [int]$SosyoCode[0].Groups[2].Value)
        sourceCommit = $SosyoSource.sourceCommit; readiness = $SosyoReadiness }
    [IO.File]::WriteAllText($SosyoRequestFile, ($SosyoRequest | ConvertTo-Json -Depth 8), [Text.UTF8Encoding]::new($false))
    & node scripts/release-plan.mjs $SosyoRequestFile $SosyoPlanFile
    if ($LASTEXITCODE -ne 0) { throw 'Candidate version planning failed.' }
    $SosyoPlan = Get-Content -LiteralPath $SosyoPlanFile -Raw | ConvertFrom-Json
    $SosyoState.lastIssuedVersionCode = $SosyoPlan.versionCode
    Write-SosyoJsonAtomic $SosyoStateFile $SosyoState
    $env:SOSYO_APP_VERSION = $SosyoPlan.version
    $env:SOSYO_ANDROID_VERSION_CODE = [string]$SosyoPlan.versionCode
    if (-not $env:SOSYO_UPLOAD_STORE_FILE) { $env:SOSYO_UPLOAD_STORE_FILE = Join-Path $SosyoHome 'upload.jks' }
    if (-not $env:SOSYO_UPLOAD_KEY_ALIAS) { $env:SOSYO_UPLOAD_KEY_ALIAS = 'upload' }
    if (-not (Test-Path -LiteralPath $env:SOSYO_UPLOAD_STORE_FILE)) { throw 'Select the existing upload key; do not generate another key.' }
    $SosyoStoreSecret = Read-Host 'Existing upload keystore password' -AsSecureString
    $env:SOSYO_UPLOAD_STORE_PASSWORD = [Net.NetworkCredential]::new('', $SosyoStoreSecret).Password
    $SosyoKeySecret = Read-Host 'Key password (Enter = same password)' -AsSecureString
    $env:SOSYO_UPLOAD_KEY_PASSWORD = [Net.NetworkCredential]::new('', $SosyoKeySecret).Password
    if (-not $env:SOSYO_UPLOAD_KEY_PASSWORD) { $env:SOSYO_UPLOAD_KEY_PASSWORD = $env:SOSYO_UPLOAD_STORE_PASSWORD }
    $SosyoCertificate = Get-SosyoUploadCertificate $env:SOSYO_UPLOAD_STORE_FILE $env:SOSYO_UPLOAD_KEY_ALIAS (Join-Path $SosyoWork 'upload.cer')
    if ($env:SOSYO_EXPECTED_UPLOAD_CERT_SHA256 -and $env:SOSYO_EXPECTED_UPLOAD_CERT_SHA256 -ne $SosyoCertificate) {
        throw 'Upload key differs from the expected signing identity.'
    }
    Assert-SosyoUploadIdentity $SosyoCertificate (Join-Path $SosyoHome 'upload-certificate.sha256')
    $SosyoBundletool = Get-SosyoBundletool $PSScriptRoot
    $SosyoBackup = Join-Path $SosyoArtifacts ('android-config-backup-' + [guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Path $SosyoBackup | Out-Null
    foreach ($SosyoGenerated in @('android\local.properties', 'android\app\build.gradle', 'android\app\src\main\AndroidManifest.xml')) {
        Copy-Item -LiteralPath (Join-Path $PSScriptRoot $SosyoGenerated) -Destination (Join-Path $SosyoBackup ([IO.Path]::GetFileName($SosyoGenerated)))
    }
    Write-SosyoSdkProperties $PSScriptRoot $env:ANDROID_HOME
    Set-SosyoOptionalCameraManifest (Join-Path $PSScriptRoot 'android\app\src\main\AndroidManifest.xml')
    $SosyoReplacement = '${1}' + [string]$SosyoPlan.versionCode + '${3}'
    [IO.File]::WriteAllText($SosyoGradleFile, $SosyoCodePattern.Replace($SosyoGradle, $SosyoReplacement, 1), [Text.UTF8Encoding]::new($false))
    $env:CI = '1'
    $SosyoLog = Join-Path $SosyoArtifacts ('android-resume-' + $SosyoPlan.versionCode + '.log')
    Write-Host 'Resuming cached Android tasks with lint enabled. No prebuild or cache deletion.'
    Invoke-SosyoAndroidReleaseBuild $PSScriptRoot $SosyoLog
    $SosyoBundle = Join-Path $PSScriptRoot 'android\app\build\outputs\bundle\release\app-release.aab'
    Test-SosyoUploadSignature $SosyoBundle $env:SOSYO_UPLOAD_STORE_FILE $SosyoCertificate
    & node scripts/verify-bundle.mjs $SosyoBundle
    if ($LASTEXITCODE -ne 0) { throw 'Bundle/ELF 16 KB verification failed.' }
    Test-SosyoBundle $SosyoBundle $SosyoBundletool $SosyoPlan $SosyoWork
    $SosyoDestination = Join-Path $SosyoArtifacts $SosyoPlan.artifactName
    if (Test-Path -LiteralPath $SosyoDestination) { throw 'Refusing to overwrite an existing AAB.' }
    Copy-Item -LiteralPath $SosyoBundle -Destination $SosyoDestination
    $SosyoReceipt = @{ sourceCommit = $SosyoSource.sourceCommit; target = 'Candidate'; version = $SosyoPlan.version
        versionCode = $SosyoPlan.versionCode; artifact = $SosyoDestination
        sha256 = (Get-FileHash -LiteralPath $SosyoDestination -Algorithm SHA256).Hash.ToLowerInvariant()
        uploadCertificateSha256 = $SosyoCertificate; bundletoolValidated = $true
        generatedAndroidRepairs = @('escaped-sdk-property-LF', 'optional-camera-hardware')
        repairScriptSha256 = (Get-FileHash -LiteralPath $PSCommandPath -Algorithm SHA256).Hash.ToLowerInvariant()
        repairFunctionsSha256 = (Get-FileHash -LiteralPath (Join-Path $PSScriptRoot 'scripts\android-build-repair.ps1') -Algorithm SHA256).Hash.ToLowerInvariant()
        elfLoadAlignment16KbVerified = $true; generatedApkZipAlignmentVerified = $true
        googlePlayApproved = $false; realDeviceTestPerformed = $false; serverDeploymentPerformed = $false
        unfinishedRequirements = @($SosyoPlan.unfinished) }
    Write-SosyoJsonAtomic ($SosyoDestination + '.json') $SosyoReceipt
    Write-SosyoJsonAtomic (Join-Path $SosyoArtifacts 'latest-build.json') $SosyoReceipt
    $SosyoState.uploadCertificateSha256 = $SosyoCertificate
    Write-SosyoJsonAtomic $SosyoStateFile $SosyoState
    Write-Host ('TEST_AAB_CREATED: ' + $SosyoDestination)
    Invoke-Item -LiteralPath $SosyoArtifacts
} finally {
    if ($SosyoWork -and (Test-Path -LiteralPath $SosyoWork)) { Remove-Item -LiteralPath $SosyoWork -Recurse -Force }
    if ($SosyoLock) { $SosyoLock.Dispose() }
    foreach ($SosyoName in $SosyoPrevious.Keys) { [Environment]::SetEnvironmentVariable($SosyoName, $SosyoPrevious[$SosyoName], 'Process') }
    Set-Location -LiteralPath $SosyoOldLocation.Path
}
