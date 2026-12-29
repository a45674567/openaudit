import { useMemo, useState } from "react";
import { decimal, type Row } from "./core";
import {
  method,
  defaults,
  journalRules,
  similarPayments,
  duplicateDefaults,
  type DuplicateRules,
  type JournalRules,
} from "./advanced";
import { paper } from "./pilot";
import type { Append } from "./audit";
import { download } from "./files";
import type { Result } from "./ledger";
import "./advanced.css";

function json(name: string, data: unknown) {
  return download(
    name,
    new TextEncoder().encode(JSON.stringify(data, null, 2)),
  );
}
const count = (n: number, label: string) =>
  n + " " + label + (n === 1 ? "" : "s");
const percent = (n: number | null) =>
  n === null ? "—" : (100 * n).toFixed(2) + "%";

export function JournalReview({
  result,
  run,
  append,
  disabled,
  busy,
  show,
}: {
  result: Result;
  run: (r: JournalRules) => void;
  append: Append;
  disabled: boolean;
  busy: boolean;
  show: (s: string) => void;
}) {
  const a = result.advanced,
    p = result.payload;
  const [preset, setPreset] = useState(a?.rules ?? defaults);
  const [error, fail] = useState("");
  const [saved, setSaved] = useState(false);
  const [edited, edit] = useState(false);
  const [loading, load] = useState(false);
  const summary = a
    ? [
        `${p.accepted} accepted · ${p.rejected} rejected · ${count(a.tested, "non-zero posting")} · ${count(a.findings, "finding")}`,
        a.relationships.skipped
          ? "Account relationships omitted · more than 250,000 combinations"
          : `${count(a.relationships.rare, "rare pair")} of ${a.relationships.total} · ${count(a.oversized, "journal")} over 32 accounts excluded`,
        `Benford · ${a.rules.side} · ${count(a.benford.total, "observation")} · mean absolute deviation ${percent(a.benford.mad)}`,
      ].join("\n")
    : "";
  return (
    <section className="oaAnalysis" aria-label="Journal analysis">
      <h3>Journal rules</h3>
      <p>
        Choose how many conditions a non-zero posting must meet. The user limit
        counts distinct journals per preparer. The month-end rule applies to
        manual postings.
      </p>
      <form
        key={JSON.stringify(preset)}
        onChange={() => edit(true)}
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          const applied = journalRules.safeParse({
            largeAUD: form.get("largeAUD"),
            userJournals: Number(form.get("userJournals")),
            closingDays: Number(form.get("closingDays")),
            minSignals: Number(form.get("minSignals")),
            rarePair: Number(form.get("rarePair")),
            side: form.get("side"),
          });
          if (!applied.success) {
            fail(
              "Check the rules. Use a positive AUD amount with up to 15 digits and two decimal places.",
            );
            return;
          }
          fail("");
          run(applied.data);
        }}
      >
        <div className="oaRuleFields">
          <label>
            At least (AUD)
            <input
              required
              inputMode="decimal"
              name="largeAUD"
              defaultValue={preset.largeAUD}
            />
          </label>
          <label>
            User journals at most
            <input
              required
              type="number"
              min="1"
              max="10000"
              name="userJournals"
              defaultValue={preset.userJournals}
            />
          </label>
          <label>
            Final days of month
            <input
              required
              type="number"
              min="1"
              max="28"
              name="closingDays"
              defaultValue={preset.closingDays}
            />
          </label>
          <label>
            Conditions required
            <select name="minSignals" defaultValue={preset.minSignals}>
              {[1, 2, 3].map((i) => (
                <option key={i}>{i}</option>
              ))}
            </select>
          </label>
          <label>
            Rare pair up to (journals)
            <input
              required
              type="number"
              min="1"
              max="10000"
              name="rarePair"
              defaultValue={preset.rarePair}
            />
          </label>
          <label>
            Benford population
            <select name="side" defaultValue={preset.side}>
              <option value="debit">Debits</option>
              <option value="credit">Credits</option>
              <option value="both">Both sides</option>
            </select>
          </label>
        </div>
        <div className="oaTools">
          <button className="primary" disabled={busy || loading}>
            Run journal rules
          </button>
          <label>
            Load rules from report.json
            <input
              disabled={busy || loading}
              type="file"
              accept=".json"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                load(true);
                try {
                  if (file.size > 100000) throw Error();
                  const { advanced } = JSON.parse(await file.text());
                  if (advanced.method !== method) throw Error();
                  const parsed = journalRules.parse(advanced.rules);
                  setPreset(parsed);
                  edit(true);
                  fail("");
                  e.target.form?.reset();
                } catch {
                  fail("Choose a valid journal report.json under 100 KB.");
                } finally {
                  load(false);
                }
              }}
            />
          </label>
        </div>
      </form>
      {error && <p role="alert">{error}</p>}
      {a && (
        <>
          {edited && (
            <p role="status">
              Run again to apply changes. Results and exports still use the
              previous rules.
            </p>
          )}
          <p className="oaStats">{summary}</p>
          <div className="oaTools">
            <button onClick={() => show("journal_findings")}>
              Journal findings
            </button>
            {!a.relationships.skipped && (
              <button onClick={() => show("account_pairs")}>
                Account pairs
              </button>
            )}
            <button
              disabled={disabled || saved || edited || busy}
              onClick={() =>
                append(
                  {
                    ...paper(
                      "Journal analysis · " + p.source.slice(0, 100),
                      [
                        `Run ${a.method} in ${p.engine}. Inspect exceptions and reconcile exclusions to the original ledger.\nCSV SHA-256 ${p.sourceHash}\nParquet SHA-256 ${p.hash}`,
                        JSON.stringify(a.rules),
                      ].join("\n"),
                      "ASA 240 / ASA 520",
                    ),
                    result:
                      summary +
                      "\n" +
                      JSON.stringify(
                        a.benford.digits.map((d) => [d.digit, d.count]),
                      ),
                  },
                  undefined,
                  [],
                  () => setSaved(true),
                )
              }
            >
              {saved ? "Draft saved" : "Save analysis draft"}
            </button>
          </div>
          <p>
            Pairs count journals containing both accounts, regardless of side.
            Example records refer to the ledger. Investigate the complete
            journal before drawing conclusions.
          </p>
          <details>
            <summary>
              Benford first digits · {a.benford.total} observations
            </summary>
            <p>
              {a.benford.total < 1000 && "Small population. "}Use naturally
              occurring values spanning multiple orders of magnitude. Both sides
              may repeat amounts. Differences alone cannot establish fraud.
            </p>
            <div className="oaTable">
              <table aria-label="First digit comparison">
                <thead>
                  <tr>
                    <th>Digit</th>
                    <th>Count</th>
                    <th>Observed</th>
                    <th>Expected</th>
                    <th>Gap (pp)</th>
                  </tr>
                </thead>
                <tbody>
                  {a.benford.digits.map((d) => (
                    <tr key={d.digit}>
                      <td>{d.digit}</td>
                      <td>{d.count}</td>
                      <td>
                        <div className="oaDigit">
                          {percent(d.observed)}
                          {d.observed !== null && (
                            <span aria-hidden>
                              <i style={{ width: percent(d.observed) }} />
                              <b style={{ left: percent(d.expected) }} />
                            </span>
                          )}
                        </div>
                      </td>
                      <td>{percent(d.expected)}</td>
                      <td>
                        {d.delta === null ? "—" : (d.delta * 100).toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </section>
  );
}
export function PaymentReview({
  rows,
  pick,
}: {
  rows: Row[];
  pick: (r: Row) => void;
}) {
  const [rules, apply] = useState<DuplicateRules>();
  const [page, flip] = useState(0);
  const report = useMemo(
    () => (rules ? similarPayments(rows, rules) : null),
    [rows, rules],
  );
  const sources = useMemo(() => new Map(rows.map((r) => [r.id, r])), [rows]);
  const offset = report && page * 10 < report.pairs.length ? page * 10 : 0;
  function source(id: string) {
    const r = sources.get(id)!;
    return (
      <button className="doc" onClick={() => pick(r)}>
        {r.supplier} · {r.invoice} · {r.currency} {decimal(r.cents)}
        <br />
        {r.date} · {r.source} · line {r.line}
      </button>
    );
  }
  return (
    <section className="group oaAnalysis" aria-label="Similar payments">
      <h3>Similar payments</h3>
      <p>
        Compare positive transactions with the same currency and amount.
        Supplier and invoice must each meet the similarity threshold after
        removing punctuation, spaces and non-ASCII characters. Exact matches
        stay in Transaction tests.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          apply({
            days: Number(f.get("days")),
            similarity: Number(f.get("similarity")),
          });
          flip(0);
        }}
      >
        <div className="oaRuleFields">
          <label>
            Days apart at most
            <input
              type="number"
              name="days"
              required
              min="0"
              max="366"
              defaultValue={duplicateDefaults.days}
            />
          </label>
          <label>
            Minimum similarity (%)
            <input
              type="number"
              required
              name="similarity"
              min="60"
              max="100"
              defaultValue={duplicateDefaults.similarity}
            />
          </label>
          <button className="primary" disabled={!rows.length}>
            Find similar payments
          </button>
        </div>
      </form>
      {report && (
        <>
          <p className="oaStats">
            {count(report.pairs.length, "possible pair")} ·{" "}
            {count(report.rules.days, "day")} · {report.rules.similarity}%
            minimum
            <br />
            {report.eligible} of {rows.length} rows eligible · {report.compared}{" "}
            of {report.candidates} pairs checked · {report.exact} exact
            <br />
            Excluded · {report.excluded.nonPositive} credits or zeros ·{" "}
            {report.excluded.missingDateOrCurrency} missing dates or currencies
            · {report.excluded.identifierLength} identifiers outside 3–64
            characters
          </p>
          {!!report.unexamined && (
            <p role="alert">
              Partial scan · {report.unexamined} candidate pairs unexamined.
              Limit of 25,000 comparisons or 2,000 findings reached.
            </p>
          )}
          {report.pairs.slice(offset, offset + 10).map((pair) => (
            <div key={pair.left + pair.right}>
              <p>
                {count(pair.days, "day")} apart ·{" "}
                {count(pair.supplierEdits, "supplier edit")} ·{" "}
                {count(pair.invoiceEdits, "invoice edit")}
              </p>
              {source(pair.left)}
              {source(pair.right)}
            </div>
          ))}
          <div className="oaTools">
            {offset > 0 && (
              <button onClick={() => flip(page - 1)}>Previous pairs</button>
            )}
            {offset + 10 < report.pairs.length && (
              <button onClick={() => flip(page + 1)}>Next pairs</button>
            )}
            <button
              onClick={() =>
                json("Similar-payments.json", {
                  ...report,
                  sources: Array.from(
                    new Set(
                      report.pairs.flatMap((pair) => [pair.left, pair.right]),
                    ),
                    (id) => sources.get(id),
                  ),
                })
              }
            >
              Export payment findings
            </button>
          </div>
        </>
      )}
    </section>
  );
}
