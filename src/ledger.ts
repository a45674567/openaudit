import { ledgerMovements, type Inputs } from "./balance";
import init, { Table, writeParquet, readParquet } from "parquet-wasm/esm";
import parquet from "parquet-wasm/esm/parquet_wasm_bg.wasm?url";
import { tableToIPC } from "apache-arrow";
import * as duckdb from "@duckdb/duckdb-wasm";
import wasm from "@duckdb/duckdb-wasm/dist/duckdb-eh.wasm?url";
import workerUrl from "@duckdb/duckdb-wasm/dist/duckdb-browser-eh.worker.js?url";
import { hash, encode, bytes } from "./bytes";
import type { Item } from "./audit";
import JSZip from "jszip";

import { journalTests } from "./journal";
import type { JournalRules } from "./advanced";
export type Result = {
  payload: Item<"ledger">;
  tables: Record<string, Record<string, string>[]>;
  pack: Uint8Array;
  advanced?: Awaited<ReturnType<typeof journalTests>>;
  controls: Inputs["movements"] | string;
};
export async function analyseLedger(
  source: File | Item<"ledger">,
  rules?: JournalRules,
): Promise<Result> {
  if (source instanceof File && source.size > 150_000_000)
    throw Error("Use a CSV under 150 MB or the standalone DuckDB tool.");
  const csv = source instanceof File;
  const input = csv
    ? new Uint8Array(await source.arrayBuffer())
    : bytes(source.data);
  if (!csv && (await hash(input)) !== source.hash)
    throw Error("Ledger fingerprint mismatch");
  const sourceHash = csv ? await hash(input) : source.sourceHash;
  const db = new duckdb.AsyncDuckDB(
    new duckdb.VoidLogger(),
    new Worker(workerUrl),
  );
  try {
    await db.instantiate(wasm);
    await init({ module_or_path: parquet });
    if (csv) await db.registerFileBuffer("ledger.csv", input);
    const conn = await db.connect();
    try {
      await conn.query(
        "SET autoinstall_known_extensions=false; SET autoload_known_extensions=false; SET preserve_insertion_order=true",
      );
      if (csv)
        await conn.query(
          `CREATE VIEW incoming AS SELECT * FROM read_csv('ledger.csv',header=true,all_varchar=true,delim=',',parallel=false)`,
        );
      if (csv) {
        const names = (await conn.query("DESCRIBE incoming"))
          .toArray()
          .map((r) => String(r.column_name).toLowerCase());
        const optional = [
          "posting_time",
          "privileged",
          "bank_reference",
        ].filter((k) => names.includes(k));
        const fields = [
          "journal",
          "account",
          "posting_date",
          "debit",
          "credit",
          "entered_by",
          "entry_type",
          ...optional,
        ];
        await conn.query(
          "CREATE TABLE source AS SELECT row_number() OVER () AS record," +
            fields.join(",") +
            " FROM incoming",
        );
      } else
        await conn.insertArrowFromIPCStream(
          readParquet(input).intoIPCStream(),
          { name: "source", create: true },
        );
      const columns = new Set(
        (await conn.query("DESCRIBE source"))
          .toArray()
          .map((r) => String(r.column_name).toLowerCase()),
      );
      if (
        ![
          "record",
          "journal",
          "account",
          "posting_date",
          "debit",
          "credit",
          "entered_by",
          "entry_type",
        ].every((k) => columns.has(k))
      )
        throw Error("Check ledger headings.");
      const optional = ["posting_time", "privileged", "bank_reference"];
      const metadata = optional
        .map((k) => (columns.has(k) ? k : "NULL::VARCHAR as " + k))
        .join(",");
      const write = async (name: string) =>
        writeParquet(
          Table.fromIPCStream(
            tableToIPC(await conn.query("SELECT * FROM " + name), "stream"),
          ),
        );
      await conn.query(`
 CREATE TABLE checked AS SELECT record,journal,account,posting_date,debit,credit,entered_by,entry_type,${metadata},
 CASE WHEN regexp_full_match(posting_date,'[0-9]{4}-[0-9]{2}-[0-9]{2}') THEN try_cast(posting_date AS DATE) END AS posted,
 CASE WHEN regexp_full_match(debit,'[0-9]+([.][0-9]{1,2})?') THEN try_cast(debit AS DECIMAL(24,2)) END AS dr,
 CASE WHEN regexp_full_match(credit,'[0-9]+([.][0-9]{1,2})?') THEN try_cast(credit AS DECIMAL(24,2)) END AS cr FROM source;
 CREATE VIEW rejected AS SELECT * FROM checked WHERE nullif(trim(journal),'') IS NULL OR nullif(trim(account),'') IS NULL
 OR posted IS NULL OR dr IS NULL OR cr IS NULL OR (dr>0 AND cr>0);
 CREATE TABLE ledger AS SELECT record,journal,account,posted,dr,cr,entered_by,entry_type,posting_time,privileged,bank_reference FROM checked ANTI JOIN rejected USING(record) ORDER BY record;
 CREATE VIEW trial_balance AS SELECT account,sum(dr) AS debit,sum(cr) AS credit,sum(dr-cr) AS movement FROM ledger GROUP BY account ORDER BY account;
 CREATE VIEW imbalances AS SELECT journal,sum(dr-cr) AS difference FROM ledger GROUP BY journal HAVING sum(dr-cr)<>0 ORDER BY journal;
 CREATE VIEW monthly AS SELECT strftime(posted,'%Y-%m') AS period,sum(dr) AS debit,sum(cr) AS credit FROM ledger GROUP BY period ORDER BY period;
 CREATE VIEW tests AS SELECT *,isodow(posted)>5 AS weekend,lower(trim(entry_type))='manual' AS manual,
 nullif(trim(entered_by),'') IS NULL AS missing_user,dr+cr>0 AND (dr+cr)%1000=0 AS round_amount,
 count(*) OVER(PARTITION BY journal,account,posted,dr,cr)>1 AS repeated_line FROM ledger;
 CREATE VIEW journal_review AS WITH indicators AS (
 SELECT l.*,
 CASE WHEN posting_time IS NOT NULL AND try_cast(posting_time AS TIME) IS NULL THEN 'Invalid time'
      WHEN try_cast(posting_time AS TIME)<TIME '07:00:00' OR try_cast(posting_time AS TIME)>=TIME '20:00:00' THEN 'Outside hours' END AS time_check,
 lower(trim(privileged)) IN ('true','yes','1') AS privileged_posting,
 count(*) OVER(PARTITION BY nullif(trim(bank_reference),''))>1 AND nullif(trim(bank_reference),'') IS NOT NULL AS repeated_bank_reference,
 EXISTS(SELECT 1 FROM ledger r WHERE r.account=l.account AND r.journal<>l.journal
 AND l.dr+l.cr>0 AND r.dr=l.cr AND r.cr=l.dr AND l.posted-r.posted BETWEEN 1 AND 31) AS possible_reversal
 FROM ledger l)
 SELECT * FROM indicators WHERE time_check IS NOT NULL OR privileged_posting OR repeated_bank_reference OR possible_reversal ORDER BY record;
 CREATE TABLE flags AS SELECT * FROM tests WHERE weekend OR manual OR missing_user OR round_amount OR repeated_line ORDER BY record;
 `);
      const population = csv
        ? new Uint8Array(await write("source"))
        : bytes(source.data);
      if (population.byteLength > 20000000)
        throw Error(
          "Parquet population exceeds 20 MB. Use the standalone tool for this file.",
        );
      const summary = (
        await conn.query(
          `SELECT count(*)::INT AS accepted,coalesce(sum(dr),0)::VARCHAR AS debit,coalesce(sum(cr),0)::VARCHAR AS credit,(SELECT count(*) FROM rejected)::INT AS rejected,(SELECT count(*) FROM flags)::INT AS flagged,(SELECT count(*) FROM imbalances)::INT AS imbalances,version() AS engine FROM ledger`,
        )
      )
        .toArray()[0]
        .toJSON();
      const payload: Item<"ledger"> = {
        kind: "ledger",
        source: csv ? source.name : source.source,
        sourceHash,
        hash: await hash(population),
        data: encode(population),
        ...summary,
      };
      const advanced = rules ? await journalTests(conn, rules) : undefined;
      const tables: Result["tables"] = {},
        zip = new JSZip();
      for (const name of [
        ...(advanced ? ["journal_findings", "account_pairs"] : []),
        "trial_balance",
        "journal_review",
        "monthly",
        "flags",
        "imbalances",
        "rejected",
        "ledger",
      ]) {
        const result = await conn.query(
          "SELECT COLUMNS(*)::VARCHAR FROM " + name + " LIMIT 100",
        );
        tables[name] = result.toArray().map((r) => r.toJSON());

        zip.file(name + ".parquet", await write(name));
      }
      // Reconcile all accounts independently of the paginated preview.
      const totals = await conn.query(
        "SELECT COLUMNS(*)::VARCHAR FROM trial_balance LIMIT 10001",
      );
      let controls: Result["controls"];
      try {
        controls = ledgerMovements(totals.toArray().map((r) => r.toJSON()));
      } catch (e) {
        controls = String(e);
      }
      zip.file("population.parquet", population);
      zip.file(
        "report.json",
        JSON.stringify(
          {
            ...payload,
            data: undefined,
            rules: "journal-review-1",
            advanced,
            supplied: optional.filter((k) => columns.has(k)),
            parameters: {
              opening: "07:00",
              closing: "20:00",
              reversalDays: 31,
            },
          },
          null,
          2,
        ),
      );
      return {
        payload,
        tables,
        advanced,
        controls,
        pack: await zip.generateAsync({ type: "uint8array" }),
      };
    } finally {
      await conn.close();
    }
  } finally {
    await db.terminate();
  }
}
