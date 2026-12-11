function Write-SosyoJsonAtomic([string]$Path, $Value) {
    $SosyoTemporary = $Path + '.' + [guid]::NewGuid().ToString('N') + '.tmp'
    try {
        [IO.File]::WriteAllText($SosyoTemporary, ($Value | ConvertTo-Json -Depth 8), [Text.UTF8Encoding]::new($false))
        if ([IO.File]::Exists($Path)) { [IO.File]::Replace($SosyoTemporary, $Path, ($Path + '.previous')) }
        else { [IO.File]::Move($SosyoTemporary, $Path) }
    } finally {
        if ([IO.File]::Exists($SosyoTemporary)) { [IO.File]::Delete($SosyoTemporary) }
    }
}

function Assert-SosyoUploadIdentity([string]$Certificate, [string]$PinFile) {
    if ($Certificate -notmatch '^[a-f0-9]{64}$') { throw 'Invalid upload certificate digest.' }
    if ([IO.File]::Exists($PinFile)) {
        if ([IO.File]::ReadAllText($PinFile).Trim() -ne $Certificate) { throw 'Upload signing identity changed; select the original upload key.' }
    } else {
        $SosyoStream = [IO.File]::Open($PinFile, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write, [IO.FileShare]::None)
        try {
            $SosyoBytes = [Text.Encoding]::ASCII.GetBytes($Certificate + "`n")
            $SosyoStream.Write($SosyoBytes, 0, $SosyoBytes.Length)
            $SosyoStream.Flush($true)
        } finally { $SosyoStream.Dispose() }
    }
}

function Initialize-SosyoAndroid {
    $SosyoJdkCandidates = @($env:JAVA_HOME)
    if ($env:ProgramFiles) { $SosyoJdkCandidates += (Join-Path $env:ProgramFiles 'Android\Android Studio\jbr') }
    if ($env:LOCALAPPDATA) { $SosyoJdkCandidates += (Join-Path $env:LOCALAPPDATA 'Programs\Android Studio\jbr') }
    foreach ($SosyoCandidate in $SosyoJdkCandidates) {
        if ($SosyoCandidate -and (Test-Path -LiteralPath (Join-Path $SosyoCandidate 'bin\java.exe'))) {
            $env:JAVA_HOME = $SosyoCandidate
            $env:PATH = (Join-Path $SosyoCandidate 'bin') + ';' + $env:PATH
            break
        }
    }
    foreach ($SosyoName in @('node', 'corepack', 'java', 'keytool', 'jarsigner')) {
        Get-Command $SosyoName -ErrorAction Stop | Out-Null
    }
    $SosyoSdkCandidates = @($env:ANDROID_HOME, $env:ANDROID_SDK_ROOT)
    if ($env:LOCALAPPDATA) { $SosyoSdkCandidates += (Join-Path $env:LOCALAPPDATA 'Android\Sdk') }
    foreach ($SosyoCandidate in $SosyoSdkCandidates) {
        if ($SosyoCandidate -and ((Test-Path (Join-Path $SosyoCandidate 'platforms\android-37.0\android.jar')) -or
            (Test-Path (Join-Path $SosyoCandidate 'platforms\android-37\android.jar')))) {
            $env:ANDROID_HOME = (Resolve-Path -LiteralPath $SosyoCandidate).Path
            $env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
            $SosyoNinja = Join-Path $env:ANDROID_HOME 'cmake\3.22.1\bin\ninja.exe'
            if (-not (Test-Path -LiteralPath $SosyoNinja)) { throw 'Install CMake 3.22.1 in Android Studio SDK Tools.' }
            $SosyoNinjaVersion = & $SosyoNinja --version
            if ($LASTEXITCODE -ne 0 -or [version]$SosyoNinjaVersion -lt [version]'1.13.2') {
                throw 'Run scripts\Repair-WindowsNativeBuild.ps1 once to repair SDK Ninja before building.'
            }
            $SosyoRegistry = Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem'
            if ($SosyoRegistry.LongPathsEnabled -ne 1) {
                throw 'Run scripts\Repair-WindowsNativeBuild.ps1 in administrator PowerShell once to enable long paths.'
            }
            return
        }
    }
    throw 'Android SDK platform 37 was not found. Install it in Android Studio SDK Manager.'
}

