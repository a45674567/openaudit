# Financial workflows · 0.41 baseline

This table records the scope at 0.41. See [the 0.42 evaluation](WORKFLOWS.md) for subsequent work and current limitations.

Use synthetic examples only. Run the same build on every replica and server. Keep original files. A review badge describes a recorded action. It does not establish compliance, competence or suitability for client work.

## Try the inventory case

With Node 24 and dependencies installed, run `OA_INVENTORY_OUTPUT=./inventory-demo node test/inventory.test.ts` from the project root. The test starts a temporary loopback server with an in-memory database. In a fresh browser profile use **Import → Restore .audit file** to open the resulting **Inventory.audit**. Work offline after the app finishes caching.

1. Inspect the significant inventory valuation risk and six procedures. Follow the sampled $100 line to the July sale PDF and the documented $10 difference.
2. Follow the corrected journal from account 1200 to 6000. In **Reporting → Balance trail**, check that adjusted inventory is $90. The trail identifies the ledger reconciliation, mapping revision, journal entries and reviewers. A correction already included in the source is never posted a second time.
3. In **Financial statement preparation**, enter three illustrative policy paragraphs and download the draft. Compare the inventory note, source account and entry ID to the Excel **Linked balances** sheet, cell H3. Values use debit-positive signs and exact decimal text.
4. Revise the reconciliation. Review the dependent conclusions again. In the automated case a second device first retrieves all 32 events, then receives the revision. The old workbook fails validation and the reporting assessment reopens. The archive remains the original reviewed example.
5. Run `python3 specifications/portable.py inventory-demo/Inventory.audit` for an independent read. Use a fresh profile for each restore.

## Tools and boundaries

| Proposed stage | Available now | Remaining acceptance work |
| --- | --- | --- |
| 0.41 | In Analytics, open a ledger, choose a balance export profile, import signed comparatives and investigate retained rejects. Reconcile and independently review before relying on a schedule. | Test vendor-specific rounding, alternate exports and field mappings with approved synthetic examples. |
| 0.42 | In Reporting, verify digital PDF rows, select a reviewed lead for comparatives, open findings by page and mark a PDF copy. Save a draft and select it for retest. The Excel evidence pack lists checks and source pages. | Broader layouts, scanned statements, complex cross-casts and omission detection need separate checking. |
| 0.43 | Search Workpapers by title within folders. Use Permanent for standing instructions. In standalone rollover select reviewed templates and a balanced, reconciled comparative schedule. Check all copied procedure text. Designed templates carry the unrendered body. | Firm-managed rollover and separate permanent document permissions are open. Legacy draft copying remains available. |
| 0.44 | Assign [revocable device credentials](deployment/HARDENING.md), synchronise changes and resolve conflicting revisions. | Offline grants persist until expiry or denial on reconnect. No remote wipe, hardware binding or edit reservation. |
| 0.45 | Client requests accept up to ten PDFs per submission. Staff may request replacement with a reason, record one reminder per UTC day and accept the current submission. | Manual contact only. No electronic signatures, external delivery or discussion thread. |
| 0.46 | [Migrate a copy](specifications/README.md) with Python and Node and verify the 2.0 inventory. Original export is still supported. | Obtain independent format adoption and validation. The Rust reader checks inventory integrity and does not adjudicate audit semantics. |
| 0.47 | F6 and Shift+F6 move between panes. Settings opens a companion workspace. Save before switching. Forced colours and section announcements support navigation. | Verify real displays, VoiceOver, Narrator, Orca and OS-specific shortcuts on supported hardware. |
| 0.48 | Planning → Document designer keeps versioned procedures, conditional text and local additions. Use {caption}, {current}, {prior} and {movement} with a reviewed caption. Recheck edited text before approving a new draft. | Firm-wide distribution, rich layout and automated merging of manual overrides are open. |
| 0.49 | Reporting → Balance trail exports fresh Excel and Word files. [Optional Excel function](excel/README.md) reads the caller workbook. Draft exchange rejects edited or stale linked values. | Interactive Office certification, automatic source updates and in-place refresh remain open. |
| 0.50–0.59 | Planning → Tailor audit programme covers 13 areas. Explain selections and omissions, consider outsourcing, complete the risk and submit for separate review. | Starter procedures require professional tailoring and verification for the applicable audit period. |
| 0.60–0.69 | Separate preparation export from reviewed, balanced sources includes four statements, notes, policy prompts and JSON facts. Choose company, charity or association. Group conversion produces a source record and withholds the AUD CSV when rounding residuals exist. | Requires full disclosure and eligibility review, currency-specific translation policies, multi-entity reporting and digital taxonomy validation. No lodgement. |
| 0.70–0.79 | Analytics → Cycle testing joins transactions, checks sequences, timing and values, groups by party and saves settings with a draft. Reminders are evaluated on visits. | Arbitrary visual transformations, background scheduling and full-population exception handling beyond the bounded preview remain open. |
| 0.80–0.89 | Firm assignments include dates, conflict and competence checks, hours and rates. Compare job totals and potential overlaps. Specialist draft prompts cover SMSF, reviews, agreed-upon procedures, internal audit and sustainability. | Validate specialist methodologies, independence and rotation decisions, fund integrations and complete practice reporting separately. |
| 0.90–0.99 | Settings → Start synthetic training opens a sandboxed cut-off case. Local assistance remains optional. | Instructor review, hardware testing, offline classification and independent evaluations are outstanding. |
| 1.0 | The decision packet checker reports missing assessments and remediation evidence. | Real client use remains blocked. The checker cannot authorise a deployment. |

