# Partial payments and credits

Use this local Node 24 tool from the source checkout after installing the locked dependencies. Work with a synthetic portable export in a private folder. This is a separate review schedule. It never changes the engagement, links, approvals or ledger.

1. Resolve transaction conflicts. Check supplier, currency and extracted amount against each PDF. Link every relevant invoice or credit to each transaction and record the matching decision. Only current **Matched** decisions participate, including reviewed matches. Rejected, pending and exception transactions are excluded.
2. Draft a schedule using the exact snapshot that will be reviewed.

   ```sh
   node analytics/allocate.mjs --template demo.audit -o split.json
   ```

3. Check every line. The draft fills the full signed invoice amount for a document used once. For repeated use, fill the blank values. Edit only the quoted integer cents. For example, a $10 invoice can contribute "500" and "400" to two payments, leaving $1 outstanding. A $2 credit applied to the first payment contributes "-200", so its transaction must be $3. Use a separate transaction for the other $4. Zero, decimal and opposite-sign allocations are invalid.
4. Check the completed schedule.

   ```sh
   node analytics/allocate.mjs --check split.json demo.audit -o reviewed.json
   ```

The checker verifies the archive, file digest, current decision IDs, document links, signed amounts and exact AUD transaction totals. Identical PDF bytes share one capacity. Different scans of the same invoice can evade that check. Review supplier and reference duplicates manually. Check the excluded transaction count and every remaining document amount. A residual can represent a partial payment or an error. This calculation alone gives no assurance over accuracy or completeness.

Output files are created exclusively. Without an output path the tool prints JSON. Exit codes are 0 for success, 1 for a failed check or file operation and 2 for invalid usage. Keep the plaintext schedule and report protected alongside the original snapshot. Re-exporting creates a potentially different digest. Regenerate the schedule after any changes. A separate schedule cannot reserve balances or prevent simultaneous decisions on another device.

From 0.39 the generated template preserves allocations entered in the workbench, including shared PDFs. Repeated links without saved allocations still need manual amounts.
