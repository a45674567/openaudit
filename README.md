<p align="center">
  <img src="src-tauri/icons/128x128.png" width="112" height="112" alt="OpenAudit engraved owl on charcoal">
</p>

<h1 align="center">OpenAudit</h1>

<p align="center"><strong>Trace a transaction from the invoice to the audit file.</strong><br>
A local-first evidence workbench for Australian external auditors.</p>

<p align="center">
  <a href="#downloads">Downloads</a> ·
  <a href="#try-the-workbench">Try the workbench</a> ·
  <a href="#build-from-source">Build from source</a> ·
  <a href="docs/README.md">Guides</a> ·
  <a href="ROADMAP.md">Roadmap</a>
</p>

<p align="center">
  <a href="https://github.com/a45674567/openaudit/actions/workflows/build.yml"><img alt="Test and build on main" src="https://github.com/a45674567/openaudit/actions/workflows/build.yml/badge.svg?branch=main"></a>
  <a href="LICENSE"><img alt="Apache 2.0 licence" src="https://img.shields.io/badge/license-Apache_2.0-157347"></a>
</p>

> **Synthetic data only.** OpenAudit is an evaluation build. Keep client records out of it. Independent security and professional assessments are outstanding.

[![The workbench shows a synthetic Northline transaction beside the invoice and highlights the matching AUD 4,850 total](docs/images/evidence.png)](docs/images/evidence.png)

## Try the workbench

OpenAudit starts with a fictional engagement. Select **Northline** and compare the highlighted **$4,850.00** with the listing. Use the thumbnails to switch invoices. The **Match inspector** shows which fields agree and where to look again. Open the score for the rule weights, then accept the match or flag it with a reason.

Switch between **Plan**, **Evidence**, **Analyse**, **Workpapers**, **Report** and **Review** across the top. Each tab brings its tools to the top of the left panel. The right panel shows the match or [engagement details](docs/images/analysis.png).

