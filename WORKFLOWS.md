# OpenAudit 0.42 · Synthetic evaluation

Back up the profile, keep the source exports and update every replica and server together. Use a fresh profile for each restore. This build is for fictional engagements only. See [the inventory case](PRACTICE.md) for setup and [the pilot roadmap](ROADMAP.md) for outstanding acceptance work.

## Reperform the example

1. Restore Inventory.audit. Follow the July sale PDF through the $10 inventory valuation adjustment to $90 in **Reporting → Balance trail**. Use **Validate balance workbook** on Linked balances.xlsx. Expect four matching rows. Changing an amount, hiding a row or revising the underlying financial sources should prevent a match. Validate a fresh export before using [the optional Excel lookup](excel/README.md).
2. Use **Financial statement preparation** to enter illustrative policies. Enable the digital export. Open the draft ZIP and import training.xbrl in **Analytics → Statement tie-out**. Compare both periods against facts.json. The generated taxonomy is a local training vocabulary. External schema validation requires the standard XBRL instance schema and dependencies supplied locally. No regulator taxonomy, filing validation or lodgement is included.
3. Start **Disclosure review**. Record reasons for all 15 prompts for the chosen template. Once a record is saved, unresolved items, conflicting revisions, missing independent review or a changed reporting revision block that template's account export. Submit the completed workpaper for a separate review. Check disclosures.json in the next export. An initial draft without a checklist remains possible. The prompts cannot establish eligibility or completeness for a company, charity or association.
4. For a digital PDF, use the [statement conventions](PRACTICE.md#synthetic-input-conventions). Reference a subtotal with a leading @ in a Total expression, such as @Current assets+Equipment. Check captions missing from the statement as well as differences on each page. For a scan, manually transcribe a row with its page number, for example `2 | Note | 5 | 90 | 80`. Compare each transcription to the original. Recheck changes on a revised draft.
5. In **Group audit → Prepare group trial balance**, calculate [components.csv](examples/components.csv) with reserve account 3999. The opening reserve is 5.00 AUD and the closing reserve is −6.00 AUD. Inspect group.json, conversion.csv and trial.csv. Retain the original input alongside the ZIP and save the review draft separately. Both component balances must balance before conversion. Rates are AUD per unit to eight places. The calculation rounds each translated line to cents, half away from zero. Elimination journals must balance in AUD in both periods. Independently justify rates, reserve treatment, scope and eliminations before drawing conclusions.
6. In **Planning → Specialist programmes**, load [specialist.csv](examples/specialist.csv). The SMSF example flags one shortfall in two observations. Supply criteria, units, owner, due date and response. Compare the full observations to the preview. Submit the workpaper and obtain a separate review before exporting reviewed results. The supplied minimum fraction is illustrative. Verify the applicable rules, period, age, pro-rating and rounding separately. Other programmes compare expectations, agreed prices, control pass counts or emission factors. Choose the correct units and source for each rate.
7. In firm staffing, enter actual tenure and the firm policy limit for the exercise. Review warnings, capacity, budget and benchmarks in the allocation workbook. A scheduling check cannot determine independence or compliance with professional rotation requirements.

## Replay an analytics job

Use **Analytics → Cycle testing** with [purchases.csv](examples/purchases.csv). Check column mapping, date order and case treatment. Inspect both groups and the one flag. Filters affect the display. Keep the full results and export the job. On a source installation with Node 24 and dependencies installed, run this from the project root.

```sh
node analytics/cycle.mjs --input examples/purchases.csv --job examples/purchases.json --output result.json
```

The command uses local files and refuses to overwrite an existing output. Compare the analysis value with the browser export. Use --due to skip jobs without a due date or with a future UTC date. A local scheduler can supply a new output path per invocation. The job's date stays fixed until the operator changes it. No scheduler is installed.

## Optional local assistance

In Research, use only synthetic excerpts with a trusted, already loaded offline runtime. **Suggest document type** asks for a category and a short quote copied from one selected excerpt. Inspect the original page even when a citation matches. A quote can be genuine and the label wrong. See [runtime controls](deployment/HARDENING.md) before enabling this exercise. No hardware benchmark or training is included.

## Verification and limits

Run `npm test`, then `npm run build`. With the built server on loopback port 4173 and Playwright plus Chrome or Chromium installed, run `python test/advanced.py` and `python test/practice.py`. Set OA42_OUTPUT to a new directory to retain the fictional outputs of advanced.py. The tests cover offline browser behaviour, synthetic balances, disclosure blocking, XML round trip, independent archive reads, job replay, translation and specialist results. They cannot demonstrate native Excel compatibility, assistive technology behaviour on physical devices, professional adequacy or production readiness.
