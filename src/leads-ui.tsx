import { trialSource, opening } from "./accounts";
import { useState } from "react";
import { ArrowLeft, FileSpreadsheet, ListChecks } from "lucide-react";
import { decimal, money, type Event } from "./core";
import { toCents } from "./balance";
import { readiness, type Item } from "./audit";
import { Sign, type Props } from "./engagement";
import { sheet } from "./files";
import { leadSchema, parseMapping, summarise, type Lead } from "./leads";

type Screen = Props & {
  canPrepare: boolean;
  openPaper: (target: string) => void;
  analytics: () => void;
};
type Edit = { base: Lead; parents: string[]; target: string };
type Report = ReturnType<typeof summarise>;
type Note = Lead["notes"][number];
const aud = (n: bigint | null) => (n === null ? "—" : money(n));
const pct = (n: bigint | null) => (n === null ? "—" : decimal(n) + "%");
const input = (v: string | null) => (v === null ? "" : decimal(BigInt(v)));
function cents(v: string) {
  if (!v.trim()) return null;
  try {
    return toCents(v);
  } catch {
    return null;
  }
}
function PaperLabel({ e, events }: { e?: Event; events: Event[] }) {
  const paper = e?.payload;
  if (paper?.kind !== "paper") return <>Unavailable workpaper</>;
  const risk =
    paper.response &&
    events.find((x) => x.id === paper.response!.revision)?.payload;
  return (
    <span>
      {paper.title}
      <small>
        {paper.assertion} · {risk?.kind === "risk" ? risk.area + " · " : ""}
        {paper.risk}
      </small>
    </span>
  );
}
function Totals({ report }: { report: Report }) {
  const { rows, gaps, captions, controls } = report;
  return (
    <section className="group leadTotals">
      <strong>
        {rows.length - gaps} of {rows.length} accounts mapped with a comparative
      </strong>
      <progress value={rows.length - gaps} max={rows.length} />
      <div className="balanceLine">
        <span>
          Current net <b>{aud(controls.current)}</b>
        </span>
        <span>
          Prior net <b>{aud(controls.prior)}</b>
        </span>
      </div>
      <small>
        Captions to investigate · {captions.filter((c) => c.investigate).length}{" "}
        · Flagged accounts · {rows.filter((r) => r.flagged).length}
      </small>
    </section>
  );
}
function Movements({
  report,
  events,
  edit,
  papers = [],
  openPaper,
}: {
  report: Report;
  events: Event[];
  edit?: (n: Note) => void;
  papers?: Event[];
  openPaper?: (id: string) => void;
}) {
  const [filter, find] = useState(""),
    [flagged, show] = useState(false),
    [limit, more] = useState(25);
  const visible = report.captions.filter(
    (c) =>
      (!flagged || c.investigate) &&
      (c.caption.toLowerCase().includes(filter.toLowerCase()) ||
        c.lines.some((l) =>
          l.account.toLowerCase().includes(filter.toLowerCase()),
        )),
  );
  const byId = new Map(events.map((e) => [e.id, e]));
  const available = new Set(papers.map((e) => e.id));
  return (
    <>
      <div className="balanceLine">
        <input
          type="search"
          placeholder="Find caption or account"
          aria-label="Find caption or account"
          value={filter}
          onChange={(e) => find(e.target.value)}
        />
        <label className="check">
          <input
            type="checkbox"
            checked={flagged}
            onChange={(e) => show(e.target.checked)}
          />{" "}
          Flagged only
        </label>
      </div>
      <p>
        <small>
          Change is current less prior, divided by the absolute prior amount for
          percentages. A dash means the comparison is unavailable.
        </small>
      </p>
      {!visible.length && <p>No matching captions.</p>}
      {visible.slice(0, limit).map((c) => (
        <Caption
          key={c.caption}
          {...{ c, events, edit, papers, openPaper, byId, available }}
        />
      ))}
      {visible.length > limit && (
        <button onClick={() => more(limit + 25)}>Show more captions</button>
      )}
    </>
  );
}
function Caption({
  c,
  events,
  edit,
  papers,
  openPaper,
  byId,
  available,
}: {
  c: Report["captions"][number];
  events: Event[];
  edit?: (n: Note) => void;
  papers: Event[];
  openPaper?: (id: string) => void;
  byId: Map<string, Event>;
  available: Set<string>;
}) {
  const [expanded, toggle] = useState(false);
  const update = (values: Partial<Note>) =>
    edit?.({
      caption: c.caption,
      explanation: c.explanation,
      papers: c.papers,
      ...values,
    });
  return (
    <details
      className="leadCaption"
      onToggle={(e) => toggle(e.currentTarget.open)}
    >
      <summary>
        <strong>{c.caption || "Unassigned"}</strong>
        {c.investigate && <span className="leadFlag">Investigate</span>}
        <span className="leadAmounts">
          {[
            ["Current", aud(c.current)],
            ["Prior", aud(c.prior)],
            ["Movement", aud(c.delta)],
            ["Change", pct(c.bp)],
          ].map(([title, value]) => (
            <span key={title}>
              <small>{title}</small>
              {value}
            </span>
          ))}
        </span>
        <small>
          {c.lines.length} {c.lines.length === 1 ? "account" : "accounts"} ·
          Workpapers {c.papers.length}
          {c.investigate && !c.explanation && " · Explanation required"}
        </small>
      </summary>
      {expanded && (
        <>
          <div className="ledger">
            <table aria-label={"Accounts in " + c.caption}>
              <thead>
                <tr>
                  {[
                    "Account",
                    "Current",
                    "Prior",
                    "Movement",
                    "Change",
                    "Flag",
                  ].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {c.lines.map((r) => (
                  <tr
                    key={r.account}
                    className={r.flagged ? "discrepancy" : ""}
                  >
                    <td data-label="Account">{r.account}</td>
                    <td data-label="Current">{aud(r.current)}</td>
                    <td data-label="Prior">{aud(r.prior)}</td>
                    <td data-label="Movement">{aud(r.delta)}</td>
                    <td data-label="Change">{pct(r.bp)}</td>
                    <td data-label="Flag">{r.flagged ? "Investigate" : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {edit && c.caption ? (
            <>
              <label>
                Movement explanation
                <textarea
                  name="explanation"
                  maxLength={10000}
                  value={c.explanation}
                  onChange={(e) => update({ explanation: e.target.value })}
                />
              </label>
              <h3>Supporting workpapers</h3>
              <p>
                <small>
                  Link submitted work to include its assertion and risk. Remove
                  outdated links before submitting.
                </small>
              </p>
              {!papers.length && !c.papers.length && (
                <p>No submitted workpapers available.</p>
              )}
              <div className="choicesList">
                {[...new Set([...c.papers, ...papers.map((p) => p.id)])].map(
                  (id) => (
                    <label key={id} className="check">
                      <input
                        type="checkbox"
                        checked={c.papers.includes(id)}
                        onChange={(e) =>
                          update({
                            papers: e.target.checked
                              ? [...c.papers, id]
                              : c.papers.filter((i) => i !== id),
                          })
                        }
                      />
                      {!available.has(id) && "Outdated · "}
                      <PaperLabel e={byId.get(id)} events={events} />
                    </label>
                  ),
                )}
              </div>
            </>
          ) : (
            <>
              <p>{c.explanation || "No explanation recorded"}</p>
              {c.papers.map((id) => {
                const paper = byId.get(id);
                return (
                  <button
                    className="doc"
                    key={id}
                    disabled={!paper}
                    onClick={() => paper && openPaper?.(paper.target)}
                  >
                    <ListChecks />
                    <PaperLabel e={paper} events={events} />
                    {!available.has(id) && " · Reassess"}
                  </button>
                );
              })}
            </>
          )}
        </>
      )}
    </details>
  );
}
function Editor({
  editor,
  trial,
  papers,
  events,
  cancel,
  save,
}: {
  editor: Edit;
  trial: Item<"balance">;
  papers: Event[];
  events: Event[];
  cancel: () => void;
  save: (p: Lead) => void;
}) {
  const { base } = editor;
  const [lines, setLines] = useState(() =>
    base.lines.map((l) => ({ ...l, prior: input(l.prior) })),
  );
  const [threshold, setThreshold] = useState(input(base.threshold)),
    [source, setSource] = useState(base.source),
    [notes, setNotes] = useState(base.notes),
    [conclusion, conclude] = useState(base.conclusion);
  const [error, fail] = useState(""),
    [loading, busy] = useState(false),
    [query, search] = useState(""),
    [page, move] = useState(0),
    [review, view] = useState(false);
  const names = new Set(lines.map((l) => l.caption.trim()).filter(Boolean));
  const p: Lead = {
    ...base,
    source: source.trim(),
    conclusion: conclusion.trim(),
    retirement: "",
    threshold: cents(threshold),
    lines: lines.map((l) => ({
      ...l,
      caption: l.caption.trim(),
      prior: cents(l.prior),
    })),
    notes: notes.filter((n) => names.has(n.caption)),
  };
  const report = summarise(p, trial.trial);
  function submit(ready: boolean) {
    if (threshold.trim() && (!p.threshold || BigInt(p.threshold) <= 0n))
      return fail(
        "Enter a positive AUD threshold with at most two decimal places.",
      );
    const bad = lines.find(
      (l, i) => l.prior.trim() && p.lines[i].prior === null,
    );
    if (bad)
      return fail(
        "Check prior AUD for " +
          bad.account +
          ". Use signed amounts with up to two decimal places.",
      );
    const parsed = leadSchema.safeParse({ ...p, ready });
    if (!parsed.success) return fail(parsed.error.issues[0].message);
    if (ready) {
      const issue = summarise(parsed.data, trial.trial).issue;
      if (issue) return fail(issue);
      const current = new Set(papers.map((e) => e.id));
      if (p.notes.some((n) => n.papers.some((id) => !current.has(id))))
        return fail(
          "Remove or replace outdated workpapers in the caption details.",
        );
    }
    save(parsed.data);
  }
  async function load(file: File) {
    busy(true);
    fail("");
    try {
      const next = parseMapping(await sheet(file), trial.trial);
      const map = new Map(next.map((l) => [l.account, l]));
      setLines(
        trial.trial.map((r) => {
          const m = map.get(r.account)!;
          return { ...m, prior: input(m.prior) };
        }),
      );
      setSource(file.name);
      move(0);
      search("");
    } catch (e) {
      fail(e instanceof Error ? e.message : String(e));
    } finally {
      busy(false);
    }
  }
  const visible = lines
    .map((l, i) => ({ l, i }))
    .filter(({ l }) =>
      l.account.toLowerCase().includes(query.trim().toLowerCase()),
    );
  const editLine = (index: number, patch: Partial<(typeof lines)[number]>) =>
    setLines(lines.map((l, i) => (index === i ? { ...l, ...patch } : l)));
  return (
    <>
      <div className="heading">
        <button onClick={cancel}>
          <ArrowLeft />
          Cancel
        </button>
        <strong>{trial.source}</strong>
      </div>
      <h2>Prepare lead schedules</h2>
      <div className="switchView">
        <button aria-pressed={!review} onClick={() => view(false)}>
          Map accounts
        </button>
        <button aria-pressed={review} onClick={() => view(true)}>
          Review movements
        </button>
      </div>
      <Totals report={report} />
      {!review ? (
        <>
          <section className="group">
            <h3>Financial statement captions</h3>
            <p>
              Enter signed prior-year amounts in AUD. Credits are negative. Use
              zero for a new account. Opening balances may differ from
              comparative figures.
            </p>
            <label>
              Replace mapping from CSV or Excel
              <input
                type="file"
                accept=".csv,.xlsx"
                disabled={loading}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) load(file);
                }}
              />
            </label>
            <small>
              Include every trial balance account once with columns account,
              caption and prior.
            </small>
            <label>
              Comparative source
              <input
                name="source"
                maxLength={512}
                value={source}
                onChange={(e) => setSource(e.target.value)}
              />
            </label>
            <label>
              Movement threshold · AUD
              <input
                inputMode="decimal"
                name="threshold"
                value={threshold}
                onChange={(e) => setThreshold(e.target.value)}
              />
            </label>
            <small>
              Investigate absolute movements at or above this amount for each
              caption and account.
            </small>
          </section>
          <div className="balanceLine">
            <input
              type="search"
              placeholder="Find account"
              aria-label="Find account"
              value={query}
              onChange={(e) => {
                search(e.target.value);
                move(0);
              }}
            />
            <button disabled={!page} onClick={() => move(page - 1)}>
              Previous
            </button>
            <span>
              {page + 1} / {Math.max(1, Math.ceil(visible.length / 50))}
            </span>
            <button
              disabled={(page + 1) * 50 >= visible.length}
              onClick={() => move(page + 1)}
            >
              Next
            </button>
          </div>
          <datalist id="captions">
            {[
              ...new Set([
                ...names,
                "Cash and cash equivalents",
                "Trade receivables",
                "Inventories",
                "Property, plant and equipment",
                "Trade payables",
                "Equity",
                "Revenue",
                "Cost of sales",
                "Operating expenses",
              ]),
            ].map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
          <section className="group">
            {visible.slice(page * 50, page * 50 + 50).map(({ l, i }) => (
              <div key={l.account} className="mapLine">
                <span>
                  <b>{l.account}</b>
                  <small>Current {aud(report.rows[i].current)}</small>
                </span>
                <label>
                  Caption
                  <input
                    aria-label={"Caption " + l.account}
                    list="captions"
                    maxLength={160}
                    value={l.caption}
                    onChange={(e) => editLine(i, { caption: e.target.value })}
                  />
                </label>
                <label>
                  Prior AUD
                  <input
                    aria-label={"Prior " + l.account}
                    maxLength={64}
                    value={l.prior}
                    onChange={(e) => editLine(i, { prior: e.target.value })}
                  />
                </label>
              </div>
            ))}
            {!visible.length && "No matching accounts."}
          </section>
          <button onClick={() => view(true)}>Continue to movements</button>
        </>
      ) : (
        <>
          <p>
            Movement threshold ·{" "}
            {aud(p.threshold === null ? null : BigInt(p.threshold))}
          </p>
          <Movements
            {...{ report, events, papers }}
            edit={(n) =>
              setNotes([...notes.filter((x) => x.caption !== n.caption), n])
            }
          />
          <label>
            Schedule conclusion
            <textarea
              name="conclusion"
              maxLength={10000}
              value={conclusion}
              onChange={(e) => conclude(e.target.value)}
            />
          </label>
        </>
      )}
      {notes.some(
        (n) => !names.has(n.caption) && (n.explanation || n.papers.length),
      ) && (
        <p role="alert">
          Saving drops notes and links for removed captions. Check the revised
          mapping first.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="balanceLine leadActions">
        <button disabled={loading} onClick={() => submit(false)}>
          Save schedule draft
        </button>
        {review && (
          <button
            disabled={loading}
            className="primary"
            onClick={() => submit(true)}
          >
            Submit schedules for review
          </button>
        )}
      </div>
    </>
  );
}
export function Leads(props: Screen) {
  const { events, append, canPrepare, analytics, openPaper } = props;
  const { balances, leads, papers: groups, invalid } = readiness(events);
  const papers = groups
    .flat()
    .filter(
      (e) =>
        e.payload.kind === "paper" && e.payload.ready && !invalid.has(e.target),
    );
  const [editor, edit] = useState<Edit>();
  const byId = new Map(events.map((e) => [e.id, e]));
  const sources = balances.flatMap((g) => {
    const b = g[0],
      l = byId.get(b.target);
    if (l?.payload.kind !== "ledger" || b.payload.kind !== "balance") return [];
    const schedules = leads.find((v) => v.group[0].target === l.target);
    return [
      {
        balance: b,
        trial: b.payload,
        ledger: l,
        name: l.payload.source,
        schedules,
        conflict: g.length > 1,
      },
    ];
  });
  const source = sources.find((s) => s.ledger.target === editor?.target);
  if (editor && source) {
    const ids = source.schedules?.group.map((e) => e.id) ?? [];
    const changed =
      source.conflict ||
      source.balance.id !== editor.base.balance ||
      ids.length !== editor.parents.length ||
      ids.some((id) => !editor.parents.includes(id));
    const original = byId.get(editor.base.balance)?.payload;
    if (original?.kind !== "balance")
      return <p>Waiting for the linked trial balance.</p>;
    return (
      <div className="leads">
        {changed && (
          <p role="alert">
            Another revision arrived while you were editing. Saving preserves
            your version for reconciliation against the new records.
          </p>
        )}
        <Editor
          {...{ editor, events, papers }}
          trial={original}
          cancel={() => edit(undefined)}
          save={(p) =>
            append(p, editor.target, editor.parents, () => edit(undefined))
          }
        />
      </div>
    );
  }
  return (
    <div className="leads">
      <h2>Lead schedules</h2>
      {!sources.length ? (
        <div className="empty">
          <FileSpreadsheet />
          <h3>Start with a trial balance</h3>
          <p>
            Import the general ledger and submit a trial balance reconciliation
            in Analytics to map accounts to financial statement captions.
          </p>
          <button className="primary" onClick={analytics}>
            Open Analytics
          </button>
        </div>
      ) : (
        <p>
          Map accounts to financial statement captions and compare current and
          prior-year amounts in AUD.
        </p>
      )}
      {sources.map(({ ledger, name, trial, balance, conflict, schedules }) => {
        function start(previous?: Lead) {
          const prior = new Map(
            (
              previous?.lines ??
              trialSource(balance)?.prior ??
              opening(events)
            ).map((l) => [l.account, l]),
          );
          edit({
            target: ledger.target,
            parents: schedules?.group.map((e) => e.id) ?? [],
            base: {
              kind: "lead",
              ledger: ledger.id,
              balance: balance.id,
              ready: false,
              retirement: "",
              lines: trial.trial.map(
                ({ account }) =>
                  prior.get(account) ?? { account, caption: "", prior: null },
              ),
              source: previous?.source ?? "",
              threshold: previous?.threshold ?? null,
              notes: previous?.notes ?? [],
              conclusion: previous?.conclusion ?? "",
            },
          });
        }
        return (
          <section key={ledger.id}>
            <h3>
              {name} · {trial.source}
            </h3>
            {conflict && (
              <p role="alert">
                Resolve the trial balance conflict in Analytics first.
              </p>
            )}
            {!conflict && !schedules && canPrepare && (
              <button className="primary" onClick={() => start()}>
                <FileSpreadsheet />
                Map accounts
              </button>
            )}
            {!schedules && !canPrepare && <p>No schedule submitted.</p>}
            {schedules?.status === "Conflict" && (
              <p className="conflict">
                Concurrent schedules. Compare every revision and use one as the
                starting point for reconciliation.
              </p>
            )}
            {schedules?.group.map((e) => {
              const p = e.payload;
              if (p.kind !== "lead") return null;
              const original = byId.get(p.balance)?.payload;
              if (original?.kind !== "balance")
                return <p key={e.id}>Waiting for the linked trial balance.</p>;
              const report = summarise(p, original.trial);
              const status = schedules.status;
              return (
                <article className="group" key={e.id}>
                  <div className="heading">
                    <strong>{original.source}</strong>
                    <b className="riskStatus">{status}</b>
                  </div>
                  <p>
                    Comparative · {p.source || "No source recorded"}
                    <br />
                    Movement threshold ·{" "}
                    {aud(p.threshold === null ? null : BigInt(p.threshold))}
                  </p>
                  {status === "Reassess" && (
                    <p role="alert">
                      The trial balance or supporting work changed. Revising
                      keeps mappings for matching account codes. Recheck
                      comparatives, explanations and links.
                    </p>
                  )}
                  {status === "Pending source review" && (
                    <p>
                      Review the reconciliation and any linked workpapers and
                      risk assessments before approving this schedule.
                    </p>
                  )}
                  {p.retirement ? (
                    <p>Retirement · {p.retirement}</p>
                  ) : (
                    <>
                      <Totals report={report} />
                      <Movements {...{ report, events, papers, openPaper }} />
                      <p>Conclusion · {p.conclusion || "Pending"}</p>
                    </>
                  )}
                  {["Reviewed", "Awaiting review", "Retired"].includes(
                    status,
                  ) ? (
                    <Sign e={e} {...props} />
                  ) : (
                    <p>
                      {e.by} · {new Date(e.at).toLocaleString()}
                    </p>
                  )}
                  {canPrepare && !conflict && (
                    <button onClick={() => start(p)}>
                      {status === "Conflict"
                        ? "Use this schedule"
                        : p.retirement
                          ? "Reactivate schedules"
                          : "Revise schedules"}
                    </button>
                  )}
                  {canPrepare && !p.retirement && status !== "Conflict" && (
                    <details>
                      <summary>Retire schedules</summary>
                      <form
                        onSubmit={(f) => {
                          f.preventDefault();
                          const retirement = String(
                            new FormData(f.currentTarget).get("reason"),
                          ).trim();
                          if (retirement)
                            append(
                              { ...p, ready: true, retirement },
                              e.target,
                              [e.id],
                            );
                        }}
                      >
                        <label>
                          Reason for retirement
                          <textarea name="reason" required maxLength={10000} />
                        </label>
                        <button>Submit retirement for review</button>
                      </form>
                    </details>
                  )}
                </article>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}
