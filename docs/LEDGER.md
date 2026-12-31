# Standalone ledger tools

Use synthetic transactions only. See also [financial analytics](ANALYTICS.md).

## Optional ledger analytics

Use Python 3.11+ in a separate virtual environment. Run `python -m pip install -r analytics/requirements.txt` and then:

```sh
python analytics/ledger.py ledger.csv results --size 30 --method random
python analytics/test_ledger.py
python analytics/benchmark.py
```

Use a new results directory and an AUD CSV with these headers:

```csv
journal,account,posting_date,debit,credit,entered_by,entry_type
101,Expenses,2026-06-18,54.90,0,Alex,manual
101,Cash,2026-06-18,0,54.90,Alex,manual
```

Use unique journal identifiers across periods, ISO dates and unsigned decimal amounts with up to two places. Use 0 on the opposite side. The standalone DuckDB tool writes Parquet files for accepted records, rejected records, account movements, journal imbalances, flagged entries and optional selections. Flags include manual postings, weekends, missing users, round amounts and repeated lines within a journal. The report includes input and output fingerprints, totals, counts, versions and sample parameters. Empty, rejected or unbalanced populations return a nonzero exit status and withhold selection.

Random sampling selects ledger lines without replacement. Systematic selection uses a random start over the source-ordered population. Use `--method systematic` for this option. Supply the recorded `--seed` with identical input and software versions to replay. Determine the appropriate population, method and sample size independently. These are exploratory tools. The standalone command does not perform projection or monetary unit sampling. Those are available in the workbench for transaction listings. Formal sampling validation remains outstanding.

Run `python test/interop.py` for format interoperability. Run `python test/transfers.py` with reportlab and port 4190 available to exercise interrupted uploads, downloads and lease expiry. Additional browser checks with the built server running are `python test/imports.py` (also requires Pillow and DejaVu Sans) and `python test/replicas.py` (uses loopback port 4188).
