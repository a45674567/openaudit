# Financial workflows and acceptance checks

Start with the inventory case below. The tables record the initial 0.41 scope and subsequent milestones. See the [workflow exercises](WORKFLOWS.md) for detailed steps.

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
| 0.43 | Search workpapers, test protected Permanent instructions and preview a managed rollover. | Review the source and destination access separately. |
| 0.44 | Assign [revocable credentials](../deployment/HARDENING.md), reserve a draft and reconcile competing versions. | Reservations are advisory. Offline grants persist until expiry or denial on reconnect. |
| 0.45 | [Request and inspect two synthetic count sheets](WORKFLOWS.md#045--client-portal), discuss scope, return or accept the set and verify the receipt. | Manual reminders and typed training acknowledgements only. |
| 0.46 | [Inspect and migrate a copy](WORKFLOWS.md#046--portable-audit-files). Compare the 2.0 inventory, attachments and revision links using three readers. | Obtain independent format adoption and validation. The Rust reader checks inventory integrity and does not adjudicate audit semantics. |
| 0.47 | [Link a PDF line and compare saved work](WORKFLOWS.md#047--desktop-workspaces) with the keyboard, page text and a companion display. | Test physical monitors and OS shortcuts, VoiceOver, Narrator and Orca in packaged apps. |
| 0.48 | [Update a reviewed inventory template](WORKFLOWS.md#048--controlled-template-updates) and trace the write-down to account 1200. Review retained edits, supporting work and the new draft. | Template distribution is manual. Inline changes require reconciliation. Author verification and rich page layout remain open. |
| 0.49 | [Refresh a balance review](WORKFLOWS.md#049--excel-review-and-refresh), inspect changed journals, retain notes and reject stale files. [Optional session lookup](../excel/README.md#refreshing-a-reviewed-schedule). | Native Excel acceptance remains open. Users initiate each refresh and validation against the local engagement. |
| 0.50 | [Adapt the programme](WORKFLOWS.md#050--adaptive-audit-programmes) for 13 areas. Inspect conditional procedures, explain omissions and changes, approve independently and trace links into Excel. | AU-2 is a built-in pilot edition. The auditor determines the assertions, extent of testing and standards applicable to the period. |
| 0.51 | [Publish a firm edition](WORKFLOWS.md#051--firm-methodology-editions), inspect conditional rules and compare a second version with previously planned work. | Distribution uses local files. Confirm currency with the firm and check the applicable period before use. |
| 0.52 | [Check reporting periods](WORKFLOWS.md#052--reporting-periods) and compare a firm edition with the engagement terms and both Excel exports. | Confirm the applicable compilations, transitional arrangements and the firm's authority independently. |
| 0.53 | [Follow the inventory note](WORKFLOWS.md#053--linked-statement-notes) through the reviewed journal, related policy and Word, Excel and JSON exports. Save and resume local wording. | Draft wording is outside the engagement. Check it independently, including the framework, completeness of disclosures and final signed financial report. |
| 0.54 | [Test returned accounts](WORKFLOWS.md#054--returned-statement-checks) with a changed inventory amount and policy. Compare the marked workbook and saved exception history after retest. | Check workbook rendering, notes, omissions, the actual signed statements and all conclusions independently. The checker expects the original five-sheet Excel layout. |
| 0.55 | [Record a disclosure assessment](WORKFLOWS.md#055--australian-disclosure-assessment). Test Note 3 and policy 2, exclusions, a returned draft and changed wording. | Determine the relevant law, standards edition, public accountability, entity size, relief, materiality and disclosure completeness independently. |
| 0.56 | [Reconcile an AUD and NZD group](WORKFLOWS.md#056--group-reconciliation). Introduce a one-cent residual and check that the trial is withheld. Replay a saved listing and inspect the unsubmitted group draft. | Verify the complete group perimeter, source rates, translation policy, post-acquisition amounts, intra-group profits and actual financial statements independently. |
| 0.57 | [Prepare comparative group statements](WORKFLOWS.md#057--comparative-group-statements). Test two offsetting cash differences. Check the reserve appears only once in income and ending equity. | Validate the reporting perimeter, comparative basis, cash classifications, equity attribution and disclosures independently. |
| 0.58 | [Issue separate component instructions](WORKFLOWS.md#058--restricted-component-workspaces). Verify cross-file denial, offline editing and manager retrieval after independent review. | Check account assignments, approved device separation, reporting currency, completeness and the exact balance revision again before use. |
| 0.59 | [Reassess linked returns](WORKFLOWS.md#059--component-reassessment). Revise a balance during offline group work and verify the group draft, evidence history and filing barrier after reconnection. | Check returned results and subsequent changes separately. Offline exports and filed periods do not receive live updates. |
| 0.60 | [Compare a returned training instance](WORKFLOWS.md#060--digital-statement-comparison). Change a single fact, then alter the period or taxonomy. | Inspect every mapping and the actual period boundaries. The checker accepts only the local synthetic training profile. |
| 0.61 | [Review a digital workpaper](WORKFLOWS.md#061--digital-workpaper-review). Change an explained fact by one cent, restore it and repeat the review. | Keep original files separately, repeat the comparison and confirm the reasons for each change. |
| 0.62 | [Compare two annual engagements](WORKFLOWS.md#062--prior-year-comparatives). Inspect equal and opposite one-cent differences and track them through statements and signed accounts. | Check the reporting entity, dates, completeness, reason for changes and final issued version separately. |
| 0.63 | [Reconcile comparative changes](WORKFLOWS.md#063--comparative-adjustments). Test an unbalanced change and a separate reclassification. Resume from the saved file and check Excel and command-line results. | Determine the proper treatment, supporting evidence, presentation and disclosures independently. |
| 0.64 | [Replay the comparative schedule](WORKFLOWS.md#064--comparative-review) in a second offline profile. Test changed reasons, retesting and review history. | Independently verify the source files, preparer, checker, reviewer's eligibility and the entity's reporting basis. |
| 0.65 | [Compare draft copies](WORKFLOWS.md#065--draft-export-checks) with the original receipt. Try a changed document, a missing copy and a different reporting revision. | Review final rendering and disclosure content. Retain a trusted receipt separately. A successful comparison establishes file equality only. |
| 0.66 | [Compare a returned Word draft](WORKFLOWS.md#066--returned-word-drafts) with a change to Note 3. Trace the explanation and retest through independent review. | Check the source, layout, rendered result and completeness separately. Only the plain OpenAudit document structure is supported. |
| 0.67–0.69 | [Reassess Note 3](WORKFLOWS.md#067069--disclosure-reassessment) after the correction. Inspect the exact review in the Excel evidence pack. Check all five files, save another return and confirm the earlier approval no longer releases a draft. | Requires full disclosure and eligibility review, currency-specific translation policies, multi-entity reporting and digital taxonomy validation. No lodgement. |
| 0.70–0.79 | [Join purchases and settlements](WORKFLOWS.md#070079--cycle-follow-up), inspect every flag, sample unflagged groups, reopen the response file and reproduce the run locally. | Two mapped sources, predefined calculations and 50,000 combined records. Scheduling requires the local operating system. Validate selections, controls and evidence independently. |
| 0.80–0.89 | [Check staff capacity](WORKFLOWS.md#080089--weekly-planning), compare job budgets and confirm a scheduling warning. [Reperform specialist schedules](WORKFLOWS.md#specialist-replay) for SMSF, reviews, agreed-upon procedures, internal audit and sustainability. | Verify actual availability, independence, rotation and the applicable specialist requirements separately. No fund connection or regulatory filing. |
| 0.90–0.99 | [Practise independently](TRAINING.md), [check cited suggestions and export research](WORKFLOWS.md#local-research-and-excel-handoff), then prepare a review packet. | Instructor review, hardware testing, offline classification and independent evaluations are outstanding. |
| 0.100–0.105 | [Upgrade a synthetic workspace](PERFORMANCE.md), navigate a large invoice list offline and compare journal reruns with full exports. | Benchmark on representative devices and check Vision recognition against the original. |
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

For cycle testing open [purchases.csv](../examples/purchases.csv) at 30 June 2026. P01 includes two payments. P02 lacks a receipt and payment, and invoice sequence 2 is missing. A join uses exact reference and party. Use the exact stage names shown for each cycle and a separate positive Credit amount. Reload the listing to run changed rules. Retain the original listing separately.

## Production decision evidence

Create a new directory with `python3 deployment/readiness.py --prepare DIRECTORY --commit FULL_GIT_SHA`. It must not exist yet. The ten records start pending. Supply evidence separately. Review the [independent assessment checklist](ASSESSMENTS.md) with appointed assessors. Authorisation requires a separate person and a date on or after every accepted assessment. Duplicate JSON keys and parent directory references are rejected.

Run `python3 deployment/readiness.py DIRECTORY --commit FULL_GIT_SHA`. A missing or incomplete packet returns exit code 1. Use `-o NEW_FILE` for a report. The directory holds one JSON record per gate named numerical, professional, security, privacy, accessibility, recovery, desktop, office, interoperability and authorisation with the .json suffix.

Each record declares commit, ISO date, reviewer, independent (true), decision (accepted), report and findings. A report has a relative file path in `file` and its lowercase `sha256`. Each finding needs remediation text, retest set to passed and proof with a file and digest. Use an empty array only after review found no issues. A separate authoriser includes the exact mapping of nine review names to record hashes in `reviews` from the first assessment run's `accepted_records`. Replacing a record requires fresh authorisation. Keep assessment materials outside source control. The tool checks completeness and file integrity. Independently verify identities, qualifications, outcomes and approval authority. No checker result enables client data.
