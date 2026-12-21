import { useState } from "react";
import { ArrowLeft, Calculator, Plus } from "lucide-react";
import { readiness, materialityBand } from "./audit";
import { Sign, type Props } from "./engagement";
import { money, decimal, uuid, type Event } from "./core";
import { toCents } from "./balance";
import {
  methods,
  hierarchy,
  biases,
  conclusions,
  estimateSchema,
  estimateResults,
  type Estimate,
} from "./estimates";

type Screen = Props & {
  canPrepare: boolean;
  openPaper: (target: string) => void;
};
type Audit = ReturnType<typeof readiness>;
type Version = Audit["estimates"]["cases"][number]["versions"][number];
const empty: Estimate = {
  kind: "estimate",
  title: "",
  date: null,
  level: "Not applicable",
  recorded: null,
  method: "",
  assumptions: "",
  data: "",
  risk: "",
  approach: "Point",
  point: null,
  lower: null,
  upper: null,
  flows: [],
  rate: null,
  shift: null,
  support: "",
  uncertainty: "",
  disclosures: "",
  prior: null,
  outcome: null,
  retrospective: "",
  bias: "Unassessed",
  biasReview: "",
  conclusion: "Undecided",
  response: "",
  paper: null,
  ready: false,
  retirement: "",
};
const notes = {
  method: "Management method and measurement basis",
  assumptions: "Significant assumptions and management rationale",
  data: "Source data, reliability and contradictory evidence",
  risk: "Assertion, estimation risk, controls and need for a specialist",
  support:
    "Independent evidence for the method, inputs and all supported outcomes",
  uncertainty: "Uncertainty and sensitivity to alternative assumptions",
  disclosures: "Presentation and disclosure assessment",
  retrospective:
    "Lessons from the prior estimate, or reason no comparison is available",
  biasReview:
    "Possible bias, patterns across estimates and implications for risk",
  response: "Conclusion, treatment of differences and reporting implications",
};
const fields = {
  recorded: "Recorded amount",
  point: "Auditor point estimate",
  lower: "Lower bound",
  upper: "Upper bound",
  prior: "Prior estimate",
  outcome: "Actual outcome",
  rate: "Discount rate · %",
  shift: "Rate shift · percentage points",
};
const value = (v: string | number | null) =>
  v === null ? "" : decimal(BigInt(v));
const display = (v: string | bigint | null) =>
  v === null ? "—" : money(BigInt(v));
