import { useState } from "react";
import { ArrowLeft, Plus, Scale, Trash2 } from "lucide-react";
import { decimal, money, uuid, type Event } from "./core";
import { levels, materialityBand, readiness, type Item } from "./audit";
import { Sign, type Props } from "./engagement";
import { toCents } from "./balance";
import {
  categories,
  postings,
  treatments,
  registerSchema,
  entryIssue,
  exposureOf,
  journalTotals,
  validateRegister,
  type Difference,
  type Register,
} from "./misstatements";

type Sources = {
  papers: { e: Event; paper: Item<"paper"> }[];
  balances: { e: Event; balance: Item<"balance"> }[];
  byId: Map<string, Event>;
};
type Screen = Props & {
  canPrepare: boolean;
  openPaper: (target: string) => void;
  planning: () => void;
};
const blank = () => ({ account: "", debit: "", credit: "" });
function create(): Difference {
  return {
    id: uuid(),
    description: "",
    category: "Factual",
    paper: null,
    balance: null,
    posting: "No entry",
    lines: [],
    amount: "0",
    treatment: "Proposed",
    basis: "",
    response: "",
  };
}
function fromPaper(e: Event) {
  const d = create(),
    p = e.payload;
  if (p.kind !== "paper") return d;
  return {
    ...d,
    paper: e.id,
    amount: String(p.adjustment),
    description: p.title.slice(0, 500),
    basis: p.result.slice(0, 5000),
    treatment: p.corrected ? ("Corrected" as const) : ("Proposed" as const),
  };
}
function Summary({ data, byId }: { data: Register; byId: Sources["byId"] }) {
  const { gross, net, corrected, proposed } = exposureOf(data);
  const threshold = byId.get(data.threshold ?? ""),
    p = threshold?.payload;
  const limits =
    p?.kind === "threshold"
      ? levels(p.benchmark, p.rate, p.performance)
      : undefined;
  return (
    <section className="group differenceTotals">
      <div className="balanceLine">
        <strong>Gross exposure vs materiality</strong>
        <span
          className={
            limits && gross >= BigInt(limits.performance)
              ? "leadFlag"
              : "riskStatus"
          }
        >
          {materialityBand(gross, threshold)}
        </span>
      </div>
      <div className="leadAmounts">
        {[
          ["Outstanding gross", gross],
          ["Outstanding net", net],
          ["Proposed gross", proposed],
          ["Corrected gross", corrected],
        ].map(([label, n]) => (
          <span key={String(label)}>
            <small>{String(label)}</small>
            {money(BigInt(n))}
          </span>
        ))}
      </div>
      {limits && (
        <small>
          Overall {money(limits.overall)} · Performance{" "}
          {money(limits.performance)}
        </small>
      )}
      <small>
        Outstanding amounts include proposed and uncorrected items. Assess
        nature and circumstances at any amount.
      </small>
    </section>
  );
}
function ItemEditor({
  item,
  sources,
  cancel,
  apply,
}: {
  item: Difference;
  sources: Sources;
  cancel: () => void;
  apply: (d: Difference) => void;
}) {
  const [d, set] = useState(item),
    [amount, value] = useState(
      item.amount === "0" ? "" : decimal(BigInt(item.amount)),
    ),
    [error, fail] = useState("");
  const [rows, change] = useState(() =>
    item.lines.length
      ? item.lines.map((l) => ({
          account: l.account,
          debit: BigInt(l.cents) > 0n ? decimal(BigInt(l.cents)) : "",
          credit: BigInt(l.cents) < 0n ? decimal(-BigInt(l.cents)) : "",
        }))
      : [blank(), blank()],
  );
  const update = (patch: Partial<Difference>) => {
    fail("");
    set({ ...d, ...patch });
  };
  const paper = sources.papers.find((x) => x.e.id === d.paper)?.paper;
  const balance = sources.balances.find((x) => x.e.id === d.balance)?.balance;
  function bind(id: string) {
    const p = sources.papers.find((x) => x.e.id === id)?.paper;
    if (p?.adjustment) value(decimal(p.adjustment));
    update({ paper: id || null });
  }
  const amounts = rows.map((r) => {
    try {
      return {
        debit: BigInt(toCents(r.debit || "0")),
        credit: BigInt(toCents(r.credit || "0")),
      };
    } catch {
      return null;
    }
  });
  const debit = amounts.reduce((s, l) => s + (l?.debit ?? 0n), 0n),
    credit = amounts.reduce((s, l) => s + (l?.credit ?? 0n), 0n);
  function save() {
    try {
      if (d.paper && !paper)
        throw Error(
          "Choose a current submitted paper or unlink the old revision.",
        );
      if (d.posting !== "No entry" && !balance)
        throw Error("Choose a current trial balance.");
      if (!amount.trim())
        throw Error(
          "Enter a signed amount. Use zero for a qualitative disclosure.",
        );
      const lines =
        d.posting === "Journal"
          ? rows.map((r, i) => {
              const pair = amounts[i];
              if (
                !pair ||
                pair.credit < 0n ||
                pair.debit < 0n ||
                !!pair.credit === !!pair.debit
              )
                throw Error(
                  "Enter a single positive debit or credit on line " +
                    (i + 1) +
                    ".",
                );
              if (!balance?.trial.some((t) => t.account === r.account.trim()))
                throw Error(
                  "Choose a trial balance account on line " + (i + 1) + ".",
                );
              return {
                account: r.account.trim(),
                cents: String(pair.debit - pair.credit),
              };
            })
          : [];
      const next = {
        ...d,
        description: d.description.trim(),
        amount: toCents(amount),
        lines,
        balance: d.posting === "No entry" ? null : d.balance,
      };
      const issue = entryIssue(next);
      if (issue) throw Error(issue);
      apply(next);
    } catch (e) {
      fail(e instanceof Error ? e.message : String(e));
    }
  }
  return (
    <div className="differenceEdit">
      <div className="heading">
        <button onClick={cancel}>
          <ArrowLeft />
          Cancel
        </button>
        <h2>Misstatement</h2>
      </div>
      <section className="group">
        <label>
          Description
          <input
            name="description"
            maxLength={500}
            value={d.description}
            onChange={(e) => update({ description: e.target.value })}
          />
        </label>
        <label>
          Supporting workpaper
          <select
            name="paper"
            value={d.paper ?? ""}
            onChange={(e) => bind(e.target.value)}
          >
            <option value="">Standalone finding</option>
            {d.paper && !paper && (
              <option disabled value={d.paper}>
                Reassessment required
              </option>
            )}
            {sources.papers.map(({ e, paper: p }) => (
              <option key={e.id} value={e.id}>
                {p.title} · {money(p.adjustment)}
              </option>
            ))}
          </select>
        </label>
        {paper && (
          <small>
            {paper.assertion} · {paper.result}{" "}
            {paper.corrected && " · Marked corrected in workpaper"}
          </small>
        )}
        <div className="riskGrid">
          <label>
            Nature
            <select
              name="category"
              value={d.category}
              onChange={(e) =>
                update({ category: e.target.value as Difference["category"] })
              }
            >
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label>
            Status
            <select
              name="treatment"
              value={d.treatment}
              onChange={(e) =>
                update({ treatment: e.target.value as Difference["treatment"] })
              }
            >
              {treatments.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label>
            Signed amount · AUD
            <input
              name="amount"
              value={amount}
              readOnly={!!paper?.adjustment}
              onChange={(e) => value(e.target.value)}
            />
          </label>
        </div>
        <small>
          Use a consistent sign convention across the engagement. A non-zero
          workpaper amount is fixed. Keep projections separate from the errors
          they extrapolate.
        </small>
        <label>
          Basis and evidence
          <textarea
            name="basis"
            maxLength={5000}
            value={d.basis}
            onChange={(e) => update({ basis: e.target.value })}
          />
        </label>
        <label>
          Management response and correction evidence
          <textarea
            name="response"
            maxLength={5000}
            value={d.response}
            onChange={(e) => update({ response: e.target.value })}
          />
        </label>
      </section>
      <section className="group">
        <h3>Accounting treatment</h3>
        <label>
          Trial balance treatment
          <select
            name="posting"
            value={d.posting}
            onChange={(e) =>
              update({ posting: e.target.value as Difference["posting"] })
            }
          >
            {postings.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <small>
          Only corrected journals change adjusted balances. Choose Already
          reflected when the imported figures include the correction.
        </small>
        {d.posting !== "No entry" && (
          <label>
            Trial balance
            <select
              name="balance"
              value={d.balance ?? ""}
              onChange={(e) => update({ balance: e.target.value || null })}
            >
              <option value="">Select a comparison</option>
              {d.balance && !balance && (
                <option disabled value={d.balance}>
                  Reassessment required
                </option>
              )}
              {sources.balances.map(({ e, balance: b }) => (
                <option key={e.id} value={e.id}>
                  {b.source} · {new Date(e.at).toLocaleString()}
                </option>
              ))}
            </select>
          </label>
        )}
        {d.posting === "Journal" && (
          <>
            <datalist id="journalAccounts">
              {balance?.trial.map((t) => (
                <option key={t.account} value={t.account} />
              ))}
            </datalist>
            {rows.map((row, i) => (
              <div className="journalLine" key={i}>
                {(["account", "debit", "credit"] as const).map((k, j) => (
                  <label key={k}>
                    {["Account", "Debit AUD", "Credit AUD"][j]}
                    <input
                      aria-label={k + " " + (i + 1)}
                      list={j === 0 ? "journalAccounts" : undefined}
                      value={row[k]}
                      maxLength={j === 0 ? 128 : 64}
                      onChange={(e) =>
                        change(
                          rows.map((r, index) =>
                            i === index ? { ...r, [k]: e.target.value } : r,
                          ),
                        )
                      }
                    />
                  </label>
                ))}
                <button
                  aria-label={"Remove line " + (i + 1)}
                  disabled={rows.length <= 2}
                  onClick={() => change(rows.filter((_, index) => i !== index))}
                >
                  <Trash2 />
                </button>
              </div>
            ))}
            <div className="balanceLine">
              <button
                disabled={rows.length >= 100}
                onClick={() => change([...rows, blank()])}
              >
                <Plus />
                Add line
              </button>
              <strong role="status">
                Debits {money(debit)} · Credits {money(credit)} · Difference{" "}
                {money(debit - credit)}
              </strong>
            </div>
          </>
        )}
      </section>
      {error && <p role="alert">{error}</p>}
      <button className="primary" onClick={save}>
        Apply to register
      </button>
      <small>Save the register draft to keep changes on this device.</small>
    </div>
  );
}
function ItemView({
  d,
  sources,
  threshold,
  edit,
  remove,
  openPaper,
}: {
  d: Difference;
  sources: Sources;
  threshold?: Event;
  edit?: () => void;
  remove?: () => void;
  openPaper?: Screen["openPaper"];
}) {
  const paper = sources.byId.get(d.paper ?? ""),
    balance = sources.byId.get(d.balance ?? "")?.payload;
  return (
    <section className="group finding">
      <div className="heading">
        <strong>{d.description}</strong>
        <b className="riskStatus">{money(BigInt(d.amount))}</b>
      </div>
      <p>
        {d.treatment} · {d.category} ·{" "}
        {materialityBand(BigInt(d.amount), threshold)}
      </p>
      {paper?.payload.kind === "paper" && (
        <p>
          Workpaper · {paper.payload.title}
          {!sources.papers.some((x) => x.e.id === d.paper) && " · Reassess"}
        </p>
      )}
      {d.posting !== "No entry" && (
        <p>
          {d.posting} ·{" "}
          {balance?.kind === "balance" ? balance.source : "Missing balance"}
          {!sources.balances.some((x) => x.e.id === d.balance) && " · Reassess"}
        </p>
      )}
      {d.lines.length > 0 && (
        <div className="ledger">
          <table>
            <thead>
              <tr>
                <th>Account</th>
                <th>Debit</th>
                <th>Credit</th>
              </tr>
            </thead>
            <tbody>
              {d.lines.map((l) => (
                <tr key={l.account}>
                  <td>{l.account}</td>
                  <td>{BigInt(l.cents) > 0n ? money(BigInt(l.cents)) : "—"}</td>
                  <td>
                    {BigInt(l.cents) < 0n ? money(-BigInt(l.cents)) : "—"}
                  </td>
                </tr>
              ))}
              <tr>
                <th>Total</th>
                <td>{money(journalTotals(d.lines).debit)}</td>
                <td>{money(journalTotals(d.lines).credit)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
      <p>Basis · {d.basis || "Pending"}</p>
      <p>Management · {d.response || "Pending"}</p>
      <div className="balanceLine">
        {edit && <button onClick={edit}>Edit difference</button>}
        {remove && <button onClick={remove}>Remove</button>}
        {paper && openPaper && (
          <button onClick={() => openPaper(paper.target)}>
            Open workpaper
          </button>
        )}
      </div>
    </section>
  );
}
type Editor = { data: Register; parents: string[] };
function RegisterEditor({
  editor,
  events,
  sources,
  cancel,
  submit,
  target,
  thresholds,
}: {
  editor: Editor;
  events: Event[];
  sources: Sources;
  cancel: () => void;
  submit: (p: Register) => void;
  target: string;
  thresholds: Event[];
}) {
  const [p, set] = useState(editor.data),
    [item, edit] = useState<Difference>(),
    [error, fail] = useState("");
  const update = (patch: Partial<Register>) => {
    fail("");
    set({ ...p, ...patch });
  };
  const linked = new Set(p.items.map((i) => i.paper));
  const uncovered = sources.papers.filter(
    (x) => x.paper.adjustment !== 0 && !linked.has(x.e.id),
  );
  const selected = thresholds.length === 1 && thresholds[0].id === p.threshold;
  if (item)
    return (
      <ItemEditor
        item={item}
        sources={sources}
        cancel={() => edit(undefined)}
        apply={(d) => {
          if (
            d.paper &&
            p.items.some((x) => x.paper === d.paper && x.id !== d.id)
          )
            throw Error(
              "This paper is already included. Edit the linked difference.",
            );
          update({
            items: p.items.some((i) => i.id === d.id)
              ? p.items.map((i) => (i.id === d.id ? d : i))
              : [...p.items, d],
          });
          edit(undefined);
        }}
      />
    );
  function save(ready: boolean) {
    const parsed = registerSchema.safeParse({ ...p, ready });
    if (!parsed.success) return fail(parsed.error.issues[0].message);
    if (ready) {
      if (!selected) return fail("Select the current materiality calculation.");
      if (uncovered.length)
        return fail("Include every non-zero workpaper amount once.");
      if (
        p.items.some(
          (d) =>
            (d.paper && !sources.papers.some((x) => x.e.id === d.paper)) ||
            (d.balance && !sources.balances.some((x) => x.e.id === d.balance)),
        )
      )
        return fail("Replace superseded workpaper and balance references.");
    }
    try {
      const e = { ...events[0], target, payload: parsed.data };
      validateRegister(e, sources.byId);
      submit(parsed.data);
    } catch (e) {
      fail(String(e));
    }
  }
  return (
    <>
      <div className="heading">
        <button onClick={cancel}>
          <ArrowLeft />
          Cancel
        </button>
        <h2>Evaluate differences</h2>
      </div>
      <Summary data={p} byId={sources.byId} />
      <label>
        Materiality calculation
        <select
          name="threshold"
          value={p.threshold ?? ""}
          onChange={(e) => update({ threshold: e.target.value || null })}
        >
          <option value="">Select materiality from Planning</option>
          {p.threshold && !selected && (
            <option disabled value={p.threshold}>
              Reassessment required
            </option>
          )}
          {thresholds.length === 1 &&
            thresholds[0].payload.kind === "threshold" && (
              <option value={thresholds[0].id}>
                {thresholds[0].payload.basis} ·{" "}
                {money(thresholds[0].payload.benchmark)}
              </option>
            )}
        </select>
      </label>
      {thresholds.length !== 1 && (
        <p>
          Save this draft and set or reconcile materiality in Planning before
          submission.
        </p>
      )}
      {!!uncovered.length && (
        <section className="group">
          <strong>Workpaper differences to include</strong>
          {uncovered.map(({ e, paper }) => (
            <button
              className="doc"
              key={e.id}
              onClick={() => edit(fromPaper(e))}
            >
              <Plus />
              {paper.title} · {money(paper.adjustment)}
            </button>
          ))}
        </section>
      )}
      {p.items.map((d) => (
        <ItemView
          key={d.id}
          d={d}
          sources={sources}
          threshold={sources.byId.get(p.threshold ?? "")}
          edit={() => edit(d)}
          remove={() => {
            if (
              confirm(
                "Remove this difference from the draft? Earlier revisions remain in Activity.",
              )
            )
              update({ items: p.items.filter((i) => i.id !== d.id) });
          }}
        />
      ))}
      <button onClick={() => edit(create())}>
        <Plus />
        Add difference
      </button>
      <section className="group">
        <h3>Overall evaluation · ASA 450</h3>
        <label>
          Communication with management and governance
          <textarea
            name="communication"
            maxLength={5000}
            value={p.communication}
            onChange={(e) => update({ communication: e.target.value })}
          />
        </label>
        <label>
          Qualitative factors and prior-period effects
          <textarea
            name="qualitative"
            maxLength={5000}
            value={p.qualitative}
            onChange={(e) => update({ qualitative: e.target.value })}
          />
        </label>
        <label>
          Conclusion on individual and cumulative effects
          <textarea
            name="conclusion"
            maxLength={5000}
            value={p.conclusion}
            onChange={(e) => update({ conclusion: e.target.value })}
          />
        </label>
      </section>
      {error && <p role="alert">{error}</p>}
      <div className="balanceLine">
        <button onClick={() => save(false)}>Save register draft</button>
        <button className="primary" onClick={() => save(true)}>
          Submit register for review
        </button>
      </div>
    </>
  );
}
type Audit = ReturnType<typeof readiness>;
function Adjustments({ results }: { results: Audit["misstatements"] }) {
  const [search, find] = useState(""),
    [only, filter] = useState(false),
    [limit, more] = useState(100);
  return (
    <>
      {results.status === "Awaiting review" && (
        <p>Preview for review. The register still needs approval.</p>
      )}
      <p>
        Only corrected journals affect these figures. Original balances are
        preserved. No entries are sent to the ledger.
      </p>
      {!results.adjustedBalances.length ? (
        <p>
          Submit the register with a linked trial balance and review its sources
          to see adjusted figures.
        </p>
      ) : (
        <div className="balanceLine">
          <input
            type="search"
            aria-label="Find account"
            placeholder="Find account"
            value={search}
            onChange={(e) => find(e.target.value)}
          />
          <label className="check">
            <input
              type="checkbox"
              checked={only}
              onChange={(e) => filter(e.target.checked)}
            />
            Changed accounts only
          </label>
        </div>
      )}
      {results.adjustedBalances.map((b) => {
        const rows = b.rows.filter(
          (r) =>
            (!only || r.change !== 0n) &&
            r.account.toLowerCase().includes(search.toLowerCase().trim()),
        );
        return (
          <section className="group" key={b.id}>
            <h3>{b.source} · Adjusted trial balance</h3>
            <p>
              Adjusted net {money(b.net)} ·{" "}
              {b.net === 0n ? "Balanced" : "Investigate imbalance"}
            </p>
            <div className="ledger">
              <table aria-label="Adjusted trial balance">
                <thead>
                  <tr>
                    {["Account", "Original", "Journal effect", "Adjusted"].map(
                      (h) => (
                        <th key={h}>{h}</th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, limit).map((r) => (
                    <tr key={r.account}>
                      <td>{r.account}</td>
                      <td>{money(r.original)}</td>
                      <td>{money(r.change)}</td>
                      <td>{money(r.adjusted)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {rows.length > limit && (
              <button onClick={() => more(limit + 100)}>
                Show more accounts
              </button>
            )}
            <h3>Adjusted lead schedules</h3>
            {!b.captions.length ? (
              <p>
                Review a lead schedule for this comparison to see adjusted
                captions.
              </p>
            ) : (
              <>
                <small>
                  Calculated from the current reviewed mapping. Investigate
                  flags against the lead schedule threshold.
                </small>
                <div className="ledger">
                  <table aria-label="Adjusted lead schedules">
                    <thead>
                      <tr>
                        {[
                          "Caption",
                          "Original",
                          "Journal effect",
                          "Adjusted",
                          "Prior",
                          "Movement",
                          "Flag",
                        ].map((h) => (
                          <th key={h}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {b.captions.map((c) => (
                        <tr key={c.caption}>
                          <td>{c.caption}</td>
                          <td>{money(c.original)}</td>
                          <td>{money(c.change)}</td>
                          <td>{money(c.adjusted)}</td>
                          <td>{c.prior === null ? "—" : money(c.prior)}</td>
                          <td>{c.delta === null ? "—" : money(c.delta)}</td>
                          <td>{c.investigate ? "Investigate" : ""}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
        );
      })}
    </>
  );
}
export function Misstatements(props: Screen) {
  const { events, append, canPrepare, openPaper, planning } = props;
  const {
    misstatements: m,
    papers,
    balances,
    invalid,
    thresholds,
  } = readiness(events);
  const [editor, edit] = useState<Editor>(),
    [adjustments, view] = useState(false);
  const sources: Sources = {
    byId: new Map(events.map((e) => [e.id, e])),
    papers: papers.flatMap((g) => {
      const e = g[0],
        paper = e.payload;
      return g.length === 1 &&
        paper.kind === "paper" &&
        paper.ready &&
        !invalid.has(e.target)
        ? [{ e, paper }]
        : [];
    }),
    balances: balances.flatMap((g) => {
      const e = g[0],
        balance = e.payload;
      return g.length === 1 && balance.kind === "balance"
        ? [{ e, balance }]
        : [];
    }),
  };
  const root = events.find((e) => e.payload.kind === "eng");
  if (!root) return null;
  function start(data?: Register) {
    edit({
      parents: m.register.map((e) => e.id),
      data: data ?? {
        kind: "register",
        items: [],
        threshold: thresholds.length === 1 ? thresholds[0].id : null,
        communication: "",
        qualitative: "",
        conclusion: "",
        ready: false,
      },
    });
  }
  if (editor)
    return (
      <div className="differences">
        <RegisterEditor
          {...{ editor, sources, thresholds, events }}
          target={root.id}
          cancel={() => edit(undefined)}
          submit={(p) =>
            append(p, root.id, editor.parents, () => edit(undefined))
          }
        />
      </div>
    );
  return (
    <div className="differences">
      <h2>Misstatements</h2>
      <div className="switchView">
        <button aria-pressed={!adjustments} onClick={() => view(false)}>
          Register
        </button>
        <button aria-pressed={adjustments} onClick={() => view(true)}>
          Adjusted balances
        </button>
      </div>
      {adjustments ? (
        <Adjustments results={m} />
      ) : !m.register.length ? (
        <div className="empty">
          <Scale />
          <h3>Evaluate audit differences</h3>
          <p>
            Bring together workpaper findings, management responses and
            correcting journals. Compare uncorrected amounts with materiality.
          </p>
          {canPrepare && (
            <button className="primary" onClick={() => start()}>
              Start register
            </button>
          )}
          {!thresholds.length && (
            <button onClick={planning}>Open Planning</button>
          )}
        </div>
      ) : (
        <>
          {m.status === "Conflict" && (
            <p className="conflict">
              Concurrent registers. Compare all revisions and use one as the
              starting point to reconcile the differences.
            </p>
          )}
          {m.status === "Reassess" && (
            <p role="alert">
              The workpaper population, materiality or trial balance changed.
              Revise the register and reassess affected items.
            </p>
          )}
          {m.status === "Pending source review" && (
            <p>
              Independently review the linked materiality calculation, trial
              balances and workpapers first.
            </p>
          )}
          {m.register.map((e) => {
            const p = e.payload;
            if (p.kind !== "register") return null;
            return (
              <article key={e.id}>
                <div className="heading">
                  <h3>ASA 450 · {m.status}</h3>
                  {canPrepare && (
                    <button onClick={() => start(p)}>
                      {m.status === "Conflict"
                        ? "Use this register"
                        : "Revise register"}
                    </button>
                  )}
                </div>
                <Summary data={p} byId={sources.byId} />
                {p.items.map((d) => (
                  <ItemView
                    key={d.id}
                    d={d}
                    sources={sources}
                    openPaper={openPaper}
                    threshold={sources.byId.get(p.threshold ?? "")}
                  />
                ))}
                <h3>Overall evaluation</h3>
                <p>Communication · {p.communication || "Pending"}</p>
                <p>
                  Qualitative factors and prior periods ·{" "}
                  {p.qualitative || "Pending"}
                </p>
                <p>Conclusion · {p.conclusion || "Pending"}</p>
                {["Awaiting review", "Reviewed"].includes(m.status) ? (
                  <Sign {...props} e={e} />
                ) : (
                  <small>
                    {e.by} · {new Date(e.at).toLocaleString()}
                  </small>
                )}
              </article>
            );
          })}
        </>
      )}
    </div>
  );
}
