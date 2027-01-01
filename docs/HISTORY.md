# Release history

This log covers changes since version 0.25. See [GitHub Releases](https://github.com/a45674567/openaudit/releases) for the exact changes and downloads by version.

## 0.100–0.105 · Performance engineering

[Version 0.105.0](PERFORMANCE.md) combines evidence reuse, scoped local data, deferred workflow loading, reusable ledger analysis, macOS previews and background exports. Back up existing workspaces before the local storage upgrade.

## 0.90–0.99 · Training and evaluation

Practise risk, sampling and evidence in a [standalone exercise](TRAINING.md) with two final cases. [Research](WORKFLOWS.md#local-research-and-excel-handoff) adds a local worksheet and checks quoted passages before showing optional model notes. Prepare an [independent review packet](PRACTICE.md#production-decision-evidence) bound to the tested commit. All decisions start pending.

## 0.80–0.89 · Staffing and specialist review

[Weekly staffing](WORKFLOWS.md#080089--weekly-planning) separates booked and pending hours, highlights independence and quality concerns and compares hours and fees across active jobs. [Specialist programmes](WORKFLOWS.md#specialist-replay) now retain a response per exception. A second auditor replays the listing before approving a submitted revision. Retests keep earlier approvals in history. Back up before upgrading every replica and the server together.

## 0.70–0.79 · Cycle analytics and automation

[Cycle testing](WORKFLOWS.md#070079--cycle-follow-up) now accepts two differently structured files. Review ageing, party totals and source records. Add a repeatable random selection from the remaining groups. Record explanations or escalations with evidence references. Keep the downloaded job, results, follow-up file and original inputs together. The source installation supports [local CLI checks and scheduling](ANALYTICS.md#optional-local-scheduling).

## 0.67–0.69 · Disclosure reassessment

[Reassess returned Word and Excel drafts](WORKFLOWS.md#067069--disclosure-reassessment) together. Each conclusion links to a primary topic, a checked revision and its review. A new check reopens the assessment, including a retest with no differences. Reviewed packs add a fifth file to the receipt and the Excel evidence pack traces the links. Back up and update the server and all replicas together.

## 0.66 · Studio workspace and Word review

Six workflow tabs organise the 30 tools. The new owl icon uses an ivory engraving on a solid charcoal tile. The [workbench](WORKFLOWS.md#studio-workspace) puts suggested documents below the invoice and field differences beside it. Charcoal is the default. Choose Light or Follow system under Settings → Appearance. In Reporting, [compare a returned Word draft](WORKFLOWS.md#066--returned-word-drafts) against reviewed figures and retained wording. Record explanations, export differences and submit a retest for independent review. Back up before upgrading the firm server and replicas together.

## 0.65 · Draft export checks

Draft accounts now include a receipt for the Word, Excel and two JSON files. OpenAudit checks the generated content before download. Use [Check draft copies](WORKFLOWS.md#065--draft-export-checks) after extracting the files to find changes locally.

## 0.64 · Comparative review

A completed local schedule can now be referenced in Workpapers. The independent reviewer selects the original prior snapshot and schedule to repeat the calculation. Excel records the check and review history. [Try the offline handoff](WORKFLOWS.md#064--comparative-review). Update the firm server and replicas together before sharing the new records.

## 0.63 · Comparative adjustments

Document restatements and reclassifications in a separate schedule. Check each signed account and explain the affected statement lines. [Reperform the comparison](WORKFLOWS.md#063--comparative-adjustments) from the retained files or inspect the Excel export. The engagement format is unchanged.

## 0.62 · Prior-year comparatives

In Reporting, compare each comparative line and account with the preceding annual engagement. Check differences, mapping changes and missing items. Search the results and export the full comparison without importing the previous engagement. [Try the two-year exercise](WORKFLOWS.md#062--prior-year-comparatives).

## 0.61 · Digital workpaper review (included in 0.62)

Save a synthetic XBRL comparison as a draft, explain differences and retest against the same reviewed statements. A new revision needs fresh review. The Excel evidence pack records the complete comparison history. [Try the exercise](WORKFLOWS.md#061--digital-workpaper-review).

## 0.60.1 · Repository and application icon

A new ledger icon identifies OpenAudit across desktop and browser. The [documentation index](README.md) links the engagement guide, server setup, historical upgrades and test instructions. Server modules and build scripts now live in their own directories. The command-line entry points and portable audit format are unchanged.

## 0.60 · Digital statement comparison

Under **Reporting → Financial statement preparation → Check returned XBRL**, select the original training schema and a returned instance. Compare both periods against reviewed statement lines and download a complete JSON record of values, differences and file fingerprints. [Try the synthetic exercise](WORKFLOWS.md#060--digital-statement-comparison) offline. This check supports OpenAudit training exports only. No external taxonomy, lodgement or sign-off is involved.

## 0.59 · Component reassessment

In **Group audit**, check the last successful comparison of each linked return on the firm server. If a source changes, the next group sync names the components needing review and opens a draft. The earlier balances and approvals stay in history. See **Component returns** in the Excel evidence pack and [try the offline reassessment exercise](WORKFLOWS.md#059--component-reassessment). Upgrade clients and the server together. Offline and portable copies cannot check the latest component file.

## 0.58 · Restricted component workspaces

Assign each component a separate synthetic file and a team. A manager with explicit access to both files can issue instructions and retrieve the current, independently reviewed AUD trial. Component staff can work offline within their grant. [Configure assignments](../deployment/HARDENING.md#component-assignments), then [try the two-profile exercise](WORKFLOWS.md#058--restricted-component-workspaces). The group import is a snapshot. Recheck it against the source before using it.

## 0.57 · Comparative group statements

Open **Group audit → Prepare group trial balance → Comparative statements**. Compare translated components, eliminations and consolidated figures across four statements for two periods. Trace mapped captions back to accounts and journals. [Try the synthetic exercise](WORKFLOWS.md#057--comparative-group-statements) with [the listing](../examples/group-report.csv), [separate trial](../examples/group-comparatives.csv), [caption map](../examples/group-captions.csv) and [movement schedule](../examples/group-flows.csv). The workpaper supports preparation and arithmetic review. The reporting and approval workflows remain separate.

## 0.56 · Group reconciliation

In **Group audit → Prepare group trial balance**, load the [AUD and NZD example](../examples/intercompany.csv) and [separate comparison trial](../examples/group-trial.csv). Check reciprocal balances after elimination, inspect reserve movements and trace individual conversions. Save a replayable draft workpaper or start an unsaved group audit with the translated component trials and a separate journal. [Follow the exercise](WORKFLOWS.md#056--group-reconciliation) and [review handling limits](../deployment/HARDENING.md#group-preparation).

## 0.55 · Australian disclosure assessment

Under **Reporting → Financial statement preparation → Disclosure review**, record the period, template decision, applicable authority and reasons. Work through 21 topics for a company, charity or association. Link a numbered note, document exclusions and filter outstanding topics. Policy or note changes require reassessment before exporting a pack with a reviewed checklist. [Try the inventory exercise](WORKFLOWS.md#055--australian-disclosure-assessment), [check the reference editions](STANDARDS.md#disclosure-prompts) and [review the handling limits](../deployment/HARDENING.md#disclosure-reviews).

## 0.54 · Returned statement checks

Under **Reporting → Check returned accounts**, compare a returned Excel draft to your original Preparation.json and the reviewed figures. Trace each difference by worksheet and cell, inspect both periods, download a marked copy and retest a revised workbook. Save the check as a draft workpaper for independent review. [Try the four-difference exercise](WORKFLOWS.md#054--returned-statement-checks) and [check the file limits](../deployment/HARDENING.md#returned-workbooks). Keep both input files separately.

## 0.53 · Linked statement notes

In **Reporting → Financial statement preparation**, preview the four statements. Select a note number to inspect the account balances, journals, comparatives and movement behind that caption. Link a policy and explain the figures. Save incomplete wording locally with **Save accounts draft** before leaving Reporting. Resume against the same reviewed revision. The export includes Word, a five-sheet Excel workbook, exact JSON facts and the editable preparation file. [Try the inventory exercise](WORKFLOWS.md#053--linked-statement-notes) and read the [file handling guidance](../deployment/HARDENING.md#accounts-preparation-files).

## 0.52 · Reporting periods for firm procedures

In **Firm quality → Methodology**, specify the reporting period label, exact dates and applicable AUASB compilation references before director approval. In **Planning**, compare the dates with the engagement terms and record why the edition applies. **Completion → Australian standards checks** flags conflicting periods and outstanding plan reviews. [Try the period checks](WORKFLOWS.md#052--reporting-periods) with fictional data. Back up every workspace and update the server and clients together. Prior plans remain readable. Request a dated edition for new plans.

## 0.51 · Firm methodology editions

Under **Firm quality → Methodology**, author additional procedures for one audit area. A separate director approves the unchanged draft before export. In **Planning → Tailor audit programme → Load firm methodology**, verify the file and inspect the rules. Each engagement keeps its selected edition and needs its own review. [Try two revenue editions](WORKFLOWS.md#051--firm-methodology-editions) and [check distribution limits](../deployment/HARDENING.md#methodology-distribution).

## 0.50 · Adaptive audit programmes

In **Planning → Tailor audit programme**, choose one of 13 areas. Answer the area question and select risk factors to see which procedures they add. Explain exclusions, then complete the assessment in **Risks**. A separate auditor must approve the revision before a linked workpaper can start. [Try the offline revenue and team cash exercises](WORKFLOWS.md#050--adaptive-audit-programmes).

## 0.49 · Excel review and refresh

Under **Reporting → Balance trail**, start a macro-free Excel review. Compare an earlier workbook with the current reviewed balances and carry notes by account into a separate copy. [Try the inventory write-down](WORKFLOWS.md#049--excel-review-and-refresh) and [check the optional desktop Excel add-in](../excel/README.md#refreshing-a-reviewed-schedule). Native Excel acceptance remains open.

## 0.48 · Controlled template updates

In **Planning → Document designer**, open a saved design or load a template file. Compare the new wording with the previous workpaper, reconcile any edits and save a fresh draft. Choose **Calculation sources** to see the accounts, posted adjustments and reviewed revisions behind the preview. [Run the offline inventory exercise](WORKFLOWS.md#048--controlled-template-updates) and [check the sharing limits](../deployment/HARDENING.md#template-files) before exporting.

## 0.47 · Desktop workspaces

Open **Workspaces and shortcuts** (F1) to compare saved records in a second window. On desktop, choose a display or bring the window back after undocking. Use F6 and Shift+F6 between panes, arrow keys to browse records and Enter to open one. In the PDF viewer, **Page text and highlighting** lets you link evidence from the keyboard. [Try the offline exercise and review the testing limits](WORKFLOWS.md#047--desktop-workspaces).

## 0.46 · Portable audit files

Under **Import** or **Export**, choose **Check portable file** to inspect a synthetic archive offline. Review the event, revision and attachment counts and compare fingerprints before saving a separate verified 2.0 copy. The original compatibility export remains available. See the [walkthrough](WORKFLOWS.md#046--portable-audit-files) and [three-reader verification](../specifications/README.md#three-reader-verification).

## 0.45 · Client portal

[Run the inventory request exercise](WORKFLOWS.md#045--client-portal). Reuse title lists, discuss requests with the assigned client and require a typed acknowledgement for each submission. Inspect file hashes before accepting the entire set into evidence. Upgrade the server and all replicas together. [Review security and recovery boundaries](../deployment/HARDENING.md#client-requests).

## 0.44 · Devices and collaboration

[Try the two-profile exercise](WORKFLOWS.md#044--devices-and-collaboration). Coordinate edits using 15-minute advisory workpaper reservations, document how competing versions were reconciled, lock a local engagement and recover pending work with a replacement credential. A [designated administrator](../deployment/HARDENING.md#live-device-withdrawal) can revoke named staff credentials while the server is running. Upgrade all replicas and the server together.

## 0.43 · Binder and managed rollover

[Create the next team period](WORKFLOWS.md#043--team-rollover) from selected reviewed procedures and adjusted comparative balances. Inspect the preview before creation. Search the binder, check the source revisions and restrict changes to Permanent workpapers to managers on the firm server. Update all replicas together and [review the access boundaries](../deployment/HARDENING.md#managed-periods-and-permanent-instructions).

## 0.42 · Statement verification and financial workflows

[Run the offline evaluation](WORKFLOWS.md). Trace a synthetic inventory correction into Excel, check nested statement totals and missing captions, prepare disclosure workpapers and reimport a two-period training XBRL file. Reperform group translation and eliminations, replay cycle tests and check specialist results. Local document suggestions require an explicit request and a separately controlled offline runtime.

## 0.41 · Financial workflows

[Run the synthetic inventory case and check the roadmap](PRACTICE.md). Trace a sampled PDF through a correction, comparative lead, statement note and Excel. Try statement retesting, the binder, tailored programmes, client resubmissions, cycle checks and isolated training. Keep all replicas on the same build. Later roadmap features are prototypes.

## 0.40 · Financial analytics

[Walk through a synthetic ledger](ANALYTICS.md). Configure journal tests, compare first digits with Benford expectations and inspect rarely used account pairs. Export the rules for replay or create a draft workpaper. Check payment pairs with similar supplier and invoice references against the original transaction lines.

## 0.39 · Evidence workbench

[Try the combined 0.37–0.39 workflow](EVIDENCE.md). Reuse local PDF layouts, inspect multi-page totals and item tables, allocate payments and credits, reconcile a bank statement and import changes to draft workpapers. The separate [Excel add-in](../excel/README.md) is optional. Use matching versions on all replicas and the firm server.

## 0.36 · Synthetic pilot

See the [new walkthrough and acceptance checklist](PILOT.md). Try Ctrl or ⌘ K, the Completion dashboard, draft rollover, multiple workpaper tabs, invoice comparison, ledger review, the finite population planner and optional 2.0 export. Operator tools cover signed update staging, scheduled SQLite recovery rehearsals and exact archive recovery. The standard desktop prerelease still lacks publisher trust.

Source checkout tools include a [partial payment and credit checker](../analytics/ALLOCATIONS.md) and an isolated [PostgreSQL transaction replay drill](../deployment/RECOVERY.md#postgresql-transaction-replay-rehearsal).

## Design specifications

[0.34 · Junior auditor training](TRAINING.md) is a design for a future standalone practice environment. It adds no training action to an engagement.

[0.35 · Offline document triage](CLASSIFIER.md) describes a future synthetic benchmark. It adds no model or data collection.

## 0.33 · Browser component experiment

Read the [isolated Astryx evaluation](../experiments/astryx/README.md) and [milestone log](MILESTONES.md). The production packages continue to use the existing components. For upgrades from 0.26, back up the server and preserve offline replicas. Upgrade server and devices together before recording new contract evidence. Older readers cannot open 1.21 files.

## New in 0.32

The workbench uses clearer section headings, stronger selection and focus cues and aligned financial figures. The review workflow and native controls are unchanged. Run `python test/design.py /tmp/openaudit-design` against a built loopback server for offline visual checks.

## New in 0.31

The optional [exercise listener](../deployment/HARDENING.md#automated-access-drill) can also serve a fixed synthetic configuration marker and group repeated administrative access by minute.

## New in 0.30

An optional [isolated exercise listener](../deployment/HARDENING.md#isolated-listener) records synthetic drill events and access to a decoy administration route. It is disabled by default.

## New in 0.29

Try the opt-in [synthetic security exercises](../deployment/HARDENING.md) from Settings or Export. Opening a document stays silent.

## New in 0.28

In Litigation and claims or Laws and regulations, start or revise a register and choose **Document review**. Add a synthetic PDF, verify the paragraph, explain its audit relevance and confirm. Save the register to retain it. Use manual marking for scans. These are prompts for investigation. Upgrade the team server and every replica before using [format 1.21](../specifications/README.md).

See [milestones](MILESTONES.md) and [engineering checks](ENGINEERING.md) for reliability changes and the upstream reference register.

## New in 0.26

- [Encrypted server backups and recovery drills](../deployment/RECOVERY.md) cover online SQLite snapshots and completed PostgreSQL custom dumps. Use a separate backup key and rehearse recovery to an isolated target.
- A recovering server can require existing storage. Devices check their last acknowledged event ID before sending more work. Preserve any device that reports a history mismatch.
- [Verify release signatures](../deployment/SIGNING.md) with Cosign before opening downloads. macOS now seals the entire app bundle. Apple notarisation and Windows Authenticode are still outstanding.

## New in 0.25

**Completion → Australian standards checks** now identifies documentation gaps, recorded facts and matters requiring professional judgement. See the [AUASB reference and validation matrix](STANDARDS.md). Run `node validate.mjs --standards --json engagement.audit` for a machine-readable report.

The optional [hardened server profile](../deployment/HARDENING.md) checks the uploaded author against the authenticated account, requires server encryption, limits offline grants to 24 hours and requires an unlocked vault signal from staff clients. Use a fresh dedicated database. Run `node server.mjs --check-config` before startup.
