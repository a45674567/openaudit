# Disposable protected runner. Tauri signs the application before building NSIS.
$ErrorActionPreference = "Stop"
$thumb = $env:WIN_THUMBPRINT
if ($thumb -notmatch '^[A-Fa-f0-9]{40}$' -or !$env:WIN_PFX -or !$env:WIN_PFX_PASSWORD) { throw "Missing publisher identity" }
$file = Join-Path $env:RUNNER_TEMP "publisher.pfx"
$store = "Cert:\CurrentUser\My"
if (Test-Path "$store\$thumb") { throw "Use a clean certificate store" }
try {
  [IO.File]::WriteAllBytes($file, [Convert]::FromBase64String($env:WIN_PFX))
  $password = ConvertTo-SecureString $env:WIN_PFX_PASSWORD -AsPlainText -Force
  Remove-Item Env:WIN_PFX, Env:WIN_PFX_PASSWORD
  $cert = Import-PfxCertificate -FilePath $file -CertStoreLocation $store -Password $password
  if ($cert.Thumbprint -ne $thumb -or !$cert.HasPrivateKey) { throw "Unexpected identity" }
  @{bundle=@{windows=@{certificateThumbprint=$thumb; digestAlgorithm='sha256'; timestampUrl='http://timestamp.digicert.com'; tsp=$true}}} |
    ConvertTo-Json -Depth 5 | Set-Content -Path 'publisher.json' -Encoding utf8NoBOM
  npm run tauri -- build --bundles nsis --config publisher.json
  if ($LASTEXITCODE) { throw "Windows packaging failed" }
  $packages = @(Get-ChildItem 'src-tauri/target/release/bundle/nsis/*_x64-setup.exe')
  if ($packages.Count -ne 1) { throw "Expected one installer" }
  foreach ($path in @('src-tauri/target/release/openaudit.exe',$packages[0].FullName)) {
    $sig = Get-AuthenticodeSignature $path
    if ($sig.Status -ne 'Valid' -or $sig.SignerCertificate.Thumbprint -ne $thumb -or !$sig.TimeStamperCertificate) { throw "Publisher validation failed" }
  }
} finally {
  Remove-Item -LiteralPath $file -ErrorAction SilentlyContinue
  if ($cert) { Remove-Item -LiteralPath "$store\$($cert.Thumbprint)" -DeleteKey }
}