## Synthetic input conventions

The vendor names identify test layouts. Supply a header once, treat account codes as text and use decimal AUD. Use a signed opening and prior balance, plus unsigned debit and credit columns. Preserve leading zeros. Download a portable copy to retain rejects.

| Profile | Headers in the example |
| --- | --- |
| Xero | Account Code, Opening Balance, Debit, Credit, Last Year |
| MYOB | Account No., Opening Balance, Debit YTD, Credit YTD, Last Year |
| QuickBooks | Account Number, Beginning Balance, Debit, Credit, Prior Year |

For statement checking use one text line per row in a digital PDF, up to 100 pages and 250 rows. Captions must match exactly. A final Item field is an optional note number. A Total lists distinct captions joined by +. This example produces a $1 note difference and a $2 casting difference.

```text
Item | Inventory | 90 | 80 | 5
Note | 5 | 91 | 80
Total | Assets | 92 | 80 | Inventory
```

Use 0–100 cents of tolerance. Retest keeps a previous response only for an identical check, observed amount and expectation. Review scope and missing lines manually. A previously detected difference disappearing is not evidence of its resolution.

For cycle testing open [purchases.csv](examples/purchases.csv) at 30 June 2026. P01 includes two payments. P02 lacks a receipt and payment, and invoice sequence 2 is missing. A join uses exact reference and party. Use the exact stage names shown for each cycle and a separate positive Credit amount. Reload the listing to run changed rules. Retain the original listing separately.

## Production decision evidence

Run `python3 deployment/readiness.py DIRECTORY --commit FULL_GIT_SHA`. A missing or incomplete packet returns exit code 1. Use `-o NEW_FILE` for a report. The directory holds one JSON record per gate named numerical, professional, security, privacy, accessibility, recovery, desktop, office, interoperability and authorisation with the .json suffix.

Each record declares commit, ISO date, reviewer, independent (true), decision (accepted), report and findings. A report has a relative file path in `file` and its lowercase `sha256`. Each finding needs remediation text, retest set to passed and proof with a file and digest. Use an empty array only after review found no issues. A separate authoriser includes the exact mapping of nine review names to record hashes in `reviews` from the first assessment run's `accepted_records`. Replacing a record requires fresh authorisation. Keep assessment materials outside source control. The tool checks completeness and file integrity. Independently verify identities, qualifications, outcomes and approval authority. No checker result enables client data.
