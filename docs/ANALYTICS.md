# Financial analytics

Use synthetic data only. Run these examples offline in **Analytics**. Neither an unusual pattern nor the absence of a flag establishes an audit conclusion. The controls support investigation under ASA 240 and ASA 520. They do not select an audit sample, establish completeness or replace auditor judgement.

For a purchase, sales or payroll exercise, start with [Cycle follow-up](WORKFLOWS.md#070079--cycle-follow-up). The cycle selection supplements exception testing. Determine audit sampling objectives, tolerable error, projection and evaluation separately.

## Reproduce the ledger review

1. Under **Run full-population tests**, open [indicators.csv](../examples/indicators.csv). The ledger contains eight accepted lines and one impossible date. Reconcile the reject against the source. Keep the original CSV independently.
2. Set **At least (AUD)** to 10000.01 and **Conditions required** to 3. Leave the other defaults. Choose **Run journal rules**. The separate rule pass uses the retained Parquet, so you can repeat it from **Reopen** without importing the CSV again.
3. **Journal findings** shows both lines of J1. Each meets the threshold exactly, belongs to a user who entered only one journal and is manual within the last three calendar days of June. J3 falls one cent short. The zero-value J4 line does not count towards the seven tested lines.
4. Choose **Account pairs**. Accounts 1000 and 6100 occur together in J1 and J2. Repeated account lines in J2 count once. The single occurrence of 1000 with 2200 in J3 is rare at the default threshold. Look up both example record numbers in the ledger. Record 1 is the first data record after the header.
5. Expand **Benford first digits**. The four debit observations start with 1, 9, 4 and 1. This tiny example demonstrates the arithmetic only. Switch to credits and run again to see three observations.
6. **Export all tables · Parquet ZIP** includes the complete findings, pairs, population, rejected rows, ledger and existing checks. Extract report.json. Reopen the ledger, load that file into **Load rules from report.json** and run again. Compare sourceHash, hash, engine, advanced.rules and results. Loading a profile transfers thresholds only. Check both fingerprints yourself before treating a run as a reproduction. A new ledger starts with the original tests until you run the extra rules.
7. Choose **Save analysis draft** to retain the method, source fingerprints, engine, parameters, counts and digit frequencies in Workpapers. Investigate exceptions, document evidence, address exclusions and prepare the conclusion separately. The draft follows ordinary review, sync and portable export. The separate ZIP stays on the device. Keep it with the supporting material. The workspace previews at most 100 records per table.

## What the tests measure

- **Journal indicators** use non-zero accepted lines. The AUD threshold is inclusive, tested in decimal arithmetic. Preparer frequency counts distinct journal IDs over accepted lines after trimming and lowercasing user names. Blank users never qualify for the frequency signal. Closing days are inclusive calendar days ending on the last day of each month, including February. Only trimmed, case-insensitive manual entries receive that indicator. Choose one, two or all three required conditions. The count is an explicit filter, with equal weight for each condition.
- **Relationships** use distinct accounts with non-zero postings within the same journal. Supply unique journal identifiers across periods. The pairs are unordered, including same-side postings. They describe co-occurrence and cannot allocate money between accounts. Example rows refer to the first journal in lexical order. Journals with more than 32 accounts are excluded and counted. If the remaining population would generate over 250,000 pair occurrences, the entire pair analysis is skipped and disclosed. Other checks still run. An empty table for a skipped run must not be interpreted as zero relationships.
- **Benford** uses the first non-zero digit of each positive amount on the selected side. Both sides may double count economic events. For digit d the expected proportion is log10(1 + 1/d). The bar shows the observed proportion, the marker shows the expectation and the gap is observed minus expected in percentage points. Mean absolute deviation averages the nine absolute gaps before rounding. Empty populations have no deviation. The reminder below 1,000 observations is a display precaution. No sample size establishes suitability. Consider range, selection bias, fixed prices and minimum thresholds before interpretation.

## Check similar payments

Use **Import** to add [similar.csv](../examples/similar.csv) to a fresh example workspace. In **Analytics → Similar payments**, keep 14 days and 80% and choose **Find similar payments**. The first two lines form one candidate with one supplier edit and one invoice edit. The third amount differs by one cent. Open either member in Workbench and compare supporting documents. Export JSON before leaving to retain both source records and the applied rules.

Only positive transactions with equal cents and currency, valid dates within the inclusive window and identifiers of 3–64 normalised characters are eligible. The existing normalisation lowercases and keeps ASCII letters and digits only. Check non-English names separately. Each field must independently meet the threshold using 1 minus Levenshtein distance divided by the longer normalised length. Exact normalised pairs are counted separately and remain in Transaction tests. Consecutive invoice numbers and recurring charges can be legitimate.

The scan sorts by amount, currency, date and row ID. It stops at 25,000 candidate comparisons or 2,000 findings and reports the remaining candidate count. A partial scan requires further work. Changing the transaction population refreshes the comparison. Exports are plaintext. See [handling guidance](../deployment/HARDENING.md#financial-analytics--040).

## Cycle calculations

Two separate UTF-8 CSVs can supply up to 50,000 data records combined, each file at most 10 MB. Headings must be unique after trimming and lowercasing. Use 6–256 labelled columns. A2 and B2 mean the first parsed data record after each header, excluding empty lines. They can differ from physical line numbers. Use unsigned decimal AUD with up to two decimal places. Dates must be on or before the cutoff. Invalid records stop the calculation.

The [version 2 job](../examples/purchase-join.json) maps each listing separately. Input order stays A then B. Records with exactly matching trimmed reference and party are grouped. Optional uppercasing applies to both sources. Each record contributes once. Check for key collisions, partial overlaps and double counting yourself. Separate rows of the same stage are summed. The first date for each required stage determines stage order. Within each stage, sequence numbers run across both listings and all parties. The comparison identifies adjacent duplicates or gaps between observed values. It cannot infer missing numbers beyond the endpoints.

Purchases and sales compare order, receipt or dispatch, and invoice totals. Net is invoice less credit. Open is net less payment or customer receipt. Payroll compares approved to gross and recalculates net from gross less deduction. Open is recalculated net less payment. A negative net also flags deductions above gross. Upper includes equality to the saved threshold. Age runs in UTC days from the earliest invoice or gross date. Positive open amounts become overdue strictly after the specified days. Age bands include settled and negative rows. Check signed balances individually when totals offset.

All flagged groups and all sequence findings enter follow-up. The optional supplementary sample draws without replacement from groups without group flags, ordered by the JSON pair of reference and party. It uses the same seeded random selection as the sampling tool. A group in a sequence finding may also be sampled. Check the seed, size and purpose independently. The selection makes no statistical projection.

## Verify cycle responses

On a source installation with Node 24 and the locked dependencies, retain the workpaper separately. Set the shell variable FOLLOWUP_SHA256 to the 64-character **Follow-up SHA-256** from its procedure. Use the exact files retained for the [exercise](WORKFLOWS.md#070079--cycle-follow-up).

```sh
node analytics/cycle.mjs -j Cycle-job.json -i purchases.csv -s purchase-settlements.csv --check-follow-up Cycle-follow-up.json --expected "$FOLLOWUP_SHA256"
```

Check the printed run fingerprint and escalation count against the procedure and result. The command requires exactly one response per item. It cannot establish whether explanations are sufficient. Inspect each referenced file independently. The [file rules](../specifications/README.md#cycle-jobs-and-follow-up) describe the handoff.

## Optional local scheduling

A local operator can run the following command once daily from the source installation using Task Scheduler, launchd or a systemd timer. Use absolute paths in the scheduler, a restricted account and an existing private output directory on a filesystem supporting hard links. Nothing is registered automatically.

```sh
node analytics/cycle.mjs --job examples/purchase-join.json --input examples/purchases.csv --second examples/purchase-settlements.csv --scheduled-dir ./private-results
```

The reminder date is the first UTC run date. Zero interval means once. Positive intervals repeat in whole days from that date. Only the latest due date runs, with no backfill. The job keeps the original cutoff. Review and explicitly update the job for a new reporting period. A repeat for the same job and scheduled date compares the entire output. An identical replay succeeds without writing a second result. A difference stops with an error and retains the previous result. Use a new explicit output path to investigate. Inspect output and scheduler failures locally. No automatic sync, submission or review occurs. See [local file handling](../deployment/HARDENING.md#cycle-files).
