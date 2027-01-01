import type { AsyncDuckDBConnection } from "@duckdb/duckdb-wasm";
import { benford, journalRules, method, type JournalRules } from "./advanced";

export async function journalTests(
  conn: AsyncDuckDBConnection,
  input: JournalRules,
) {
  const rules = journalRules.parse(input);
  const { largeAUD, userJournals, closingDays, minSignals, rarePair, side } =
    rules;
  const amount = side === "debit" ? "dr" : side === "credit" ? "cr" : "dr+cr";
  // Interpolate only validated decimal literals, bounded integers and fixed expressions.
  await conn.query(`
 CREATE OR REPLACE TABLE journal_signals AS
 WITH by_user AS (
    SELECT lower(trim(entered_by)) AS username,count(DISTINCT journal) AS journals
    FROM ledger WHERE nullif(trim(entered_by),'') IS NOT NULL GROUP BY 1
 ), indicators AS (
    SELECT record,journal,account,posted,dr,cr,entered_by,entry_type,journals AS user_journals,
      dr+cr>=${largeAUD} AS large_amount,
      coalesce(journals<=${userJournals},false) AS infrequent_user,
      coalesce(lower(trim(entry_type))='manual' AND last_day(posted)-posted<${closingDays},false) AS manual_close
    FROM ledger LEFT JOIN by_user ON lower(trim(entered_by))=username WHERE dr+cr>0
 )
 SELECT *,large_amount::INT+infrequent_user::INT+manual_close::INT AS signals FROM indicators;
 CREATE OR REPLACE TABLE journal_findings AS SELECT * FROM journal_signals WHERE signals>=${minSignals} ORDER BY signals DESC,record;
 CREATE OR REPLACE TABLE posting_accounts AS SELECT journal,account,min(record) AS example FROM ledger WHERE dr+cr>0 GROUP BY journal,account;
 CREATE OR REPLACE TABLE sizes AS SELECT journal,count(*) AS accounts FROM posting_accounts GROUP BY journal;
 `);
  const population: {
    tested: number;
    findings: number;
    oversized: number;
    combinations: number;
  } = (
    await conn.query(`SELECT
  (SELECT count(*) FROM journal_signals)::INT AS tested,
  (SELECT count(*) FROM journal_findings)::INT AS findings,
  (SELECT count(*) FROM sizes WHERE accounts>32)::INT AS oversized,
  coalesce(sum(accounts*(accounts-1)/2) FILTER(WHERE accounts<=32),0)::DOUBLE AS combinations FROM sizes`)
  )
    .toArray()[0]
    .toJSON();
  const skipped = population.combinations > 250000;
  // Materialise the bounded population before the self join, including for a skipped run.
  await conn.query(`
 CREATE OR REPLACE TABLE bounded_accounts AS SELECT a.* FROM posting_accounts a JOIN sizes USING(journal) WHERE ${skipped ? "false" : "accounts<=32"};
 CREATE OR REPLACE TABLE account_pairs AS SELECT a.account AS account_a,b.account AS account_b,
  count(*)::INT AS journals,count(*)<=${rarePair} AS rare,
  min(a.journal) AS example_journal,arg_min(a.example,a.journal) AS record_a,arg_min(b.example,a.journal) AS record_b
  FROM bounded_accounts a JOIN bounded_accounts b ON a.journal=b.journal AND a.account<b.account
  GROUP BY a.account,b.account ORDER BY journals,account_a,account_b;`);
  const pairs: { total: number; rare: number } = (
    await conn.query(
      "SELECT count(*)::INT AS total,count(*) FILTER(WHERE rare)::INT AS rare FROM account_pairs",
    )
  )
    .toArray()[0]
    .toJSON();
  const counts = Array<number>(9).fill(0);
  const digits = await conn.query(
    `SELECT regexp_extract((${amount})::VARCHAR,'[1-9]')::INT AS digit,count(*)::INT AS n FROM ledger WHERE ${amount}>0 GROUP BY 1`,
  );
  for (const { digit, n } of digits.toArray()) counts[digit - 1] = n;
  return {
    method,
    rules,
    ...population,
    relationships: { skipped, ...pairs },
    benford: benford(counts),
  };
}
