# Testing and verification

Run these checks from the repository root with synthetic records only.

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
- See [format notes](../specifications/README.md). Original code is Apache-2.0. DuckDB, Apache Arrow, parquet-wasm, JOSE, PDF.js, ExcelJS, Tesseract.js, Dexie, React, Lucide, Inter and other third-party work retain their own terms. See the generated third-party.txt, fonts and wasm licences in the build. Review transitive licences and OCR weights independently before distributing binaries.

## Validate portable snapshots

Run `npm run validate -- engagement.audit` to check an archive without opening the UI. The Node.js validator uses the same schema, fingerprint and link checks as the importer. By default it checks integrity only. Add `--standards` to run the documentation checks. Regenerate the event schema with `node schema.mjs` after model changes.
