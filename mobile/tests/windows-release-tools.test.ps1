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
