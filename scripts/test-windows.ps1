$ErrorActionPreference = 'Stop'
$setup = 'build\Stashget-Windows-x64-Setup.exe'
$target = Join-Path $env:RUNNER_TEMP 'StashgetTest'
if ($env:SIGN_RELEASE -eq 'true') {
    foreach ($file in @($setup, 'build\Stashget-win32-x64\Stashget.exe', 'build\Stashget-win32-x64\resources\desktop-bin\stash.exe')) {
        if ((Get-AuthenticodeSignature $file).Status -ne 'Valid') { throw "Invalid signature on $file" }
    }
}
$install = Start-Process $setup -ArgumentList "/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /DIR=`"$target`"" -PassThru -Wait
if ($install.ExitCode) { throw "Installation failed with $($install.ExitCode)" }
$app = Start-Process "$target\Stashget.exe" -ArgumentList '--smoke-test' -PassThru
if (!$app.WaitForExit(120000) -or $app.ExitCode -ne 0) { throw "Installed app failed smoke test ($($app.ExitCode))" }
