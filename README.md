# OpenAudit 0.60.0 · Evidence Workbench

An experimental local-first audit workbench for Australian external auditors. The desktop and browser apps share an offline audit workspace with platform-specific controls. This is a prototype for **synthetic data only**. Do not use it for real client records, statutory retention, assurance conclusions or formal sign-off.

See the [roadmap and verification guide](ROADMAP.md) for the five pilot stages, standards coverage and remaining production risks.

## 0.60 · Digital statement comparison

Under **Reporting → Financial statement preparation → Check returned XBRL**, select the original training schema and a returned instance. Compare both periods against reviewed statement lines and download a complete JSON record of values, differences and file fingerprints. [Try the synthetic exercise](WORKFLOWS.md#060--digital-statement-comparison) offline. This check supports OpenAudit training exports only. No external taxonomy, lodgement or sign-off is involved.

## 0.59 · Component reassessment

In **Group audit**, check the last successful comparison of each linked return on the firm server. If a source changes, the next group sync names the components needing review and opens a draft. The earlier balances and approvals stay in history. See **Component returns** in the Excel evidence pack and [try the offline reassessment exercise](WORKFLOWS.md#059--component-reassessment). Upgrade clients and the server together. Offline and portable copies cannot check the latest component file.

## 0.58 · Restricted component workspaces

Assign each component a separate synthetic file and a team. A manager with explicit access to both files can issue instructions and retrieve the current, independently reviewed AUD trial. Component staff can work offline within their grant. [Configure assignments](deployment/HARDENING.md#component-assignments), then [try the two-profile exercise](WORKFLOWS.md#058--restricted-component-workspaces). The group import is a snapshot. Recheck it against the source before using it.

## 0.57 · Comparative group statements

Open **Group audit → Prepare group trial balance → Comparative statements**. Compare translated components, eliminations and consolidated figures across four statements for two periods. Trace mapped captions back to accounts and journals. [Try the synthetic exercise](WORKFLOWS.md#057--comparative-group-statements) with [the listing](examples/group-report.csv), [separate trial](examples/group-comparatives.csv), [caption map](examples/group-captions.csv) and [movement schedule](examples/group-flows.csv). The workpaper supports preparation and arithmetic review. The reporting and approval workflows remain separate.

## 0.56 · Group reconciliation

In **Group audit → Prepare group trial balance**, load the [AUD and NZD example](examples/intercompany.csv) and [separate comparison trial](examples/group-trial.csv). Check reciprocal balances after elimination, inspect reserve movements and trace individual conversions. Save a replayable draft workpaper or start an unsaved group audit with the translated component trials and a separate journal. [Follow the exercise](WORKFLOWS.md#056--group-reconciliation) and [review handling limits](deployment/HARDENING.md#group-preparation).

## 0.55 · Australian disclosure assessment

Under **Reporting → Financial statement preparation → Disclosure review**, record the period, template decision, applicable authority and reasons. Work through 21 topics for a company, charity or association. Link a numbered note, document exclusions and filter outstanding topics. Policy or note changes require reassessment before exporting a pack with a reviewed checklist. [Try the inventory exercise](WORKFLOWS.md#055--australian-disclosure-assessment), [check the reference editions](STANDARDS.md#disclosure-prompts) and [review the handling limits](deployment/HARDENING.md#disclosure-reviews).

## 0.54 · Returned statement checks

Under **Reporting → Check returned accounts**, compare a returned Excel draft to your original Preparation.json and the reviewed figures. Trace each difference by worksheet and cell, inspect both periods, download a marked copy and retest a revised workbook. Save the check as a draft workpaper for independent review. [Try the four-difference exercise](WORKFLOWS.md#054--returned-statement-checks) and [check the file limits](deployment/HARDENING.md#returned-workbooks). Keep both input files separately.

## 0.53 · Linked statement notes

In **Reporting → Financial statement preparation**, preview the four statements. Select a note number to inspect the account balances, journals, comparatives and movement behind that caption. Link a policy and explain the figures. Save incomplete wording locally with **Save accounts draft** before leaving Reporting. Resume against the same reviewed revision. The export includes Word, a five-sheet Excel workbook, exact JSON facts and the editable preparation file. [Try the inventory exercise](WORKFLOWS.md#053--linked-statement-notes) and read the [file handling guidance](deployment/HARDENING.md#accounts-preparation-files).

## 0.52 · Reporting periods for firm procedures

In **Firm quality → Methodology**, specify the reporting period label, exact dates and applicable AUASB compilation references before director approval. In **Planning**, compare the dates with the engagement terms and record why the edition applies. **Completion → Australian standards checks** flags conflicting periods and outstanding plan reviews. [Try the period checks](WORKFLOWS.md#052--reporting-periods) with fictional data. Back up every workspace and update the server and clients together. Prior plans remain readable. Request a dated edition for new plans.

## 0.51 · Firm methodology editions

Under **Firm quality → Methodology**, author additional procedures for one audit area. A separate director approves the unchanged draft before export. In **Planning → Tailor audit programme → Load firm methodology**, verify the file and inspect the rules. Each engagement keeps its selected edition and needs its own review. [Try two revenue editions](WORKFLOWS.md#051--firm-methodology-editions) and [check distribution limits](deployment/HARDENING.md#methodology-distribution).

## 0.50 · Adaptive audit programmes

In **Planning → Tailor audit programme**, choose one of 13 areas. Answer the area question and select risk factors to see which procedures they add. Explain exclusions, then complete the assessment in **Risks**. A separate auditor must approve the revision before a linked workpaper can start. [Try the offline revenue and team cash exercises](WORKFLOWS.md#050--adaptive-audit-programmes).

## 0.49 · Excel review and refresh

Under **Reporting → Balance trail**, start a macro-free Excel review. Compare an earlier workbook with the current reviewed balances and carry notes by account into a separate copy. [Try the inventory write-down](WORKFLOWS.md#049--excel-review-and-refresh) and [check the optional desktop Excel add-in](excel/README.md#refreshing-a-reviewed-schedule). Native Excel acceptance remains open.

## 0.48 · Controlled template updates

In **Planning → Document designer**, open a saved design or load a template file. Compare the new wording with the previous workpaper, reconcile any edits and save a fresh draft. Choose **Calculation sources** to see the accounts, posted adjustments and reviewed revisions behind the preview. [Run the offline inventory exercise](WORKFLOWS.md#048--controlled-template-updates) and [check the sharing limits](deployment/HARDENING.md#template-files) before exporting.

## 0.47 · Desktop workspaces

Open **Workspaces and shortcuts** (F1) to compare saved records in a second window. On desktop, choose a display or bring the window back after undocking. Use F6 and Shift+F6 between panes, arrow keys to browse records and Enter to open one. In the PDF viewer, **Page text and highlighting** lets you link evidence from the keyboard. [Try the offline exercise and review the testing limits](WORKFLOWS.md#047--desktop-workspaces).

## 0.46 · Portable audit files

Under **Import** or **Export**, choose **Check portable file** to inspect a synthetic archive offline. Review the event, revision and attachment counts and compare fingerprints before saving a separate verified 2.0 copy. The original compatibility export remains available. See the [walkthrough](WORKFLOWS.md#046--portable-audit-files) and [three-reader verification](specifications/README.md#three-reader-verification).

## 0.45 · Client portal

[Run the inventory request exercise](WORKFLOWS.md#045--client-portal). Reuse title lists, discuss requests with the assigned client and require a typed acknowledgement for each submission. Inspect file hashes before accepting the entire set into evidence. Upgrade the server and all replicas together. [Review security and recovery boundaries](deployment/HARDENING.md#client-requests).

## 0.44 · Devices and collaboration

[Try the two-profile exercise](WORKFLOWS.md#044--devices-and-collaboration). Coordinate edits using 15-minute advisory workpaper reservations, document how competing versions were reconciled, lock a local engagement and recover pending work with a replacement credential. A [designated administrator](deployment/HARDENING.md#live-device-withdrawal) can revoke named staff credentials while the server is running. Upgrade all replicas and the server together.

## 0.43 · Binder and managed rollover

[Create the next team period](WORKFLOWS.md#043--team-rollover) from selected reviewed procedures and adjusted comparative balances. Inspect the preview before creation. Search the binder, check the source revisions and restrict changes to Permanent workpapers to managers on the firm server. Update all replicas together and [review the access boundaries](deployment/HARDENING.md#managed-periods-and-permanent-instructions).

## 0.42 · Statement verification and financial workflows

[Run the offline evaluation](WORKFLOWS.md). Trace a synthetic inventory correction into Excel, check nested statement totals and missing captions, prepare disclosure workpapers and reimport a two-period training XBRL file. Reperform group translation and eliminations, replay cycle tests and check specialist results. Local document suggestions require an explicit request and a separately controlled offline runtime.

## 0.41 · Financial workflows

[Run the synthetic inventory case and check the roadmap](PRACTICE.md). Trace a sampled PDF through a correction, comparative lead, statement note and Excel. Try statement retesting, the binder, tailored programmes, client resubmissions, cycle checks and isolated training. Keep all replicas on the same build. Later roadmap features are prototypes.

## 0.40 · Financial analytics

[Walk through a synthetic ledger](ANALYTICS.md). Configure journal tests, compare first digits with Benford expectations and inspect rarely used account pairs. Export the rules for replay or create a draft workpaper. Check payment pairs with similar supplier and invoice references against the original transaction lines.

## 0.39 · Evidence workbench

[Try the combined 0.37–0.39 workflow](EVIDENCE.md). Reuse local PDF layouts, inspect multi-page totals and item tables, allocate payments and credits, reconcile a bank statement and import changes to draft workpapers. The separate [Excel add-in](excel/README.md) is optional. Use matching versions on all replicas and the firm server.

## 0.36 · Synthetic pilot

See the [new walkthrough and acceptance checklist](PILOT.md). Try Ctrl or ⌘ K, the Completion dashboard, draft rollover, multiple workpaper tabs, invoice comparison, ledger review, the finite population planner and optional 2.0 export. Operator tools cover signed update staging, scheduled SQLite recovery rehearsals and exact archive recovery. The standard desktop prerelease still lacks publisher trust.

Source checkout tools include a [partial payment and credit checker](analytics/ALLOCATIONS.md) and an isolated [PostgreSQL transaction replay drill](deployment/RECOVERY.md#postgresql-transaction-replay-rehearsal).

## Design specifications

[0.34 · Junior auditor training](TRAINING.md) is a design for a future standalone practice environment. It adds no training action to an engagement.

[0.35 · Offline document triage](CLASSIFIER.md) describes a future synthetic benchmark. It adds no model or data collection.

## 0.33 · Browser component experiment

Read the [isolated Astryx evaluation](experiments/astryx/README.md) and [milestone log](MILESTONES.md). The production packages continue to use the existing components. For upgrades from 0.26, back up the server and preserve offline replicas. Upgrade server and devices together before recording new contract evidence. Older readers cannot open 1.21 files.

## New in 0.32

The workbench uses clearer section headings, stronger selection and focus cues and aligned financial figures. The review workflow and native controls are unchanged. Run `python test/design.py /tmp/openaudit-design` against a built loopback server for offline visual checks.

## New in 0.31

The optional [exercise listener](deployment/HARDENING.md#automated-access-drill) can also serve a fixed synthetic configuration marker and group repeated administrative access by minute.

## New in 0.30

An optional [isolated exercise listener](deployment/HARDENING.md#isolated-listener) records synthetic drill events and access to a decoy administration route. It is disabled by default.

## New in 0.29

Try the opt-in [synthetic security exercises](deployment/HARDENING.md) from Settings or Export. Opening a document stays silent.

## New in 0.28

In Litigation and claims or Laws and regulations, start or revise a register and choose **Document review**. Add a synthetic PDF, verify the paragraph, explain its audit relevance and confirm. Save the register to retain it. Use manual marking for scans. These are prompts for investigation. Upgrade the team server and every replica before using [format 1.21](specifications/README.md).

See [milestones](MILESTONES.md) and [engineering checks](ENGINEERING.md) for reliability changes and the upstream reference register.

## New in 0.26

- [Encrypted server backups and recovery drills](deployment/RECOVERY.md) cover online SQLite snapshots and completed PostgreSQL custom dumps. Use a separate backup key and rehearse recovery to an isolated target.
- A recovering server can require existing storage. Devices check their last acknowledged event ID before sending more work. Preserve any device that reports a history mismatch.
- [Verify release signatures](deployment/SIGNING.md) with Cosign before opening downloads. macOS now seals the entire app bundle. Apple notarisation and Windows Authenticode are still outstanding.

## New in 0.25

**Completion → Australian standards checks** now identifies documentation gaps, recorded facts and matters requiring professional judgement. See the [AUASB reference and validation matrix](STANDARDS.md). Run `node validate.mjs --standards --json engagement.audit` for a machine-readable report.

The optional [hardened server profile](deployment/HARDENING.md) checks the uploaded author against the authenticated account, requires server encryption, limits offline grants to 24 hours and requires an unlocked vault signal from staff clients. Use a fresh dedicated database. Run `node server.mjs --check-config` before startup.

## Run

**Upgrading from 0.25** — Back up the server and preserve each replica. Update the server first, then all devices. Close older tabs. Sync each replica against the intact server to upgrade numeric positions to event checkpoints. Avoid mixed versions. The portable format stays at 1.20 and the documentation criteria stay at 0.25.0.

**Upgrading from 0.24** — Back up all devices and the server. Update the server and clients together and close older tabs. Existing databases stay in evaluation mode. Review account names and credentials for ambiguous identities before restarting. The portable format remains 1.20. The updated reader checks ZIP structure and names before loading file contents.

**Upgrading from 0.23** — Back up the server and replicas, update the server and all clients, and close older tabs before sharing service reports or analytical procedures. Their history uses portable format 1.20. Existing files remain readable. No database migration is needed.

**Upgrading from 0.22** — Back up the server and all devices. Upgrade the server and every replica and close older tabs before using annual report reviews or retained annual PDFs. These use portable format 1.19. No database migration is required.

**Upgrading from 0.21** — Back up all devices and the server. Upgrade the server and every replica and close older tabs before sharing key audit matters. These use portable format 1.18. No database migration is required.

**Upgrading from 0.20** — Back up each device and the server. Upgrade the server and every replica, then close older tabs before sharing governance registers or retained communications. These use portable format 1.17. No database migration is required.

**Upgrading from 0.19** — Back up the server and all devices, upgrade the server and every replica, and close older tabs before sharing claims registers or counsel responses. These require portable format 1.16. No database migration is needed.

**Upgrading from 0.18** — Back up the server and all devices. Upgrade the server and every replica before sharing the new laws register. Close older tabs. Register history uses portable format 1.15 and requires no database migration.

**Upgrading from 0.17** — Back up all devices and the server. Upgrade the server and every replica, then close older tabs before sharing written representations or response PDFs. These use portable format 1.14. No database migration is required.

**Upgrading from 0.16** — Back up the server and all devices. Upgrade all replicas before sharing related party registers and close older tabs. These records use portable format 1.13. No new database migration is required.

**Upgrading from 0.15** — Back up each replica and upgrade the server and all clients together before sharing group audit records. Close older tabs. No new database migration is required. Group history uses portable format 1.12.

**Upgrading from 0.14** — Back up the server and every replica. Upgrade the server and clients before filing and close older tabs. No new database migration is required for 0.14 databases.

**Upgrading from 0.13** — Back up devices and the server. Apply the [PostgreSQL migration](deployment/README.md) before starting the new server. SQLite creates its firm table on startup. Upgrade clients and reopen older tabs.

Download packages and matching Sigstore bundles from [GitHub Releases](https://github.com/a45674567/openaudit/releases). [Verify them](deployment/SIGNING.md) before opening. Follow your organisation’s policy for prereleases without OS publisher trust. Development builds from Actions do not include these distribution signatures.

For a web workspace install Node.js 24 and use a recent Chromium-based browser.

```sh
npm ci
npm run build
npm start
```

Open http://127.0.0.1:4173. The first launch generates an example ledger and PDFs. Open Local workspace and wait for “App ready for offline use” before disconnecting. The browser keeps the engagement in IndexedDB on this origin. Clearing site data or losing the device can destroy it. Export backups before upgrades. Use the production build for offline use and local OCR. The Vite development server lacks bundled models.

For desktop builds install the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for Windows, macOS or Linux and run `npm run tauri -- build`. Local builds have no distribution signature. Desktop builds use the local WebView's IndexedDB. The browser is the tested reference environment.

## Desktop interfaces

- **macOS desktop** uses native SwiftUI views for the sidebar, search, engagement selector, sync and settings controls, vault lock and file toolbar. The SwiftUI views share a window with the existing Tauri WKWebView. The audit forms, dialogs, PDF viewer, calculations and storage stay in the shared app. The bridge passes display metadata and actions only. It clears the native views on navigation, including a vault lock. If the native shell cannot start, the web controls remain available. Build on a Mac with Xcode selected and a current Swift toolchain. The deployment target is macOS 12. Use an up-to-date WebKit for the web workspace.
- **Windows desktop and Windows browsers** use Microsoft Fluent UI React v9, Fluent System Icons, system light and dark themes, and Windows high-contrast styles. The Windows package uses WebView2. The offline cache includes the Fluent bundle.
- **Linux and other browsers** retain GNOME-inspired navigation. A browser on macOS also uses this layout.

In either desktop interface, type in **Find a tool** and press Return to open the first result. Collapse the sidebar for more space. The same audit actions, firm roles and file format apply on each platform. Switching devices requires sync or an exported backup.

Run `python test/desktop.py` against the built local server with Playwright and Chromium. It checks the Windows UI and the web side of the Mac bridge with simulated platform identities. The macOS workflow also compiles and exercises the SwiftUI views with a real WKWebView using `test/MacShell.swift`.

## Try the workflow

1. Select Northline. Check the highlighted total against the listing. Open the match score for the five rules. Drag on the invoice to replace the region. Accept the suggestion, or enter a note to flag or reject. The score is a heuristic. Strong suggestions start at 90, possible at 65. Lower scores, conflicts and mismatches require reasons.
2. Use the engagement selector to create a client and period. Import a UTF-8 CSV or the first sheet of an XLSX with headers. Map at least supplier, amount and date. Use AUD with at most two decimal places, ISO dates or DD/MM/YYYY. Import values only. Check the Analytics tab for rejected rows and reconcile totals independently. Mapping preferences are local.
3. Import invoices as PDFs, up to 20 MB each. The extractor reads up to ten pages and uses bundled English Tesseract OCR on an image-only first page. It guesses the supplier from the heading and assumes AUD for unlabelled totals. Verify every field. For multiple documents, pin earlier invoices before choosing the last one. Saving includes that PDF and pinned invoices. One region per PDF per decision.
4. Set your local name under Settings. Review opens comments and revision approval. A different profile name is required to approve. The history shows revisions, including superseded ones. A new decision invalidates the approval. A conflict requires inspecting the versions and saving a reconciled decision. Workpapers can link multiple saved testing decisions.
5. Export the Excel pack and **extract the ZIP before opening the workbook**. Keep the evidence folder next to it. Portable files restore into a profile without the same engagement. Import only trusted archives. The workbook and .audit package are plaintext. Choose Encrypted backup to create an .auditx file. To restore, enter the backup passphrase in Import **before** selecting the encrypted file.

## Engagement workflow

- **Planning** records an overall strategy and a materiality calculation. Enter the benchmark and two auditor-selected percentages. Each calculation rounds to cents, half up. Have a second person review it.
- **Risks** connects assessed risks to relevant assertions, assigned procedures and the workpapers documenting the response. See [Plan and review risk responses](#plan-and-review-risk-responses).
- **Workpapers** offers procedure starters with Australian standard references. Document the risk, assertion, planned work, findings, differences and conclusion. Attach the decisions actually tested. Submit, then have a separate reviewer document the extent of review. Changes to linked decisions invalidate the current assessment. Old revisions remain in Activity.
- **Sampling** draws from accepted transaction rows, separate from general ledger files. It supports random and systematic selection, stratification by absolute amount at AUD 1,000 and monetary unit selection on positive values. Each selection saves the population fingerprint, seed and ordered references. Use Verify selection to check reproducibility. Monetary selections can repeat. Confirm the sampling approach and sample size independently.
- **Analytics** runs DuckDB locally on a ledger CSV with the headers in the ledger example below. It retains the input fields as Parquet, reports rejects, account movements, monthly totals, journal imbalances and flags, and exports complete tables. Reopen saved import results to rerun the tests. Keep the original CSV independently. Limits are 150 MB CSV, 20 MB compressed source Parquet and available WebView memory. Use the Python tool for large jobs.
- **Lead schedules** maps trial balance accounts to financial statement captions and compares closing amounts with separate prior-year figures. See [Prepare lead schedules](#prepare-lead-schedules).
- **Misstatements** brings together workpaper differences, correcting entries and the overall ASA 450 evaluation. See [Evaluate differences](#evaluate-differences).
- **Completion** lists unresolved issues and allows documenting reconciliation work. It records the overall conclusion, quality assessment and proposed reporting position against the current engagement revision. Changes supersede the assessment. It does not issue an opinion or lock the engagement.
- **Research** searches PDFs locally. Search results link to the original page. For an optional draft response, use a local-only Ollama service with an installed model and an allowed app origin. Only clicking Ask local model sends excerpts and a question to the local service. Treat responses as unverified, including the numbered citations. Do not use a cloud-backed model.

Example listing

```csv
Supplier,Invoice,Amount,Date,Description,Currency
Northline,INV-1048,4850.00,2026-06-18,Fit-out,AUD
```

## Plan and review risk responses

1. Choose **Risks → New risk**. Record the area, risk, owner, likelihood, magnitude, assessment, fraud indicator, rationale and controls. The auditor determines the assessment. Review the methodology against the applicable ASA 315 and ASA 330 requirements.
2. Select each relevant assertion. For a risk at the financial report level, select **Overall response** on a separate record. Tailor the suggested procedures. For example, for sales cut-off, specify which dispatch records to compare to invoices on either side of year-end. Give each procedure an owner and timing. Save a draft or submit the assessment for a separate reviewer.
3. In **Audit programme**, filter by assertion or risk status. For AU-2 plans, wait for independent approval. Choose **Start workpaper** on an available procedure or select an **Audit programme link** in an existing workpaper. Record the work performed, evidence decisions, results and conclusion. Submit the paper for separate review. Standalone workpapers remain available and do not count toward programme coverage.
4. In **Completion**, check the assessment and the procedure count separately. Every active procedure needs a linked paper and all linked papers need current reviews. If two auditors revise a risk offline, inspect both versions and reconcile them. Retire superseded risks with a reason and separate review.
5. A revised or retired assessment invalidates previous links. Open affected papers in **Workpapers**, reassess the evidence, explicitly select the current procedure or make the paper standalone, and submit for fresh review. The Excel pack includes **Risk register** and **Audit programme** sheets with identifiers linking to **Workpapers**. **Programme decisions** records the original AU-2 selections and exclusions alongside the current responses.

## Service organisations

1. Add a workpaper with **ASA 402 · Service organisations**. Record the work performed, results and conclusion and obtain review. Open **Service organisations → Start service register**. Set the audit period and proposed report date. Add each organisation, including relevant excluded subservices, and record the activities, risks, sources of understanding and user controls.
2. Choose **None**, **Type 1** or **Type 2**. Attach a permitted synthetic PDF or provide a file reference. Document the service auditor’s competence and independence, applicable standards and scope. Type 1 concerns design and implementation at a date. Where operating effectiveness matters, document Type 2 evidence or separate tests. Address gaps in Type 2 testing and assess deviations, relevant complementary controls and work on excluded services. This pilot requires an overlapping period for the Type 2 reliance option.
3. Record management enquiries, additional procedures, sufficiency and reporting effects. Select the reviewed paper and submit for separate review. Insufficient evidence requires an evidence limitation in the linked draft. Apply professional judgement under ASA 705. Consider [ASA 402 paragraphs 9–22](https://standards.auasb.gov.au/asa-402-apr-2022) including restrictions on referring to the service auditor. The report generator does not insert a service auditor reference.

## Analytical procedures

1. Use **Workpapers → ASA 520 · Analytical procedures** and **Analytical procedures → Start analytical procedures**. Add a comparison for each relationship. Assess suitability and source reliability. Establish an independent expectation, its precision and a threshold before comparing actuals. Record signed AUD amounts with up to two decimals. Actuals and references are entered manually. The app does not lock the expectation in advance.
2. The app calculates actual less expected in integer cents. An absolute difference above the acceptable amount or a marked inconsistency requires management enquiry and corroboration. Document other procedures and your conclusion. Include an **Overall review** or **Both** comparison near the end of the audit. Consider [ASA 520 paragraphs 5–7](https://standards.auasb.gov.au/node/689). Auditors determine timing, significance and sufficiency.
3. Link the reviewed workpaper and obtain separate approval. Each register is optional in the software. Once started, it needs a current review for completion. Changes to the workpaper or competing revisions require reassessment. In **Reporting**, refresh sources and review the revised draft. The Excel pack includes **Procedure reviews**, the applicable detail sheets and assurance PDF links. The portable snapshot retains the revision history.

## Evaluate a sample

1. Open **Sampling** and draw a sample from accepted AUD transactions. Document your design, size and population assessment. Selections alone do not change the coverage required by Completion. Evaluation supports up to 2,000 selections from 100,000 rows. Use **Verify selection** to replay the draw.
2. Expand the sample. Open a transaction to record its evidence decision in the workbench. Save an evaluation draft before leaving the form. To continue, return to Sampling, expand the draw and choose **Revise evaluation**. An item hit multiple times needs only one tested amount.
3. Enter each audited value and explain every difference, exception or rejection. Enter your own positive tolerable misstatement in AUD, then choose **Preview projection**. The estimate covers the whole population. Never add the observed amount to it or add projections from overlapping samples.
4. Document sampling risk, causes, follow-up work and your conclusion. Submit for a separate reviewer. A new decision revision invalidates the evaluation. Additional imported rows require a new draw. Retire superseded work with a reason and independent review. Competing offline submissions are retained for explicit reconciliation.
5. Export the Excel evidence pack for **Samples**, **Sample evaluations** and **Sample findings**. The worksheets link each revision to its draw, transaction and testing decision. Superseded submissions remain in Activity and the portable archive.

Full transaction review is the default. The optional sampling coverage setting excludes only untouched transactions outside the union of the reviewed samples. All active evaluations must opt in, be independently reviewed, and fall below their respective tolerances. All existing testing decisions still need separate review and exceptions need linked workpaper follow-up. Drafts, conflicts, unreviewed retirements and stale assessments block completion.

For a synthetic example, a single randomly selected invoice recorded at $100 but verified at $99 has a $1 observed overstatement. If the population has 12 invoices, the point estimate is $12. A tolerance of $12 triggers the warning. This example illustrates arithmetic only. The software provides no confidence interval, allowance for sampling risk, sample size recommendation or automatic audit opinion. It does not identify or exclude anomalies. Confirm the assumptions and treatment of errors independently. See the [projection formulas](specifications/README.md#sample-evaluations-in-12).

## Reconcile a trial balance

1. Under **Analytics**, import [the sample ledger](examples/ledger.csv) or reopen a saved ledger. The comparison uses every accepted ledger account even though the ledger preview displays only 100 rows.
2. In **Trial balance reconciliation**, import [the preliminary trial balance](examples/differences.csv). The example has two offsetting one-cent differences. Use **Exceptions only** to inspect them. Check the opening, closing and ledger net totals separately. Each nonzero net is a control exception.
3. Document the investigation and conclusion and submit for review. To repeat with the [corrected trial balance](examples/trial-balance.csv), replace the file and submit a new revision. Account 3000 has no activity. Its opening and closing balances should agree.
4. A second reviewer reopens the ledger and checks the saved comparison against recomputed account totals. Completing the engagement requires independent review of each submitted comparison. Concurrent comparisons require an explicit choice and explanation. Changing the comparison supersedes the old approval.
5. Export the Excel evidence pack for the **Trial balance** and **Account comparison** sheets. The summary includes SHA-256 fingerprints and the detail shows the current account lines for each revision under review. Missing trial balance amounts stay blank. Absolute differences exclude those missing accounts. The separate ledger Parquet export contains only the ledger tests.

Use a UTF-8 CSV or the first XLSX sheet under 10 MB with exactly three headers in any order. Store account identifiers as text to preserve leading zeros. Names are case sensitive. Use signed AUD with no thousands separators or currency symbols. Credits are negative. Enter 0 explicitly. Formulas, duplicate accounts and more than two decimal places are rejected. Each side supports up to 10,000 distinct account codes of up to 128 characters. Verify that currency, dates, scope and sign conventions agree before comparing.

```csv
account,opening,closing
1000,800.00,845.10
3000,-800.00,-800.00
4000,0,-100.00
6100,0,54.90
```

The difference is closing less opening less debits plus credits. The calculation uses integer cents. A ledger account absent from the trial balance is always an exception. A trial balance account without postings is flagged if its balance changed. Approval documents the review and cannot establish population completeness. Retain the original files separately. OpenAudit stores normalised trial balances and the source fingerprint. It does not embed the original trial balance workbook.

## Prepare lead schedules

1. In **Analytics**, import [ledger.csv](examples/ledger.csv) and submit a reconciliation using [trial-balance.csv](examples/trial-balance.csv). Have a separate reviewer check the reconciliation. You can start mapping while the review is pending.
2. Choose **Lead schedules → Map accounts**. Enter a caption and signed comparative amount for each account or load [captions.csv](examples/captions.csv). A CSV or the first Excel worksheet must contain exactly `account`, `caption` and `prior`. Use text for codes with leading zeros. Use negative credits, explicit zeroes for new accounts and at most two decimal places. Include closed accounts in the current trial balance with a closing value of zero where appropriate. Resolve changes to the chart of accounts independently before import. The tool supports one caption per account and groups exact caption names.
3. Identify the comparative source. Keep the original file separately. Check comparatives against the prior statements, including any restatements. Opening balances can differ from comparative values. Set an investigation threshold in AUD for this schedule. Choose it independently of engagement materiality. Both current and prior amounts must each net to zero for submission.
4. Choose **Review movements**. Expand a caption to see its accounts. With the example files, a $45.10 threshold flags the cash increase from $800.00 to $845.10. Explain each flagged caption, including offsetting account movements. Select relevant submitted workpapers to link their assertions and risks. Document the conclusion and submit the schedule for independent review.
5. Review the source comparison, linked papers and associated risk assessments before approving the schedule. If a reference changes, **Revise schedules** carries forward matching codes. Verify all amounts and replace outdated links before resubmitting. Compare concurrent offline revisions and use one as the basis for reconciliation. Retirement requires a reason and a separate reviewer.

Each reconciled ledger supports one optional set of schedules. Once started, it needs review or reviewed retirement for completion. The Excel pack includes **Lead schedules**, **Caption mapping** and **Schedule links**. Check the status column before relying on a figure. Draft, conflicting and outdated versions remain visible for investigation. Percentages use the absolute prior amount as denominator. An undefined comparison appears as a dash in the app and a blank in Excel. No financial statements or opinions are issued.

## Evaluate differences

1. Set and review materiality under **Planning**. Open **Misstatements → Start register**. Include each submitted workpaper with a non-zero difference once. Use **Add difference** for standalone findings or to link a paper without an amount. A linked non-zero signed amount comes from the paper. Correct an erroneous source amount in Workpapers first.
2. Choose the nature of each difference and use a consistent sign convention across the engagement. For example, record overstatements as positive and understatements as negative, with the affected measure in the basis. A qualitative disclosure may be zero. Sample projections are never automatically imported. Avoid counting projected and underlying observed errors together.
3. Record the evidence and management response. Use **Proposed** for unresolved draft items. Mark each item **Corrected** or **Uncorrected** before submission. For a corrected financial difference, use **Already reflected** if it is included in the selected trial balance. Otherwise choose **Journal** and document the correction evidence. For a disclosure use **No entry**. An uncorrected difference can include a suggested journal for discussion.
4. Enter one positive debit or credit per journal line using existing trial balance codes. Total debits and credits must each equal the absolute item amount. For example, a missing $12.25 bank fee could debit expenses 6100 and credit cash 1000 in the [sample comparison](examples/trial-balance.csv). Choose **Apply to register**, then **Save register draft** before navigating away. A draft keeps proposed items but requires valid, balanced entries.
5. Compare individual differences and outstanding gross amounts against overall and performance materiality. The signed net can hide offsetting errors. Consider the nature and circumstances of each item regardless of the displayed band. Record communications with management and governance, qualitative and prior-period effects and an overall conclusion. Submit the entire register for independent review. Changes to linked records or new workpaper differences require reassessment. When offline edits conflict, compare both registers and reconcile all differences before saving.
6. Open **Adjusted balances**. Only corrected journals affect this calculation. It preserves the source figures and never posts to an accounting system. Before approval these figures are a review preview. Adjusted captions use the current reviewed lead mapping for that exact comparison. Review changed movements separately. The Excel pack adds **ASA 450 evaluation**, **Misstatements**, **Adjustment journals**, **Adjusted trial balance** and **Adjusted lead schedules**.

One optional register covers the engagement. Once started, it blocks Completion until reviewed. A reviewed register replaces the workpaper roll-up to avoid double counting. Until then Completion displays the workpaper totals separately. Review is a record of the evaluation and does not resolve a material misstatement or determine a reporting opinion. Validate the workflow and methodology independently against applicable ASA 450 requirements.

## External confirmations

Open **Confirmations** and choose **New request** to try the ASA 505 workflow with a fictional debtor or creditor. Keep control of the address, delivery and response channel with the auditor. The client request portal is separate.

1. Record the assertion, selection rationale, independent address check, balance date and due date. Enter normal AUD balances as positive and reversed balances as negative. For positive requests, flag any case where a direct reply is essential. For negative requests document the basis, including risk, controls, population, expected exceptions and whether recipients are likely to pay attention.
2. Create the request to fix its terms. Download the PDF and inspect it. Letters with characters unavailable in the PDF font export as UTF-8 text. OpenAudit sends no messages and does not verify identities, delivery or authenticity. Simulate dispatch and record the date, channel and reference. Filter by overdue requests to plan follow-up. To correct a request, document a withdrawal, obtain review and create a replacement.
3. For a direct written reply, record receipt and evaluate reliability. Import the PDF, select the relevant pages and record the confirmed balance using the same signs. Reconcile **confirmed minus book** with signed items. For example, a $1,200 reply against $1,250.60 requires −$50.60 of explanation. Evaluate the cause and record any resulting misstatement separately.
4. For no response, an unreliable reply or management refusal, document follow-up, implications, alternative procedures and supporting pages. Silence never confirms a balance. A direct reply marked essential cannot be replaced by alternatives. Escalate unresolved cases and assess implications for the audit opinion. A reviewed withdrawal records cancellation only.
5. Link a submitted workpaper if relevant, conclude and submit. A different reviewer must approve the current revision. Linked papers must also be current and reviewed. Offline revisions sync automatically on reconnection to a configured firm server. Resolve competing outcomes explicitly and obtain fresh approval. Check **Completion** for outstanding cases.

PDF imports are saved immediately. Removing a link retains the file. The app checks for known matching client portal files when linking direct evidence. The auditor must assess provenance independently. The Excel evidence pack includes Confirmations, Confirmation differences and Confirmation evidence sheets with links to original PDFs. The portable file preserves request and outcome history.

## Going concern and subsequent events

Choose **Finalisation** to assess both areas in a single revision. The shared dates and reporting implications stay together when the record is revised. Creating a draft activates the review check for the engagement. Earlier engagements without a draft retain their previous completion checks.

1. In **Workpapers**, prepare the ASA 570 and ASA 560 procedures. Submit each workpaper, link it in Finalisation and have it reviewed. A single combined workpaper can support both assessments if appropriate.
2. Record period end, financial report approval, auditor’s report, issue if known, the extent of subsequent-event procedures and your chosen forecast horizon. Document the applicable edition and the period covered by management. A reminder appears for a horizon shorter than 12 months from approval. It cannot determine the applicable requirements. Check the relevant edition of [ASA 570, January 2023](https://standards.auasb.gov.au/asa-570-mar-2023) or [ASA 570, May 2025](https://standards.auasb.gov.au/asa-570-may-2025) and document any required extension.
3. Load [the synthetic forecast](examples/forecast.csv) or paste comma or tab separated monthly amounts. The first month follows the period end. Supply any partial month movement in opening cash. Use up to 60 consecutive months and enter receipts and payments as non-negative AUD amounts without grouping separators. Set the percentage decline in receipts and increase in payments. These starting percentages are editable examples. The app stores normalised rows. Retain the original and reconcile it in the supporting workpaper.
4. Inspect individual months and the first deficit in the chart and table. The example starts with $20,000 on 30 June 2026. A 10% decline and 5% increase first produce negative closing cash in January 2027 and reach −$29,200 by September. The model does not predict intra-month cash needs, new financing or covenant compliance. Document funding, management plans, sensitivities, uncertainties and disclosure implications independently.
5. For [ASA 560](https://standards.auasb.gov.au/asa-560-nov-2021), document enquiries, minutes, interim information, representations and conclusions even when no events were found. This workflow asks for procedures through the report date. Record each event, the date it occurred and when the auditor learned about it, the evidence, treatment, action and financial effects. Explain same-day timing explicitly. For later discoveries, document discussions, amendments and reliance considerations. Update the issue date and revise the assessment when new information emerges.
6. Resolve each recorded matter and document the implications for disclosures, communication and reporting. Record any misstatement separately. Submit the assessment and obtain a different reviewer’s approval. Changed source workpapers, revised assessments or competing offline drafts require reassessment or review. A reviewed assessment records the work performed. It does not establish sufficient evidence or issue an opinion.

The Excel pack includes **Finalisation**, **Cash forecast** and **Subsequent events** sheets. The portable file retains the revision history. Sync automatically exchanges saved revisions with a configured firm server. If edits conflict, compare both assessments and reconcile them explicitly.

## Test accounting estimates and fair values

Use **Estimates** to document individual AUD measurements and compare the assumptions across estimates. This optional workflow supports selected procedures under [ASA 540](https://standards.auasb.gov.au/node/1020). Check the applicable standard and financial reporting framework. The form cannot assess the sufficiency of evidence, determine the correct fair value hierarchy or establish compliance.

1. Submit a supporting workpaper, for example using the ASA 540 template. Create an estimate and link the exact revision. Record the measurement date, management’s recorded amount, method, assumptions, source reliability, contradictory evidence, risk assessment and any need for a specialist.
2. Enter an independent **Point** or **Range**, or choose **Discounted cash flow** to calculate a point. For a range, support every amount between the inclusive bounds. The signed difference is recorded less the nearest supported amount, zero inside the range. Explain how the evidence supports the conclusion, including any difference from an independent point.
3. For discounted cash flows, enter up to 50 signed annual AUD amounts, one per line. Assume year-end receipts and payments starting one year from measurement. Include any terminal proceeds in the final line. Enter the annual rate as a percentage and a positive shift in percentage points, both to two decimal places. All three rates must lie between 0% and 100%. For example, $110 in year one at 10% gives $100 today. Shifting the rate by 2.5 points gives $102.33 at 7.5% and $97.78 at 12.5%. These sensitivities alone cannot establish a supported range.
4. Document uncertainty and disclosures. Pair a previous estimate with the actual outcome, or explain why no comparison is available. The directional review flags when the current difference and the prior estimate less outcome have the same nonzero sign. Revisit the circumstances at the original measurement date. Assess possible bias, other estimates and reporting implications separately. Record any identified misstatement in **Misstatements**. The app never posts an adjustment from this calculation.
5. Obtain separate review of the workpaper and estimate. Changed supporting evidence requires reassessment. A retirement needs a reason and review. Conflicting edits remain available for comparison until a preparer saves a revision based on both. Changes also reopen a submitted report. In **Reporting → Revise report → Statements**, refresh sources, reconsider disclosures and the opinion, and submit for fresh review.

The Excel evidence pack includes current revisions, workpaper links, judgements, annual flows and sensitivity scenarios. Follow the revision IDs to the report and review history. Keep the portable file for earlier revisions and conflicting branches.

## Related parties and transaction testing

**Related parties** supports selected procedures in [ASA 550, paragraphs 11–28](https://standards.auasb.gov.au/node/1830). Work with synthetic information only. The auditor determines the applicable definition of related parties, the completeness of the population and the sufficiency of the evidence.

1. In **Workpapers**, choose the ASA 550 template. Record enquiries of management and others, inspect confirmations and minutes, and consider relationships or unusual arrangements outside the listing. Submit the workpaper for independent review.
2. Open **Related parties** and start a register. Record each person or entity, their relationship to the audited entity or another party, aliases and supporting evidence. A director can be linked to the audited entity and a supplier linked through that director. Each entry has one parent. Document additional links in the evidence. Identify previously undisclosed parties and record team notification, enquiries, control failures, additional procedures and fraud implications.
3. In **Transactions**, review suggested matches against the entire imported Workbench listing. Matching uses normalised supplier names and aliases. Inspect source records, explain exclusions and document every matched party and row separately. Use **Add another transaction** for additional rows or items outside the listing, including non-cash dealings or a credit note. Record a signed AUD value, date and traceable source for manual items. Use zero for a documented nil consideration.
4. Link a reviewed workpaper for confirmed transactions. Investigate previously undisclosed transactions. Record corroborating or contrary evidence for assertions of arm’s length terms. For a significant transaction outside normal business, link a reviewed **Significant** risk from **Risks**. Assess agreements, rationale, management explanations, accounting and approval.
5. In **Assessment**, document population coverage, team discussion, fraud, disclosure, representations, communications and the conclusion. Link a reviewed assessment workpaper, including for a nil register. Save drafts as needed. Once started, the register requires independent review before completion. A different auditor records the extent and outcome of review.
6. In **Reporting**, refresh sources. A changed register reopens the related party disclosure check. Reassess the disclosure and its reference before submitting the report. Additional listing rows or revised supporting workpapers or risks trigger reassessment. Resolve competing offline registers by comparing both, retaining relevant changes and documenting the resolution. Export Excel for current schedules and a portable file for complete history.

The pilot compares exact normalised names in the supplier listing. General ledger imports have no supplier column. Consider other identifiers, similar names, ledger activity and transactions omitted from the listing separately. Review possible duplicates among manual entries. Gross and net AUD amounts count each confirmed listing row once across parties and each confirmed manual entry separately. Totals exclude unresolved and unrelated tests. The pilot supports 250 parties, 30 aliases per party, 100,000 listing rows and 5,000 tests per revision within a 25 MB revision and 200 MB archive limit.

## Group audits and consolidation

**Group audit** supports selected planning, coordination, evaluation and documentation procedures in [ASA 600 (December 2023), paragraphs 16–59](https://standards.auasb.gov.au/node/1102). Use synthetic data. The engagement partner determines scope, directs the work, assesses the evidence and remains responsible for the opinion.

1. Set group materiality in **Planning**. Reconcile the consolidated trial balance in **Analytics**. Prepare workpapers for the component work. Obtain independent reviews of all three sources. Start **Group audit** only for a group engagement. Saving the first draft adds a completion requirement.
2. Record the perimeter, rationale for selecting components, access restrictions, common controls, aggregation risk and risks of material misstatement. Set the amount regarded as clearly trivial for the group. Assign unique codes, responsible auditors, instructions and due dates. For each component the pilot requires positive performance materiality below group performance materiality and a misstatement reporting threshold at or below the group clearly trivial amount. Assess qualitative matters separately.
3. For component auditors, save a draft and expand the component to download its instructions. Review all text before sharing it through an approved channel. The download includes the engagement name, period, group revision and that component’s instructions. Record sending, acknowledgement, return, ethics, cooperation, findings, supervision and follow-up. Evaluate late responses. Sending and confirmation are manual. Access to the firm engagement covers the entire group, so keep it restricted to the authorised group team.
4. Import each component balance using the same `account,opening,closing` layout as the group trial balance. Use the same reporting period, group chart and signed AUD amounts. Import any adjustments or eliminations as a single file using the column order below. CSV and the first sheet of XLSX are supported. Preserve leading zeros with text account codes. Keep original spreadsheets separately. The app stores parsed rows, source names and SHA-256 fingerprints.
5. Check each component and each journal balances independently in both periods. For each account, the sum of the components plus adjustments must equal the group balance. Include nil balances explicitly, including eliminated accounts. Investigate exceptions, document completeness, policy and period alignment, bias, management and governance communications, and the conclusion. Link a reviewed workpaper for each component. Submit for another auditor’s review.
6. In **Reporting**, refresh sources and use a reviewed lead schedule based on the same consolidated balance. The proposed date must cover all component returns. Reassess reporting and quality clearance after revisions. Competing offline edits retain both versions until a preparer reconciles them and records the rationale. The Excel pack shows each current version, component work, balances, journal lines and account differences. The portable file retains prior versions.

Example elimination of a reciprocal balance in the current period

```csv
journal,component,account,opening,closing,reason
E1,HQ,1200,0,-250.00,Eliminate intragroup receivable
E1,EAST,2200,0,250.00,Eliminate intragroup payable
```

This pilot accepts 2–100 components for submission, 10,000 accounts per balance, 50,000 component rows overall and 10,000 journal lines. Each import is limited to 10 MB, each group revision to 25 MB and the entire snapshot to 200 MB. Prepare FX conversion, ownership changes, non-controlling interests and account mappings outside the app. Reconciliation tests arithmetic. It cannot establish completeness of the group perimeter, authenticate communications or evaluate professional judgements.

## Governance communications and control deficiencies

Use **Governance → Start governance register** to practise [ASA 260, paragraphs 11–24](https://standards.auasb.gov.au/node/1967) and [ASA 265, paragraphs 7–11 and Aus 11.1](https://standards.auasb.gov.au/asa-265-mar-2020) on a synthetic engagement. Starting a register activates independent review and completion checks. Older engagements can continue without one.

1. Under **Workpapers**, prepare an **ASA 260 / 265 · Governance communications** workpaper and obtain a separate review. In **Scope**, identify those charged with governance, consider any subgroup and overlap with management, and document timing, scope, significant risks and independence. Select the applicable listed entity and Corporations Act options.
2. In **Findings**, record judgements on accounting practices, difficulties, discussions and reporting implications. Use wording suitable for the intended audience. Record the overall assessment of controls separately.
3. In **Deficiencies**, describe each issue, its potential effects and the basis for its significance. Give at least two items the same group when significant in combination. Record management’s response or a follow-up plan. Assign an owner and due date. **Reported fixed** stays open until **Verified** or **Risk accepted**, each with a date and supporting record.
4. In **Communications**, create separate entries for governance and management. Select only the relevant topics and deficiencies. Save a draft to download editable Word letters. The app sends nothing. Check all free text for sensitive details. Management letters omit governance topics, excluded deficiencies and internal assessments.
5. Record each discussion or delivery, its date and evidence. For written communications attach a PDF or give the retained copy’s file reference. Significant deficiencies require written communication to governance and to appropriate management unless management communication is inappropriate. Explain any exception. An early oral discussion can supplement the written notice. The pilot requires ASA 260 topics by the proposed report date, ethics and independence in writing, and written findings when oral communication is inadequate. Assess timeliness separately, including for later control letters.
6. In **Conclusion**, evaluate two-way communication and the impact of any shortcomings, link the reviewed workpaper and submit for another auditor’s review. In **Reporting**, refresh sources and review the updated report. A revised register reopens dependent checks. An open corrective action can remain visible after communication review. Review outstanding actions before locking the file.

Each revision supports 100 deficiencies and 100 communications. The Excel pack includes **Governance**, **Control deficiencies** and **Communications**. All engagement members with access can read the internal notes and retained copies. Use synthetic data only. Professional judgement determines recipients, significance, timeliness and the adequacy of evidence.

## Litigation and claims

Use **Litigation and claims → Start claims register** with synthetic data to practise [ASA 502, paragraphs 4–7 and Australian additions](https://standards.auasb.gov.au/node/913). The register is optional for older engagements. Starting one activates independent review, reporting and completion checks. The application cannot establish completeness or determine legal privilege. Keep real client details, advice and restricted communications outside this training workspace.

1. Under **Identification**, record enquiries of management and others including in-house counsel, inspection of minutes and legal correspondence, and review of legal expenses. Identify indications of other material claims. Record whether in-house counsel has primary responsibility and is best placed to corroborate management.
2. Add each actual or possible matter in **Claims**. Distinguish auditor discoveries and evaluate each matter’s financial effect. Record management’s view, your own assessment and the disclosure or reasons for omission. Classify the treatment and record any provision in AUD. Blank claimed amounts are unknown. The displayed total includes recognised provisions only. Reconcile it to the accounts separately. OpenAudit posts no entries.
3. In **Legal enquiries**, enter the auditor’s direct reply address and create a separate enquiry for each counsel. Select the matters each recipient should see or leave the list empty for a general enquiry. Cover each flagged risk with an external enquiry or a documented barrier and alternatives. Record an in-house enquiry where indicated.
4. Enter the reply deadline, save a draft and choose **Download Word enquiry**. The editable training document includes the selected titles and management evaluations, recipient and return details. Audit assessments, unselected matters, attachments and dispatch notes stay out of Word. Review all text. Management prepares the letter and the auditor controls dispatch and direct receipt. OpenAudit does not send, authenticate or sign correspondence.
5. Revise the register to record authorisation, dispatch, replies, restrictions or refusal. Pending requests remain open. The overdue indicator uses the device date. Attach synthetic response PDFs and identify the relevant page. Assess coverage, reliability and differences. For a material disagreement document management’s subsequent agreement or discussions sought with both parties. Record follow-up and alternative procedures for barriers, missing or inadequate replies and evidence gaps. A refusal alone does not determine the opinion.
6. In **Conclusion**, document the final management enquiry about new referrals since dispatch. Evaluate newly discovered matters. Link a reviewed **ASA 502** item from **Representations** or record a separate written request and response. Link a current reviewed workpaper using the **ASA 502 · Litigation and claims** template if helpful. Submit for another auditor’s review.
7. Refresh sources in **Reporting**. The pilot treats an **Insufficient evidence** conclusion after all procedures for a scope as an evidence limitation requiring assessment of a qualified opinion or disclaimer. Evaluate materiality, pervasiveness and any interacting matters independently under ASA 705. A revision to linked evidence reopens dependent reviews. Reconcile competing offline versions explicitly.

Each register revision supports 100 claims and 20 enquiries. Each PDF is limited to 20 MB and the portable file to 200 MB. The Excel pack includes **Litigation and claims**, **Claims** and **Legal enquiries** with internal notes and links to original responses. The portable file retains revision history. All engagement members with access can see the records.

## Laws and regulations

Use **Laws and regulations → Start assessment** with synthetic data to practise [ASA 250, paragraphs 13–30](https://standards.auasb.gov.au/asa-250-mar-2020). The register is optional for existing engagements. Once started it requires independent review before completion. An empty workspace gives no assurance about compliance.

1. In **Framework**, identify the applicable legal environment, how the entity manages compliance, whom you asked and what you found in correspondence with regulators or licensing authorities. Record the period end and proposed report date.
2. Add each relevant provision under **Obligations**. Distinguish provisions that directly determine material amounts or disclosures from other laws that may have a material effect. Record the tests and evidence for direct effects, or enquiries and inspection for other laws. Remain alert to indications arising from other procedures.
3. Under **Investigations**, add identified or suspected matters against specific obligations. Set an owner and follow-up date. Record circumstances, procedures, evidence, the finding and the potential financial effects. Use drafts while investigating. The incomplete count includes missing decisions and uses the local device date for overdue items.
4. Check communication restrictions before discussing the matter. Record management discussions, governance communication or the applicable exception. Address intentional and material matters as soon as practicable. Consider escalation where management or governance may be involved, and the need for legal advice. Document reporting duties outside the entity, including legal and ethical considerations. The pilot asks for dates of communications made by the proposed report date. It sends no notifications or reports and calculates no statutory deadlines.
5. In **Conclusion**, document the request for written representations and the response. Link a reviewed letter containing an **ASA 250** item from **Representations**, or reference a separate request. Link a reviewed workpaper, using the **ASA 250 · Laws and regulations** template if helpful. Explain the overall outcome even when there are no matters. Submit to a different reviewer.
6. Refresh sources in **Reporting**. The pilot checks dates and flags opinion choices inconsistent with an inadequately reflected material effect or a potentially material evidence limitation imposed by management or governance. Evaluate circumstantial limitations, multiple matters and pervasiveness separately under ASA 705. A revised linked source reopens assessment. Compare competing offline drafts and explain the reconciliation before submitting again.

The Excel evidence pack includes **Laws and regulations**, **Obligations** and **Investigations**. Each revision supports 100 obligations and 100 matters. Team members with access to the engagement can see internal records. The portable file includes revision history. Keep privileged advice and legally restricted communications outside this shared training workspace. Determine applicable law, ethical requirements and reporting obligations independently.

## Written representations

Use synthetic data to practise [ASA 580, paragraphs 9–20](https://standards.auasb.gov.au/node/472). The desk is optional for compatibility with existing workspaces. The absence of a register does not establish that the auditor has obtained required representations.

1. In **Representations → Prepare letter**, identify the auditor, responsible management or governance signers (one per line), framework, financial report and all periods covered. Set the return deadline no later than the proposed report date. Tailor the three core requests to the engagement terms. Add relevant requests from the examples or write your own. Check all applicable standards and any schedules separately.
2. Save the draft and choose **Download Word draft**. The editable training letter includes the requested wording and signature lines. Keep internal notes in the assessment fields, which are excluded from Word. Review all text before sharing. OpenAudit does not send letters, attach schedules, verify signatures or authenticate signers.
3. Use **Revise letter → Responses** to log dispatch and follow-up. The desk counts pending and inconsistent items as outstanding and flags overdue requests using the device date. Import response PDFs and link each item to a page. Record signers, dates and how you checked the response. Only use a statutory public statement for core matters when law or regulation requires the statement and the auditor determines it covers those responsibilities. Explain that decision.
4. Investigate inconsistencies. Keep unanswered requests pending until resolved or assessed as **Not provided**. Discuss missing responses with management, reassess integrity and reliability, and document the effect on other evidence and reporting. Under paragraph 20, non-provision of a core representation or sufficient doubts about management integrity that make core representations unreliable require a disclaimer. Evaluate other exceptions under ASA 705.
5. Complete **Evaluation** and link an independently reviewed workpaper. The **ASA 580 · Written representations** template is available in **Workpapers**. Explain how close the representations are to the report date. The pilot requires signing and receipt by that date. Corroborate responses with other audit evidence. Submit for another auditor to review.
6. In **Reporting**, refresh sources and match the period end, proposed report date and framework. Starting or changing this register reopens dependent reviews. Resolve competing offline drafts explicitly, record the rationale and obtain fresh review. Revisit Quality and Completion before assembly.

The Excel pack contains **Representations**, **Representation items** and **Representation evidence**, including internal notes and links to the original PDFs. Treat the pack and portable file as confidential. Each revision supports up to 100 requests and 20 response documents.

## Financial statements and draft reporting

**Reporting** is an optional workbench for synthetic, single-entity AUD examples under a fair presentation framework. It generates comparative statement extracts and selected report sections. Management retains responsibility for financial statement preparation. Evaluate independence and any restrictions on providing non-audit services before considering a real workflow.

1. Reconcile a pre-closing trial balance in Analytics. Review the trial balance and comparative lead schedule. Finish review of estimates, the misstatement register and Finalisation if started. A draft can be saved before those steps. Choose the reviewed lead schedule in **Reporting → Statements**.
2. Classify every caption. Split captions in Lead schedules first if accounts need different classifications. Apply the same classification to both periods. Reviewed correcting journals for this trial balance flow through once. Already reflected and uncorrected entries do not change the balances. Revenue, other comprehensive income, liabilities and equity display with their credit signs reversed. Expenses and assets are debit-positive. The current result flows into closing equity. Use comparatives on the same pre-closing basis to avoid counting earnings twice.
3. Enter signed operating, investing, financing and exchange movements and net owner transactions in each period, plus opening cash and equity for the comparative period. Enter explicit zeros. Use supporting records to establish classifications and document the tie-out. The current opening balances come from prior closing amounts. Both periods must reconcile exactly. If linked forecast opening cash differs from closing cash, revise Finalisation or explain the difference.
4. Review **Disclosures**. Each topic needs a finding and a source reference, assessment or explanation for non-applicability. The eight starter topics do not exhaust reporting framework requirements. Assess deficiencies individually and together, and record misstatements separately.
5. In **Opinion**, enter the fair presentation framework, addressee and dates. A linked finalisation supplies the dates and relevant going concern assessment. Document your materiality, pervasiveness and evidence judgements. Select a proposed opinion independently. The app checks consistency with the principal matter and generates illustrative wording. Assess additional or interacting matters, restrictions on scope, possible withdrawal and required legal disclosures separately.
6. Write the proposed basis, ethics and responsibilities paragraphs. Where appropriate, supply an emphasis paragraph with its note reference or an other matter paragraph. Record why each qualifies and how the wording was communicated. Keep any material uncertainty section distinct. Check the applicable editions of [ASA 700](https://standards.auasb.gov.au/node/1052), [ASA 705](https://standards.auasb.gov.au/asa-705-apr-2022) and [ASA 706](https://standards.auasb.gov.au/node/417) and assess **Key audit matters** where applicable. Use **Other information** for the annual report review. Evaluate legal and industry-specific requirements separately.
7. Preview **Draft**, submit and obtain another auditor’s review. Download the self-contained HTML from the submitted report and print it to PDF if desired. It remains an unsigned training draft even after review. The app does not issue an opinion or produce complete notes. Treat every export as a point-in-time copy. A changed source or competing revision prevents a fresh standalone download pending reassessment. Existing files cannot be revoked.

The Excel pack includes Reporting, Statement mapping, Financial statements, Disclosure checks and Draft report. The portable file retains revision history. Starting a reporting draft activates the reporting check in Completion. Reconcile competing drafts explicitly and obtain fresh review of the merged revision.

## Key audit matters

Use **Reporting → Key audit matters** to practise [ASA 701, paragraphs 9–18](https://standards.auasb.gov.au/node/1854). The [scope of ASA 701](https://standards.auasb.gov.au/node/1851) covers listed entities’ general purpose financial reports, reporting required by law or regulation and voluntary communication. Confirm the applicable reporting framework, period and legal obligations independently.

1. Record communications with those charged with governance in **Governance** and obtain review. An **ASA 701 · Key audit matters** workpaper template is available. In **Reporting → Statements**, select the reviewed schedule or refresh sources on an existing report. Select **Key audit matters → Start assessment**. The editor requires an assessment for new submissions linked to a governance register marked as listed. Older report revisions remain readable.
2. Document the reporting basis. Assess higher risks of material misstatement, significant judgements including uncertain estimates, and the impact of significant events and transactions. Use **Add matter** to trace each candidate to a dated governance communication. Record the attention it required, relevant workpapers and why it was or was not among the most significant matters. The auditor makes this selection.
3. Choose **Describe in report** for a separate description. Write the subheading, related note reference, why the matter was significant and how the audit addressed it. If no disclosure applies, give an internal reason. A legal prohibition needs its legal basis. An exceptional omission needs an assessment of adverse consequences and public interest benefits, and confirmation that the entity has not publicly disclosed information about the matter.
4. The draft cross-references the applicable basis for modification and material uncertainty sections. Avoid repeating those matters or duplicating key audit matters under ASA 706. Where no other descriptions apply, explain the determination. A disclaimer suppresses the section unless reporting is specifically required by law or regulation. Document the applicable rule and verify any statutory wording.
5. Link the final determination to a governance communication, including when no matters will be described. Record what was communicated. The pilot checks that this communication follows or coincides with the source discussions and occurs by the proposed report date. Use **Draft** to check the wording. Submit for independent review. In **Quality**, a reviewer can select the current reviewed ASA 701 report as a significant judgement.

The assessment supports up to 100 candidates per report revision. The HTML report and **Draft report** worksheet use only the selected public wording. The internal **Key audit matters** worksheet, reporting fields and portable file contain sensitive working notes, including excluded matters. Keep the entire evidence pack internal. Quality holds still apply to report downloads. Refreshing a changed governance revision clears the communication links and delivery narrative so the auditor must check them again. Offline conflicts are reconciled with the report as a whole.

## Other information in the annual report

Use **Reporting → Other information → Start annual report review** to practise [ASA 720, paragraphs 13–25](https://standards.auasb.gov.au/node/1939). Review the applicable edition for the engagement period. This optional assessment travels with the report revision. A procedure template is available under **Workpapers → ASA 720**.

1. Record discussions with management, which documents comprise the annual report, how they will be issued and when final versions will be available. Confirm listed status against Governance and Key audit matters. Consider any statutory wording separately.
2. Add each document. For a final version received by the proposed report date, record the date and attach the retained PDF or enter its external file reference. For same-day receipt, verify the sequence of events. For information expected later, leave the date blank, document the written representation request for delivery before publication and assign an owner and follow-up date.
3. Read the final documents. Under **Add comparison**, identify a page, item, statement line and period. Enter the annual report amount manually in signed AUD with up to two decimal places. Convert any thousands or millions to dollars first. The app subtracts the financial statement figure using integer cents. Assess each difference, including rounding, and record the supporting evidence. Any non-zero difference requires an explanation and a considered conclusion. An amount match alone cannot establish consistency.
4. Compare narrative information with audit knowledge and consider other apparent misstatements. Record management discussions, additional procedures, correction requests and verification. If a material misstatement in the other information remains uncorrected, document governance escalation, actions considered and the proposed public description. Address any effect on the financial report or the audit team’s understanding separately. Professional judgement determines materiality, further action and whether the engagement can continue.
5. Evaluate the effect of a qualified or adverse opinion. Check **Draft** for the separate **Other Information** section. Listed entities include expected information. The default unlisted draft identifies information received by the report date. A disclaimer suppresses the section unless law or regulation requires it under [ASA 705, paragraph 29](https://standards.auasb.gov.au/asa-705-apr-2022). Verify any prescribed wording independently. This workflow is separate from **Other Matter** under ASA 706.
6. Submit the report for another auditor’s review. A quality reviewer can select that reviewed revision as a significant judgement. Reconcile competing offline drafts as a whole. After recording the report date, use **File assembly → Record subsequent work** to document later receipt, final copy location, procedures, corrections, escalation and implications for users. The addendum needs separate review. The list of documents expected at the original report date stays unchanged. Check filing history for subsequent actions.

The assessment supports 50 documents, 100 comparisons per document and 500 per revision. PDF attachments are limited to 20 MB each within the 200 MB snapshot limit. External references do not package the underlying files. The Excel **Other information** and **Annual comparisons** sheets include internal notes, document IDs, PDF links where retained and comparison results. Keep the entire evidence pack internal. The draft uses document titles and explicit report wording. Verify all public text and use synthetic data only.

## Audit file assembly and retention

**File assembly** supports selected documentation procedures in [ASA 230 paragraphs 13–16 and A20–A24](https://standards.auasb.gov.au/asa-230-apr-2022). This is an internal simulation. Check the applicable standards, legislation, ethical obligations, firm policy and legal holds. A simulated report date does not issue an opinion.

1. Review the proposed auditor’s report in **Reporting**, obtain partner clearance in **Quality**, then record a current **Completion** assessment. For shared work, reconnect and reconcile all devices first. Preserve a pre-filing backup.
2. The named engagement partner chooses **File assembly → Record report date**. Enter the external report reference, applicable retention requirements and any group report date. Check the proposed report date before freezing. The app locks ordinary edits immediately to distinguish administrative assembly from new work. There is no unlock or overwrite action.
3. Complete administrative work such as checking the index and cross-references. Record custody arrangements and backup checks. The assembly target defaults to 60 calendar days from the report and can be shortened. Late assembly requires a documented explanation and escalation. **Complete assembly** records the final lock after any outstanding addenda have been reviewed.
4. During assembly or after locking, link an addendum to a specific retained record and explain the circumstances and change. Exceptional procedures or conclusions require the work performed, evidence obtained, conclusions and effect on the report. Keep supplemental evidence in a controlled repository and record its reference. A different person records the scope, date and outcome of review. Respond to a return by adding a revised entry. Earlier entries remain available.
5. The partner can extend retention, place a hold and record a reasoned release. Releasing a hold leaves the retention date unchanged. Nothing is automatically deleted. The ordinary training floor is five years from the later applicable audit or group report. For Corporations Act files the app also enforces seven years from the audit report and uses the later floor. It does not support an earlier ASIC determination. Leap day anniversaries roll to 1 March in other years. Enter longer requirements manually.
6. Export the portable file and the Excel evidence pack. **File assembly** and **Filing details** in Excel preserve the filing history, links, dates and actors. Compare the latest SHA-256 fingerprint with a separately protected record. Preserve previous snapshots and test recovery in a separate device profile.

Standalone filing works offline with self-declared names. On a shared engagement use a connected account. The named partner needs a manager account. Preparers and managers may submit addenda, and reviewers and managers may review another person’s entry. The server validates and serialises each filing action against the exact stored work. A stale filing command needs a refresh and reassessment. An offline replica cannot know about a new lock until reconnection. Any unsent edits excluded by that lock remain separately recoverable in **File assembly → Export offline edits** on the originating device. This JSON contains unencrypted event data, potentially including attachments. Secure the export, review it and record any necessary additions through the addendum process. Standalone archived copies cannot be pushed into a live team engagement.

The lock is enforced by the app and sync API. It cannot prevent device owners from clearing storage or administrators from altering or deleting files. Fingerprints cannot prove authorship, prevent rollback or substitute for managed immutable storage, access logs, independent backups and retention controls. Separately manage the client request portal, firm records, earlier exports and external correspondence.

## Firm quality management

**Firm quality** supports selected procedures from [ASQM 1, paragraphs 19–60](https://standards.auasb.gov.au/asqm-1-jan-2025). Check the applicable compilation, laws, ethics requirements and firm policies. The firm remains responsible for designing, implementing, operating and evaluating its system. This training tool cannot establish compliance, determine independence or provide assurance.

Use **Settings** to set your local name. Choose **Firm quality → Set up system** or restore [the synthetic example](examples/firm.json) from **Workspace** on an empty standalone device. For the example, use Jamie Lee as the accountable leader and monitoring lead. The sample records a severe finding, an except-for evaluation and subsequent effectiveness testing. The changed evidence prompts reassessment. Earlier conclusions remain in History.

| Workflow | What to document |
| --- | --- |
| System and responsibilities (19–22, 34, 48–52, 57–60) | The person recording the system takes ultimate accountability. Assign operations, independence and monitoring leads. Describe authority, firm circumstances, network arrangements, acceptance, review triggers, complaints, communications, retention, inspection cycle and first evaluation due date. |
| Quality risks (23–33) | Set objectives, consider why a risk could arise and document responses, owners, frequency and operating evidence. Check component coverage and revise assessments as circumstances change. |
| Independence (34) | List everyone required to be independent and reference their documented annual confirmations. Missing, outstanding, excepted or expired confirmations need follow-up. Obtain the actual signed evidence separately. |
| Monitoring (35–47) | Link an activity to a risk revision. For completed file inspections enter the file reference, completion date, partner, team and quality reviewer. The tool compares the inspector with these names. Verify the actual roster, objectivity, competence and timing independently. Check each partner’s inspection history against the firm's cycle. |
| Deficiencies and remediation (40–47) | Evaluate severity, pervasiveness, cumulative effects and root causes. Record corrective action, owner, deadline and communications. The named monitoring lead evaluates design, implementation and effectiveness. A deficiency remains open until effective action is recorded against that revision. Escalate omitted procedures and potentially inappropriate reports separately. |
| Evaluation (53–56) | The accountable leader evaluates the system at least annually as of a specified date. Document the evidence, gaps, judgement, conclusion, prompt corrective action where needed, communications and leadership performance follow-up. The app records actions taken outside the app. It does not send notices. |

The three paragraph 54 conclusions are human decisions. This build requires documented risk and monitoring work for positive assurance, prevents unqualified reasonable assurance with unresolved severe effects, and reserves the except-for option for severe effects that are not pervasive. These are application safeguards. Consider aggregate effects and the adequacy of the recorded evidence independently. Dates are entered for simulation. Annual reminders use calendar anniversaries, with 29 February falling on 28 February in other years. A subsequent change flags the evaluation for reassessment without rewriting its point-in-time basis.

### Firm access and backups

Firm records span engagements and are excluded from every client archive, Excel pack and portal. **Quality** within an engagement remains the separate ASA 220 and ASQM 2 workflow. Carry relevant policies and monitoring results into engagement plans manually. Use opaque file references and keep supporting documents in an access-controlled repository.

For shared access, extend server `AUDIT_USERS` with explicit assignments. Example accounts with no client access are shown below.

```json
[
  {"name":"Jamie Lee","token":"<unique secret>","role":"manager","engagements":[],"qualityFirm":"banksia","qualityRole":"director"},
  {"name":"Alex Quinn","token":"<different secret>","role":"preparer","engagements":[],"qualityFirm":"banksia","qualityRole":"officer"}
]
```

Both assignments grant access to the entire named firm's register, including personnel, complaints, exports and history. Only directors can set or revise the system and evaluate it. A director revising the system assumes accountability. Either role can document risks, confirmations and monitoring. Only the named monitoring lead can assess remediation. Use unique, stable account names and assign roles sparingly. Client accounts are excluded. For OIDC use the existing subject configuration.

Choose **Firm quality → Workspace → Connect to firm** and supply the server origin, firm ID and token. Shared work starts in its own workspace. Local examples never upload automatically. Each open firm screen syncs every five seconds using the server's offline access period. Reconnect with the same account after the tab session ends. Resolve concurrent versions by comparing both and saving a reasoned revision. All branches remain in history. Sync all devices before relying on any result. The prototype exchanges full journals and supports up to 10,000 revisions, 20 MB of compact journal data and 256 pending edits per replica.

**Workspace** exports a standalone JSON backup and a separate Excel workbook. Both are unencrypted. Protect exports, device storage and server backups. The local vault covers saved firm records. Standalone names are self-declared. Restore into an empty standalone workspace for inspection. A backup contains the revision history without credentials, server permissions or sync state. Restore the server from a database backup for team recovery.

## Engagement quality and independent review

**Quality** supports selected engagement-level procedures in [ASA 220, paragraphs 13–41](https://standards.auasb.gov.au/node/1741) and [ASQM 2, paragraphs 17–30](https://standards.auasb.gov.au/node/1931). Check the applicable editions and the firm's quality management and ethics policies. The firm determines which engagements require an independent review. This workbench cannot establish eligibility, professional competence, independence or sufficient evidence.

1. As the engagement partner, select **Start quality plan**. Document acceptance or continuance, ethical considerations, resources, direction and supervision, consultation and monitoring. Explain the review decision. Where required, name the reviewer and record the authorised appointing individual and eligibility assessment. Confirm that the reviewer is outside the team. For a former engagement partner record the last day of service and applicable cooling-off period, at least two years. Enter any longer ethical requirement. The date check uses calendar anniversaries, with 29 February rolling to 1 March in non-leap years.
2. As the appointed reviewer, select **Evaluate judgements**. Record interim work as the audit progresses. Use **Add judgement** to link each evaluation to a reviewed revision. Consider professional scepticism, supporting documentation, appropriateness of conclusions, consultations, independence, partner involvement, the financial report and proposed auditor's report. Document assistants and supervision or explain that none were used.
3. Select **Concerns raised** to request a partner response. Notify the partner and escalate unresolved matters under firm policy. The reviewer evaluates the response before completing the review. If eligibility is impaired, record withdrawal, notify the appointing individual and arrange a replacement. Notification fields document communications made separately. The app does not send messages.
4. The reviewer records completion and notification to the partner by the proposed report date. The partner then selects **Assess clearance**, records the final ethics and evidence determinations, resolution of differences and overall involvement. A documented decision that review is unnecessary skips the reviewer steps and still requires partner clearance. The proposed report must be reviewed and underlying Completion checks must pass. The clearance date in the simulation is the proposed report date. Actual entry timestamps remain in history.
5. Starting a plan holds standalone draft downloads, the Excel draft wording and the Completion assessment until clearance. In-app review and backups remain available. The ordinary Completion assessment and a downloaded unsigned training draft do not constitute an independent review or issuance. Engagements without a plan retain the previous training workflow and show **Not started**. Earlier exports cannot be revoked.

Changing the work or proposed report after clearance triggers reassessment. Conflicting offline edits preserve both branches. A partner compares the entries and records a replacement plan explaining the resolution. A required review remains required in this workflow and must be repeated after a replacement plan. Clearances apply only to the work on the current device. Reconnect all devices and reconcile outstanding changes before relying on a simulated result.

For a local walkthrough, use distinct names under **Settings**. Local identities are self-declared. On a firm server, the named partner uses a `manager` account. The named independent reviewer uses a separate `reviewer` account that has never prepared or approved ordinary work on this engagement. The server checks quality authors against authenticated accounts, and checks both authors and uploaders for participation. Set up these accounts before starting the workflow. A local simulation with several self-declared identities cannot be uploaded as authenticated actions by one account.

Excel exports include **Quality review**, **Quality assessments** and **Significant judgements**. Match source and review revision IDs to the engagement history. Use the portable archive for full evidence and historical links.

**Upgrade firm servers and all replicas to 0.15 before sharing filing records.** Back up each device first. Close older browser tabs and reopen the app after upgrading. Filing history uses format 1.11. Quality history without filing uses 1.10. Estimate history without quality records uses 1.9. Reporting history without estimates uses 1.8. Other engagements use 1.7 for finalisation, 1.6 for confirmation records or PDFs, 1.5 for misstatement registers, 1.4 for lead schedules, 1.3 for risk history, 1.2 for sample evaluations, 1.1 for trial balances or 1.0 otherwise.

## Firm server evaluation

The following defaults apply to evaluation mode. The same server serves the built UI and an optional event log. SQLite is the default. See [firm storage](deployment/README.md) to configure PostgreSQL with row-level security. With no configuration, sync is disabled. Use one server per firm. Bind to loopback behind a TLS reverse proxy. Set the request size limit to 30 MB or greater. Configure AUDIT_USERS in the server environment, never in the repository. Generate a separate long random token for each account. Copy the engagement ID from Local workspace.

```json
[
  {"name":"Alex","token":"<random secret>","role":"preparer","engagements":["<uuid>"]},
  {"name":"Pat","token":"<partner secret>","role":"manager","engagements":["<uuid>"]},
  {"name":"Quinn","token":"<independent reviewer secret>","role":"reviewer","engagements":["<uuid>"]},
  {"name":"Lee","token":"<different secret>","role":"reviewer","engagements":["<uuid>"]}
]
```

Start with `npm start` or `docker compose up --build`. On the originating device enter the server URL, engagement ID and preparer's token in Local workspace. On a second device enter the same ID and server with its own token. This explicitly shares the entire engagement. Use a blank engagement for sync tests. The sample includes synthetic authors. For ordinary events managers may submit all types, preparers all except approvals, and reviewers notes and approvals only. Quality actions follow the separate partner and reviewer rules above. The server prohibits approval by the decision's uploader. Evaluation mode accepts self-declared authors for ordinary work. Never upload a reviewer’s work through a preparer account.

The active engagement polls every five seconds. Changes queue locally while disconnected. Tokens last for the tab session, reconnect after reopening. The server stores completed PDF and ledger events inline. Large payloads use resumable chunks. The server automatically combines disjoint draft fields derived from the same parent. Changes to conclusions, findings, assessments and evidence require manual resolution. Revoke tokens by restarting with updated configuration. Revocation cannot remove cached data. Back up the database with SQLite's online backup API. Do not swap server databases under live replicas. HOST, PORT, AUDIT_DB and AUDIT_ORIGINS configure binding, storage and additional trusted origins (comma-separated replacement list including Tauri origins).

## Offline access for firm deployments

Update the server before connecting updated clients. Once connected, the server assigns a role and a renewable access period, defaulting to seven days. Configure AUDIT_OFFLINE_HOURS with a positive number of hours up to 8760. An explicit server access denial or expiry hides the engagement and blocks writes and exports through the app. Reconnect with the original account to upload pending changes. Disconnected and expired copies retain unsynced changes. Standalone workspaces have no expiry. This is application-level enforcement based on the device clock, not remote erasure or cryptographic revocation. Use managed devices with encrypted storage.

## Client requests and access controls

With sync connected, preparers and managers can create a PDF request using the exact name of a configured client account. Configure a separate account with role `client` and only the relevant engagement IDs. The client uses `https://your-server/#client` and their own token. Share credentials through a secure channel. Client accounts can discuss their own open requests and upload 1–10 PDFs per response, up to 20 MB combined. Use Refresh on the staff side and inspect the files. For new imports, Received means that the firm server stored the PDFs and receipt in evidence. Sync to load them locally. Evidence evaluation and independent review remain separate. Treat uploads as untrusted input and run in isolation.

For identity provider access tokens set AUDIT_ISSUER and AUDIT_JWKS to HTTPS URLs and AUDIT_AUDIENCE to the API audience. Supply the subject in each account's `sub` field instead of a token. This mode verifies bearer JWT signatures, issuer, audience and expiry with JOSE. Use your existing identity provider to obtain access tokens. The app has no browser login redirect or automatic token refresh. The server records the authenticated uploader separately from the author. Hardened mode requires them to match for submitted events.

## Storage and recovery

Local event encryption is optional. Under Settings choose Encrypt local workspace. Back up first, close other tabs and keep the passphrase safe. Unlock after restart. Inactivity locks the vault after 15 minutes without a pointer press or keystroke. Stored events, ledger and PDF payloads use AES-256-GCM with random nonces. PBKDF2-SHA256 derives the local key from a passphrase with 600,000 iterations and a random salt. Encrypted exports use separate salts. IDs, profile, connection metadata, sync receipts and some preferences remain visible. Old plaintext backups and device remnants persist. Clearing browser data can delete all local work. Keys are not recoverable from the server.

For server encryption provision AUDIT_DATA_KEY as 32 random bytes encoded as base64 before first use of a **fresh** database. Keep it outside the source tree, back it up separately and restrict access to server configuration. It protects event and request bodies at rest. Routing and actor metadata remain visible. Existing unencrypted databases cannot be upgraded by setting this variable. Prefer full-disk encryption, HTTPS, encrypted backups and tested restoration. Enable the local vault separately on each device.

## Testing and limitations

- `npm test` exercises arithmetic, matching, conflict resolution and a loopback sync server. `npm run build` type-checks and bundles assets and dependency notices. With the server running, `python test/browser.py` requires Chromium, Python Playwright and openpyxl.
- This build uses shared TypeScript, IndexedDB and Node with SQLite or PostgreSQL. Rust wraps the desktop UI. Tamper-resistant retention, proof of original offline authorship and hostile-file isolation are outstanding. Local activity can be modified by device owners. No professional or security validation has been performed.
- To run the reporting walkthrough against the built server, use `OPENAUDIT_TEST_REGISTER=example.audit python test/leads.py` with an unused output path, then `python test/reporting.py example.audit`. The replica test also checks concurrent report drafts.
- Run `python test/procedures.py` on the built app at port 4173 for offline ASA 402 and ASA 520, period gaps, threshold exceptions, reviewed sources, Excel and portable restore. The replica test covers competing edits to both registers.
- Run `python test/other_information.py` against the built server on port 4173 to check offline annual report review, retained PDFs, exact differences, Excel, portable restore and subsequent work on a locked file. The two-replica test covers competing reviews.
- Run `OPENAUDIT_GOVERNANCE_SAMPLE=/tmp/oa-gov python test/governance.py` then `python test/kam.py /tmp/oa-gov-synthetic.audit` for offline ASA 701 decisions, communication links, draft wording, review and 1.18 restore. The two-replica test covers competing assessments.
- Run `python test/governance.py` against the built server on port 4173 for offline remediation tracking, targeted Word letters, retained copies, reporting, Excel and portable restore. The two-replica test covers competing governance drafts.
- Run `python test/claims.py` against the built server on port 4173 for offline enquiries, Word, PDF links, reporting, Excel and portable restore. The two-replica test covers competing claims registers.
- Run `python test/laws.py` against the built server on port 4173 for the offline ASA 250 workflow, communication dates, reporting, Excel and portable restore. Run `python test/replicas.py` for competing assessments.
- Run `python test/representations.py` against the built server on port 4173 for offline Word export, outstanding items, PDF page links, review, reporting, Excel and portable restore. The two-replica test also exercises competing letters.
- Run `python test/related.py` against the built server on port 4173 for relationship mapping, supplier matching, credits, evidence links, review, disclosure reassessment, Excel and portable restore. Run `python test/replicas.py` for offline register conflicts.
- Run `python test/group.py` against the built app on port 4173 for offline coordination, reconciliation, reporting, Excel and Python round trips. The replica test also covers competing group scopes.
- Run `python test/filing.py` to exercise offline archival, addenda and retention. Run `python test/filing_team.py` for late edits on port 4194. Both require the built app on port 4173.
- Run `python test/firm.py` for firm monitoring, evaluations, vault and exports and `python test/firm_team.py` for two offline accounts on port 4193. Both use the built app on port 4173.
- Run `python test/quality.py` against the built server to check eligibility, concerns, response, clearance, reassessment and exports offline. Run `python test/quality_team.py` with port 4192 available for competing offline partner and reviewer actions.
- Run `python test/estimates.py` with Playwright, Chromium, openpyxl and the built server to check offline sensitivity, range validation, reviews, Excel, restore and stale workpaper handling.
- Run `python test/closing.py` with Playwright, Chromium, openpyxl and the built server to check offline forecasts, post-issue facts, workpaper links, review and exports. The replica test covers concurrent first drafts.
- Run `python test/confirmations.py` with the built server, Chromium, Playwright, openpyxl and reportlab to check offline requests, reply pages, reconciliation, review, Excel export and portable restore. The portal test covers reused client uploads. The replica test covers conflicting dispatch records.
- Run `python test/leads.py` with the built server running to check offline mapping, movement flags, correcting journals, materiality, adjusted balances, independent review, Excel and portable exports and changed links. The two-replica test also covers concurrent schedule and register drafts.
- Run `python test/risk.py` against the production build for offline risk assessment, linked workpapers, review, Excel export, portable restore and reassessment. Run `python test/replicas.py` to exercise concurrent offline risk edits and reconciliation across two browsers.
- Run `python test/projections.py` to compare 128 projections and 250 present values against independent rational arithmetic. Run `python test/sampling.py` against the built server to check draft, review, export, restore and retirement.
- Run `python test/balance.py` against the production build for offline reconciliation, review, Excel export and the Python-to-Node format round trip. The two-replica check also covers concurrent trial balances.
- Browser scenarios also cover workpapers and the vault (test/engagement.py), DuckDB (test/ledger.py), client uploads (test/portal.py, requires reportlab and port 4189) and evidence search (test/research.py, simulated Ollama responses).
- This evaluation build has no ASA compliance certification. Sampling and methodology require independent validation. Review documentation and evidence with a qualified auditor using applicable [AUASB standards](https://standards.auasb.gov.au/).
- See [format notes](specifications/README.md). Original code is Apache-2.0. DuckDB, Apache Arrow, parquet-wasm, JOSE, PDF.js, ExcelJS, Tesseract.js, Dexie, React, Lucide, Inter and other third-party work retain their own terms. See the generated third-party.txt, fonts and wasm licences in the build. Review transitive licences and OCR weights independently before distributing binaries.

## Validate portable snapshots

Run `npm run validate -- engagement.audit` to check an archive without opening the UI. The Node.js validator uses the same schema, fingerprint and link checks as the importer. By default it checks integrity only. Add `--standards` to run the documentation checks. Regenerate the event schema with `node schema.mjs` after model changes.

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

Random sampling selects ledger lines without replacement. Systematic selection uses a random start over the source-ordered population. Use `--method systematic` for this option. Supply the recorded `--seed` with identical input and software versions to replay. Determine the appropriate population, method and sample size independently. These are exploratory tools. The standalone command does not perform projection or monetary unit sampling. Those are available in the workbench for transaction listings. Formal sampling validation remains outstanding.

Run `python test/interop.py` for format interoperability. Run `python test/transfers.py` with reportlab and port 4190 available to exercise interrupted uploads, downloads and lease expiry. Additional browser checks with the built server running are `python test/imports.py` (also requires Pillow and DejaVu Sans) and `python test/replicas.py` (uses loopback port 4188).
