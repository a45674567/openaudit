import { JournalReview } from "./advanced-ui";
import type { JournalRules } from "./advanced";

import { useState } from "react";
import type { Result } from "./ledger";
import { Reconciliation } from "./balance-ui";
import { current, type Event } from "./core";
import { download } from "./files";
import type { Item, Append } from "./audit";
export function Ledger({
  disabled,
  actor,
  events,
  append,
}: {
  disabled: boolean;
  actor: string;
  events: Event[];
  append: Append;
}) {
  const [busy, B] = useState(false),
    [error, E] = useState(""),
    [result, R] = useState<Result>(),
    [table, T] = useState("trial_balance");
  const { heads, approved } = current(events);
  const prior = events.flatMap((e) =>
    e.payload.kind === "ledger" ? [{ id: e.id, p: e.payload }] : [],
  );
  const [revision, setRevision] = useState(0);
  const [selected, select] = useState("");
  const saved = events.find(
    (e) =>
      e.payload.kind === "ledger" &&
      (selected
        ? e.id === selected
        : e.payload.sourceHash === result?.payload.sourceHash),
  );
  function progress(id: string) {
    const versions = heads.get(id);
    if (!versions) return "";
    return versions.length > 1
      ? " · Conflict"
      : approved.has(versions[0].id)
        ? " · Reconciliation reviewed"
        : " · Reconciliation awaiting review";
  }
  async function run(
    source: File | Item<"ledger">,
    id = "",
    rules?: JournalRules,
  ) {
    try {
      B(true);
      E("");
      if (!rules) R(undefined);
      select(id);
      const res = await (await import("./ledger")).analyseLedger(source, rules);
      if (
        source instanceof File &&
        !prior.some(({ p }) => p.sourceHash === res.payload.sourceHash)
      )
        await append(res.payload);
      T(rules ? "journal_findings" : "trial_balance");
      setRevision((n) => n + 1);
      R(res);
    } catch (e) {
      E(String(e));
    } finally {
      B(false);
    }
  }
  const rows = result?.tables[table] || [];
  return (
    <>
      <h2>General ledger · AUD</h2>
      <p>
        Import a CSV with journal, account, posting_date, debit, credit,
        entered_by and entry_type. Use ISO dates and 0 for the opposite side.
        Optional posting_time (local time), privileged (yes/true/1) and
        bank_reference enable extra checks. Journal review lists postings
        outside 07:00–20:00, flagged users, repeated references and possible
        reversals within 31 days separately from the original flags.
      </p>
      <label>
        Run full-population tests
        <input
          type="file"
          accept=".csv"
          disabled={disabled || busy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) run(file);
          }}
        />
      </label>
      {busy && <p role="status">Testing ledger locally…</p>}
      {error && <p role="alert">{error}</p>}
      {prior.map(({ id, p }) => (
        <button
          key={id}
          className="doc"
          disabled={busy}
          onClick={() => run(p, id)}
        >
          Reopen {p.source} · {p.accepted} accepted · {p.rejected} rejected
          {progress(id)}
        </button>
      ))}
      {result && saved && (
        <Reconciliation
          ledger={saved}
          controls={result.controls}
          {...{ events, append, actor }}
        />
      )}
      {result && (
        <div className="group">
          <strong>{result.payload.source}</strong>
          <p>
            Debits {result.payload.debit} · Credits {result.payload.credit}
            <br />
            {result.payload.flagged} flagged rows · {result.payload.imbalances}{" "}
            unbalanced journals · {result.payload.rejected} rejected
          </p>
          <JournalReview
            key={revision}
            {...{ append, busy, result }}
            disabled={disabled || !saved}
            run={(rules) => run(result.payload, saved?.id, rules)}
            show={(table) => {
              T(table);
              document.getElementById("ledgerPreview")?.focus();
            }}
          />
          <label>
            Preview up to 100 rows
            <select
              id="ledgerPreview"
              value={table}
              onChange={(e) => T(e.target.value)}
            >
              {Object.keys(result.tables).map((k) => (
                <option key={k} value={k}>
                  {k.replaceAll("_", " ")}
                </option>
              ))}
            </select>
          </label>
          <div className="ledger">
            {rows.length ? (
              <table>
                <thead>
                  <tr>
                    {Object.keys(rows[0]).map((k) => (
                      <th key={k}>{k}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, i) => (
                    <tr key={i}>
                      {Object.values(row).map((v, j) => (
                        <td key={j}>{v}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p>No rows in this result.</p>
            )}
          </div>
          <button onClick={() => download("Ledger-results.zip", result.pack)}>
            Export all tables · Parquet ZIP
          </button>
        </div>
      )}
    </>
  );
}