The [studio workspace](docs/WORKFLOWS.md#studio-workspace) opens in **Charcoal**. Under **Settings → Appearance**, choose [Light](docs/images/light.png) or **Follow system** if you prefer.

Choose **Export → Excel evidence pack**. Extract the ZIP and keep the evidence folder beside the workbook so the links work. To try a second review, follow the [engagement guide](docs/GUIDE.md#try-the-workflow).

[Performance and upgrade guide](docs/PERFORMANCE.md) covers offline updates, large invoice lists, reusable ledger sessions and optional Apple Vision OCR. Back up your synthetic workspace before upgrading.

## Inside an engagement

| Workflow | Preview |
| --- | --- |
| **Test a population**<br>Compare orders, receipts, invoices and payments. Inspect a flagged transaction, save the settings and [replay the test](docs/WORKFLOWS.md#replay-an-analytics-job). | [![Cycle testing with a flagged purchase](docs/images/cycle.png)](docs/images/cycle.png) |
| **Follow up an exception**<br>Join a [second listing](docs/WORKFLOWS.md#070079--cycle-follow-up), trace a short payment and record evidence. Repeat the job offline and verify the saved responses. | [![Reviewing the AUD 10 difference across two source listings](docs/images/cycle-follow-up.png)](docs/images/cycle-follow-up.png) |
| **Follow a balance**<br>Trace inventory to its [statement note](docs/WORKFLOWS.md#053--linked-statement-notes) and [check the Word, Excel and JSON copies](docs/WORKFLOWS.md#065--draft-export-checks). Check [comparatives](docs/WORKFLOWS.md#062--prior-year-comparatives) against a separate prior-year file and [replay the reconciliation for review](docs/WORKFLOWS.md#064--comparative-review). | [![Inventory note and supporting account movements](docs/images/inventory-note.png)](docs/images/inventory-note.png) |
| **Review returned wording**<br>Find a change in [a returned Word draft](docs/WORKFLOWS.md#066--returned-word-drafts), record an explanation and retest the corrected note. | [![Word comparison of the July sale explanation in Note 3](docs/images/word-comparison.png)](docs/images/word-comparison.png) |
| **Reassess a disclosure**<br>Trace a corrected inventory note to the [returned draft and its approval](docs/WORKFLOWS.md#067069--disclosure-reassessment). Check five files against the reviewed checklist and see when a retest reopens it. | [![Reassessment of the corrected July sale wording for Note 3](docs/images/reassessment.png)](docs/images/reassessment.png) |
| **Practise a case**<br>Work through fictional sales and inventory questions in the [offline workshop](docs/TRAINING.md). Revisit gaps without touching engagement files. | [![Inventory practice question](docs/images/training.png)](docs/images/training.png) |
| **Research a question**<br>[Export search results to Excel](docs/WORKFLOWS.md#local-research-and-excel-handoff) or inspect an optional offline model's quotation on the original page. | [![Simulated suggestion with a source link](docs/images/research.png)](docs/images/research.png) |
| **Plan a week**<br>Compare confirmed and provisional hours, flag an [overbooked team member](docs/WORKFLOWS.md#080089--weekly-planning) and check current assignments against the independence register. | [![Weekly staffing and overbooking in the synthetic firm](docs/images/staffing.png)](docs/images/staffing.png) |
| **Review a specialist schedule**<br>Trace an [SMSF pension shortfall](docs/WORKFLOWS.md#specialist-replay) to the original listing, record an escalation and reperform the calculation before review. | [![The synthetic AUD 500 shortfall and supporting reference](docs/images/specialist.png)](docs/images/specialist.png) |
| **Review the group**<br>Compare translated components and eliminations across [four statements](docs/WORKFLOWS.md#057--comparative-group-statements). A changed component return reopens the group on sync. | [![Comparative group statements with source accounts](docs/images/statements.png)](docs/images/statements.png) |
| **Check returned figures**<br>Compare both annual periods of a [training XBRL file](docs/WORKFLOWS.md#060--digital-statement-comparison) against reviewed amounts. Save the differences, [retest and obtain independent review](docs/WORKFLOWS.md#061--digital-workpaper-review). | [![A single changed amount among 44 digital facts](docs/images/digital.png)](docs/images/digital.png) |

Work offline in the desktop app or browser. For team exercises, [host a firm server](deployment/README.md) with SQLite or PostgreSQL. Each device holds a local copy. Reconnect to exchange revisions and review conflicts. Export an encrypted backup before clearing a profile or upgrading.

## Downloads

[GitHub Releases](https://github.com/a45674567/openaudit/releases) contains evaluation builds, checksums, detached signatures, third-party notices and an optional Excel add-in.

| Platform | Package | Interface |
| --- | --- | --- |
| macOS on Apple silicon | App bundle in a ZIP | SwiftUI sidebar and WebKit |
| Windows x64 | NSIS installer | Fluent 2 and WebView2 |
| Debian Linux amd64 | DEB package | GNOME-inspired controls and WebKitGTK |

[Verify the package](deployment/SIGNING.md) before opening it. Apple notarisation and Windows Authenticode are pending. The optional Excel add-in is unsigned.

## Build from source

Install Node.js 24 and run these commands in the repository root.

```sh
npm ci
npm run build
npm start
```

Open [127.0.0.1:4173](http://127.0.0.1:4173) in a recent Chromium browser. In **Local workspace**, wait for **App ready for offline use** before disconnecting. The production build includes the OCR files.

Run `npm test` for the automated suite. To build a desktop package, install the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) and run `npm run tauri -- build`. See the [setup guide](docs/SETUP.md) for platform details.

## Documentation

- [All guides](docs/README.md) · [Synthetic exercises](docs/WORKFLOWS.md) · [Release history](docs/HISTORY.md)
- [Audit procedures](docs/GUIDE.md) · [Australian standards checks and judgement](docs/STANDARDS.md)
- [Portable audit files](specifications/README.md) · [Excel integration](excel/README.md)
- [Firm access controls](deployment/HARDENING.md) · [Backup and recovery](deployment/RECOVERY.md)
- [Engineering and tests](docs/TESTING.md) · [Roadmap and outstanding validation](ROADMAP.md)

## Repository layout

| Directory | Contents |
| --- | --- |
| [src](src/) | React workspace, audit rules and portable file readers |
| [src-tauri](src-tauri/) | Rust desktop shell, native macOS controls and icons |
| [server](server/) | Firm access, storage, sync and client requests |
| [analytics](analytics/) · [examples](examples/) | Local ledger tools and synthetic inputs |
| [scripts](scripts/) · [test](test/) | Build tooling and cross-platform checks |

## License

OpenAudit is licensed under [Apache 2.0](LICENSE). Bundled dependencies retain their own terms. The build collects their notices in `dist/third-party.txt`.
