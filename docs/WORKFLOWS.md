# Synthetic workflow exercises

Back up the profile, keep the source exports and update every replica and server together. Use a fresh profile for each restore. This build is for fictional engagements only. See [the inventory case](PRACTICE.md) for setup and [the pilot roadmap](../ROADMAP.md) for outstanding acceptance work.

## Studio workspace

Choose a tab across the top. The left panel brings the active group to the top and keeps the other tools available below. Use Left or Right to move between tabs, Home or End for the first or last tab and Enter or Space to switch. Each tab remembers the last tool you visited in this engagement while the workspace stays open. Save unfinished work before switching tools.

| Workflow | Start here |
| --- | --- |
| Plan | Set strategy and materiality, assess risks and record related parties or claims. |
| Evidence | Match transactions, inspect source documents, request evidence and resolve exceptions. |
| Analyse | Test a ledger, perform analytical procedures, select a sample or inspect lead schedules. |
| Workpapers | Document procedures, group results, estimates and misstatements. |
| Report | Prepare statements and evaluate finalisation, representations and governance communications. |
| Review | Inspect recorded decisions, quality reviews, completion, activity and file assembly. |

Select **Evidence → Workbench** and choose **Northline** in the transaction list. The centre shows the invoice and its highlighted total. Use the thumbnails or **Choose document** to compare suggestions. The strip shows up to five candidates at a time. Large or unavailable previews use a file icon. Selecting a preview leaves the transaction pending.

In **Match inspector**, compare the extracted values with the listing. A warning on Description means the supplier name was missing from the transaction description. Expand the score to see the weights. **Pin** keeps an invoice while you compare another. Use **Allocate** for a split, or enter a decision note and flag a discrepancy.

On a wide screen, use the controls at the ends of the tab strip to hide the list or the inspector independently. Ctrl+F or Command+F reopens the transaction search. The sidebar has its own control. The [engagement inspector](images/analysis.png) on other tools counts distinct saved targets for each record type in the local file. It also shows reviewed transactions and exceptions. These totals can overlap. The panel hides on smaller displays and is absent from firm administration and the invoice comparison view. In a narrow pane scroll below the PDF to reach the inspector. Use F6 to move between panes, arrows to browse transactions and Enter to open one. Use Ctrl+K or Command+K to find tools and evidence.

Choose **Settings → Appearance → Charcoal**, **Light** or **Follow system**. The preference takes effect immediately across windows sharing this local profile. It stays out of the engagement and firm sync. The standard toolbar also has a light/dark toggle.

## Reperform the example

