# Performance engineering · 0.100–0.105

OpenAudit 0.105.0 combines six changes for synthetic workspaces. Existing portable engagements, evidence fingerprints and review decisions use the same formats.

## Upgrade a pilot

1. Finish sync and save an encrypted backup. Verify that the backup opens in a separate test profile. Keep the recovery passphrase separate.
2. Close other tabs and desktop windows. Update all devices. The local IndexedDB schema advances from Dexie 5 to 6. The first open leaves older inline evidence intact. Older clients cannot open the upgraded database. To roll back, restore the pre-upgrade backup in a separate profile.
3. In a browser, wait for the local workspace to report offline readiness before disconnecting. Allow room for both versions during updates. Then reopen the engagement offline and check a source PDF, a saved review and an export.

## What changes

| Phase | What the user can check |
| --- | --- |
| 0.100 · Evidence | Turn pages in the same PDF without reopening the file. Superseded renders cancel. Thumbnails are bounded. Imports and searches share a PDF parser within each batch. Scanned imports also reuse the OCR worker. Binary conversion uses native typed-array methods when available. Search reuses normalised text and revisiting a transaction can reuse the same ranked matches. |
| 0.101 · Local data | Opening one engagement reads its history and skips unrelated files. New PDF and ledger bytes are stored separately from events and verified on read. Unencrypted duplicates within one engagement share storage. Large invoice lists render the visible range plus a margin. Use Home, End and the arrow keys. Activity shows 100 events per page and expands details on demand. |
| 0.102 · Startup | Workflows and spreadsheet tools load as needed. Browser installs fetch the shell first, then cache the rest in batches. Later releases can reuse unchanged files by build digest. Offline readiness still requires the entire set. |
| 0.103 · Analytics | Rerun journal rules on the open population without starting a new DuckDB worker or importing again. The preview is limited to 100 rows per table. Exports build the complete Parquet tables on request. Cancelling or leaving the view closes the session. |
| 0.104 · macOS | PDFKit can render small previews. In Settings, optionally enable Apple Vision for scanned invoices. Work runs locally off the UI thread. PDF.js still displays the underlying evidence. Tesseract is the default OCR engine and fallback. Verify each figure against its source. |
| 0.105 · Background work | Portable copies run in a cancellable worker. Sync loads detached bytes only for the outgoing batch. Research caches extracted pages in memory and, when the vault is enabled, in an encrypted local index. See [local cache controls](../deployment/HARDENING.md#local-performance-caches). |

## Reproduce the measurements

Use Node 24 after `npm ci`. Run `node test/performance.ts` for synthetic comparisons and `npm test` for regression checks. The benchmark checks identical results first, warms each operation and reports the median of seven runs plus process RSS. These are isolated operations in a Linux development environment. Absolute times vary by machine and load.

| Operation | Reference | Optimised |
| --- | ---: | ---: |
| Repeat a query across 100,000 rows | 22.25 ms | 8.63 ms |
| Decode 1 MiB of binary evidence | 151.17 ms | 11.58 ms |
| Revisit the same ranking of 10,000 invoices | 20.90 ms | <0.01 ms |

The reference rebuilds searchable text, uses the previous byte conversion or recalculates the ranking. The repeated operations exclude initial index construction, page rendering and the first ranking. The search target is under 100 ms. Measure cached page display against a 50 ms target on representative hardware before claiming it.

After `npm run build`, run `node test/offline-cache.mjs` to check the 1.8 MB entry budget, update failure recovery and unchanged asset reuse. Compare the entry script named by `dist/index.html` with 0.99.0. The local build fell from 3.09 MB to 1.54 MB (929 to 483 kB gzip). The full offline build grew from 57.56 to 58.00 MB, including the export worker. These sizes do not measure time to first interaction.

With the evaluation server running on loopback port 4173 and the [browser test dependencies](../.github/workflows/build.yml), run `python test/performance.py` for an inline upgrade, isolation and offline navigation. Run `python test/analytics.py`, `python test/transfers.py`, `python test/engagement.py` and `python test/research.py` for reruns, transfer integrity, encrypted recovery and quoted results.

The active engagement still holds its evidence in memory. Large ledgers and exports can require substantial working space. Keep the shared database, PDF viewer and analytics engines for consistent replay across platforms. Native SQLite, a separate native DuckDB engine, Metal and Quick Look remain options for future profiling. There are no device-level throughput or OCR accuracy claims.
