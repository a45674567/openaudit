#!/bin/bash
# Disposable, protected macOS runner only. Never install a development identity.
set -euo pipefail
umask 077
: "${APPLE_P12:?}" "${APPLE_P12_PASSWORD:?}" "${APPLE_TEAM:?}" "${ASC_KEY:?}" "${ASC_ID:?}" "${ASC_ISSUER:?}"
[[ "$APPLE_TEAM" =~ ^[A-Z0-9]{10}$ && "$ASC_ID" =~ ^[A-Z0-9]{10}$ ]]
app=src-tauri/target/release/bundle/macos/OpenAudit.app
private=$(mktemp -d)
chain="$private/sign.keychain-db"
trap 'security delete-keychain "$chain" >/dev/null 2>&1 || true; rm -rf "$private"' EXIT
printf %s "$APPLE_P12" | base64 -D >"$private/sign.p12"
printf %s "$ASC_KEY" | base64 -D >"$private/AuthKey_$ASC_ID.p8"
pw=$(openssl rand -hex 24)
security create-keychain -p "$pw" "$chain"
security unlock-keychain -p "$pw" "$chain"
security import "$private/sign.p12" -k "$chain" -P "$APPLE_P12_PASSWORD" -T /usr/bin/codesign
security set-key-partition-list -S apple-tool:,apple:,codesign: -s -k "$pw" "$chain" >/dev/null
unset APPLE_P12 APPLE_P12_PASSWORD ASC_KEY pw
identity=$(security find-identity -v -p codesigning "$chain" | awk -v team="($APPLE_TEAM)" '/Developer ID Application:/ && index($0,team){print $2}')
[[ "$identity" =~ ^[A-F0-9]{40}$ ]]
codesign --force --options runtime --timestamp --keychain "$chain" --sign "$identity" "$app"
codesign --verify --deep --strict "$app"
ditto -c -k --keepParent "$app" "$private/upload.zip"
xcrun notarytool submit "$private/upload.zip" --key "$private/AuthKey_$ASC_ID.p8" --key-id "$ASC_ID" --issuer "$ASC_ISSUER" --wait --timeout 20m --output-format json > "$private/result.json"
python3 -c 'import sys,json; sys.exit(json.load(open(sys.argv[1]))["status"] != "Accepted")' "$private/result.json"
xcrun stapler staple "$app"
xcrun stapler validate "$app"
spctl --assess --type execute --verbose=2 "$app"
