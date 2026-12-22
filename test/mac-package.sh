#!/bin/bash
# Verify the actual distribution, including resources, after a Finder-style unzip.
set -euo pipefail
app=src-tauri/target/release/bundle/macos/OpenAudit.app
check=$(mktemp -d)
trap 'if [[ -n "${pid:-}" ]]; then kill "$pid" 2>/dev/null || true; fi; rm -rf "$check"' EXIT
codesign --verify --strict --deep --verbose=2 "$app"
ditto -c -k --keepParent "$app" OpenAudit-macOS.zip
ditto -x -k OpenAudit-macOS.zip "$check"
app="$check/OpenAudit.app"
test -s "$app/Contents/_CodeSignature/CodeResources"
codesign --verify --strict --deep --verbose=2 "$app"
codesign -dv --verbose=4 "$app"
exe=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleExecutable' "$app/Contents/Info.plist")
test -x "$app/Contents/MacOS/$exe"
lipo -archs "$app/Contents/MacOS/$exe" | grep -w arm64
open -n "$app"
sleep 8
pid=$(pgrep -f "/$(basename "$check")/OpenAudit.app/Contents/MacOS/$exe" | head -n1)
test -n "$pid"
kill -0 "$pid"
kill "$pid"
pid=
# A resource edit must invalidate the copy, leaving the archived app intact.
printf 'modified' >> "$app/Contents/Resources/icon.icns"
if codesign --verify --strict --deep "$app" 2>/dev/null; then
  echo "Modified app passed signature verification" >&2
  exit 1
fi
echo "Round-tripped macOS bundle launched and the resource tamper test passed"
