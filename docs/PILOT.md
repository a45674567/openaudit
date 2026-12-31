# OpenAudit 0.36 · Synthetic evaluation guide

For current extraction, matching and workbook behaviour use [the 0.39 guide](EVIDENCE.md). This earlier release combines desktop distribution tooling with early features from the later roadmap. The application is experimental. Keep it separate from firm production systems. Use generated documents, fictional identities and dummy engagements only.

## Walkthrough

1. Open the synthetic sample. Press **Ctrl K** or **⌘ K** to search sections, transaction details, current workpaper titles, risks, notes and invoice names. Use Settings to change or disable the shortcut. The first 50 matches are shown. Search is local to the active engagement. Risk results open the register.
2. In **Import**, load a single-header CSV or XLSX of transactions. Choose a Xero, MYOB or QuickBooks heading preset under Map columns. Inspect every column, verify AUD and reconcile gross amounts, credits and rejected lines. Each row represents a transaction. The presets do not collapse line-level exports or access an accounting service. Missing currency defaults to AUD.
3. Import synthetic PDFs. The first ten pages are inspected for text. Image-only pages among the first three also use local English OCR. The lowest OCR page confidence is an engine estimate. Type hints and match scores can be wrong. Check each source and manually mark a region. In **Documents**, compare two invoices and use the star to remember a page for the lifetime of a read-only viewer. The original PDF is unchanged.
4. In **Workbench**, expand the score. The panel shows combined pinned amounts including the current PDF, the signed residual and up to five two-document alternatives sharing supplier and currency. Choosing a pair replaces pins only. Inspect the sources and explain differences, credits, partial payments or split allocations before recording a decision. Use the [offline allocation schedule](../analytics/ALLOCATIONS.md) to reconcile signed amounts across a snapshot. Pins do not reserve invoice amounts across other transactions. Never infer a correct allocation from matching totals alone. Use the range control in the transaction footer to resize the panes on wide screens.
5. In **Review**, add a comment, then open it to reply, escalate, record clearance or reopen. These are advisory notes on the transaction. The latest status uses event order and can be affected by clock differences. Read all replies. Independent approval remains a separate action. Offline conflicts display authors, amounts through the evidence view, reasons and document names. Select a starting set of links, inspect them and explain the resolution.
6. In **Analytics**, inspect supplier groups and download the full JSON listing of group membership. The checks cover repeated invoice references, same-day suppliers and opposite amounts. Suffix normalisation may conflate unrelated names. Monthly movements total accepted transactions and compare adjacent populated periods.
7. Import a ledger. The original checks remain separate from **journal review**. Optional CSV columns are posting_time, privileged and bank_reference. Times outside 07:00 to before 20:00 use the supplied local clock. Privileged means yes, true or 1. A repeated non-empty reference can arise within a legitimate journal. A reversal candidate has opposite amounts on the same account in a different journal 1–31 days earlier. Export all tables for the full population, rules and parameters. Rejected entries are excluded from accepted-row tests and must be reconciled separately.
8. Use **Australian reconciliation draft** to record ledger and external amounts for GST/BAS, PAYG, superannuation or financial statement tie-outs. Enter the source references and investigate the difference. In **Statement tie-out · XBRL**, select a synthetic UTF-8 instance up to 5 MB. The local parser reads simple top-level AUD facts with supported decimals, a referenced period and entity. It skips non-AUD, unsupported and nested facts. The draft retains context, concept, amount and file digest. Keep the original separately. There is no taxonomy retrieval, dimensional validation, complete XBRL validation or tax calculation.
9. Under **Sampling**, use the discovery planner for simple random sampling without replacement. Given N records, at least D exceptions and a probability goal, the smallest n satisfies C(N−n,D)/C(N,D) ≤ 1−goal. This is an exact finite population calculation. It assumes complete coverage and detection of a selected exception. It does not quantify misstatement or establish an appropriate audit sample. Record the rationale before drawing.
10. **Completion → Engagement dashboard** shows pending transactions, conflicts and unreviewed papers by owner. Start industry prompts for SMEs, charities or associations and tailor them. **Workpapers** supports up to five temporary editor tabs. Save before leaving the section or closing a tab. On connected workspaces, **Requests** flags overdue items and prepares a reminder for manual review. Nothing is sent automatically.
11. **Engagements → Roll forward standalone engagement** creates an independent period with new identifiers, current workpaper titles, standards and procedures. Assign owners and reassess risks and assertions, including the editor's default rating. Results, evidence, sign-offs, adjustments and prior balances stay behind. The source must have no unresolved revision conflicts. Firm replicas are excluded to avoid creating an ungoverned local copy.
12. **Export** the Excel pack. Extract it before following Testing → Source links → Evidence. A separate [Excel add-in source module](../excel/README.md) supports navigation and recalculation in a disposable workbook. Normal exports contain no macros. Use the regular portable export for compatibility or explicitly choose [Verified portable 2.0](../specifications/README.md) for the human-readable integrity inventory.

## Operator checks

- [Download verification, publisher signing, staging and rollback](../deployment/SIGNING.md)
- [Server authentication, sessions and offline controls](../deployment/HARDENING.md)
- [Scheduled backup and isolated restoration](../deployment/RECOVERY.md)
- [Archive recovery and reader interoperability](../specifications/README.md)

Run `npm test`, `npm run build`, `python test/interop.py`, `python test/projections.py`, `python test/discovery.py`, `python test/update.py` and `python test/snapshot.py`. With the production build on loopback port 4173 use `python test/pilot.py` and `python test/review_tools.py` with Playwright, Chromium and openpyxl. The update unit test substitutes the verifier to test policy and failure handling. Release CI separately runs real Cosign verification.

## Repeatable local benchmarks

With the built app on loopback port 4173, Playwright, Chromium, Pillow and DejaVu Sans available, run `python test/ocr_benchmark.py new-results`. It creates a new directory with nine generated image-only invoices and credit documents, disables browser networking after the application loads and compares four fields exported in the 2.0 snapshot against the generated labels. Inspect ocr-results.json for each result. A failed comparison exits nonzero. This test covers invoice number, date, currency and signed total. It gives no estimate of accuracy on real layouts or individual line items.

After installing `analytics/requirements.txt` in a virtual environment, run `python analytics/benchmark.py` to exercise a million generated ledger rows. It checks counts, debit and credit totals and sample size in the Python pipeline. The in-browser engine has separate memory and timing limits.

## Remaining acceptance work

| Area | Remaining before production |
| --- | --- |
| Distribution | Protected certificate run, fresh quarantined macOS download, trusted Windows installation, offline update trial, managed installer deployment and rollback rehearsal |
| Storage and sync | Cross-device edit reservations and administration, device revocation exercises, operational PostgreSQL archive chain and point-in-time restoration, immutable off-site retention and large population performance trials |
| Evidence and spreadsheets | Human-labelled OCR and table extraction benchmark, shared allocation reservations, signed Excel add-in certification, live refresh and desktop multi-monitor checks |
| Data and reporting | Native online vendor APIs only after credential review, full XBRL and disclosure checks, validated tax schedules, prior-year balances and permanent file policies |
| Engagements | Firm-managed rollover, cross-engagement staffing and scheduling, controlled reminders, review authority and escalation policy, accessible keyboard and screen-reader trials |
| Quality | Independent audit methodology and numerical validation, penetration test, privacy assessment, WCAG 2.2 AA assessment and restore exercise on firm infrastructure |

No software release or passing test grants approval for real engagements.
