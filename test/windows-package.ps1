# Exercise the final NSIS package in a disposable Windows runner.
$ErrorActionPreference = 'Stop'
$installer = @(Get-ChildItem 'src-tauri/target/release/bundle/nsis/*_x64-setup.exe')
if ($installer.Count -ne 1) { throw 'Expected one x64 Windows installer' }
$target = Join-Path $env:RUNNER_TEMP 'OpenAuditCheck'
$process = Start-Process $installer[0].FullName -ArgumentList "/S /D=$target" -PassThru
if (-not $process.WaitForExit(120000) -or $process.ExitCode -ne 0) { throw 'Installation failed' }
$app = Start-Process (Join-Path $target 'openaudit.exe') -PassThru
try {
    if ($app.WaitForExit(8000)) { throw 'OpenAudit exited during startup' }
    Write-Host "Installed and launched OpenAudit from NSIS"
} finally {
    if (-not $app.HasExited) { $app.Kill() }
}
