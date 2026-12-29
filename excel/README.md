# OpenAudit Excel add-in · 0.42

The regular Excel evidence pack is a macro-free XLSX with local PDF links. Extract the entire pack and keep its evidence folder beside the workbook. Excel for the web does not run VBA. The desktop OpenAudit application on Linux can exchange XLSX files without the add-in.

## Optional native add-in

The separate Excel ZIP contains OpenAudit.xlam and reviewable source. It is an experimental unsigned VBA add-in for desktop Excel. Use synthetic data only. Verify the release and review the source with the administrator responsible for Office policy. If permitted, use Excel's add-in manager to browse to OpenAudit.xlam. On Windows this is under File → Options → Add-ins → Manage Excel Add-ins. On Mac use Tools → Excel Add-ins. Never weaken macro policy, remove a security block or add a trusted location for a download. Keep the workbook macro-free. Disable the add-in in the same manager when finished.

- Select a Testing row and use **OpenAudit → Find evidence**. Use **Back to transaction** on Evidence. These commands look up the transaction ID and do not launch external links. The Evidence PDF and highlighted excerpt links remain available directly in the sheet.
- In a disposable copy, `=OpenAuditSource(A2,1)` on Testing shows the first filename and digest for the selected transaction. Change the index for more links. A missing reference returns #N/A. This reads the caller's workbook and does not verify PDF bytes.
- **Edit draft results** selects the first editable cell on Updates. **Check formulas** checks the expected formula and IDs and looks for formulas in the draft text columns. It does not certify workbook security or evaluate financial calculations.

## Round trip with or without the add-in

1. Save an unsubmitted workpaper in OpenAudit. Export **Excel evidence pack**. Extract the ZIP and open Working paper.xlsx.
2. On **Updates**, edit only the blue Results and Conclusion cells as plain text. Blanks clear previous text. Keep all IDs, headings, check formulas and rows in place. Save as XLSX.
3. Select **Import → Excel workpaper updates**. Inspect the before and after text, including deletions. Apply the changes once to create new draft revisions. Export a fresh pack to refresh links and draft revision IDs.

The importer validates G against the generated COUNTA formula for each row, ignores cached formula answers, and checks the exact set of current editable revisions, engagement, titles and plain-text edits. It does not execute Excel formulas. It accepts no changes from other sheets. It does not grant review, alter evidence or establish authorship of an offline file. The local actor records the import. The original revision, imported workbook SHA-256 and sheet row support follow-up. Retain the original workbook separately. Only use trusted exports. Limits are 10 MB compressed, 64 MB declared expanded content and 2,500 ZIP entries.

## Build and acceptance

From the source checkout, use a fresh Python 3.12 virtual environment with `python -m pip install -r excel/requirements.txt` and `python excel/build.py -o Excel.zip`. The builder uses the MIT-licensed MS-OVBA tool and a literal block writer, checks the four ribbon bindings and reads back all embedded modules with Oletools. It fails if the VBA source differs. See NOTICE.md.

Packaging and offline workbook tests do not establish desktop Excel compatibility. Before distribution within a firm, test the ribbon, VBA compilation, missing and multiple links, formula recalculation, a stale draft and disabled macros on the intended Windows and macOS Office builds.

## Reviewed balances

In Reporting → Balance trail, choose Refresh Excel balances for a new macro-free workbook. The **Linked balances** sheet includes signed AUD text, source and journal revision IDs, reviewer names and the trial hash. With the optional add-in installed, use `=OpenAuditBalance(B2,D2)` on that sheet or pass TRUE for the third argument for the comparative. Missing, ambiguous or formula-valued results return #N/A. This lookup reads cached text in the caller workbook. It cannot check server freshness. Re-export to refresh and use the draft exchange to check stale or edited rows. Desktop Excel and Word verification is outstanding.

The Word schedule uses DOCVARIABLE fields and cached AUD values for each period. Fields refer to local document settings and can be updated within Word. To incorporate a revised reconciliation, regenerate the document in OpenAudit. The document makes no network request and has no automatic connection to the firm server.

## Referencing a separate balance workbook

Open a freshly validated Linked balances.xlsx in the same desktop Excel session. In a separate working sheet copy the engagement ID to A2, account code as text to D2 and exact Sources value to K2. Try `=OpenAuditLiveBalance("Linked balances.xlsx",A2,K2,D2)`. Supply TRUE as the fifth argument for the comparative amount. The volatile function returns decimal text on recalculation or #N/A if the lookup fails. It only reads an already open workbook. It cannot see changes inside OpenAudit or authenticate an export. After changes, re-export and use **Reporting → Balance trail → Validate balance workbook** before refreshing the references. Native Excel acceptance testing is outstanding.
