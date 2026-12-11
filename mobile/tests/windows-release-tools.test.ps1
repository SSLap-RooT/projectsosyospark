$ErrorActionPreference = 'Stop'
$SosyoMobile = Split-Path $PSScriptRoot -Parent
$SosyoFailures = @()
Get-ChildItem -LiteralPath $SosyoMobile -Filter '*.ps1' -Recurse |
    Where-Object { $_.FullName -notmatch '[\\/](node_modules|android|artifacts)[\\/]' } |
    ForEach-Object {
        $SosyoTokens = $null
        $SosyoErrors = $null
        [Management.Automation.Language.Parser]::ParseFile($_.FullName, [ref]$SosyoTokens, [ref]$SosyoErrors) | Out-Null
        foreach ($SosyoError in $SosyoErrors) { $SosyoFailures += ($_.Name + ': ' + $SosyoError.Message) }
    }
if ($SosyoFailures.Count) { throw ($SosyoFailures -join "`n") }
. (Join-Path $SosyoMobile 'scripts\windows-release-tools.ps1')
if ($env:JAVA_HOME) { $env:PATH = (Join-Path $env:JAVA_HOME 'bin') + ';' + $env:PATH }
$SosyoTemporary = Join-Path ([IO.Path]::GetTempPath()) ('ss-signature-test-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $SosyoTemporary | Out-Null
$SosyoPreviousSecret = $env:SOSYO_UPLOAD_STORE_PASSWORD
try {
    . (Join-Path $SosyoMobile 'scripts\android-build-repair.ps1')
    $SosyoFixtureMobile = Join-Path $SosyoTemporary 'fixture-mobile'
    New-Item -ItemType Directory -Path (Join-Path $SosyoFixtureMobile 'android') | Out-Null
    $SosyoPropertiesFile = Join-Path $SosyoFixtureMobile 'android\local.properties'
    [IO.File]::WriteAllText($SosyoPropertiesFile, "custom.value=keep\ this`r`nsdk.dir=C:/old-sdk`r`nsdk.dir=C:/duplicate-sdk`r`n")
    $SosyoFixtureSdk = 'C:\Users\Fixture User\AppData\Local\Android\Sdk'
    Write-SosyoSdkProperties $SosyoFixtureMobile $SosyoFixtureSdk
    Write-SosyoSdkProperties $SosyoFixtureMobile $SosyoFixtureSdk
    $SosyoPropertyText = [IO.File]::ReadAllText($SosyoPropertiesFile)
    if (-not $SosyoPropertyText.Contains('sdk.dir=C\:/Users/Fixture User/AppData/Local/Android/Sdk') -or
        $SosyoPropertyText.Contains("`r") -or [regex]::Matches($SosyoPropertyText, '(?m)^sdk\.dir=').Count -ne 1) {
        throw 'SDK properties still contain unescaped drive separators, CR characters or duplicate keys.'
    }
    & java (Join-Path $PSScriptRoot 'PropertiesProbe.java') $SosyoPropertiesFile 'C:/Users/Fixture User/AppData/Local/Android/Sdk'
    if ($LASTEXITCODE -ne 0) { throw 'Real Java Properties SDK roundtrip failed.' }
    $SosyoManifestFile = Join-Path $SosyoFixtureMobile 'android\AndroidManifest.xml'
    $SosyoXml = '<manifest xmlns:android="http://schemas.android.com/apk/res/android" xmlns:tools="http://schemas.android.com/tools" package="fixture"><uses-permission android:name="android.permission.CAMERA" tools:node="remove"/><uses-feature android:name="android.hardware.camera" android:required="true"/><uses-feature android:name="android.hardware.camera" android:required="true"/><uses-feature android:name="android.hardware.location.gps" android:required="true"/><application android:label="fixture"/></manifest>'
    [IO.File]::WriteAllText($SosyoManifestFile, $SosyoXml)
    Set-SosyoOptionalCameraManifest $SosyoManifestFile
    Set-SosyoOptionalCameraManifest $SosyoManifestFile
    [xml]$SosyoManifestResult = [IO.File]::ReadAllText($SosyoManifestFile)
    $SosyoAndroidNamespace = 'http://schemas.android.com/apk/res/android'
    foreach ($SosyoFeatureName in @('android.hardware.camera', 'android.hardware.camera.autofocus')) {
        $SosyoFeatureNodes = @($SosyoManifestResult.manifest.SelectNodes('uses-feature') | Where-Object { $_.GetAttribute('name', $SosyoAndroidNamespace) -eq $SosyoFeatureName })
        if ($SosyoFeatureNodes.Count -ne 1 -or $SosyoFeatureNodes[0].GetAttribute('required', $SosyoAndroidNamespace) -ne 'false') {
            throw 'Camera hardware is still required or duplicated.'
        }
    }
    $SosyoPermissionNodes = @($SosyoManifestResult.manifest.SelectNodes('uses-permission'))
    if ($SosyoPermissionNodes.Count -ne 1 -or $SosyoPermissionNodes[0].GetAttribute('node', 'http://schemas.android.com/tools') -ne 'remove') {
        throw 'The camera permission removal directive changed.'
    }
    $SosyoBatchFixture = Join-Path $SosyoFixtureMobile 'android\gradlew.bat'
    $SosyoBuildFixtureLog = Join-Path $SosyoTemporary 'gradle-fixture.log'
    $SosyoStartLocation = (Get-Location).Path
    $SosyoStartPreference = $ErrorActionPreference
    [IO.File]::WriteAllText($SosyoBatchFixture, "@echo off`r`necho fixture stdout`r`necho fixture stderr 1>&2`r`nexit /b 7`r`n", [Text.Encoding]::ASCII)
    $SosyoFailureDetected = $false
    try { Invoke-SosyoAndroidReleaseBuild $SosyoFixtureMobile $SosyoBuildFixtureLog }
    catch { $SosyoFailureDetected = $_.Exception.Message -like '*Saved log:*' }
    $SosyoLogged = Get-Content -LiteralPath $SosyoBuildFixtureLog -Raw
    if (-not $SosyoFailureDetected -or $SosyoLogged -notmatch 'fixture stdout' -or $SosyoLogged -notmatch 'fixture stderr' -or
        (Get-Location).Path -ne $SosyoStartLocation -or $ErrorActionPreference -ne $SosyoStartPreference) {
        throw 'Gradle failure/log capture did not preserve status, output, working directory and preferences.'
    }
    [IO.File]::WriteAllText($SosyoBatchFixture, "@echo off`r`necho fixture success`r`nexit /b 0`r`n", [Text.Encoding]::ASCII)
    Invoke-SosyoAndroidReleaseBuild $SosyoFixtureMobile $SosyoBuildFixtureLog
    $env:SOSYO_UPLOAD_STORE_PASSWORD = [guid]::NewGuid().ToString('N')
    $SosyoKey = Join-Path $SosyoTemporary 'fixture.p12'
    & keytool -genkeypair -keystore $SosyoKey -alias upload -keyalg RSA -keysize 2048 -validity 3650 -dname 'CN=Fixture' -storepass:env SOSYO_UPLOAD_STORE_PASSWORD -keypass:env SOSYO_UPLOAD_STORE_PASSWORD
    if ($LASTEXITCODE -ne 0) { throw 'Fixture key generation failed.' }
    $SosyoPayload = Join-Path $SosyoTemporary 'payload.txt'
    [IO.File]::WriteAllText($SosyoPayload, 'original fixture')
    $SosyoArchive = Join-Path $SosyoTemporary 'fixture.jar'
    & jar cf $SosyoArchive -C $SosyoTemporary payload.txt
    if ($LASTEXITCODE -ne 0) { throw 'Fixture archive creation failed.' }
    & jarsigner -keystore $SosyoKey -storepass:env SOSYO_UPLOAD_STORE_PASSWORD -keypass:env SOSYO_UPLOAD_STORE_PASSWORD $SosyoArchive upload
    if ($LASTEXITCODE -ne 0) { throw 'Fixture signing failed.' }
    $SosyoCertificate = Get-SosyoUploadCertificate $SosyoKey 'upload' (Join-Path $SosyoTemporary 'upload.cer')
    if ($SosyoCertificate -notmatch '^[a-f0-9]{64}$') { throw 'Certificate digest is not a scalar SHA256.' }
    $SosyoPin = Join-Path $SosyoTemporary 'certificate.sha256'
    Assert-SosyoUploadIdentity $SosyoCertificate $SosyoPin
    Assert-SosyoUploadIdentity $SosyoCertificate $SosyoPin
    $SosyoPinRefused = $false
    try { Assert-SosyoUploadIdentity ('0' * 64) $SosyoPin } catch { $SosyoPinRefused = $true }
    if (-not $SosyoPinRefused -or [IO.File]::ReadAllText($SosyoPin).Trim() -ne $SosyoCertificate) { throw 'Upload certificate pin was overwritten.' }
    $SosyoStatePath = Join-Path $SosyoTemporary 'state.json'
    Write-SosyoJsonAtomic $SosyoStatePath @{ lastIssuedVersionCode = 1 }
    Write-SosyoJsonAtomic $SosyoStatePath @{ lastIssuedVersionCode = 2 }
    if ((Get-Content $SosyoStatePath -Raw | ConvertFrom-Json).lastIssuedVersionCode -ne 2 -or
        (Get-Content ($SosyoStatePath + '.previous') -Raw | ConvertFrom-Json).lastIssuedVersionCode -ne 1) { throw 'Version state atomic replacement/backup failed.' }
    Test-SosyoUploadSignature $SosyoArchive $SosyoKey $SosyoCertificate
    $SosyoWrongKeyRefused = $false
    try { Test-SosyoUploadSignature $SosyoArchive $SosyoKey ('0' * 64) }
    catch { $SosyoWrongKeyRefused = $true }
    if (-not $SosyoWrongKeyRefused) { throw 'Another upload key was not refused.' }
    [IO.File]::WriteAllText($SosyoPayload, 'tampered fixture')
    & jar uf $SosyoArchive -C $SosyoTemporary payload.txt
    if ($LASTEXITCODE -ne 0) { throw 'Tampered fixture creation failed.' }
    $SosyoTamperRefused = $false
    try { Test-SosyoUploadSignature $SosyoArchive $SosyoKey $SosyoCertificate }
    catch { $SosyoTamperRefused = $true }
    if (-not $SosyoTamperRefused) { throw 'Modified signed payload was not refused.' }
    Write-Host 'WINDOWS_RELEASE_TOOLS_TESTS_PASSED: PS syntax, real signatures, wrong signer and tampered archive.'
} finally {
    $env:SOSYO_UPLOAD_STORE_PASSWORD = $SosyoPreviousSecret
    Remove-Item -LiteralPath $SosyoTemporary -Recurse -Force
}
# The final native command deliberately rejects the tampered fixture. Do not
# return its expected exit code to the Actions PowerShell wrapper after success.
$global:LASTEXITCODE = 0
