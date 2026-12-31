# Evidence workbench · 0.37–0.39

The three milestones ship together in 0.39.0. Use fictional engagements, identities, PDFs and bank statements only. Back up existing profiles first. Upgrade the firm server and all replicas together. Older clients may preserve extensions without enforcing their meaning.

## 0.37 · Read documents

In **Import**, expand **PDF extraction layout**. Leave Automatic selected for common invoices or enter a name and literal labels such as Issued by, Bill ref, Issued on and Gross payable. Values follow labels on the same line. Blank fields retain automatic rules. A missing custom field stays blank for investigation. The layout applies to the PDF batch and is stored with each imported PDF in that engagement. Reuse it on the next import. Previous documents retain their original settings.

In **Documents**, select the PDF and expand **Extraction**. Check the page count, warnings and the highlighted total. Classification uses English keywords for invoices, credit notes, bank statements, receipts and purchase orders. It is a hint. A positive credit-note total is treated as negative. Check the sign, currency and all totals manually. Currency defaults to AUD if absent. Mixed currencies need investigation.

The reader checks up to 50 pages per PDF, including local English OCR on up to five image-only pages. Simple tables require a quantity and amount heading, followed by a description, quantity, optional unit price and two-decimal amount on one line. The reader retains up to 300 candidate items with page and text-line numbers. It can miss wrapped rows, repeated headings or complex layouts. Line amounts retain printed signs. Verify every figure against the original. OCR text may need manual region marking.

## 0.38 · Apply invoices and reconcile cash

In **Workbench** select a transaction, choose an invoice, then **Allocate**. Pins can seed the editor. Use **Add document** to apply credits or multiple invoices. Use **Include another transaction** to split a document across payments. Enter signed AUD amounts. Each transaction must balance to the cent. Explain the decision before saving. Up to 100 lines can be saved together. Saving replaces the links for each displayed transaction and creates new decision revisions. Removing the last line for one payment leaves that payment outside the change. Flag an existing match to withdraw it for investigation.

Try a $100 invoice. Allocate $40 to the first payment and $60 to the second. Add a −$10 credit to the second payment. The transactions should be $40 and $50. Both documents should have zero remaining.

**Analytics → Allocated invoices** lists current uses and remaining amounts. Ordinary whole-invoice matches consume the full document value. Identical bytes share a limit. Different scans can still represent one invoice. Offline devices can independently commit over the same limit. After sync, conflicts block clearance. Inspect both payments, resolve competing decision revisions first and correct the splits. There is no live balance reservation.

**Analytics → Bank reconciliation** takes up to 2,000 CSV or first-sheet XLSX lines. Use signed amounts with positive deposits and negative withdrawals. Optional Currency must be AUD.

```csv
Date,Reference,Amount,Currency
2026-05-08,P901,-40.00,AUD
2026-05-09,P902,-50.00,AUD
```

Choose the purchase withdrawal convention or same signs. Unique reference-to-invoice, date and signed amount matches are proposed. Changing the convention resets proposals. Expand a bank line to change the selected transactions or combine several rows. Each listing row can appear on one bank line only. Enter opening and closing balances and investigate any difference. Saving records an ASA 500 draft, including outstanding counts, source digest and statement assignments. The source statement itself stays outside the file. Keep it separately. A balanced statement alone does not establish completeness.

## 0.39 · Exchange workpapers

Use **Export → Excel evidence pack**. The workbook adds Invoice items, Allocations, Bank reconciliation and Updates when applicable. Use Testing → Source links → Evidence. Keep the extracted evidence directory beside the workbook. Only editable drafts appear in Updates. Edit Results and Conclusion there. Import the saved XLSX from **Import → Excel workpaper updates**, compare both versions and apply the changes to create drafts. Re-export before the next exchange. This is a manual offline round trip.

The optional [native Excel add-in](../excel/README.md) provides ribbon commands for evidence navigation and formula checks. The ordinary export and import work without macros.

## Tests

Run `npm test`, `npm run build`, and the [pilot checks](PILOT.md). With a synthetic evaluation server on loopback port 4173, run `python test/evidence_phase.py` with Chromium, Playwright, ReportLab and openpyxl. This covers two-page extraction and layout reuse, many-to-many payment allocations, reload without networking, a bank draft, workbook export, formula rejection, accepted draft editing, stale revision rejection and portable validation.
