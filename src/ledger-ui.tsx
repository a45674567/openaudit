import { useState } from "react";
import type { Result } from "./ledger";
import type { Event } from "./core";
import { download } from "./files";
import type { Item, Append } from "./audit";
export function Ledger({
  events,
  append,
}: {
  events: Event[];
  append: Append;
}) {
  const [busy, B] = useState(false),
    [error, E] = useState(""),
    [result, R] = useState<Result>(),
    [table, T] = useState("trial_balance");
  const prior = events.flatMap((e) =>
    e.payload.kind === "ledger" ? [e.payload] : [],
  );
  async function run(source: File | Item<"ledger">) {
    try {
      B(true);
      E("");
      const res = await (await import("./ledger")).analyseLedger(source);
      if (
        source instanceof File &&
        !prior.some((p) => p.sourceHash === res.payload.sourceHash)
      )
        await append(res.payload);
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
      </p>
      <label>
        Run full-population tests
        <input
          type="file"
          accept=".csv"
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) run(file);
          }}
        />
      </label>
      {busy && <p role="status">Testing ledger locally…</p>}
      {error && <p role="alert">{error}</p>}
      {prior.map((p) => (
        <button
          key={p.sourceHash}
          className="doc"
          disabled={busy}
          onClick={() => run(p)}
        >
          Reopen {p.source} · {p.accepted} accepted · {p.rejected} rejected
        </button>
      ))}
      {result && (
        <div className="group">
          <strong>{result.payload.source}</strong>
          <p>
            Debits {result.payload.debit} · Credits {result.payload.credit}
            <br />
            {result.payload.flagged} flagged rows · {result.payload.imbalances}{" "}
            unbalanced journals · {result.payload.rejected} rejections
          </p>
          <label>
            Preview up to 100 rows
            <select value={table} onChange={(e) => T(e.target.value)}>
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
