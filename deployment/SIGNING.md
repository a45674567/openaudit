# Desktop release verification

From 0.26, each GitHub release package, notices archive and checksum list has a separate Sigstore signature. Verify the downloaded bytes **before** opening a package. The trust identity is the OpenAudit release workflow on main. The public transparency log receives signing metadata for these public files. No engagement files are involved.

Download the package and its matching `.sigstore.json` file to the same directory. Use a trusted installation of [Cosign 3](https://docs.sigstore.dev/cosign/system_config/installation/). Substitute the desired filename.

```sh
file=OpenAudit-0.33.0-macOS-arm64.zip
cosign verify-blob --bundle "$file.sigstore.json" \
  --certificate-identity 'https://github.com/a45674567/openaudit/.github/workflows/stage-desktop.yml@refs/heads/main' \
  --certificate-oidc-issuer 'https://token.actions.githubusercontent.com' "$file"
```

In PowerShell use the same command on one line with explicit filenames.

```powershell
cosign verify-blob --bundle OpenAudit-0.33.0-Windows-x64-setup.exe.sigstore.json --certificate-identity 'https://github.com/a45674567/openaudit/.github/workflows/stage-desktop.yml@refs/heads/main' --certificate-oidc-issuer 'https://token.actions.githubusercontent.com' OpenAudit-0.33.0-Windows-x64-setup.exe
```

Stop on any error. Confirm the version against the expected release and verify SHA256SUMS.txt the same way before comparing checksums. A valid signature can belong to an older release. Raw development artifacts from Actions are outside this distribution signing step.

## Platform limits

- **macOS** requires Apple silicon and macOS 12 or newer. The Tauri build ad-hoc signs the complete .app. CI unpacks the ZIP with ditto, verifies the code and resources, launches the app and checks that changing the icon breaks verification. On a Mac run `codesign --verify --strict --deep --verbose=2 OpenAudit.app` on the extracted app. A local signature provides integrity only. This build lacks Apple Developer ID notarisation. Gatekeeper can still block an internet download. If macOS reports damage, stop and preserve the old workspace. Verify a fresh download and check with your administrator. Do not disable Gatekeeper, remove quarantine or re-sign the download.
- **Windows** CI installs and launches the x64 NSIS package. This prerelease lacks Microsoft Authenticode publisher trust. Follow local application control policy.
- **Linux** uses a Debian x64 package with a detached Sigstore signature. The native window test uses the built executable. No APT repository key is installed.

## Release boundary

Dispatch the staging workflow for a push to main and an empty draft targeting the same commit and package version. It waits up to 30 minutes for that exact build to pass. A failure or timeout stops the job before signing. It checks the build digests and signs and verifies each file before attaching anything. Verify draft digests before publishing. The keyless workflow uses short-lived GitHub OIDC credentials. The signing job has no need for long-lived private keys.

Before production distribution, use a protected signing environment with approved identities. Override the macOS ad-hoc identity with a Developer ID Application certificate, enable hardened runtime, notarise, staple and validate the ticket before packaging. Test Gatekeeper on a fresh quarantined download. Sign the Windows application and installer with a trusted timestamped code-signing service and check both with `signtool verify /pa /all /v`. Verify the expected publisher identity. Complete native signing before generating the final distribution signatures. Never store certificate files or passwords in source control.
