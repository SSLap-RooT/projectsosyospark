function Write-SosyoSdkProperties([string]$MobileRoot, [string]$SdkRoot) {
    if (-not $SdkRoot -or $SdkRoot -match '[\r\n]') { throw 'Invalid Android SDK path.' }
    $SosyoFile = Join-Path $MobileRoot 'android\local.properties'
    $SosyoContents = ''
    if (Test-Path -LiteralPath $SosyoFile) { $SosyoContents = [IO.File]::ReadAllText($SosyoFile) }
    $SosyoContents = $SosyoContents.Replace("`r`n", "`n").Replace("`r", "`n")
    $SosyoContents = [regex]::Replace($SosyoContents, '(?m)^[ \t]*sdk\.dir[ \t]*[=:][^\n]*(?:\n|$)', '')
    $SosyoContents = $SosyoContents.TrimEnd([char[]]"`n`r")
    $SosyoSdkValue = $SdkRoot.Replace('\', '/').Replace(':', '\:')
    if ($SosyoContents.Length) { $SosyoContents += "`n" }
    $SosyoContents += 'sdk.dir=' + $SosyoSdkValue + "`n"
    [IO.File]::WriteAllText($SosyoFile, $SosyoContents, [Text.UTF8Encoding]::new($false))
}

function Set-SosyoOptionalCameraManifest([string]$ManifestPath) {
    [xml]$SosyoDocument = [IO.File]::ReadAllText($ManifestPath)
    $SosyoAndroid = 'http://schemas.android.com/apk/res/android'
    foreach ($SosyoName in @('android.hardware.camera', 'android.hardware.camera.autofocus')) {
        $SosyoExisting = @($SosyoDocument.manifest.SelectNodes('uses-feature') | Where-Object { $_.GetAttribute('name', $SosyoAndroid) -eq $SosyoName })
        if ($SosyoExisting.Count) {
            $SosyoFeature = $SosyoExisting[0]
            for ($SosyoIndex = 1; $SosyoIndex -lt $SosyoExisting.Count; $SosyoIndex++) {
                $SosyoDocument.manifest.RemoveChild($SosyoExisting[$SosyoIndex]) | Out-Null
            }
        } else {
            $SosyoFeature = $SosyoDocument.CreateElement('uses-feature')
            $SosyoFeature.SetAttribute('name', $SosyoAndroid, $SosyoName) | Out-Null
            $SosyoDocument.manifest.AppendChild($SosyoFeature) | Out-Null
        }
        $SosyoFeature.SetAttribute('required', $SosyoAndroid, 'false') | Out-Null
    }
    $SosyoSettings = [Xml.XmlWriterSettings]::new()
    $SosyoSettings.Encoding = [Text.UTF8Encoding]::new($false)
    $SosyoSettings.Indent = $true
    $SosyoSettings.NewLineChars = "`n"
    $SosyoWriter = [Xml.XmlWriter]::Create($ManifestPath, $SosyoSettings)
    try { $SosyoDocument.Save($SosyoWriter) } finally { $SosyoWriter.Dispose() }
}

function Invoke-SosyoAndroidReleaseBuild([string]$MobileRoot, [string]$LogFile) {
    Push-Location -LiteralPath (Join-Path $MobileRoot 'android')
    try {
        $SosyoOldPreference = $ErrorActionPreference
        try {
            $ErrorActionPreference = 'Continue'
            & .\gradlew.bat --no-daemon --max-workers=2 :app:lintRelease :app:bundleRelease 2>&1 |
                ForEach-Object {
                    if ($_ -is [Management.Automation.ErrorRecord]) { $_.Exception.Message } else { $_ }
                } | Tee-Object -FilePath $LogFile
            $SosyoBuildExit = $LASTEXITCODE
        } finally { $ErrorActionPreference = $SosyoOldPreference }
        if ($SosyoBuildExit -ne 0) {
            $SosyoLintReport = Join-Path $MobileRoot 'android\app\build\reports\lint-results-release.txt'
            if (Test-Path -LiteralPath $SosyoLintReport) {
                Select-String -LiteralPath $SosyoLintReport -Pattern 'Error:' -Context 0,3 | Out-Host
            }
            throw ('Android release tasks failed. Saved log: ' + $LogFile)
        }
    } finally { Pop-Location }
}
