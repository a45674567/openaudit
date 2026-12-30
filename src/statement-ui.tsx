import { useRef, useState } from "react";
import {
  frameworks,
  type AccountBasis,
  type Preparation,
} from "./accounts-pack";
import "./statement.css";

export function StatementEditor({
  basis,
  draft,
  change,
  disabled,
}: {
  disabled: boolean;
  basis: AccountBasis;
  draft: Preparation;
  change: (draft: Preparation) => void;
}) {
  const statements = Array.from(new Set(basis.facts.map((f) => f.statement)));
  const [statement, setStatement] = useState("Financial position"),
    [index, choose] = useState(
      () =>
        (basis.facts.find((f) => f.statement === "Financial position" && f.note)
          ?.note ?? 1) - 1,
    );
  const select = useRef<HTMLSelectElement>(null);
  const rows = basis.facts.filter((f) => f.statement === statement);
  const note = basis.notes[index],
    wording = draft.notes[index];
  function edit(patch: Partial<Pick<typeof wording, "text" | "policy">>) {
    const notes = draft.notes.slice();
    notes[index] = { ...wording, ...patch };
    change({ ...draft, notes });
  }
  return (
    <>
      <div className="statementTitle">
        <label>
          Statement preview
          <select
            value={statement}
            onChange={(e) => {
              setStatement(e.target.value);
              const linked = basis.facts.find(
                (f) => f.statement === e.target.value && f.note,
              );
              if (linked?.note) choose(linked.note - 1);
            }}
          >
            {statements.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <small>AUD · {basis.period}</small>
      </div>
      <div
        className="statementTable"
        tabIndex={0}
        role="region"
        aria-label={statement}
      >
        <table aria-label={statement}>
          <thead>
            <tr>
              <th scope="col">Caption</th>
              <th scope="col">Note</th>
              <th scope="col">Current</th>
              <th scope="col">Prior</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr
                key={r.line}
                className={
                  r.total
                    ? "subtotal"
                    : r.note === note?.note
                      ? "selectedLine"
                      : ""
                }
              >
                <th scope="row">{r.label}</th>
                <td>
                  {r.note !== null && (
                    <button
                      type="button"
                      aria-label={"Note " + r.note + " · " + r.label}
                      onClick={() => {
                        choose(r.note! - 1);
                        select.current?.focus();
                        select.current?.scrollIntoView({ block: "center" });
                      }}
                    >
                      {r.note}
                    </button>
                  )}
                </td>
                <td>{r.current}</td>
                <td>{r.prior}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.some((r) => r.note) && (
        <p>
          Calculated and movement lines have no direct account notes. Check the
          reviewed reporting revision for the inputs.
        </p>
      )}
      {(statement === "Changes in equity" || statement === "Cash flows") && (
        <p>Movement source · {basis.movementSource}</p>
      )}
      {note && rows.some((r) => r.note) && (
        <section className="statementNote">
          <div className="statementTitle">
            <label>
              Supporting note
              <select
                ref={select}
                value={index}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  choose(n);
                  const linked = basis.facts.find((f) => f.note === n + 1);
                  if (linked) setStatement(linked.statement);
                }}
              >
                {basis.notes.map((n, i) => (
                  <option key={n.note} value={i}>
                    Note {n.note} · {n.caption}
                  </option>
                ))}
              </select>
            </label>
            <small>
              {draft.notes.filter((n) => n.text.trim()).length} of{" "}
              {draft.notes.length} explained
            </small>
          </div>
          <p>
            {note.section} · Current {note.current} · Prior {note.prior} ·
            Movement {note.movement} AUD
          </p>
          <div
            className="statementTable"
            tabIndex={0}
            role="region"
            aria-label="Account reconciliation"
          >
            <table aria-label="Supporting accounts">
              <thead>
                <tr>
                  {["Account", "Before", "Journals", "Current", "Prior"].map(
                    (h) => (
                      <th key={h} scope="col">
                        {h}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {note.accounts.map((a) => (
                  <tr key={a.account}>
                    <th scope="row">{a.account}</th>
                    <td>{a.presented.original}</td>
                    <td>{a.presented.adjustment}</td>
                    <td>{a.presented.current}</td>
                    <td>{a.presented.prior}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="subtotal">
                  <th scope="row">Total</th>
                  <td>{note.original}</td>
                  <td>{note.adjustment}</td>
                  <td>{note.current}</td>
                  <td>{note.prior}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          <details>
            <summary>Ledger cents and source revisions</summary>
            <p>
              Amounts above use statement signs. Below, a debit is positive and
              a credit is negative.
            </p>
            {note.accounts.map((a) => (
              <p key={a.account}>
                Account {a.account} · {a.original} + ({a.change}) = {a.closing}{" "}
                cents · prior {a.prior} cents
                <br />
                Journals · {a.entries.join(", ") || "None"}
              </p>
            ))}
            <p>
              Reporting · {basis.report}
              <br />
              Reconciliation · {basis.source[0]}
              <br />
              Lead schedule · {basis.source[1]}
              {basis.source[2] && (
                <>
                  <br />
                  Adjustments · {basis.source[2]}
                </>
              )}
            </p>
          </details>
          <label>
            Linked policy
            <select
              disabled={disabled}
              value={wording.policy ?? ""}
              onChange={(e) => edit({ policy: Number(e.target.value) || null })}
            >
              <option value="">No reference</option>
              {frameworks[draft.template].map((title, i) => (
                <option key={title} value={i + 1}>
                  {i + 1} · {title}
                </option>
              ))}
            </select>
          </label>
          {wording.policy && (
            <small className="policyDetail">
              {frameworks[draft.template][wording.policy - 1]}
            </small>
          )}
          <label>
            Note explanation
            <textarea
              maxLength={2000}
              readOnly={disabled}
              value={wording.text}
              placeholder="Explain the balance, significant movement or measurement basis."
              onChange={(e) => edit({ text: e.target.value })}
            />
          </label>
        </section>
      )}
      <h3>Accounting policies and disclosures</h3>
      {frameworks[draft.template].map((title, i) => (
        <label key={title}>
          {i + 1} · {title}
          <textarea
            name="policy"
            readOnly={disabled}
            maxLength={2000}
            required
            value={draft.policies[i]}
            onChange={(e) => {
              const policies = draft.policies.slice();
              policies[i] = e.target.value;
              change({ ...draft, policies });
            }}
          />
        </label>
      ))}
    </>
  );
}
