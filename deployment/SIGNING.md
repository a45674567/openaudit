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

## Publisher build option · 0.36

The normal push builds are synthetic evaluation packages. An authorised release manager can select **Test and build → Run workflow**, select main and enable **publisher**. Enable branch restrictions and required reviewers on the GitHub environment `desktop-publisher` first. Use fresh ephemeral GitHub-hosted runners. Keep publisher material out of repository secrets and the `desktop-evaluation` environment. Never put values in issues, logs, source, CLI arguments supplied by users or this document.

| Platform | Environment secrets | Environment variables |
| --- | --- | --- |
| macOS | APPLE_P12 (base64 Developer ID Application export), APPLE_P12_PASSWORD, ASC_KEY (base64 App Store Connect key) | APPLE_TEAM, ASC_ID, ASC_ISSUER |
| Windows | WIN_PFX (base64 permitted publisher certificate export), WIN_PFX_PASSWORD | WIN_THUMBPRINT (expected signer thumbprint) |

The protected macOS job uses a temporary keychain, signs with hardened runtime and secure timestamp, submits only the application to Apple's notary service, requires Accepted, staples the ticket and runs Gatekeeper assessment. The Windows job uses Tauri to sign before NSIS packaging and checks the installed payload's build input and installer for publisher and timestamp. Use a hardware-backed signing integration instead if the certificate policy prohibits export. Empty or mismatched credentials must fail the build. These publisher paths still need testing with the actual identities and freshly downloaded installers. Signing jobs use the platform services only during an explicit publisher build.

The stage workflow accepts a main push or manual main build for its own SHA. Record the source run and check the publisher steps in that run before making any publisher claim. A successful evaluation job or Cosign verification alone cannot establish platform trust.

## Offline update staging

Place the published installer, SHA256SUMS.txt and their two signature bundles in a firm-controlled folder named for the version, e.g. /media/channel/0.36.0/. Provision Cosign 3 with an independently authenticated Sigstore trusted_root.json before disconnecting. On a trusted connected machine, run cosign initialize and use its TUF-verified targets/trusted_root.json. Distribute it separately through administrator-controlled storage and update it on key rotation. Never accept a trust root from the package channel. The destination must be a private administrator-owned directory. Run the command below manually or on the firm's schedule.

```sh
python3 deployment/update.py /media/channel --current 0.33.0 --latest --platform mac --trusted-root /etc/openaudit/trusted_root.json -o /private/pending
```

Use mac, windows or linux. Select a fixed version with --target in place of --latest. The tool checks the pinned GitHub workflow identity, OIDC issuer and exact package checksum before publishing a new local directory. It never executes the package, contacts a download service or overwrites an existing staging folder. A bad newest version stops the job. A compromised channel can withhold releases. Record the installed version independently.

Before installation, stop edits, synchronise permitted changes, preserve each offline profile, verify a fresh backup and complete a trial restore. Install using managed OS tools and validate the launch and local data. For rollback use --rollback with the previous explicit number and a fresh output folder. Restore the matching pre-upgrade profile to a separate location first. Never point an older client at a newer writable replica. Format 2.0 requires a compatible reader. The stage command performs no database conversion.

## 0.66 distribution

The extra OpenAudit-0.105.0-Excel.zip contains an optional unsigned Excel add-in with its source, build script and instructions. The public release job covers this ZIP with a detached Sigstore bundle and checksum. This does not establish a trusted Office publisher or native installer identity.