function Evaluation({ p, threshold }: { p: Estimate; threshold?: Event }) {
  const r = estimateResults(p);
  const comparison =
    p.approach === "Range"
      ? display(r.low) + " to " + display(r.high)
      : display(r.low);
  return (
    <div className="estimateResult">
      <div className="riskGrid">
        <div>
          <small>Recorded</small>
          <strong>{display(r.recorded)}</strong>
        </div>
        <div>
          <small>
            {p.approach === "Range" ? "Supported range" : "Auditor estimate"}
          </small>
          <strong>{comparison}</strong>
        </div>
        <div>
          <small>Difference · {r.position}</small>
          <strong>{display(r.delta)}</strong>
        </div>
      </div>
      {r.scenarios.length > 0 && (
        <>
          <table aria-label="Discount sensitivity">
            <thead>
              <tr>
                <th>Discount rate</th>
                <th>Present value</th>
                <th>Change from base</th>
              </tr>
            </thead>
            <tbody>
              {r.scenarios.map((s, i) => (
                <tr className={i === 1 ? "baseRate" : ""} key={s.rate}>
                  <td>
                    {decimal(s.rate)}% {i === 1 ? "· Base" : ""}
                  </td>
                  <td>{money(s.value)}</td>
                  <td>{money(s.value - r.scenarios[1].value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <small>
            Each scenario discounts the same year-end flows. These scenarios do
            not establish a supported range.
          </small>
        </>
      )}
      {r.delta !== null && (
        <p>
          Recorded less{" "}
          {p.approach === "Range"
            ? "nearest supported amount"
            : "auditor estimate"}{" "}
          ·{" "}
          {threshold
            ? materialityBand(r.delta, threshold)
            : "No reviewed materiality"}
        </p>
      )}
      {r.retrospective !== null && (
        <p>Prior estimate less outcome · {money(r.retrospective)}</p>
      )}
      {r.repeated && (
        <p className="direction">
          Both differences point in the same direction. Consider the evidence
          for possible bias.
        </p>
      )}
    </div>
  );
}
function Editor({
  initial,
  a,
  save,
  cancel,
}: {
  initial: Estimate;
  a: Audit;
  save: (p: Estimate) => void;
  cancel: () => void;
}) {
  const [p, set] = useState({ ...initial, retirement: "", ready: false });
  const [error, fail] = useState("");
  const [raw, enter] = useState(() =>
    Object.fromEntries(
      (Object.keys(fields) as (keyof typeof fields)[]).map((k) => [
        k,
        value(initial[k]),
      ]),
    ),
  );
  const [flows, changeFlows] = useState(initial.flows.map(value).join("\n"));
  const available = a.papers
    .flat()
    .filter(
      (e) =>
        e.payload.kind === "paper" &&
        e.payload.ready &&
        !a.invalid.has(e.target),
    );
  const stale = p.paper && !available.some((v) => v.id === p.paper);
  const dcf = p.approach === "Discounted cash flow";
  function update(patch: Partial<Estimate>) {
    fail("");
    set((v) => ({ ...v, ...patch }));
  }
  function numeric(k: keyof typeof fields) {
    return (
      <label>
        {fields[k]}
        <input
          name={k}
          inputMode="decimal"
          value={raw[k]}
          onChange={(e) => {
            enter({ ...raw, [k]: e.target.value });
            fail("");
          }}
        />
      </label>
    );
  }
  function text(k: keyof typeof notes) {
    return (
      <label>
        {notes[k]}
        <textarea
          name={k}
          maxLength={5000}
          value={p[k]}
          onChange={(e) => update({ [k]: e.target.value })}
        />
      </label>
    );
  }
  function read(ready: boolean, preview = false) {
    const cents = (key: keyof typeof fields) =>
      raw[key].trim() ? toCents(raw[key]) : null;
    const rate = (key: "rate" | "shift") => {
      const v = cents(key);
      if (v === null) return null;
      const bp = Number(v);
      if (bp < 0 || bp > 10000)
        throw Error("Rates must be between 0 and 100 percent.");
      return bp;
    };
    const amounts =
      dcf && flows.trim()
        ? flows
            .trim()
            .split(/\r?\n/)
            .map((s, i) => {
              try {
                return toCents(s);
              } catch {
                throw Error(
                  "Enter a signed AUD amount on cash flow line " +
                    (i + 1) +
                    ".",
                );
              }
            })
        : [];
    const result = estimateSchema.safeParse({
      ...p,
      ready,
      title: preview && !p.title.trim() ? "Preview" : p.title,
      recorded: cents("recorded"),
      point: p.approach === "Point" ? cents("point") : null,
      lower: p.approach === "Range" ? cents("lower") : null,
      upper: p.approach === "Range" ? cents("upper") : null,
      rate: dcf ? rate("rate") : null,
      shift: dcf ? rate("shift") : null,
      flows: amounts,
      prior: cents("prior"),
      outcome: cents("outcome"),
    });
    if (!result.success) throw Error(result.error.issues[0].message);
    return result.data;
  }
  let preview: Estimate | undefined,
    warning = "";
  try {
    preview = read(false, true);
  } catch (err) {
    warning = (err as Error).message;
  }
  function commit(ready: boolean) {
    if (stale) return fail("Replace or detach the outdated workpaper.");
    try {
      save(read(ready));
    } catch (err) {
      fail((err as Error).message);
    }
  }
  return (
    <>
      <div className="heading">
        <h2>{initial.title ? "Revise estimate" : "New estimate"}</h2>
        <button onClick={cancel}>Cancel</button>
      </div>
      <section className="group">
        <h3>Management estimate · AUD</h3>
        <label>
          Estimate name
          <input
            name="title"
            maxLength={160}
            value={p.title}
            onChange={(e) => update({ title: e.target.value })}
          />
        </label>
        <div className="riskGrid">
          <label>
            Measurement date
            <input
              name="date"
              type="date"
              value={p.date ?? ""}
              onChange={(e) => update({ date: e.target.value || null })}
            />
          </label>
          {numeric("recorded")}
          <label>
            Fair value hierarchy
            <select
              name="level"
              value={p.level}
              onChange={(e) =>
                update({ level: e.target.value as Estimate["level"] })
              }
            >
              {hierarchy.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
        </div>
        {text("method")}
        {text("assumptions")}
        {text("data")}
        {text("risk")}
        <label>
          Supporting workpaper
          <select
            name="paper"
            value={p.paper ?? ""}
            onChange={(e) => update({ paper: e.target.value || null })}
          >
            <option value="">Select submitted workpaper</option>
            {stale && (
              <option value={p.paper!} disabled>
                Outdated revision
              </option>
            )}
            {available.map((e) => (
              <option key={e.id} value={e.id}>
                {e.payload.kind === "paper" && e.payload.title} ·{" "}
                {e.id.slice(0, 8)}
              </option>
            ))}
          </select>
        </label>
        {!available.length && (
          <small>
            Save a draft before leaving. In Workpapers, submit a procedure using
            the ASA 540 template to link its evidence here.
          </small>
        )}
      </section>
      <section className="group">
        <h3>Independent assessment</h3>
        <label>
          Auditor approach
          <select
            name="approach"
            value={p.approach}
            onChange={(e) =>
              update({ approach: e.target.value as Estimate["approach"] })
            }
          >
            {methods.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        {dcf ? (
          <>
            <div className="riskGrid">
              {numeric("rate")}
              {numeric("shift")}
            </div>
            <label>
              Annual net cash flows · AUD
              <textarea
                className="flowInput"
                name="flows"
                maxLength={2600}
                placeholder={"100.00\n125.00\n150.00"}
                value={flows}
                onChange={(e) => {
                  changeFlows(e.target.value);
                  fail("");
                }}
              />
            </label>
            <small>
              Enter one signed amount per year, starting one year after
              measurement. Include any terminal proceeds in the final year. Use
              up to 50 years.
            </small>
          </>
        ) : p.approach === "Point" ? (
          numeric("point")
        ) : (
          <div className="riskGrid">
            {numeric("lower")}
            {numeric("upper")}
          </div>
        )}
        {warning && <p role="status">{warning}</p>}
        {preview && <Evaluation p={preview} threshold={a.reviewedThreshold} />}
        {text("support")}
        {text("uncertainty")}
        {text("disclosures")}
      </section>
      <section className="group">
        <h3>Retrospective review</h3>
        <small>
          Use the same measurement convention throughout. Review circumstances
          known at the time and explain changes since then.
        </small>
        <div className="riskGrid">
          {numeric("prior")}
          {numeric("outcome")}
        </div>
        {preview && estimateResults(preview).retrospective !== null && (
          <p>
            Prior estimate less outcome ·{" "}
            {display(estimateResults(preview).retrospective)}
          </p>
        )}
        {text("retrospective")}
        <label>
          Management bias assessment
          <select
            name="bias"
            value={p.bias}
            onChange={(e) =>
              update({ bias: e.target.value as Estimate["bias"] })
            }
          >
            {biases.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        {text("biasReview")}
      </section>
      <section className="group">
        <h3>Evaluation · ASA 540</h3>
        <label>
          Auditor conclusion
          <select
            name="conclusion"
            value={p.conclusion}
            onChange={(e) =>
              update({ conclusion: e.target.value as Estimate["conclusion"] })
            }
          >
            {conclusions.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        {text("response")}
        <small>
          Record any identified misstatement separately in Misstatements.
          Differences here do not post a journal.
        </small>
      </section>
      {error && <p role="alert">{error}</p>}
      <div className="heading">
        <button onClick={() => commit(false)}>Save estimate draft</button>
        <button className="primary" onClick={() => commit(true)}>
          Submit estimate for review
        </button>
      </div>
    </>
  );
}
function Summary({ v, props, a }: { v: Version; props: Screen; a: Audit }) {
  const { p, e, source, status } = v;
  const note = (k: keyof typeof notes) =>
    p[k] ? (
      <p key={k}>
        <small>{notes[k]}</small>
        {p[k]}
      </p>
    ) : null;
  return (
    <>
      {p.retirement ? (
        <p>Retirement · {p.retirement}</p>
      ) : (
        <>
          <p>
            {p.date ?? "Date pending"} · {p.approach} ·{" "}
            {p.level === "Not applicable" ? "No fair value level" : p.level}
          </p>
          <Evaluation p={p} threshold={a.reviewedThreshold} />
          {p.flows.length > 0 && (
            <details>
              <summary>
                Annual cash flows · {p.flows.length}{" "}
                {p.flows.length === 1 ? "year" : "years"}
              </summary>
              {p.flows.map((n, i) => (
                <p key={i}>
                  Year {i + 1} · {display(n)}
                </p>
              ))}
            </details>
          )}
          <h3>Measurement and evidence</h3>
          {note("method")}
          {note("assumptions")}
          {note("data")}
          {note("risk")}
          {source?.payload.kind === "paper" && (
            <button
              className="doc"
              onClick={() => props.openPaper(source.target)}
            >
              Open workpaper · {source.payload.title} · {source.id.slice(0, 8)}
            </button>
          )}
          {note("support")}
          {note("uncertainty")}
          {note("disclosures")}
          <h3>Retrospective review</h3>
          <p>
            Prior estimate · {display(p.prior)}　Outcome · {display(p.outcome)}
          </p>
          {note("retrospective")}
          <strong>{p.bias}</strong>
          {note("biasReview")}
          <h3>Conclusion · {p.conclusion}</h3>
          {note("response")}
        </>
      )}
      {["Awaiting review", "Reviewed", "Retired"].includes(status) ? (
        <Sign {...props} e={e} />
      ) : (
        <small>
          {e.by} · {new Date(e.at).toLocaleString()}
        </small>
      )}
    </>
  );
}
export function Estimates(props: Screen) {
  const { events, append, canPrepare } = props;
  const a = readiness(events),
    { cases, active } = a.estimates;
  const [target, select] = useState("");
  const [editor, edit] = useState<{
    initial: Estimate;
    parents: string[];
    target: string;
  }>();
  const [retire, setRetire] = useState<{ id: string; reason: string }>();
  const [query, search] = useState(""),
    [filter, limit] = useState("");
  const current = cases.find((c) => c.target === target);
  const submit = (p: Estimate, id: string, parents: string[]) =>
    append(p, id, parents, () => {
      select(id);
      edit(undefined);
      setRetire(undefined);
    });
  if (editor)
    return (
      <div className="estimates">
        <Editor
          initial={editor.initial}
          a={a}
          cancel={() => edit(undefined)}
          save={(p) => submit(p, editor.target, editor.parents)}
        />
      </div>
    );
  if (current)
    return (
      <div className="estimates">
        <div className="heading">
          <button
            onClick={() => {
              select("");
              setRetire(undefined);
            }}
          >
            <ArrowLeft />
            All estimates
          </button>
          <b className="riskStatus">{current.status}</b>
        </div>
        {current.status === "Conflict" && (
          <p className="conflict">
            Compare competing estimates and reconcile the differences before
            saving.
          </p>
        )}
        {current.status === "Reassess" && (
          <p role="alert">
            Supporting work changed. Reassess the estimate and replace the
            workpaper reference.
          </p>
        )}
        {current.status === "Pending paper review" && (
          <p>Review the linked workpaper before approving the estimate.</p>
        )}
        {current.versions.map((v) => (
          <article className="group" key={v.e.id}>
            <div className="heading">
              <h2>{v.p.title}</h2>
              {canPrepare && (
                <button
                  onClick={() => {
                    setRetire(undefined);
                    edit({
                      initial: v.p,
                      target,
                      parents: current.versions.map((x) => x.e.id),
                    });
                  }}
                >
                  {current.status === "Conflict"
                    ? "Use this estimate"
                    : v.p.retirement
                      ? "Reopen estimate"
                      : "Revise estimate"}
                </button>
              )}
            </div>
            <Summary v={v} props={props} a={a} />
            {canPrepare && current.versions.length === 1 && !v.p.retirement && (
              <details>
                <summary>Retire estimate</summary>
                <label>
                  Reason for retirement
                  <textarea
                    name="retirement"
                    maxLength={5000}
                    value={retire?.id === v.e.id ? retire.reason : ""}
                    onChange={(e) =>
                      setRetire({ id: v.e.id, reason: e.target.value })
                    }
                  />
                </label>
                <button
                  disabled={retire?.id !== v.e.id || !retire.reason.trim()}
                  onClick={() =>
                    submit(
                      {
                        ...v.p,
                        retirement: retire!.reason.trim(),
                        ready: true,
                        paper: null,
                      },
                      target,
                      [v.e.id],
                    )
                  }
                >
                  Submit retirement for review
                </button>
              </details>
            )}
          </article>
        ))}
      </div>
    );
  const visible = cases.filter((c) =>
    c.versions.some(
      (v) =>
        v.p.title.toLowerCase().includes(query.trim().toLowerCase()) &&
        (!filter ||
          filter === v.status ||
          (!v.p.retirement &&
            v.status !== "Conflict" &&
            (filter === v.p.bias ||
              filter === v.p.conclusion ||
              filter === v.result.position ||
              (filter === "Repeated direction" && v.result.repeated)))),
    ),
  );
  return (
    <div className="estimates">
      <div className="heading">
        <h2>Accounting estimates</h2>
        {canPrepare && (
          <button
            className="primary"
            onClick={() =>
              edit({ target: uuid(), initial: empty, parents: [] })
            }
          >
            <Plus />
            New estimate
          </button>
        )}
      </div>
      {!cases.length ? (
        <section className="empty">
          <Calculator />
          <h3>Test accounting estimates and fair values</h3>
          <p>
            Compare management’s amount with a point estimate, a supported range
            or discounted cash flows. Document uncertainty, retrospective
            findings and possible bias.
          </p>
        </section>
      ) : (
        <>
          <section className="group">
            <h3>Directional review · ASA 540</h3>
            <div className="leadAmounts">
              {[
                [
                  "Above",
                  active.filter((v) => v.result.position === "Above").length,
                ],
                [
                  "Below",
                  active.filter((v) => v.result.position === "Below").length,
                ],
                [
                  "Repeated direction",
                  active.filter((v) => v.result.repeated).length,
                ],
                [
                  "Possible bias",
                  active.filter((v) => v.p.bias === "Possible bias").length,
                ],
              ].map(([label, n]) => (
                <span key={label}>
                  <small>{label}</small>
                  {n}
                </span>
              ))}
            </div>
            <small>
              Includes active drafts. Excludes conflicts and retirements.
              Compare similar estimates and investigate patterns before drawing
              conclusions.
            </small>
          </section>
          <div className="riskGrid">
            <input
              type="search"
              aria-label="Find estimate"
              placeholder="Find estimate"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            <select
              aria-label="Filter estimates"
              value={filter}
              onChange={(e) => limit(e.target.value)}
            >
              <option value="">All estimates</option>
              {[
                "Above",
                "Below",
                "Within range",
                "Agrees",
                "Repeated direction",
                "Possible bias",
                "Misstated",
                "Insufficient evidence",
                "Draft",
                "Conflict",
                "Reassess",
                "Pending paper review",
                "Awaiting review",
                "Reviewed",
                "Retired",
              ].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </div>
          <section className="group">
            {!visible.length && <p>No matching estimates.</p>}
            {visible.map((c) => {
              const v = c.versions[0];
              return (
                <button
                  key={c.target}
                  className="doc"
                  onClick={() => select(c.target)}
                >
                  <span>
                    {v.p.title}
                    <small>
                      {v.p.approach} · {c.status}
                    </small>
                  </span>
                  <span className="grow" />
                  {c.status !== "Conflict" && !v.p.retirement && (
                    <span>
                      {display(v.result.recorded)}
                      <small>
                        {v.result.position} · {display(v.result.delta)}
                      </small>
                    </span>
                  )}
                </button>
              );
            })}
          </section>
        </>
      )}
    </div>
  );
}
