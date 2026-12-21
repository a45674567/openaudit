#!/bin/bash
# Run the actual release binary on an isolated display with synthetic data.
set -eu
export XDG_DATA_HOME=$(mktemp -d)
export XDG_CACHE_HOME=$(mktemp -d)
export WEBKIT_DISABLE_DMABUF_RENDERER=1
src-tauri/target/release/openaudit &
app=$!
trap 'kill "$app" 2>/dev/null || true' EXIT
for i in $(seq 1 15); do
  sleep 3
  kill -0 "$app"
  import -window root native.png
  tesseract native.png stdout 2>/dev/null > native.txt
  if grep -qi 'Northline' native.txt && grep -qi 'Transactions' native.txt; then
    echo 'Desktop window shows the sample transaction and listing.'
    exit 0
  fi
done
cat native.txt
exit 1