1. Restore Inventory.audit. Follow the July sale PDF through the $10 inventory valuation adjustment to $90 in **Reporting → Balance trail**. Use **Validate balance workbook** on Linked balances.xlsx. Expect four matching rows. Changing an amount, hiding a row or revising the underlying financial sources should prevent a match. Validate a fresh export before using [the optional Excel lookup](../excel/README.md).
2. Use **Financial statement preparation** to enter illustrative policies. Enable the digital export. Open the draft ZIP and import training.xbrl in **Analytics → Statement tie-out**. Compare both periods against facts.json. The generated taxonomy is a local training vocabulary. External schema validation requires the standard XBRL instance schema and dependencies supplied locally. No regulator taxonomy, filing validation or lodgement is included.
3. Start **Disclosure review**. For the original checklist, record reasons for all 15 prompts. From 0.55 follow the [21-topic assessment](#055--australian-disclosure-assessment). Once a record is saved, unresolved items, conflicting revisions, missing independent review or a changed reporting revision block that template's account export. Submit the completed workpaper for a separate review. Check disclosures.json in the next export. An initial draft without a checklist remains possible. The prompts cannot establish eligibility or completeness for a company, charity or association.
4. For a digital PDF, use the [statement conventions](PRACTICE.md#synthetic-input-conventions). Reference a subtotal with a leading @ in a Total expression, such as @Current assets+Equipment. Check captions missing from the statement as well as differences on each page. For a scan, manually transcribe a row with its page number, for example `2 | Note | 5 | 90 | 80`. Compare each transcription to the original. Recheck changes on a revised draft.
5. In **Group audit → Prepare group trial balance**, calculate [components.csv](../examples/components.csv) with reserve account 3999. From 0.56 also enter the period end and the source of the illustrative rates. This earlier fixture tests arithmetic only. Use the [updated example](#056--group-reconciliation) for declared counterparties. The opening reserve is 5.00 AUD and the closing reserve is −6.00 AUD. Inspect group.json, conversion.csv and trial.csv. Retain the original input alongside the ZIP and save the review draft separately. Both component balances must balance before conversion. Rates are AUD per unit to eight places. The calculation rounds each translated line to cents, half away from zero. Elimination journals must balance in AUD in both periods. Independently justify rates, reserve treatment, scope and eliminations before drawing conclusions.
6. In **Planning → Specialist programmes**, load [specialist.csv](../examples/specialist.csv). The SMSF example flags one shortfall in two observations. Supply criteria, units, owner, due date and response. Complete the scope and record a response against each exception. Submit the workpaper and have a second auditor [repeat the schedule](#specialist-replay) before exporting reviewed results. The supplied minimum fraction is illustrative. Verify the applicable rules, period, age, pro-rating and rounding separately. Other programmes compare expectations, agreed prices, control pass counts or emission factors. Choose the correct units and source for each rate.
7. In firm staffing, enter actual tenure and the firm policy limit for the exercise. Review warnings, capacity, budget and benchmarks in the allocation workbook. A scheduling check cannot determine independence or compliance with professional rotation requirements.

## Replay an analytics job

Use **Analytics → Cycle testing** with [purchases.csv](../examples/purchases.csv). Check column mapping, date order and case treatment. Inspect both groups and the one flag. Filters affect the display. Keep the full results and export the job. On a source installation with Node 24 and dependencies installed, run this from the project root.

```sh
node analytics/cycle.mjs --input examples/purchases.csv --job examples/purchases.json --output result.json
```

The command uses local files and refuses to overwrite an existing output. Compare the analysis value with the browser export. Use --due to skip jobs without a due date or with a future UTC date. A local scheduler can supply a new output path per invocation. The job's date stays fixed until the operator changes it. No scheduler is installed.

## Optional local assistance

In Research, use only synthetic excerpts with a trusted, already loaded offline runtime. **Suggest document type** asks for a category and a short quote copied from one selected excerpt. Inspect the original page even when a citation matches. A quote can be genuine and the label wrong. See [runtime controls](../deployment/HARDENING.md) before enabling this exercise. No hardware benchmark or training is included.

## Verification and limits

Run `npm test`, then `npm run build`. With the built server on loopback port 4173 and Playwright plus Chrome or Chromium installed, run `python test/advanced.py` and `python test/practice.py`. Set OA42_OUTPUT to a new directory to retain the fictional outputs of advanced.py. The tests cover offline browser behaviour, synthetic balances, disclosure blocking, XML round trip, independent archive reads, job replay, translation and specialist results. They cannot demonstrate native Excel compatibility, assistive technology behaviour on physical devices, professional adequacy or production readiness.

## 0.43 · Team rollover

Use this exercise with an isolated synthetic server and matching client builds. Back up before upgrading. The manager needs access to the source and a fresh destination engagement UUID in the server account configuration. Assign only the intended team to that destination. The application does not change memberships.

1. On the source engagement, label a standing instruction **Permanent** or **Permanent / Revenue** in the binder folder field. Complete and submit the workpaper. Have another authorised person review it. For adjusted comparative balances, complete the reconciliation, lead schedule and any applicable misstatement review.
2. Confirm that every device has synchronised. Resolve conflicting versions. Reconnect as the manager, open the engagement selector in the sidebar and expand **Roll forward team engagement**. Enter the assigned destination UUID, the new reporting period and a short reason. The destination team will see the reason.
3. Choose at least one reviewed instruction or a balanced, reconciled schedule. Select **Preview rollover**. Inspect the exact procedure text, references, destination ID and adjusted AUD amounts. Free text can contain prior-period information. Correct any such wording at source and have it reviewed again. Changing a selection clears the preview.
4. Select **Create team period** while online. Confirm the new period in the sidebar. In **Workpapers → Binder → Prior period**, check the prior engagement ID, source revisions, reason and comparative balances. Check the opening reconciliation separately. Reassess the procedure, risk, owner and evidence for the new period.
5. Use a second authorised profile to download the destination through **Sync**. Disconnect and reopen the file. Search by title, methodology reference, owner or folder. Filter by status or file type. A preparer can read the Permanent procedure and create separate current workpapers. Only a manager can modify the standing instruction.

Each selected procedure becomes an unsubmitted draft. The new engagement contains the title, procedure text, methodology reference, folder, source references and selected comparative figures. Designed procedures carry the unrendered template body. Prior results, evidence files, risk links, adjustments, personnel assignments and approvals remain in the source. A later change to the source does not silently revise the new period.

If the network fails after creation, reconnect through **Sync** using the same destination ID before attempting another rollover. An occupied destination cannot be replaced. If the source changed, sync and repeat the review. A manager must confirm that disconnected devices have no pending changes. The server can check only its own history and the requesting client's revision list.

Standalone files retain their separate local workflow. Use **Choose reviewed templates and balances** to select reviewed items in that workflow. The legacy standalone draft-copy option is separate from firm rollover.

### Reproduce the controls

Run the Node suite with `npm test`. Run `python test/rollover.py` with the built app on loopback port 4173 and the same Python environment as advanced.py. The test creates a temporary firm server, seeds reviewed synthetic work, clears an edited preview and opens the new file in a separate offline preparer profile. Set OA43_OUTPUT to a new directory to keep the sample and screenshots. PostgreSQL integration uses the disposable instance in `bash test/postgres.sh --exercise`.

## 0.44 · Devices and collaboration

Use two separate browser profiles and a disposable server with synthetic records. Back up unsynchronised work and upgrade the server and all replicas together. The [device administration guide](../deployment/HARDENING.md#live-device-withdrawal) explains credential provisioning and the limits of a withdrawal.

### Coordinate a workpaper

1. Connect as a preparer and save a draft workpaper. Wait for sync. Open it and choose **Reserve for editing**. A second connected preparer or manager can see the reservation. One account using two separately named device credentials can also see competing reservations.
2. Use **Check reservation** for a fresh status. The editor checks every 15 seconds while open. Renew or release the reservation when appropriate. A manager can release another user's reservation. The server clock determines the 15-minute window. The reservation is advisory, held in memory on one server process and cleared on restart.
3. Disconnect one profile and save a different result on each device. On reconnect, concurrent results require reconciliation. Compare the versions, choose a starting point, record the combined result and explain how you reconciled the differences. Save the draft and check the reconciliation entry on the second profile. It identifies the starting revision, both parents, the author and the explanation. Prior revisions remain in history. Independent review applies to the resulting revision.
4. Export a verified portable 2.0 file and verify it with the Node and Python readers. The reconciliation travels with the workpaper. Device credentials, the server's revocation register and temporary reservations stay outside the engagement.

### Withdraw a device

In a separate, connected administrator profile, open **Settings → Device and sync status → Refresh registered devices**. Select the synthetic laptop, choose **Exercise** and confirm. The next denied sync locks the affected copy and keeps the pending changes. In the isolated exercise, use **Reconnect** on that same local profile with a different permitted device token for the original author. Synchronise before drawing conclusions about outstanding work. Do not share another person's token.

For a local lock, use **Lock this engagement on this profile**. Reconnect explicitly to resume. Disconnecting a tab instead leaves its existing offline grant available until expiry. Neither operation erases local storage. For an actual lost device, follow the firm's incident response procedure. A server cannot retrieve edits that never left a missing computer.

Run `npm test` and build the app. With the built server on loopback port 4173, run `python test/devices.py`, `python test/transfers.py` and `python test/replicas.py`. Set OA44_OUTPUT to a new directory to keep the fictional example, screenshots and Reconciled.audit.

## 0.45 · Client portal

Use fictional records only. Start the built firm server and assign a preparer and two distinct client accounts to the same test engagement. Keep an encrypted backup before upgrading. Use separate browser profiles for each account. Portal actions require a connection. Accepted documents become available offline after sync.

1. Connect the preparer under **Local workspace**. In **Requests** enter the exact assigned account name. Choose **Reusable list**. Keep “Inventory count sheets” and “Inventory valuation schedule” on separate lines. **Save list** exports just the titles. **Load list** restores them. Set a common due date, require typed acknowledgement and create the list. Each item gets its own discussion and decision.
2. Under **Prepare reminder**, review the draft and record the manual contact once. There is no outbound messaging service. The portal shows who logged the contact and when. A second entry for the same request on the same UTC day is blocked.
3. Open the firm URL ending in `/#client` as the other client and verify the requests are absent. Switch to the assigned account. Search for “count” and ask which locations to include. Refresh as the preparer, reply in **Shared discussion** and refresh as the client. Both parties can read the thread. Keep internal audit commentary in workpapers.
4. Supply a synthetic North count sheet, type the account name, tick the declaration and upload. Without the acknowledgement requirement, file selection submits immediately. A response accepts 1–10 distinct PDFs up to 20 MB combined. In the staff view refresh and use **Return submission** to request both locations. Returning discards the uploaded bytes from the live request and retains the reason, names, hashes and previous acknowledgement. A new upload needs fresh acknowledgement.
5. Supply the North and South sheets together. Under **Files and receipt**, compare SHA-256 values and inspect the files in isolation. **Import into evidence** accepts the entire current submission. A duplicate already in firm evidence blocks the entire set. Refresh and check the original before requesting replacement. If sync is interrupted after acceptance, reconnect and sync before retrying. Confirm both files appear in **Documents**. Client uploads cannot serve as direct external confirmation replies.
6. Refresh the client portal. Save the receipt and compare it with both PDFs. The JSON includes the shared messages and return history. The accepted documents carry a smaller receipt in the portable export, without the discussion. Keep all downloads confidential. Try the **Verified portable 2.0** and run the independent readers described in [the format guide](../specifications/README.md).

Reproduce with `python test/portal.py` and `python test/intake.py` using the built app at 127.0.0.1 on port 4173, Node 24, Chromium, Playwright and ReportLab. The second test also checks the accepted archive with the Node and Python readers.

## 0.46 · Portable audit files

1. In a synthetic engagement, use **Export → Portable audit file** to save a compatibility copy. Retain the original and its independently recorded SHA-256 fingerprint. The file includes unencrypted evidence.
2. Disconnect from the network. Choose **Import → Check portable file**. Select the original .audit file. This operation runs locally and leaves the current workspace unchanged. Encrypted .auditx backups have a separate restore path.
3. Review the source version, engagement name, event count, revision links and attachment count. A revision link counts one parent reference. Reconciling two drafts contributes two links. Expand **Compare SHA-256 fingerprints** to check the source against your retained value. The 2.0 file has an additional inventory, so its package fingerprint will generally differ. Match individual document hashes to the original files.
4. Choose **Save 2.0 copy** and select a new location. Keep both files. A failed check clears the previous download. If conversion would discard an event field, preserve the original and investigate the writer and reader versions.
5. To generate 2.0 directly from the active workspace use **Export → Verified portable 2.0**. The app reopens the generated archive before download. To check in independent implementations, use [the offline command-line exercise](../specifications/README.md#three-reader-verification). Test a restore in a fresh profile. The engagement archive excludes access credentials, the firm database and the pending portal queue.

A successful check establishes internal consistency for supported fields. It does not establish provenance, completeness against outside sources or professional approval.

## 0.47 · Desktop workspaces

Use a fresh profile and the supplied fictional transactions. Let the browser finish caching the app, then disconnect. In a desktop build, start with the main window on a private screen.

1. Open **Workspaces and shortcuts** with F1 or the toolbar button. If the browser or operating system reserves function keys, use the toolbar, Tab and Shift+Tab. Close with Escape. F6 and Shift+F6 cycle through visible web panes. Native macOS controls remain in the system focus order. A dialog keeps focus within its own controls.
2. In **Workbench**, Tab from **Search transactions** to the selected row. Press ↓ to inspect the next row. The open transaction should stay unchanged. Press Home then Enter to open Northline. Focus moves to evidence. On a narrow screen use Back to return to the selected row. Try the same keys in **Documents**.
3. Expand **Page text and highlighting**. Review the numbered text in batches of 50 lines. Select **Source line**, choose a line and activate **Highlight line**. Confirm the position on the PDF before accepting the match. Record a decision note, accept the match and use **Export → Verified portable 2.0**. Reopen the saved record and compare the source, page and highlight.
4. For an image-only page, obtain an accessible source. Text extraction uses embedded PDF text locally. Scans may have none and reading order or boxes can be inaccurate. For rotated text or unavailable coordinates, expand **Manual coordinates**. Enter left, top, width and height as percentages measured from the page's top left. An out-of-range box must leave the current highlight intact. Highlight changes remain drafts until the decision is saved.
5. Save first. In the main window open **Workspaces and shortcuts → Open second workspace**. The companion has a different window title and can follow a different record or engagement. Compare saved evidence with the document list. Both windows use the same local records. Unlock or reconnect separately as needed. [Review visibility and session limits](../deployment/HARDENING.md#second-workspace).
6. In a desktop build select **Second workspace display** before opening. Repeat to move an existing window. After unplugging a display, use **Refresh displays** and **Bring to this display** from the main window. Automatic placement leaves an existing window where it was. Some window managers restrict placement. In a browser allow the pop-up and move it with system controls.

### Verification and remaining checks

With the built app on loopback port 4173, run `python test/workspace.py` and `python test/desktop.py` with Playwright and Chrome or Chromium. The first checks keyboard use, forced colours, the saved evidence link, offline companion and compact layout. The second exercises Fluent controls and simulates a detached display via the Swift bridge. The Rust tests in `src-tauri/src/placement.rs` cover negative origins, mixed scaling and small work areas.

A Linux virtual display exercise with Chromium and Orca 48.1 checked the speech output log for transaction navigation, the PDF list, source selection and highlighted line. This checks announcements, not audio quality. Before acceptance, repeat the steps in each installed app with VoiceOver on macOS, Narrator on Windows and Orca on Linux. Record OS, reader, scaling and window manager. Try a monitor above or left of the main display, move the companion, unplug that display and recover the window. Verify keyboard focus, source location and saved notes after recovery. Physical hot-plug and native screen-reader acceptance remain outstanding.

## 0.48 · Controlled template updates

Use a fresh profile with synthetic data. Run the same version on every device and the server. Let the browser cache the app before disconnecting.

### Update the inventory note

To generate the sample, start the built app on loopback port 4173 and run `OA48_OUTPUT=./template-demo python test/designer.py` with Node 24, the project dependencies, Playwright and Chrome or Chromium. The script starts a temporary local test server, exercises the offline app and writes two archives, two editions and screenshots.

1. In **Import → Restore .audit file**, open **Reviewed.audit**. In **Planning → Document designer**, select the current reviewed **Inventory movement** version. Expand **Previous workpaper text**. The original note has a local consignment instruction. A preparer added a July dispatch check in Workpapers. Both should appear in **Local additions**.
2. Expand **Reuse a template**. Export the reviewed template to inspect edition 1. Try loading it over itself. The app should reject it. Load **Edition-2.json** instead and compare the wording, condition and draft preview. **Cancel template update** returns to the previous editor contents without saving.
3. Expand **Calculation sources** within **Draft preview**. Account 1200 closed at AUD 100.00. The corrected journal reduces it by AUD 10.00. Current inventory is AUD 90.00, prior inventory is AUD 100.00 and movement is AUD −10.00. Compare the journal identifier, source file digest, trial balance, lead schedule and register revisions. Entries already reflected in the balance are excluded from adjustments.
4. Explain the change in **Reason for update**. Save the designed draft. Confirm that the original reviewed version remains in history. The new revision must be a draft. In **Workpapers**, open **Inventory movement → Saved design and calculation sources**. Check the generated procedure against the source and recheck carried results, conclusion, evidence and owner before submitting for separate review.
5. Use **Export → Verified portable 2.0** and restore in another fresh profile. The sample **Updated.audit** represents this point. Inspect the calculation and both retained instructions. A changed financial source requires a fresh selection of the reviewed schedule and caption. Earlier versions still show the original calculation. Resolve concurrent workpaper versions in Workpapers before updating the template.

### Author and reuse

A design version counts saves in the designer. The template edition advances when reusable wording or its condition changes, or when a newer edition of the same series is applied. Ordinary workpaper edits retain the design metadata. Each approval refers to one workpaper revision. Opening a template under **New design** starts a separate workpaper and requires its own heading, financial selections and review.

Use **Always**, **Non-zero** for a non-zero current amount or **Movement** for a change from the comparative amount. The supported fields are `{caption}`, `{current}`, `{prior}` and `{movement}`. Local additions remain literal even when the conditional text is omitted. Text appended as separate lines after a generated procedure carries into local additions when it fits. For other edits compare the saved procedure, transfer the wording you need and confirm reconciliation before saving. Linked risk procedures remain controlled in Workpapers. Save pending work before changing views or history selections.

The reusable file includes only the format, series identifier, edition, template body and condition. Review the wording for sensitive content. Imported templates have no authenticated publisher and convey no approval. See [template file controls](../deployment/HARDENING.md#template-files).

## 0.49 · Excel review and refresh

Open the synthetic inventory case. In **Reporting → Balance trail → Excel review and refresh** select the reviewed trial balance and choose **Start Excel review**. The first sheet links to signed decimal text on the second sheet, so it works offline with macros disabled. Enter a short plain-text note in E3, recalculate and save the workbook. Check **Validate balance workbook**.

For a reproducible exercise, run `OA49_OUTPUT=./samples python test/office.py` with the browser test dependencies and the built app on 127.0.0.1 port 4173. Import **Revised.audit** in a clean profile. A further reviewed AUD 5 inventory write-down changes the register while the lead revision stays the same.

1. Select **Original.xlsx** in **Validate balance workbook**. Expect a stale result. Select it in **Review workbook to refresh**. Check both changed accounts, the journal IDs, the previous and current references and the input digest.
2. Choose **Save refreshed copy** with a different filename. Verify that account 1200 moves from 90.00 to 85.00, 6000 moves from 10.00 to 15.00 and the inventory comparative stays 100.00. Reassess the carried note. Validate the new copy against the current engagement.
3. Edit a source amount in a disposable copy and retry. Refresh should stop. A new, missing or renamed account requires a fresh review and manual reconciliation. An unreviewed change requires a new source review.

[Desktop Excel exercise and optional add-in](../excel/README.md#refreshing-a-reviewed-schedule) · [Handling and trust boundaries](../deployment/HARDENING.md#excel-review-files)

## 0.50 · Adaptive audit programmes

Use synthetic examples only. **AU-2** is the built-in OpenAudit pilot edition. It has no AUASB endorsement. The prompts help document choices for risk assessment and responses. They cannot decide which risks are significant, whether a fraud presumption applies, which controls can be relied upon or how much work is sufficient.

### Choose and explain the work

1. In **Planning → Tailor audit programme**, choose an area. Answer its question and consider each factor. A Yes adds the response below. Significant risk, fraud risk, planned reliance on controls and outsourced processing each add a procedure independently. The trigger is printed under the proposed procedure. Switching areas resets unsaved answers.
2. Clear a procedure to exclude it. Enter a specific reason and identify any alternative work. At least one procedure and an overall basis are required. Choose **Create tailored risk draft**.
3. In **Risks**, open the draft and choose **Revise risk**. Complete the controls assessment, likelihood, magnitude, risk rating, fraud assessment, assertions, procedure wording, assignees and timing. Explain changes to the proposed procedures, the significant risk indicator or fraud flag before submitting. The original profile remains visible. Amend procedures explicitly if facts change. For a different area or a new questionnaire, prepare a new plan and retire the superseded risk with a reason and separate review.
4. A reviewer who prepared none of the revisions checks the selections, exclusions and amended responses. Record the review extent and outcome and choose **Approve revision**. This approves the whole revision. Each workpaper still needs its own evidence and review.
5. Start a workpaper from an approved response. Revisions and conflicts suspend new links, and earlier linked work requires reassessment. Use **Export → Excel evidence pack** to compare Programme decisions with Audit programme and Workpapers by revision and procedure ID. The decisions sheet covers the original recommendations. See Audit programme for added procedures. Keep the portable archive for superseded versions.

| Audit area | Question concerns | Additional work to consider |
| --- | --- | --- |
| Cash | Interbank transfers near year-end | Trace both sides and compare clearing dates |
| Receivables | Disputed or overdue accounts | Inspect later receipts, credits and loss allowances |
| Revenue | Rebates, returns or variable consideration | Recalculate accruals against terms and subsequent credits |
| Purchases | Goods received before invoices | Trace unmatched receipts into accruals |
| Inventory | Third-party custody | Check ownership and confirm holdings |
| Assets | Construction or commissioning | Check capitalisation and depreciation dates |
| Leases | Modified terms or reassessed options | Recompute the liability and timing |
| Payroll | Awards or enterprise agreements | Recalculate pay, allowances and leave |
| Investments | Unquoted holdings | Challenge inputs and sensitivity |
| Debt | Financial covenants | Reperform tests and inspect waivers |
| Taxation | Deferred tax on unused losses | Compare forecasts with eligibility and loss schedules |
| Equity | New shares or convertibles | Check terms and classification |
| IT controls | Direct privileged access | Trace changes to approvals and independent logs |

### Reproduce the acceptance exercises

Run `OA50_OUTPUT=./samples python test/programme.py` against the built app on 127.0.0.1 port 4173 with the browser test dependencies. The revenue case selects variable consideration, significant risk, fraud and outsourcing. Five procedures remain after one explained exclusion. The senior changes the first procedure to test customer acceptance. Neither contributor can approve it. Compare **Revenue.audit** with **Reassessment.audit** in separate clean profiles. In the latter the July returns procedure awaits fresh approval and the previous workpaper needs reassessment.

Run `python test/programme_sync.py` against the same app with loopback port 4189 free. The test uses independent preparer and reviewer profiles, temporary credentials and an in-memory server. The preparer selects interbank transfers and planned control reliance. The reviewer approves the four cash procedures offline. The preparer can start work only after receiving the review.

Earlier AU-1 and manually entered risks retain their existing behaviour. Use matching client and server releases for AU-2. See [security and authorship](../deployment/HARDENING.md#tailored-programme-approval) and [portable records](../specifications/README.md#adaptive-programmes).

## 0.51 · Firm methodology editions

### Author and release

1. Use synthetic training data. In a clean local profile choose **Firm quality → Workspace → Restore firm backup** and select [the sample firm](../examples/firm.json), or set up a quality system. Team users need separate firm quality grants. Update clients and server together.
2. In **Methodology → New methodology** give the edition a public title and choose one audit area. Complete the [reporting period](#052--reporting-periods) for the current build. Add one to eight procedures. For each, select the assertion, method and condition. **Always** adds a procedure for every plan using this edition. Other choices follow a Yes to the area question, significant risk, fraud, control reliance or outsourced processing.
3. Save the draft. Another director reviews the wording, conditions and professional basis, records the review scope and chooses **Approve edition**. On standalone devices simulate separate roles with local profiles. Identity is self-declared. For a shared firm, sync outstanding changes before export. A conflicting edition must be reconciled in a new draft and reviewed again.
4. Choose **Export methodology**. Inspect the title and instructions before sharing the JSON. Give the receiving team the displayed SHA-256 through a separate trusted channel. The firm backup and firm Excel workbook contain restricted records and should stay in Firm quality.
5. **Create next edition** starts from the current text. Explain the changes. Saving ends distribution of the preceding edition in that workspace. **Withdraw edition** records a reason and blocks further exports there. Notify teams separately. Previously distributed copies stay on their devices.

### Apply in Planning

In **Tailor audit programme → Load firm methodology**, select the JSON file. Compare its digest with the firm's record and confirm its edition is current for this engagement. Inspect the complete list, including conditional rules. **Use this edition** sets the area and resets unsaved questionnaire answers. Check the period and record applicability. **Remove edition** returns to the base programme. Answer the question and set the risk factors. Explain individual exclusions and the overall selection.

A draft keeps the complete edition and selected procedure identifiers. Review the frozen copy under **Risks → Original tailoring → All firm rules**. A firm approval does not approve an engagement plan. Complete and independently review that revision before starting linked work. To use a later edition, prepare a new plan and reconcile, retire and reassess superseded work explicitly. Existing versions and approvals remain in history.

### Try the two revenue editions

Run `OA52_OUTPUT=./samples python test/editions.py` with the browser test dependencies against the built application on 127.0.0.1 port 4173. Use clean profiles and the two generated training files.

- Edition 1 compares June acceptance dates with the ledger. Edition 2 extends that work to July returns. Both add a review of manual reversals when fraud risk is selected. Answer No to variable consideration and turn on fraud. Expect five proposed procedures per edition. Turn off fraud and expect three.
- Open Editions.audit and compare the two draft plans. The earlier wording survives. Selecting the older edition for new work in that engagement is blocked. Compare **Programme decisions** in the evidence workbook with the revision identifiers in **Methodology** in the firm workbook.
- Run [the independent reviewer exercise](STANDARDS.md#methodology-review-exercise). Validate policy applicability and the sufficiency of the resulting procedures before considering any wider pilot.

## 0.52 · Reporting periods

1. Use the [sample firm](../examples/firm.json) in an empty standalone profile and the synthetic **FY 2026** engagement. Follow the [edition walkthrough](#051--firm-methodology-editions). For this exercise use **FY 2026**, **2025-07-01** through **2026-06-30** and an illustrative register entry such as “Synthetic compilation register A · ASA 315 and ASA 330”. Check real applicability separately before considering any wider pilot.
2. A director other than the author reviews the period, public references and procedures together. Verify the exported JSON file and digest through separate channels. An earlier undated draft or approval stays in history. Choose **Create next edition**, add dates and obtain fresh approval to distribute it.
3. In **Planning → Tailor audit programme → Load firm methodology**, try a different period label. Expect rejection. Labels match exactly after trimming outer spaces. No year or Australian financial year convention is inferred. For the matching edition, enter the dates from the synthetic terms and explain your assessment. Try starting on 2 July. The draft must stay unsaved. Correct the date to 1 July, finish the questions and create the risk draft.
4. Open **Risks → Original tailoring**. Confirm the dates, rationale and full edition. Compare the last five fields on **Programme decisions** with the last four fields on the firm's **Methodology** sheet. The engagement rationale stays out of the firm file. Complete the risk and obtain a separate review of the current revision.
5. Planning rejects dates inconsistent with a known active plan. Two disconnected devices can still create different plans. Sync both, inspect **Completion → Australian standards checks** and compare the identified revisions. Reconcile conflicting branches, document retirement of an incorrect plan and obtain independent review. Reassess linked work before using a replacement. Recheck the exported file with `node validate.mjs --standards --json example.audit`.

Updates never infer regulatory eligibility or change past decisions. For another reporting period use the corresponding engagement and a separately approved edition. Keep historical backups and update every replica and the server together.

## 0.53 · Linked statement notes

### Prepare the annual inventory example

1. Open [the synthetic inventory case](PRACTICE.md) in an empty local profile. Go to **Reporting → Financial statement preparation**. A current, independently reviewed reporting revision, reconciled and balanced financial sources and passing statement checks are required. The reporting workflow remains separate from preparation.
2. Select **Company · AASB 1060**. Open **Financial position → Note 3 · Inventory**. The table uses statement signs. Account 1200 starts at AUD 100.00 before adjustments. The posted journal reduces inventory by 10.00 to 90.00 against a prior 100.00. Inspect **Ledger cents and source revisions**. For equity, compare the negative ledger credit to the positive statement amount. No rounding to whole dollars is applied.
3. Select policy 2 and explain how the synthetic July sale supports the write-down. Complete all three prompts. For a different template choose **Charity** or **Association**. Wording stays separate while this editor is open. Note explanations and policy references are optional and require independent assessment.
4. Try the remaining three statements in **Statement preview**. Only mapped lines have numbered notes. Calculated totals and movement inputs come from the reviewed reporting model. Review the cash and equity assumptions against the movement source. The application does not derive a complete cash flow analysis from journal descriptions.
5. Choose **Save accounts draft** before navigating away or changing the reporting revision. Save each template separately. In the same reviewed engagement, choose **Resume accounts draft**, select Preparation.json and confirm **Resume this draft**. This replaces wording for that template. A mismatched reporting revision, source, period, engagement or caption order requires fresh preparation. Unsaved edits are temporary.
6. Choose **Download draft accounts**. Compare the Word tables with **Statements**, **Policies**, **Notes**, **Accounts** and **Sources** in the workbook. Match statement note numbers and policy numbers, then trace the account and journal identifiers. AUD columns are exact decimal text to preserve cents. The last four account columns contain original signed ledger cents. The JSON facts retain both representations. The optional training XBRL still assumes two consecutive annual periods.

The draft has no approval status. Existing disclosure records for the template must be reconciled, completed and independently reviewed against the reporting revision before pack export. A saved wording file contains no statement amounts and does not change that requirement. Review any subsequent edits outside the application separately. Check the actual reporting framework, eligibility and applicable note requirements independently. No filing or lodgement is provided.

## 0.54 · Returned statement checks

1. Complete [the inventory preparation exercise](#053--linked-statement-notes). Extract **Preparation.json** and **Draft accounts.xlsx** from the original pack. Preserve the originals in a controlled location. Use only synthetic files.
2. In a copy of the workbook, change **Statements!E6** for Inventory from 90.00 to 99.00. Leave Note 3 and total assets alone. Change the wording in **Policies!C2**. Retain the five visible sheets and save a macro-free XLSX file. Close Excel before comparing.
3. In **Reporting → Check returned accounts**, choose your original JSON and the edited workbook. Select **Compare returned draft**. Expect four differences. The changed amount differs from the reviewed balance and Note 3. Recalculated assets are AUD 9 higher than the reported total. The policy wording also differs. Check the original Excel and the statement preview independently.
4. Document the policy change in the explanation box. Leave unresolved items blank. **Download marked workbook** creates a separate file with highlighted cells, comments and an **Exceptions** sheet. Its links point to the returned values in this reconstructed copy. Use the original five-sheet layout for subsequent returns.
5. Choose **Save accounts check**. The Reporting binder now contains a draft. Compare the same workbook again and expect three open differences and the retained explanation. Test a different policy edit and confirm it reopens. Compare the original unchanged workbook against the same JSON. Expect zero current differences and four no longer seen. Save again. Inspect both revisions on **Returned accounts** in the Excel evidence pack.
6. Complete the workpaper separately, assess the evidence, and obtain independent review. Open findings and superseded reporting revisions prevent the workpaper counting towards completion. An explanation remains subject to review. A retest starts a new workpaper revision with a fresh conclusion and approval required. If the reporting revision or preparation file changes, review earlier exceptions manually against the new baseline.

The comparison uses the exact reviewed amounts and the selected wording file. Keep the same original JSON for retests, including whitespace. Verify who supplied each file independently. The [check record](../specifications/README.md#returned-accounts-checks) retains differences and hashes. Neither input file is attached automatically. Visual presentation, free-form workbooks, disclosure completeness, rounding policies and signed reports need separate checks. The existing PDF verification workflow remains available.

## 0.55 · Australian disclosure assessment

Use the [annual inventory example](#053--linked-statement-notes). Work locally with synthetic records only. Save each preparation file separately. Switching templates or leaving Reporting discards unsaved checklist edits.

1. Under **Reporting → Financial statement preparation**, complete the three policy prompts and link the Inventory note to policy 2. Save **Preparation.json**. An initial pack created before a checklist exists includes **Preliminary.txt**. No reviewer approval is implied.
2. Expand **Disclosure review**. In this fictional company case, enter 1 July 2025 as the start, check 30 June 2026 as the report end, and assume the private company is eligible and has elected Tier 2. Record the basis of this assumption and the applicable compilation. The [source guide](STANDARDS.md#disclosure-prompts) explains why a June 2026 year end alone cannot select an edition.
3. Choose **Applicable** only after assessing the reporting basis. **Unresolved** keeps the assessment open. If this template does not fit, choose **Outside template** and document the reasons. Complete and independently review the exclusion workpaper. An exclusion never permits export of that template. Assess the correct template separately.
4. In **Inventory and impairment**, choose **Included**, link **3 · Inventory** and enter the exact reference. Consider cost formula, classifications, expense, write-downs and security interests separately. For **Imputation credits**, test **Not applicable** with a blank reason. Saving should identify that topic. Add the grounds using fictional evidence. The reporting basis, template eligibility and statement completeness prompts cannot be excluded individually.
5. **Show outstanding only** selects topics that need work when the filter is applied. Toggle it off and on to refresh after editing. With only those two responses, 19 of 21 remain outstanding. Save the draft. Compare the **Disclosure assessments** worksheet of the Excel evidence pack with **Disclosure checks**, which covers the separate reporting assessment.
6. Try changing a policy, note explanation or policy link. Resume the original preparation to restore the assessed wording, or check each affected answer and confirm reassessment before saving a fresh revision. A changed report starts with blank answers. Complete all applicable prompts, save and submit the workpaper with an independent conclusion and review. Export the pack and check **disclosures.json** against the reviewed revision. A changed draft cannot reuse that review.
7. For a charity, select the ACNC profile and check the annual statement, compensation and transfers. For an association, select the jurisdiction and investigate the local rules, reporting tiers and possible ACNC overlap. No automatic size test or reporting exemption is applied.

Earlier 15-topic records remain available in history. Reopen the original wording, check the compatible answers carried forward and address the additional topics before a new assessed export. Save the new revision and obtain a fresh review. Reproducing earlier archives does not require migration.

## 0.56 · Group reconciliation

Use a fictional engagement with no group draft to try the full exercise. The older calculator accepts ten columns. The new [intercompany listing](../examples/intercompany.csv) adds a final counterparty column. A named balance represents an entire reciprocal account for one other entity. Split mixed accounts at source. Use the same currency throughout a component's source rows.

1. In **Group audit → Prepare group trial balance**, enter 30 June 2026, reserve account 3999 and the rate source. For this exercise, use synthetic NZD opening 0.90, closing 0.95 and historical capital 0.90 in AUD per NZD. Select intercompany.csv and the separate [group trial](../examples/group-trial.csv). Calculate. Expect two components, one elimination, five accounts and zero differences.
2. Select **Intercompany**. The parent receivable is 45.00 at opening and 47.50 at closing. The subsidiary payable of NZD 50 translates to the opposite amounts. Journal E1 offsets them in both periods. Compare the recorded amounts with the original component ledgers.
3. In **Reserve movements**, inspect the subsidiary. The opening reserve is zero. Translated activity adds AUD 1.00 to the imbalance and the rate change adds 7.50. Rounding is zero. The balancing entry is −8.50. Use **Conversion detail** to trace each source row. **Group comparison** checks every group code, including zero accounts. Without a separate trial this comparison is omitted.
4. In a copy, change the closing amounts on both E1 lines to −47.49 and 47.49. Leave the original component balances untouched. Clear the optional trial and calculate again. The journal still balances. The parent and subsidiary now retain opposite one-cent residuals. Repeating with the trial also identifies two group account differences. Use **Download group exceptions** to investigate. Correct the listing and recalculate before exporting a consolidated trial, saving a preparation or starting from those figures.
5. Restore both original files and calculate. **Download consolidated trial** includes trial.csv, pre-elimination component trials, their code map and hashes, the separate adjustments.csv journal and [reconciliation schedules](../specifications/README.md#group-preparation-records). Do not post the same journal twice.
6. Choose **Save group review draft**. Reopen the engagement offline and choose **Replay** in the same panel. Compare the **Group translation** and **Intercompany balances** worksheets in the Excel evidence pack. This workpaper has its own conclusion and review.
7. **Start with prepared components** opens a new unsaved group audit if one does not already exist. Check C001 and C002 and the two adjustment lines. Select an independently reconciled balance in the engagement, document the procedures, assign responsible people and complete the existing review process. The optional comparison file cannot supply an approval. To update an existing plan, inspect its current components and use the separate imports intentionally.

This workflow addresses simple full-account reciprocal eliminations. Ownership calculations, acquisition accounting, non-controlling interests, unrealised profit, tax effects, complex journals and determining where currency differences belong require separate work. Untagged accounts are outside the reciprocal check. See [professional assessment](STANDARDS.md#group-translation-exercise) and [file handling](../deployment/HARDENING.md#group-preparation).

## 0.57 · Comparative group statements

Use synthetic data in a fresh profile. These schedules assume two consecutive pre-closing trial balances in a common chart. Supply prior income and expense amounts in the opening column and current amounts in closing. Keep prior accumulated profits in the current equity accounts. Confirm classification, rates, ownership and both period boundaries independently.

1. Go to **Group audit → Prepare group trial balance**. Enter 30 June 2026 and account 3999. Record the illustrative NZD to AUD rates of 0.90 for the prior period and historical capital, 0.925 for current profit and loss, and 0.95 at current close. Choose [group-report.csv](../examples/group-report.csv) and [group-comparatives.csv](../examples/group-comparatives.csv).
2. Expand **Comparative statements**. Select [group-captions.csv](../examples/group-captions.csv) and [group-flows.csv](../examples/group-flows.csv). Calculate group balances. The four schedules share the statement calculations used by Reporting. The group column uses the separate trial. Group flows come from summing the supplied movements including eliminations.
3. Switch **Column period** between Current and Prior. Compare the following AUD results. Select **Translation movement** to see the signed reserve. In **Financial position**, select **Amounts receivable** to see Parent and the E1 elimination. Review the movement inputs and checks below the table.

| Consolidated amount | Prior | Current |
| --- | ---: | ---: |
| Profit or loss | 72.00 | 71.00 |
| Translation movement | 0.00 | 8.00 |
| Total comprehensive income | 72.00 | 79.00 |
| Total assets | 280.00 | 359.00 |
| Total equity and closing equity | 280.00 | 359.00 |
| Closing cash | 280.00 | 359.00 |

4. In a copy of the movements, change Parent current operating flows from 50 to 50.01 and Subsidiary from 19 to 18.99. Recalculate. Despite the unchanged group cash total the two component differences block saving, transfer and usable statement CSVs. Inspect **Download group exceptions** and restore the original file.
5. **Download group statements** includes the comparative CSVs, inputs and trial schedules. **Save group review draft** keeps the schedules in the engagement. Replay the draft after reloading. Export the Excel evidence pack and inspect **Group statements**, **Group statement checks** and **Group statement sources** by revision. Starting with prepared components passes the component trials and journal to the separate Group audit draft. It does not transfer the mapping, select the independent trial or grant approval.

Check the [file rules](../specifications/README.md#comparative-group-schedules) and [handling limits](../deployment/HARDENING.md#group-statement-inputs). Run `node test/group-statements.test.ts` and the offline `test/advanced.py` exercise against the built server.

## 0.58 · Restricted component workspaces

Use [separate staff profiles and explicit assignments](../deployment/HARDENING.md#component-assignments). This exercise requires an initial connection to a configured firm server. It creates independent synthetic engagement histories.

1. Connect as the assigned manager to the parent. In **Group audit → Restricted component workspaces**, select NORTH, enter instructions suitable for this team only and choose **Create restricted workspace**. This creates a separate file and a draft component instructions workpaper. A second attempt leaves the existing file intact.
2. In a fresh browser profile, open **Local workspace**. Enter the firm URL and component preparer credential, choose **Find assigned components**, select NORTH and connect. Check the banner and engagement list. Neither the parent nor a sibling should appear. In Workpapers record a synthetic result offline, reconnect and confirm it synced.
3. In Analytics reconcile one AUD trial to a clean ledger using the group chart. Resolve all rejected rows, imbalances and differences. In a separate reviewer profile select the same component. Inspect the current reconciliation and record the review extent. There must be one current balance with no competing versions.
4. As the manager, start or revise the parent group audit. Add a component and enter NORTH. Confirm the displayed workspace name and period. Choose **Import reviewed trial · NORTH**. The snapshot replaces the trial in the unsaved draft and clears the return date, supporting paper link and group review text. Check the exact imported amounts and source revision. Complete group procedures and save separately. Files in another currency require separate translation.
5. Revise the component trial without review. A new retrieval must fail. The previous snapshot remains in the group file. Recheck before signing and import a new reviewed snapshot where necessary. From 0.59, sync the group to detect a change.

Run `node test/components.test.ts` to check denied reads and writes, stale bindings and reviewed trial selection. Run `python test/components.py` with the built app at http://127.0.0.1:4173 and Chromium and Playwright installed. It uses an ephemeral loopback firm server, separate profiles, generated credentials and synthetic examples.

## 0.59 · Component reassessment

1. Use the [restricted workspace exercise](#058--restricted-component-workspaces) through step 4 with synthetic NORTH balances. Save the group draft. Sync it and confirm **Last matched on sync**. Disconnect the group device.
2. On a separate component profile, revise the approved balance and sync. Even an unchanged trial on a new revision needs a fresh review. Reconnect and sync the group. Look for **Component returns need review · NORTH** and **Reassess**. Prior versions retain the figures. Unaffected rows stay in the draft.
3. Export the Excel evidence pack and inspect **Component returns** for the original balance and review IDs, the affected group revision and its successor. Export a verified 2.0 copy to preserve the history. The timestamp in the app records the device's last successful sync. Neither export establishes current validity.
4. Choose **Revise group audit**. Import should be unavailable until the assigned reviewer approves the new reconciled balance. Retrieve the reviewed trial, confirm its new IDs and repeat the procedures, including group reconciliation. Record the new evidence, assess the impact and obtain new reviews for the group and any affected report. Sync and inspect **Component reassessments**.
5. Resolve any concurrent group revisions first. The server checks the resulting single revision. A change between sync and recording the report date also stops that command. Sync to collect the draft. After filing, follow the firm's subsequent information and addendum procedures.

## 0.60 · Digital statement comparison

1. Use the synthetic inventory example and open **Reporting → Financial statement preparation**. Complete the template prompts. Choose **Include synthetic XBRL** and download the draft. Extract training.xsd and training.xbrl together. Keep the originals.
2. Disconnect and expand **Check returned XBRL**. Select those two files and choose **Compare digital facts**. Expect zero differences. The comparison takes both periods and all four statements from the reviewed reporting revision, independently of the supplied schema and facts.json.
3. In a copy of training.xbrl, change only one monetary amount by one cent. Compare again. Check the statement, caption, period and signed AUD difference, calculated as returned less reviewed. The screen shows at most 50 differences. **Download digital comparison** includes every fact, line reference, note number where applicable, source and report IDs, and SHA-256 fingerprints for the two inputs.
4. Restore the original and remove one fact or repeat it. The checker must stop. Try a different period, an altered unit, a remote schema reference or a replacement schema. A failed run must leave no old result available to download.
5. Keep the comparison and both files separately. Document any investigation and review in the workpapers. No entries, approvals, statements or disclosure checks change when you run a comparison.

The exercise assumes consecutive annual periods, the same synthetic entity, simple two-decimal AUD facts and the exact exported training definitions. Confirm period boundaries, labels, mappings and classifications separately. Real taxonomies, complex dimensions, inline XBRL and regulatory filing are outside this exercise.

## 0.61 · Digital workpaper review

1. Complete the [training comparison](#060--digital-statement-comparison) with one changed amount. Keep the original training.xsd and both instances. The comparison JSON is still a standalone download. **Save digital workpaper** adds a separate draft to the engagement.
2. Under **Follow up in Workpapers**, explain what you investigated and how the difference affects the statements. An empty explanation leaves the item open. Save the draft. The **Saved XBRL** summary identifies the checker, revision and outstanding exceptions. Use **File fingerprints** to identify the exact inputs.
3. Repeat the comparison with the same files. The explanation should return. Change the amount by one cent and it should be blank. Compare the unchanged original export. Confirm the previous difference appears under **Previous differences no longer seen**. Investigate why it disappeared. Save the retest.
4. In **Workpapers**, open **Returned XBRL**, inspect the comparison, document the conclusion and submit. A different reviewer must check the originals, the reporting sources and the work performed. Record the review extent and outcome before approval. The comparison checker and submitting author cannot approve that revision.
5. Export **Excel evidence pack** and inspect **Digital facts**. Each saved workpaper revision has one row per fact and period, including source file fingerprints and the related report ID. The prior explanation on a row marked **No longer seen** belongs to the preceding comparison. Export **Verified portable 2.0** to retain the event history.
6. Save a new retest after approval. The earlier review stays with its original revision. A changed report requires a new baseline and a fresh investigation. Settle conflicting versions in Workpapers before comparing again. If the engagement changes while the form is open, compare again before saving.

Only the synthetic OpenAudit training profile is supported. A saved check is limited to 2,000 facts and 500 characters per explanation. Check larger returns using the standalone download. This procedure does not change the reporting revision, authorise lodgement or decide whether evidence is sufficient.

## 0.62 · Prior-year comparatives

Use two synthetic annual reports. With Node 24 and dependencies installed, run `OA_COMPARATIVE_OUTPUT=./years node test/continuity.test.ts` from the project root in a POSIX shell. This creates **Previous.audit** and **Current.audit**, each with a separate report review. The files exercise the reporting workflow only.

1. Import **Current.audit** into a fresh local profile. Open **Reporting → Financial statement preparation → Check prior-year comparatives**. Select **Previous.audit** as the prior-year snapshot and choose **Compare prior year**. The older file is read locally, outside the engagement.
2. Confirm the entity and year. The example has no rollover link, so the screen shows **Entity name only**. Independently establish that the two reports cover the same entity. Where a rollover exists, the prior engagement ID and period label must match. Carried financial revision IDs must also agree if recorded.
3. Expect 11 exceptions across 22 lines. Select **Account** to see A and B. A moved from 1.00 to 1.01 AUD and B moved from −1.00 to −1.01 AUD. The one-cent changes offset in the trial balance. The same change can appear in several statement totals. Do not add exceptions together.
4. Search for Equity and expand **References**. Inspect the prior and current note numbers. Accounts match by exact account code. Statements match by statement, label and total status, even when line numbers move. A missing line has no calculated difference. Check changes in classification even where the amount agrees.
5. Download **Comparatives.json**. It contains all lines regardless of the filter, both report and financial revision references, and the SHA-256 digest of the previous file. Keep the two snapshots and this export together. Selecting another file clears the result. Choosing **Current.audit** as its own prior should fail.

Both snapshots require a reconciled and independently reviewed reporting revision. Use verified portable 2.0 for the prior file. The comparison assumes consecutive annual period ends and uses 28 February for the year before a leap day. It cannot determine the correct reporting perimeter, actual period length, issued status, disclosure adequacy or whether a restatement is required. Investigate each change and document your judgement separately. See [handling limits](../deployment/HARDENING.md#prior-year-files).

## 0.63 · Comparative adjustments

Start with the [two-year exercise](#062--prior-year-comparatives). Keep both snapshots. Under the comparison, expand **Reconcile comparative changes**. The example has two open accounts and nine open statement lines. A single change can affect multiple totals.

1. Choose **Add comparative change**. Enter a unique reference such as R1, choose **Restatement**, explain the simulated opening correction and identify its supporting workpaper. **Use outstanding amounts** fills the non-zero account residuals for inspection. For a split adjustment, enter the individual accounts and signed amounts with **Add posting**.
2. Check the signed amounts. Debit A by 0.01 AUD and credit B by −0.01 AUD. Change the debit to 0.02 and try **Apply change**. A one-cent difference should prevent entry. Restore 0.01 and apply. The accounts reconcile while nine statement lines remain open.
3. Expand R1 and select **Edit change**. Compare each effect with the retained evidence. In this exercise, select the nine affected lines and choose **Update change**. They are presentation references and do not add to the journal. A zero residual alone cannot explain a changed mapping.
4. To test a split, change the postings in R1 to a balanced pair of 0.02 and −0.02 in a separate test schedule. This overstates both changes by one cent. Add a **Reclassification** with the two opposite one-cent residuals, a distinct reference, reason and evidence. Confirm that the separate columns explain the final amount. Each journal must balance independently. A presentation-only reclassification may instead identify affected lines without postings.
5. Choose **Save adjustments** before leaving Reporting. To switch comparisons, choose **Start another comparison** and confirm that your changes can be cleared. To resume, compare the same snapshots again and select the saved Adjustments.json under **Resume adjustments**. A changed source or row order requires a new schedule. Keep the original adjustments file when revising it.
6. **Export reconciliation** writes an Excel workbook with source revisions, signed accounts, changes, postings and presentation effects. Amounts and account codes are text to preserve exact values. Inspect open accounts and unreferenced effects separately. A presentation reference records the preparer’s explanation. Check the evidence, disclosures and issued report independently.

The residual is the comparative amount less the previous amount and both kinds of signed adjustment. For a missing account the calculation stays open until you explicitly document the addition or removal. That action permits a zero on the missing side for the calculation only. The source amount remains missing. A missing statement line always retains its original status.

### Replay from the command line

Run the following in the repository using Node 24. Substitute the local paths to your files.

```sh
node validate.mjs --comparatives Adjustments.json Current.audit Previous.audit
```

Add `--json` for the recomputed lines, entries and remaining differences. Exit status 0 means no open accounts or statement effects, 1 indicates outstanding items or an invalid file and 2 indicates incorrect arguments. A successful replay cannot establish the authenticity or appropriateness of the adjustments. See [handling limits](../deployment/HARDENING.md#comparative-adjustments).

## 0.64 · Comparative review

1. Complete the [adjustments exercise](#063--comparative-adjustments) in a fresh profile. Keep Previous.audit and the exact Adjustments.json export. Confirm the entity, amount, classification and evidence. All accounts and presentation exceptions must be addressed before you can choose **Save comparative workpaper**. Save an empty schedule if no changes are needed.
2. In **Workpapers → Comparative reconciliation**, inspect the original comparison details, document procedures and conclusion, and select **Submit for review**. Export a verified portable 2.0 copy of this engagement for the second profile. The submission contains check references only. Provide access to the separate source files through your authorised synthetic exercise process.
3. As a separate reviewer, open the submitted copy in a new profile or use a named firm account and synchronise. In the submitted workpaper, select the prior snapshot and adjustment schedule and choose **Replay comparison**. Inspect the changes, postings, statement effects and evidence. Document the review extent and outcome, then choose **Approve comparative revision**. The checker and submitting author cannot approve their own revision. Standalone profile names are self-declared.
4. Before approving, try a copy with a different adjustment reason. Even if the amounts agree, the review should stop. Select the original schedule and repeat. In the Excel evidence pack inspect **Comparative reviews** for the draft and submitted revisions, fingerprints, checker and reviewer.
5. A retest creates another draft. A previous approval remains with the original submission. A changed report or reopened source needs fresh review. Reconcile competing revisions in Workpapers before retesting.

The workpaper includes an ASA 710 reference as a prompt. Confirm the applicable requirements, comparative information, disclosures, opinion implications and evidence independently. The [file checks](../deployment/HARDENING.md#comparative-review-records) cannot establish compliance or verify who authored an external schedule.

## 0.65 · Draft export checks

1. Follow the [inventory note exercise](#053--linked-statement-notes). In **Reporting → Financial statement preparation**, select **Download draft accounts**. The app rebuilds the figures from the saved wording and reviewed sources. It reads back the Word tables and text, checks the Excel links and calculations, and compares the JSON facts. A difference stops the download.
2. Extract the ZIP. Keep **Draft checks.json** separately under your control. It lists the reporting revision, counts and SHA-256 fingerprints for exactly four files. Confirm the inventory explanation, policy 2 and $90 closing amount independently.
3. In **Check draft copies**, select your retained receipt together with **Draft accounts.docx**, **Draft accounts.xlsx**, **Preparation.json** and **facts.json**. Keep all names unchanged. A complete set on the same reporting revision should match. The copy check works offline and accepts files up to 64 MB each.
4. In a separate directory, edit the explanation in a copy of the Word document and save it with the original name. Repeat the comparison with this document. The result should name **Draft accounts.docx**. Any byte change can cause this result, including metadata from saving or converting a file. Keep the original and investigate separately.

The four-file receipt covers preliminary exports and earlier packs. It excludes training XBRL, disclosure records and any preliminary notice. For reviewed checklists use the [five-file exercise](#067069--disclosure-reassessment). Use the [returned Excel exercise](#054--returned-statement-checks) to examine individual workbook differences. Use the [returned Word exercise](#066--returned-word-drafts) to locate changed text and table values. Assess omissions, rendering, disclosure requirements and any signed version independently. See [receipt handling](../deployment/HARDENING.md#draft-export-receipts).

## 0.66 · Returned Word drafts

1. Follow the [inventory note exercise](#053--linked-statement-notes). Keep the original **Preparation.json** and Word file from the same draft ZIP. For Note 3 use “The July sale supports the $10 write-down.”
2. Change just that sentence in a copy to “The July sale is still under review.” Preserve the paragraphs, tables and revision identifiers. Only the plain OpenAudit DOCX layout is supported. Some editors add unsupported parts when saving. If the layout check stops, compare manually and retain both copies.
3. Under **Reporting → Check returned accounts**, choose **Word** as the returned draft format. Supply the original preparation JSON and the edited DOCX, then choose **Compare returned draft**. Check the expected and returned wording in [the inventory example](images/word-comparison.png). The underline spans the first through last changed words. Word!P22 identifies paragraph 22 in the example. Table references use table, row and column numbers.
4. Enter an explanation and select **Download Word differences** for the Excel list. Select **Save accounts check** to retain a workpaper. Repeat with the same inputs to confirm the explanation carries forward. Compare again using the original unchanged Word file. Expect zero differences and one item no longer seen. Save again.
5. In **Workpapers**, open the returned Word check, conclude and submit for independent review. Have a second auditor recheck both copies before approving the submitted revision. Inspect **Returned accounts** in the Excel evidence pack.

The [workpaper](../specifications/README.md#returned-accounts-checks) keeps the comparison separate from Excel returns. Retain the originals independently. A different baseline starts a new comparison. Review rendering, missing disclosures, signed reports and the [input limits](../deployment/HARDENING.md#returned-word-drafts) separately.

## 0.67–0.69 · Disclosure reassessment

1. Complete the [Word retest](#066--returned-word-drafts). In **Report → Reporting → Financial statement preparation**, resume the original **Preparation.json** as the accounts preparer. Expand **Disclosure review** and complete the [AU-1 assessment](#055--australian-disclosure-assessment).
2. Link **Inventory and impairment** to Note 3. Under **Returned draft reassessment**, expand **Inspect returned changes**. Read the earlier July sale wording, its explanation and the correction in the original documents. A clean retest can still affect a disclosure. [View the example](images/reassessment.png).
3. Check each Word and Excel return for this template and report revision. Resolve conflicts, explain open differences and obtain independent review of each check. The note links are suggestions. Choose a **Primary topic**, explain the disclosure effect and consider any other affected topics. Save the disclosure draft.
4. In **Workpapers**, conclude and submit the disclosure review. A reviewer separate from the accounts preparer, disclosure author and submitter should check the evidence and approve the exact revision. Inspect **Disclosure returns** in the Excel evidence pack for the references and conclusions.
5. As the original accounts preparer resume the same preparation file and **Download draft accounts**. Keep **Draft checks.json** separately. Under **Check draft copies** select it and all five listed files together, including **disclosures.json**. This compares the files with the receipt and checks the approval against the open engagement.
6. Save a new Word or Excel comparison. Expect **Reassess** and try the old receipt again. The previous assessment remains in history. Review the return and reassess the checklist before exporting another reviewed pack.

Before a checklist exists, a preliminary draft uses the [four-file check](#065--draft-export-checks). A match cannot establish authorship or completeness. Check the applicable framework, omissions, rendering and [handling requirements](../deployment/HARDENING.md#disclosure-reassessment) independently.

## 0.70–0.79 · Cycle follow-up

Use a fictional engagement. Work offline under **Analyse → Analytics → Cycle testing**.

1. Under **Load cycle job** select [purchase-join.json](../examples/purchase-join.json). Inspect **Map listing B**. The example maps six reordered columns, including Day as DD/MM/YYYY and AUD as amount. To create a mapping yourself choose **Join a second CSV listing**, read each set of headings and inspect the first data row beside the selected fields.
2. Choose [purchase-settlements.csv](../examples/purchase-settlements.csv) as **Listing B CSV**. Use [purchases.csv](../examples/purchases.csv) under **Run cycle CSV**. The [ageing dashboard](images/cycle-dashboard.png) should show nine records, two groups, AUD 240 net and AUD 10 open. Compare the original exports with the counts and totals. Check for duplicated or overlapping inputs.
3. Select an age band to filter the table. Select it again to clear. Inspect the source records using the **Lines** button on a group. **Totals by party** allows searching and paging across all parties.
4. Expand **Follow-up**. The [first item](images/cycle-follow-up.png) shows the order and invoice in A, then receipt B2 and payment B3. Escalate P02 for the AUD 10 shortfall. Enter a reference or choose a file to calculate its SHA-256 locally. Retain that file yourself. Record a short reason and select **Record response**. For the sequence gap inspect the invoices either side of number 2. For the sample inspect both P01 payments. The follow-up list always includes every finding and sampled group even when the table is filtered.
5. **Download follow-up** after recording responses, including before leaving this view or rerunning with new inputs. Also **Export local job** and **Export cycle results**. Rerun the same job and exact input files in a fresh profile, then **Resume follow-up** before entering new responses. A changed input, rule or sample stops restoration. The response file itself is editable. Check it against a separately retained workpaper before relying on it.
6. After every item has a response, **Save findings draft** records the counts and fingerprints. **Save routine draft** saves settings and counts without the responses. Neither action approves the work or attaches the CSV files. Keep the underlying files and [repeat the checks](ANALYTICS.md#verify-cycle-responses) before review. Address escalations separately.

Try [sales.csv](../examples/sales.csv) or [payroll.csv](../examples/payroll.csv) in a fresh view with the corresponding business cycle and the 30 June 2026 cutoff. S02 has an invoice before dispatch even though the total is settled. Staff B has AUD 10 more gross pay than approved and net pay differs from the recalculation.

## 0.80–0.89 · Weekly planning

1. Restore [the fictional firm](../examples/firm.json) in an empty local profile using **Review → Firm quality → Workspace**. Follow the [firm quality guide](GUIDE.md#firm-quality-management). Keep the staff register separate from individual engagement files.
2. In **Staffing → Schedule staff**, book Robin Chen for Workshop from 6 to 10 July 2026. Enter 40 budget hours, 41.01 actual hours, an AUD 101.50 hourly rate and **Proceed**. Record the training checks, tenure and firm limit. For the same dates add Fieldwork as **Pending** with 10 budget hours, 2.50 actual hours and an AUD 33.33 rate.
3. Choose 6 July 2026 under **Seven days from**. With a capacity of 38 hours, Robin is [overbooked by 12 hours](images/staffing.png). Inspect the daily distribution and both allocations. Compare the two jobs. Workshop exceeds its indicative budget by AUD 102.52. The median of the two hours-used percentages is 63.77%.
4. Use **Only allocations to check**. Look for overlapping dates, pending decisions, excess hours, rotation limits and independence coverage. Open the confirmation and system records before making decisions. A confirmation must be current today, refer to the current system and cover the allocation through its last day. A confirmation expiring on that day needs attention. Check overdue quality actions and reassess an earlier evaluation if the register changed.
5. Under **Workspace → Export firm Excel**, compare **Planning basis**, **Weekly capacity**, **Allocation checks**, **Job comparison** and **Allocations**. The view settings are temporary. **Back up firm** retains the journal. Choose the same dates and capacity when replaying it.

The weekly limit is adjustable from 0.01 to 168 hours per person. The initial 38 hours are an example. Budgets use hundredths of an hour across the assignment's weekdays. Earlier weekdays receive any remainder. A weekend-only assignment places all hours on its first day. Pending and Proceed both reserve hours. Declined and conflicting bookings stay out of totals. Resolve conflicts before relying on the figures. Actual hours are recorded for the whole assignment. No timesheet, leave or holiday calendar is inferred.

Job totals use exact job references across the register. Each assignment's budget and actual hours are multiplied separately by its hourly rate, rounding half up to cents before addition. Hours used means actual hours divided by budget hours as a percentage, rounded half up to two decimals. The internal median uses these displayed percentages. Compare scope and progress before interpreting this benchmark. The software cannot determine independence, approve staffing or calculate payroll.

## Specialist replay

Use a separate synthetic engagement for each exercise. In **Plan → Planning → Specialist programmes**, select a practice area and load its example. The second row in each example needs attention.

| Practice | Example | Expected | Observed | Difference |
| --- | --- | ---: | ---: | ---: |
| SMSF | [Pension minimum](../examples/specialist.csv) | 6,000.00 | 5,500.00 | −500.00 |
| Review engagement | [Expectation](../examples/specialist-review.csv) | 1,000.00 | 930.00 | −70.00 |
| Agreed-upon procedures | [Recomputation](../examples/specialist-agreed.csv) | 33.00 | 33.50 | +0.50 |
| Internal audit | [Minimum passes](../examples/specialist-controls.csv) | 23 | 22 | −1 |
| Sustainability | [Activity and factor](../examples/specialist-emissions.csv) | 336.08 | 335.00 | −1.08 |

1. Use **Observation set** or **Find reference**. The example [FUND02](images/specialist.png) multiplies 150,000 by a supplied fraction of 0.04. Determine eligibility, period, rate, rounding and reporting obligations independently. The example rates are fictional.
2. Record the practice-specific assessment, criteria, units, response, owner and due date. For every flagged reference choose **Explained** or **Escalated**, enter a supporting reference and next action, then **Record observation**. Choose **Save specialist results** to persist the work. An incomplete draft can be continued later. Escalated items still require follow-up outside this check.
3. In **Workpapers**, inspect **Specialist evidence**, conclude and submit. Have a different auditor inspect the actual evidence and load the exact original CSV or XLSX. A different file stops the replay. Document review extent and outcome, then choose **Approve specialist revision**.
4. Return to **Specialist programmes** for **Export reviewed observations**. Compare the Word exercise with the Excel evidence pack's **Specialist schedules**, **Specialist observations** and **Specialist reviews**. The review records a replay against one revision. Assess the method, sufficiency of evidence and reporting separately.
5. Save a copy with FUND02 changed to 6000. Use **Continue or retest schedule** on the original workpaper and load the replacement listing. Inspect the new result. Save a new draft. Earlier responses and approvals remain in history. Obtain fresh review even when no differences remain.

Use up to 5,000 observations in the [specified layout](../specifications/README.md#specialist-assessments). Keep the original files separately and follow [specialist handling precautions](../deployment/HARDENING.md#staffing-and-specialist-schedules). These are teaching exercises. No statutory form, compliance opinion, assurance report or lodgement is generated.

## Local research and Excel handoff

1. Open **Analyse → Research** and search the synthetic engagement for Northline. Select a source to check its page. **Export research worksheet** works with no model installed. Open the unencrypted workbook and compare its passages with the PDFs. The rows include the question, file, page, passage and space for follow-up. Retain the source separately. The workbook is a snapshot and has no link back into engagement records.
2. Only on an approved, network-isolated machine, use **Optional local model** with a trusted, already running Ollama model and its exact name. Check the [offline runtime precautions](../deployment/HARDENING.md#research-and-training). Select **Evidence question** or **Disclosure follow-up**. **Ask local model** sends your last search text and up to five displayed passages to the local service. **Suggest document type** sends just the selected passage.
3. Open the cited page for each suggestion. The app checks that each quotation occurs in its numbered passage. The passage may contain extracted fields. Inspect the original image and evaluate any unsupported interpretation independently. An empty answer requests manual inspection. One invalid citation suppresses the entire response. Export again to include unverified notes and quotes. Neither action can approve evidence, assess compliance or change a workpaper.

The browser test in `test/research.py` uses simulated responses. No hardware, model licence, model accuracy or inference speed has been validated. Keep the experimental classifier and training-data work [deferred](CLASSIFIER.md).

## Offline training

Choose **Settings → Start synthetic training** for an in-memory workshop. Use **Download offline training** for the separate self-contained file. Work through the three skill areas and try the [inventory exercise](images/training.png). The downloaded file can remember completed practice with explicit consent where the browser supports local file storage. See the [rubric and review schedule](TRAINING.md). Reopen the same file using the same browser profile. Close the file to retain opted-in progress or choose **Exit and erase** to remove it.

Training and assessment records are separate. No exercise result satisfies an [independent assessment](PRACTICE.md#production-decision-evidence).
