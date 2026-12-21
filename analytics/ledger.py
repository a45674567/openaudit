"""Offline AUD ledger tests and reproducible selection. Python 3.11 or later."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import random
import secrets
import sys

import duckdb


def fingerprint(path):
    with path.open('rb') as source:
        return hashlib.file_digest(source, 'sha256').hexdigest()


def process(source, destination, count, seed, method):
    if not source.is_file() or destination.exists():
        raise ValueError('Provide an existing CSV and a new output directory')
    digest = fingerprint(source)
    with duckdb.connect() as db:
        db.execute("SET threads=1")
        db.execute("SET preserve_insertion_order=true")
        db.execute("""CREATE TABLE raw AS
            SELECT row_number() OVER () AS record, journal, account, posting_date,
                   debit, credit, entered_by, entry_type
            FROM read_csv(?, header=true, all_varchar=true, delim=',', parallel=false)""", [str(source.resolve())])
        if digest != fingerprint(source):
            raise ValueError('Input changed during import')
        db.execute("""CREATE TABLE checked AS SELECT *,
            CASE WHEN regexp_full_match(posting_date, '[0-9]{4}-[0-9]{2}-[0-9]{2}')
                THEN try_cast(posting_date AS DATE) END AS posted,
            CASE WHEN regexp_full_match(debit, '[0-9]+([.][0-9]{1,2})?')
                THEN try_cast(debit AS DECIMAL(24,2)) END AS dr,
            CASE WHEN regexp_full_match(credit, '[0-9]+([.][0-9]{1,2})?')
                THEN try_cast(credit AS DECIMAL(24,2)) END AS cr
            FROM raw""")
        db.execute("""CREATE VIEW rejected AS SELECT * FROM checked
                    WHERE nullif(trim(journal),'') IS NULL OR nullif(trim(account),'') IS NULL
                    OR posted IS NULL OR dr IS NULL OR cr IS NULL OR (dr>0 AND cr>0)""")
        db.execute("""CREATE TABLE ledger AS SELECT record, journal, account, posted,
                    dr, cr, entered_by, entry_type FROM checked ANTI JOIN rejected USING(record)
                    ORDER BY record""")
        n, dr, cr = db.execute('SELECT count(*), sum(dr), sum(cr) FROM ledger').fetchone()
        bad = db.execute('SELECT count(*) FROM rejected').fetchone()[0]
        if count < 0 or count > n:
            raise ValueError('Sample size outside population')
        db.execute("""CREATE VIEW unbalanced AS SELECT journal, sum(dr-cr) AS difference
                    FROM ledger GROUP BY journal HAVING sum(dr-cr)<>0""")
        unbalanced = db.execute('SELECT count(*) FROM unbalanced').fetchone()[0]
        db.execute("""CREATE VIEW trial_balance AS SELECT account, sum(dr) AS debit,
                    sum(cr) AS credit, sum(dr-cr) AS movement FROM ledger GROUP BY account""")
        db.execute("""CREATE VIEW flags AS WITH tests AS (
                    SELECT *, isodow(posted)>5 AS weekend,
                    lower(trim(entry_type))='manual' AS manual,
                    nullif(trim(entered_by),'') IS NULL AS missing_user,
                    dr+cr>0 AND (dr+cr)%1000=0 AS round_amount,
                    count(*) OVER (PARTITION BY journal, account, posted, dr, cr)>1 AS repeated_line
                    FROM ledger)
                    SELECT * FROM tests WHERE weekend OR manual OR missing_user OR round_amount OR repeated_line""")
        destination.mkdir()
        report = dict(sha256=digest, currency='AUD', accepted=n, rejected=bad, input_records=n+bad,
                      debit=str(dr), credit=str(cr), unbalanced_journals=unbalanced,
                      duckdb=duckdb.__version__, python=sys.version.split()[0])
        tables = ['ledger', 'rejected', 'trial_balance', 'flags', 'unbalanced']
        if count and not (bad or unbalanced):
            rng = random.Random(seed)
            if method == 'random':
                positions = rng.sample(range(n), count)
            else:
                start = rng.randrange(n)
                positions = [(start+i*n)//count for i in range(count)]
            db.execute('CREATE TABLE positions AS SELECT unnest(?::BIGINT[]) AS position', [positions])
            db.execute("""CREATE VIEW selected AS
                WITH population AS (SELECT *,row_number() OVER (ORDER BY record)-1 AS position FROM ledger)
                SELECT population.* FROM population JOIN positions USING(position) ORDER BY record""")
            report['sample'] = dict(method=method, seed=seed, size=count, unit='ledger line', order='source record')
            tables.append('selected')
        for table in tables:
            db.table(table).write_parquet(str(destination / (table+'.parquet')))
        report['outputs'] = {p.name:fingerprint(p) for p in sorted(destination.glob('*.parquet'))}
        (destination/'report.json').write_text(json.dumps(report,indent=2)+'\n')
        return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--version', action='version', version='OpenAudit ledger 0.1.0')
    parser.add_argument('source', type=Path)
    parser.add_argument('destination', type=Path)
    parser.add_argument('--size', type=int, default=0)
    parser.add_argument('--seed', type=int, default=secrets.randbits(64))
    parser.add_argument('--method', choices=('random','systematic'), default='random')
    args = parser.parse_args()
    try:
        report = process(args.source,args.destination,args.size,args.seed,args.method)
    except (ValueError, OSError, duckdb.Error) as exc:
        parser.error(str(exc))
    print(json.dumps(report,indent=2))
    if report['rejected'] or report['unbalanced_journals'] or not report['accepted']:
        print('Check rejected records, empty population or journal imbalance. Sampling withheld.',file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
