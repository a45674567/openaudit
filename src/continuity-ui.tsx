import { useState } from "react";
import { Restatements } from "./restatement-ui";
import { priorComparison, type Comparison } from "./continuity";
import type { ReviewContext } from "./comparative-review-ui";
import { download } from "./files";

function detail(v: Comparison["rows"][number]["previous"]) {
  if (!v) return "Missing";
  return [
    v.mapping?.section,
    v.mapping && v.mapping.section !== v.mapping.caption && v.mapping.caption,
    v.line && "Line " + v.line,
    v.note && "Note " + v.note,
  ]
    .filter(Boolean)
    .join(" · ");
}

function Results({
  data,
  context,
  onActive,
}: {
  data: Comparison;
  context: ReviewContext;
  onActive: (active: boolean) => void;
}) {
  const [filter, select] = useState(data.exceptions ? "Exceptions" : "All");
  const [query, change] = useState("");
  const [offset, move] = useState(0);
  const [error, say] = useState("");
  const page = 50;
  const rows = data.rows.filter(
    (row) =>
      (filter === "All" ||
        (filter === "Exceptions"
          ? row.status !== "Agreed"
          : row.kind === filter)) &&
      [
        row.group,
        row.label,
        row.status,
        detail(row.previous),
        detail(row.comparative),
      ]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  return (
    <section
      aria-label="Comparative results"
      className="accountsEditor continuityResults"
    >
      <h3>
        {data.current.entity} · {data.prior.period} to {data.current.period}
      </h3>
      <p role="status">
        {data.rows.length} lines checked · {data.exceptions} exceptions ·{" "}
        {data.link}
      </p>
      {data.link === "Entity name only" && (
        <p role="alert">
          No rollover link. Confirm both files cover the same entity before
          relying on the comparison.
        </p>
      )}
      <p>
        Difference is this report’s comparative amount less the previous
        report’s closing amount, in AUD. Account balances use debit-positive
        signs. Investigate restatements, new captions and reclassifications
        separately.
      </p>
      <div className="statementTitle">
        <label>
          Show results
          <select
            value={filter}
            onChange={(e) => {
              select(e.target.value);
              move(0);
            }}
          >
            {["Exceptions", "All", "Statement", "Account"].map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
        </label>
        <label>
          Search comparatives
          <input
            type="search"
            value={query}
            onChange={(e) => {
              change(e.target.value);
              move(0);
            }}
          />
        </label>
      </div>
      {rows.length > 0 ? (
        <div
          className="oaTable digitalFacts"
          tabIndex={0}
          role="region"
          aria-label="Prior balances and statement lines"
        >
          <table>
            <thead>
              <tr>
                <th scope="col">Line or account</th>
                <th scope="col">Previous</th>
                <th scope="col">Comparative</th>
                <th scope="col">Difference</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(offset, offset + page).map((row) => (
                <tr key={JSON.stringify([row.kind, row.group, row.label])}>
                  <th scope="row">
                    {row.label} · {row.status}
                    <br />
                    <small>{row.group}</small>
                    <details>
                      <summary>References</summary>
                      <p>Previous · {detail(row.previous)}</p>
                      <p>Comparative · {detail(row.comparative)}</p>
                    </details>
                  </th>
                  <td>{row.previous?.amount ?? "Missing"}</td>
                  <td>{row.comparative?.amount ?? "Missing"}</td>
                  <td>{row.difference ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>No matching lines.</p>
      )}
      <div className="statementTitle">
        {rows.length > page && (
          <>
            <button disabled={!offset} onClick={() => move(offset - page)}>
              Previous lines
            </button>
            <span>
              {offset + 1}–{Math.min(rows.length, offset + page)} of{" "}
              {rows.length}
            </span>
            <button
              disabled={offset + page >= rows.length}
              onClick={() => move(offset + page)}
            >
              Next lines
            </button>
          </>
        )}
        <button
          onClick={() =>
            void download(
              "Comparatives.json",
              new TextEncoder().encode(JSON.stringify(data, null, 2)),
            ).catch(() => say("Could not save the comparison."))
          }
        >
          Download all comparatives
        </button>
      </div>
      <Restatements context={context} data={data} onActive={onActive} />
      <details>
        <summary>Source revisions</summary>
        <p>
          {data.file} · SHA-256 {data.fileHash}
        </p>
        {[data.prior, data.current].map((b) => (
          <p key={b.report}>
            {b.period} · Report {b.report}
            <br />
            Financial revisions · {b.source.join(" · ")}
          </p>
        ))}
      </details>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

export function Continuity(context: ReviewContext) {
  const { events } = context;
  const [result, set] = useState<Comparison>();
  const [busy, wait] = useState(false);
  const [message, say] = useState("");
  const [active, lock] = useState(false);
  const [discard, confirm] = useState(false);
  return (
    <details className="group">
      <summary>Check prior-year comparatives</summary>
      <p>
        Choose a verified portable 2.0 file with reviewed statements for the
        previous annual period. This local check leaves both engagements
        unchanged. Keep the original file and the separate comparison together.
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy || active) return;
          const file = new FormData(e.currentTarget).get("previous");
          if (!(file instanceof File)) return;
          set(undefined);
          say("");
          wait(true);
          try {
            set(await priorComparison(events, file));
          } catch (error) {
            say(
              error instanceof Error
                ? error.message
                : "Check the prior engagement.",
            );
          } finally {
            wait(false);
          }
        }}
      >
        <label>
          Prior-year snapshot
          <input
            disabled={busy || active}
            required
            type="file"
            name="previous"
            accept=".audit"
            onChange={() => {
              set(undefined);
              say("");
            }}
          />
        </label>
        <button disabled={busy || active}>
          {busy ? "Checking prior year…" : "Compare prior year"}
        </button>
      </form>
      {message && <p role="alert">{message}</p>}
      {active &&
        (discard ? (
          <div className="statementNote">
            <p>
              Clear this comparison and any unsaved adjustments? Download your
              schedule first to keep it.
            </p>
            <div className="statementTitle">
              <button
                onClick={() => {
                  set(undefined);
                  lock(false);
                  confirm(false);
                }}
              >
                Clear comparison
              </button>
              <button onClick={() => confirm(false)}>Keep comparison</button>
            </div>
          </div>
        ) : (
          <button onClick={() => confirm(true)}>
            Start another comparison
          </button>
        ))}
      {result && <Results context={context} data={result} onActive={lock} />}
    </details>
  );
}
