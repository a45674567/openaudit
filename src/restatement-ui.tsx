import { ComparativeDraft, type ReviewContext } from "./comparative-review-ui";
import { useState, useMemo, useEffect } from "react";
import type { Comparison } from "./continuity";
import {
  readSchedule,
  reconcile,
  saveSchedule,
  type Change,
} from "./restatement";
import { scheduleWorkbook } from "./restatement-export";
import { download } from "./files";

type Assessment = ReturnType<typeof reconcile>;
const blank = (): Change => ({
  reference: "",
  type: "Restatement",
  reason: "",
  evidence: "",
  lines: [],
  effects: [],
});
const pageSize = 40;
function Pages({
  count,
  offset,
  move,
}: {
  count: number;
  offset: number;
  move: (n: number) => void;
}) {
  return count > pageSize ? (
    <div className="statementTitle">
      <button
        type="button"
        disabled={!offset}
        onClick={() => move(offset - pageSize)}
      >
        Previous page
      </button>
      <small>
        {offset + 1}–{Math.min(count, offset + pageSize)} of {count}
      </small>
      <button
        type="button"
        disabled={offset + pageSize >= count}
        onClick={() => move(offset + pageSize)}
      >
        Next page
      </button>
    </div>
  ) : null;
}

function AccountTable({ report }: { report: Assessment }) {
  const [offset, move] = useState(0),
    [query, search] = useState("");
  const rows = report.accounts.filter((a) =>
    a.account.toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <>
      <label>
        Find account code
        <input
          value={query}
          type="search"
          onChange={(e) => {
            search(e.target.value);
            move(0);
          }}
        />
      </label>
      <div
        className="oaTable digitalFacts"
        role="region"
        aria-label="Account reconciliation"
        tabIndex={0}
      >
        <table>
          <thead>
            <tr>
              {[
                "Account",
                "Residual",
                "Previous",
                "Restatement",
                "Reclassification",
                "Adjusted",
                "Comparative",
              ].map((s) => (
                <th key={s} scope="col">
                  {s}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(offset, offset + pageSize).map((a) => (
              <tr key={a.account}>
                <th scope="row">
                  {a.account} · {a.open ? "Open" : "Reconciled"}
                  <br />
                  <small>
                    {[...new Set([...a.references, ...a.explanations])].join(
                      ", ",
                    )}
                  </small>
                </th>
                <td>{a.residual ?? "—"}</td>
                <td>{a.previous ?? "Missing"}</td>
                <td>{a.restated}</td>
                <td>{a.reclassified}</td>
                <td>{a.adjusted ?? "—"}</td>
                <td>{a.comparative ?? "Missing"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length && <p>No matching accounts.</p>}
      <Pages count={rows.length} offset={offset} move={move} />
    </>
  );
}

function ChangeEditor({
  report,
  initial,
  apply,
  cancel,
}: {
  report: Assessment;
  initial?: Change;
  apply: (entry: Change) => void;
  cancel: () => void;
}) {
  const [entry, set] = useState(initial ?? blank);
  const [error, say] = useState("");
  const [offset, move] = useState(0);
  function patch(p: Partial<Change>) {
    set({ ...entry, ...p });
    say("");
  }
  function updateLine(i: number, p: Partial<Change["lines"][number]>) {
    patch({
      lines: entry.lines.map((old, j) => (i === j ? { ...old, ...p } : old)),
    });
  }
  return (
    <form
      className="adjustmentForm"
      onSubmit={(e) => {
        e.preventDefault();
        try {
          apply(entry);
        } catch (err) {
          say(err instanceof Error ? err.message : "Check this adjustment.");
        }
      }}
    >
      <div className="statementTitle">
        <label>
          Change reference
          <input
            required
            maxLength={60}
            value={entry.reference}
            onChange={(e) => patch({ reference: e.target.value })}
          />
        </label>
        <label>
          Change type
          <select
            value={entry.type}
            onChange={(e) => patch({ type: e.target.value as Change["type"] })}
          >
            <option>Restatement</option>
            <option>Reclassification</option>
          </select>
        </label>
      </div>
      <label>
        Reason for change
        <textarea
          required
          rows={2}
          maxLength={1500}
          value={entry.reason}
          onChange={(e) => patch({ reason: e.target.value })}
        />
      </label>
      <label>
        Evidence reference
        <input
          required
          maxLength={500}
          value={entry.evidence}
          onChange={(e) => patch({ evidence: e.target.value })}
        />
      </label>
      <strong>Signed postings · AUD</strong>
      <p>
        Enter debits as positive and credits as negative. Each change must
        balance. For a presentation-only reclassification, leave postings empty
        and select the affected lines.
      </p>
      <datalist id="adjustmentAccounts">
        {report.accounts.map((a) => (
          <option value={a.account} key={a.account}>
            {a.residual ?? "Missing"}
          </option>
        ))}
      </datalist>
      {entry.lines.map((l, i) => (
        <div className="adjustmentLine" key={i}>
          <label>
            Account {i + 1}
            <input
              required
              maxLength={128}
              list="adjustmentAccounts"
              value={l.account}
              onChange={(e) => updateLine(i, { account: e.target.value })}
            />
          </label>
          <label>
            Signed AUD {i + 1}
            <input
              required
              maxLength={64}
              value={l.amount}
              onChange={(e) => updateLine(i, { amount: e.target.value })}
            />
          </label>
          <button
            type="button"
            aria-label={"Remove posting " + (i + 1)}
            onClick={() =>
              patch({ lines: entry.lines.filter((_, j) => j !== i) })
            }
          >
            Remove
          </button>
        </div>
      ))}
      <div className="statementTitle">
        <button
          type="button"
          onClick={() =>
            patch({ lines: [...entry.lines, { account: "", amount: "" }] })
          }
        >
          Add posting
        </button>
        {!entry.lines.length && (
          <button
            type="button"
            onClick={() =>
              patch({
                lines: report.accounts.flatMap((a) =>
                  a.residual && a.residual !== "0.00"
                    ? [{ account: a.account, amount: a.residual }]
                    : [],
                ),
              })
            }
          >
            Use outstanding amounts
          </button>
        )}
      </div>
      {!!report.effects.length && (
        <>
          <strong>
            Statement and mapping effects · {entry.effects.length} selected
          </strong>
          <p>
            Select only differences this change explains. These references do
            not contribute to the journal. For a missing account, selection
            confirms intentional addition or removal and uses zero for the
            absent side in calculations only.
          </p>
          <div className="adjustmentEffects">
            {report.effects
              .slice(offset, offset + pageSize)
              .map(({ index, row: r, references }) => (
                <label key={index} className="check">
                  <input
                    type="checkbox"
                    checked={entry.effects.includes(index)}
                    onChange={(e) =>
                      patch({
                        effects: e.target.checked
                          ? [...entry.effects, index]
                          : entry.effects.filter((i) => i !== index),
                      })
                    }
                  />
                  <span>
                    {r.label} · {r.previous?.amount ?? "Missing"} →{" "}
                    {r.comparative?.amount ?? "Missing"}
                    <br />
                    <small>
                      {r.group} · {r.status}
                      {references.length ? " · " + references.join(", ") : ""}
                    </small>
                    {r.kind === "Account" && (
                      <>
                        <br />
                        <small>
                          {r.previous?.mapping?.caption ?? "Missing"} →{" "}
                          {r.comparative?.mapping?.caption ?? "Missing"}
                        </small>
                      </>
                    )}
                  </span>
                </label>
              ))}
          </div>
          <Pages count={report.effects.length} offset={offset} move={move} />
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="statementTitle">
        <button className="primary">
          {initial ? "Update change" : "Apply change"}
        </button>
        <button type="button" onClick={cancel}>
          Cancel change
        </button>
      </div>
    </form>
  );
}

export function Restatements({
  data,
  context,
  onActive,
}: {
  data: Comparison;
  context: ReviewContext;
  onActive: (active: boolean) => void;
}) {
  const revision = JSON.stringify([
    context.actor,
    ...context.events.map((e) => e.id).sort(),
  ]);
  const [base] = useState(revision);
  const [entries, set] = useState<Change[]>([]);
  const [edit, choose] = useState<number>();
  const [message, say] = useState("");
  const [busy, wait] = useState(false);
  const [pending, stage] = useState<Change[]>();
  const [remove, confirmRemoval] = useState<number>();
  const active = entries.length > 0 || edit !== undefined || busy;
  useEffect(() => onActive(active), [active, onActive]);
  const report = useMemo(() => reconcile(data, entries), [data, entries]);
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    say("");
    wait(true);
    try {
      await fn();
    } catch (e) {
      say(e instanceof Error ? e.message : "Check the schedule file.");
    } finally {
      wait(false);
    }
  }
  return (
    <details className="group adjustments">
      <summary>Reconcile comparative changes</summary>
      <section className="accountsEditor" aria-label="Comparative adjustments">
        <p role="status">
          {report.openAccounts} open{" "}
          {report.openAccounts === 1 ? "account" : "accounts"} ·{" "}
          {report.openStatements} open{" "}
          {report.openStatements === 1 ? "statement line" : "statement lines"} ·{" "}
          {entries.length} {entries.length === 1 ? "change" : "changes"}
        </p>
        <p>
          Use the signed residuals to explain the differences. This schedule
          stays outside both engagements. Download it before leaving or
          comparing another file. Reconciliation records arithmetic and
          explanations only.
        </p>
        <AccountTable report={report} />
        {edit !== undefined ? (
          <ChangeEditor
            initial={entries[edit]}
            report={report}
            cancel={() => choose(undefined)}
            apply={(change) => {
              const trial = entries.slice();
              trial[edit] = change;
              set(reconcile(data, trial).entries);
              choose(undefined);
              say("");
            }}
          />
        ) : (
          <>
            {entries.map((entry, i) => (
              <details key={entry.reference}>
                <summary>
                  {entry.reference} · {entry.type}
                </summary>
                <p>{entry.reason}</p>
                <p>Evidence · {entry.evidence}</p>
                {entry.lines.map((l) => (
                  <p key={l.account}>
                    {l.account} · {l.amount} AUD
                  </p>
                ))}
                {entry.effects.map((j) => (
                  <p key={j}>
                    {data.rows[j].group} · {data.rows[j].label}
                  </p>
                ))}
                <div className="statementTitle">
                  <button
                    disabled={busy || !!pending || remove !== undefined}
                    onClick={() => {
                      say("");
                      choose(i);
                    }}
                  >
                    Edit change
                  </button>
                  <button
                    disabled={busy || !!pending || remove !== undefined}
                    onClick={() => confirmRemoval(i)}
                  >
                    Remove change
                  </button>
                  {remove === i && (
                    <>
                      <p>Remove {entry.reference} from this schedule?</p>
                      <button
                        onClick={() => {
                          set(entries.filter((_, j) => j !== i));
                          confirmRemoval(undefined);
                          say("");
                        }}
                      >
                        Confirm removal
                      </button>
                      <button onClick={() => confirmRemoval(undefined)}>
                        Keep change
                      </button>
                    </>
                  )}
                </div>
              </details>
            ))}
            {pending ? (
              <div className="statementNote">
                <p>Replace the current schedule with the selected file?</p>
                <div className="statementTitle">
                  <button
                    onClick={() => {
                      set(pending);
                      stage(undefined);
                    }}
                  >
                    Replace schedule
                  </button>
                  <button onClick={() => stage(undefined)}>
                    Keep current schedule
                  </button>
                </div>
              </div>
            ) : (
              <div className="statementTitle">
                <button
                  className="primary"
                  disabled={busy || remove !== undefined}
                  onClick={() => {
                    say("");
                    choose(entries.length);
                  }}
                >
                  Add comparative change
                </button>
                <button
                  disabled={busy}
                  onClick={() =>
                    void run(async () =>
                      download(
                        "Adjustments.json",
                        new TextEncoder().encode(
                          await saveSchedule(data, entries),
                        ),
                      ),
                    )
                  }
                >
                  Save adjustments
                </button>
                <button
                  disabled={busy}
                  onClick={() =>
                    void run(async () =>
                      download(
                        "Reconciliation.xlsx",
                        await scheduleWorkbook(data, entries),
                      ),
                    )
                  }
                >
                  Export reconciliation
                </button>
              </div>
            )}
            <label>
              Resume adjustments
              <input
                type="file"
                accept=".json"
                disabled={busy || !!pending || remove !== undefined}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f)
                    void run(async () => {
                      const restored = await readSchedule(data, f);
                      if (entries.length) stage(restored);
                      else set(restored);
                    });
                }}
              />
            </label>
            {message && <p role="alert">{message}</p>}
            <ComparativeDraft
              data={data}
              entries={entries}
              context={context}
              blocked={
                busy || !!report.open || !!pending || remove !== undefined
              }
              stale={base !== revision}
            />
          </>
        )}
      </section>
    </details>
  );
}