function Write-SosyoLocalProperties([string]$MobileRoot) {
    $SosyoFile = Join-Path $MobileRoot 'android\local.properties'
    $SosyoContents = ''
    if (Test-Path -LiteralPath $SosyoFile) { $SosyoContents = [IO.File]::ReadAllText($SosyoFile) }
    $SosyoContents = [regex]::Replace($SosyoContents, '(?m)^[ \t]*sdk\.dir[ \t]*[=:][^\r\n]*', '')
    $SosyoContents = $SosyoContents.TrimEnd() + "`r`nsdk.dir=" + $env:ANDROID_HOME.Replace('\', '/') + "`r`n"
    [IO.File]::WriteAllText($SosyoFile, $SosyoContents, [Text.UTF8Encoding]::new($false))
}

function Get-SosyoBundletool([string]$MobileRoot) {
    $SosyoMetadata = Get-Content -LiteralPath (Join-Path $MobileRoot 'android-tools.json') -Raw | ConvertFrom-Json
    $SosyoTool = $SosyoMetadata.bundletool
    if ($SosyoTool.version -notmatch '^\d+\.\d+\.\d+$' -or
        $SosyoTool.url -notmatch '^https://github\.com/google/bundletool/releases/download/[0-9.]+/bundletool-all-[0-9.]+\.jar$' -or
        $SosyoTool.sha256 -notmatch '^[a-f0-9]{64}$') { throw 'Invalid bundletool pin.' }
    $SosyoCache = Join-Path $env:LOCALAPPDATA 'SosyoSpark\android-tools'
    New-Item -ItemType Directory -Force -Path $SosyoCache | Out-Null
    $SosyoJar = Join-Path $SosyoCache ('bundletool-' + $SosyoTool.version + '.jar')
    if (-not (Test-Path -LiteralPath $SosyoJar) -or
        (Get-FileHash -LiteralPath $SosyoJar -Algorithm SHA256).Hash -ne $SosyoTool.sha256) {
        $SosyoDownload = $SosyoJar + '.download'
        try {
            Invoke-WebRequest -Uri $SosyoTool.url -OutFile $SosyoDownload -UseBasicParsing
            if ((Get-FileHash -LiteralPath $SosyoDownload -Algorithm SHA256).Hash -ne $SosyoTool.sha256) {
                throw 'Bundletool checksum mismatch; downloaded code will not run.'
            }
            Move-Item -LiteralPath $SosyoDownload -Destination $SosyoJar -Force
        } finally { Remove-Item -LiteralPath $SosyoDownload -ErrorAction SilentlyContinue }
    }
    return $SosyoJar
}

function Get-SosyoUploadCertificate([string]$Keystore, [string]$Alias, [string]$Destination) {
    & keytool -exportcert -keystore $Keystore -alias $Alias -storepass:env SOSYO_UPLOAD_STORE_PASSWORD -file $Destination
    if ($LASTEXITCODE -ne 0) { throw 'Cannot read the upload certificate. Check keystore, alias and password.' }
    return (Get-FileHash -LiteralPath $Destination -Algorithm SHA256).Hash.ToLowerInvariant()
}

function Test-SosyoUploadSignature([string]$Archive, [string]$Keystore, [string]$ExpectedCertificate) {
    & jarsigner -verify -strict -keystore $Keystore -storepass:env SOSYO_UPLOAD_STORE_PASSWORD $Archive
    if ($LASTEXITCODE -ne 0) { throw 'Upload archive signature verification failed.' }
    $SosyoCertificates = & keytool -printcert -jarfile $Archive -rfc
    if ($LASTEXITCODE -ne 0) { throw 'Cannot inspect archive signing certificate.' }
    $SosyoMatches = [regex]::Matches(($SosyoCertificates -join "`n"), '-----BEGIN CERTIFICATE-----\s*([A-Za-z0-9+/=\s]+)-----END CERTIFICATE-----')
    if ($SosyoMatches.Count -ne 1) { throw 'Expected exactly one upload signing certificate.' }
    $SosyoDer = [Convert]::FromBase64String($SosyoMatches[0].Groups[1].Value)
    $SosyoHasher = [Security.Cryptography.SHA256]::Create()
    try { $SosyoActual = ([BitConverter]::ToString($SosyoHasher.ComputeHash($SosyoDer))).Replace('-', '').ToLowerInvariant() }
    finally { $SosyoHasher.Dispose() }
    if ($SosyoActual -ne $ExpectedCertificate) { throw 'AAB signer differs from the selected upload key.' }
}

function Test-SosyoBundle([string]$Bundle, [string]$Bundletool, $Plan, [string]$WorkDirectory) {
    & java -jar $Bundletool validate ('--bundle=' + $Bundle)
    if ($LASTEXITCODE -ne 0) { throw 'Bundletool rejected the AAB.' }
    $SosyoXml = & java -jar $Bundletool dump manifest ('--bundle=' + $Bundle)
    if ($LASTEXITCODE -ne 0) { throw 'Cannot inspect the bundle manifest.' }
    [xml]$SosyoManifest = $SosyoXml -join "`n"
    $SosyoAndroid = 'http://schemas.android.com/apk/res/android'
    if ($SosyoManifest.manifest.package -ne 'com.sosyospark.app' -or
        $SosyoManifest.manifest.GetAttribute('versionCode', $SosyoAndroid) -ne [string]$Plan.versionCode -or
        $SosyoManifest.manifest.GetAttribute('versionName', $SosyoAndroid) -ne $Plan.version -or
        $SosyoManifest.manifest.application.GetAttribute('debuggable', $SosyoAndroid) -eq 'true') {
        throw 'Bundle package/version/debug settings differ from the release plan.'
    }
    $SosyoConfig = & java -jar $Bundletool dump config ('--bundle=' + $Bundle)
    if ($LASTEXITCODE -ne 0 -or ($SosyoConfig -join "`n") -notmatch 'PAGE_ALIGNMENT_16K') {
        throw 'AAB does not request 16 KB APK alignment.'
    }
    $SosyoZipalign = Get-ChildItem -LiteralPath (Join-Path $env:ANDROID_HOME 'build-tools') -Directory |
        Where-Object { $_.Name -match '^\d+\.\d+\.\d+$' -and (Test-Path (Join-Path $_.FullName 'zipalign.exe')) } |
        Sort-Object { [version]$_.Name } -Descending | Select-Object -First 1
    if (-not $SosyoZipalign) { throw 'Install Android SDK Build Tools with zipalign in SDK Manager.' }
    $SosyoApks = Join-Path $WorkDirectory 'verification.apks'
    # This APK is for ZIP alignment checks only. Play signs delivered APKs with
    # its app signing key; the AAB upload signature is verified separately.
    & java -jar $Bundletool build-apks ('--bundle=' + $Bundle) ('--output=' + $SosyoApks) --mode=universal --overwrite
    if ($LASTEXITCODE -ne 0) { throw 'Bundletool APK generation failed.' }
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $SosyoZip = [IO.Compression.ZipFile]::OpenRead($SosyoApks)
    $SosyoApk = Join-Path $WorkDirectory 'verification.apk'
    try {
        $SosyoEntry = $SosyoZip.GetEntry('universal.apk')
        if (-not $SosyoEntry) { throw 'Bundletool produced no universal APK.' }
        [IO.Compression.ZipFileExtensions]::ExtractToFile($SosyoEntry, $SosyoApk, $true)
    } finally { $SosyoZip.Dispose() }
    & (Join-Path $SosyoZipalign.FullName 'zipalign.exe') -c -P 16 -v 4 $SosyoApk
    if ($LASTEXITCODE -ne 0) { throw 'Generated APK ZIP alignment verification failed.' }
}
