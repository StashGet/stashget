$ErrorActionPreference = 'Stop'
$compiler = "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe"
if (!(Test-Path $compiler)) {
    choco install innosetup --yes --no-progress
    if ($LASTEXITCODE) { throw "Inno Setup installation failed" }
}
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
& $compiler "/DAppVersion=$version" scripts\windows-installer.iss
if ($LASTEXITCODE) { throw "Installer compilation failed" }
