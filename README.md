# OpenAudit · Evidence Workbench

An experimental local-first audit workbench for Australian external auditors. It uses GNOME-inspired controls in React and a Tauri desktop shell. This is a prototype for **synthetic data only**. Do not use it for real client records, statutory retention, assurance conclusions or formal sign-off.

## Run

Install Node.js 24 and use a recent Chromium-based browser.

```sh
npm ci
npm run build
npm start
```

Open http://127.0.0.1:4173. The first launch generates an example ledger and PDFs. Let the service worker finish installing before disconnecting. The browser keeps the engagement in IndexedDB on this origin. Clearing site data or losing the device can destroy it. Export backups before upgrades. Use the production build for offline use and local OCR. The Vite development server lacks bundled models.

For desktop builds install the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for Windows, macOS or Linux and run `npm run tauri -- build`. Installers are unsigned. Desktop builds use the local WebView's IndexedDB. The browser is the tested reference environment.

## Try the workflow

1. Select Northline. Check the highlighted total against the listing. Open the match score for the five rules. Drag on the invoice to replace the region. Accept the suggestion, or enter a note to flag or reject. The score is a heuristic. Strong suggestions start at 90, possible at 65. Lower scores, conflicts and mismatches require reasons.
2. Use the engagement selector to create a client and period. Import a UTF-8 CSV or the first sheet of an XLSX with headers. Map at least supplier, amount and date. Use AUD with at most two decimal places, ISO dates or DD/MM/YYYY. Import values only. Check the Analytics tab for rejected rows and reconcile totals independently. Mapping preferences are local.
3. Import invoices as PDFs, up to 20 MB each. The extractor reads up to ten pages and uses bundled English Tesseract OCR on an image-only first page. It guesses the supplier from the heading and assumes AUD for unlabelled totals. Verify every field. For multiple documents, pin earlier invoices before choosing the last one. Saving includes that PDF and pinned invoices. One region per PDF per decision.
4. Set your local name under Settings. Review opens comments and revision approval. A different profile name is required to approve. The history shows revisions, including superseded ones. A new decision invalidates the approval. A conflict requires inspecting the versions and saving a reconciled decision. Planning stores a single engagement-level procedure and risk.
5. Export the Excel pack and **extract the ZIP before opening the workbook**. Keep the evidence folder next to it. Portable files restore into a profile without the same engagement. Import only trusted archives. Both export types are plaintext.

Example listing

```csv
Supplier,Invoice,Amount,Date,Description,Currency
Northline,INV-1048,4850.00,2026-06-18,Fit-out,AUD
```

## Firm server evaluation

The same server serves the built UI and an optional append-only SQLite event log. With no configuration, sync is disabled. Use one server per firm. Bind to loopback behind a TLS reverse proxy. Set the request size limit to 30 MB or greater. Configure AUDIT_USERS in the server environment, never in the repository. Generate a separate long random token for each account. Copy the engagement ID from Local workspace.

```json
[
  {"name":"Alex","token":"<random secret>","role":"preparer","engagements":["<uuid>"]},
  {"name":"Lee","token":"<different secret>","role":"reviewer","engagements":["<uuid>"]}
]
```

Start with `npm start` or `docker compose up --build`. On the originating device enter the server URL, engagement ID and preparer's token in Local workspace. On a second device enter the same ID and server with its own token. This explicitly shares the entire engagement. Use a blank engagement for sync tests. The sample includes synthetic authors. Managers may submit all event types, preparers all except approvals, reviewers notes and approvals only. The server prohibits approval by the decision's uploader. The displayed local author is self-declared. Never upload a reviewer’s work through a preparer account.

The active engagement polls every five seconds. Changes queue locally while disconnected. Tokens last for the tab session, reconnect after reopening. The server stores PDF bytes inline. Failed transfers retry whole events. Revoke tokens by restarting with updated configuration. Revocation cannot remove cached data. Back up the database with SQLite's online backup API. Do not swap server databases under live replicas. HOST, PORT, AUDIT_DB and AUDIT_ORIGINS configure binding, storage and additional trusted origins (comma-separated replacement list including Tauri origins).

## Testing and limitations

- `npm test` exercises arithmetic, matching, conflict resolution and a loopback sync server. `npm run build` type-checks and bundles assets and dependency notices. With the server running, `python test/browser.py` requires Chromium, Python Playwright and openpyxl.
- This build uses shared TypeScript, IndexedDB and Node/SQLite. Rust wraps the desktop UI. PostgreSQL, OIDC, vault encryption, time-limited offline grants, protected audit trails, resumable object storage, server-enforced author identity and hostile-file isolation are outstanding. Local activity can be modified by device owners. No professional or security validation has been performed.
- In-app analytics are limited to purchase-list flags. Integrated ledger testing, statistical validation, detailed methodology, client portal and AI research remain future work. No ASA compliance claim. Review documentation and evidence with a qualified auditor using applicable [AUASB standards](https://standards.auasb.gov.au/).
- See [format notes](specifications/README.md). Original code is Apache-2.0. PDF.js, ExcelJS, Tesseract.js, Dexie, React, Lucide, Inter and other third-party work retain their own terms. See the generated third-party.txt, fonts and wasm licences in the build. Review transitive licences and OCR weights independently before distributing binaries.

## Validate portable snapshots

Run `npm run validate -- engagement.audit` to check an archive without opening the UI. The Node.js validator uses the same schema, fingerprint and link checks as the importer. It is an integrity check only. Regenerate the event schema with `node schema.mjs` after model changes.

## Optional ledger analytics

Use Python 3.11+ in a separate virtual environment. Run `python -m pip install -r analytics/requirements.txt` and then:

```sh
python analytics/ledger.py ledger.csv results --size 30 --method random
python analytics/test_ledger.py
python analytics/benchmark.py
```

Use a new results directory and an AUD CSV with these headers:

```csv
journal,account,posting_date,debit,credit,entered_by,entry_type
101,Expenses,2026-06-18,54.90,0,Alex,manual
101,Cash,2026-06-18,0,54.90,Alex,manual
```

Use unique journal identifiers across periods, ISO dates and unsigned decimal amounts with up to two places. Use 0 on the opposite side. The standalone DuckDB tool writes Parquet files for accepted records, rejected records, account movements, journal imbalances, flagged entries and optional selections. Flags include manual postings, weekends, missing users, round amounts and repeated lines within a journal. The report includes input and output fingerprints, totals, counts, versions and sample parameters. Empty, rejected or unbalanced populations return a nonzero exit status and withhold selection.

Random sampling selects ledger lines without replacement. Systematic selection uses a random start over the source-ordered population. Use `--method systematic` for this option. Supply the recorded `--seed` with identical input and software versions to replay. Determine the appropriate population, method and sample size independently. These are exploratory tools. Formal sampling validation, misstatement projection and monetary unit sampling are outstanding. This command operates separately from the workbench.

Additional browser checks with the built server running are `python test/imports.py` (also requires Pillow and DejaVu Sans) and `python test/replicas.py` (uses loopback port 4188).
