import { useState } from "react";
import { CalendarCheck, Plus, Trash2 } from "lucide-react";
import {
  closingSchema,
  horizonWarning,
  closingTarget,
  conclusions,
  treatments,
  forecast,
  parseFlows,
  timing,
  type Closing,
  type Matter,
} from "./closing";
import { decimal, money, uuid, type Event } from "./core";
import { toCents } from "./balance";
import { readiness } from "./audit";
import { Sign, type Props } from "./engagement";

const blank: Closing = {
  kind: "closing",
  periodEnd: null,
  approval: null,
  report: null,
  issue: null,
  through: null,
  horizon: null,
  basis: "",
  opening: "0",
  drop: 1000,
  rise: 500,
  flows: [],
  forecastPaper: null,
  eventsPaper: null,
  management: "",
  financing: "",
  stressReview: "",
  conclusion: "Undecided",
  procedures: "",
  representations: "",
  matters: [],
  eventConclusion: "",
  implications: "",
  ready: false,
};
const dates = {
  periodEnd: "Financial period end",
  approval: "Financial report approval",
  report: "Auditor’s report date",
  issue: "Issue date, if issued",
  through: "Procedures through",
  horizon: "Assessment horizon",
};
const planning = {
  basis: "Applicable standard and assessment period",
  management: "Management assessment, source data and assumptions",
  financing: "Financing, covenants and feasibility of management plans",
  stressReview: "Sensitivity, shortfalls and risks beyond the horizon",
};
const procedures = {
  procedures: "Enquiries, minutes, interim results and other evidence",
  representations: "Written representations and any limitations",
};
const end = {
  eventConclusion: "Subsequent events conclusion",
  implications: "Disclosures, communications and audit report implications",
};
const texts = { ...planning, ...procedures, ...end };
const names = {
  forecastPaper: "Going concern workpaper",
  eventsPaper: "Subsequent events workpaper",
};
const keys = <T extends object>(v: T) => Object.keys(v) as (keyof T)[];
type Screen = Props & {
  canPrepare: boolean;
  openPaper: (target: string) => void;
};
type Result = ReturnType<typeof forecast>;

function Projection({ result: r }: { result: Result }) {
  const [selected, select] = useState<number>();
  if (!r.rows.length) return null;
  const firstDeficit = r.rows.findIndex((v) => v.month === r.firstStress);
  const index = Math.min(
    selected ?? (firstDeficit < 0 ? r.rows.length - 1 : firstDeficit),
    r.rows.length - 1,
  );
  const point = r.rows[index];
  const values = [0n, r.opening, ...r.rows.flatMap((x) => [x.base, x.stress])];
  const min = values.reduce((a, b) => (a < b ? a : b)),
    max = values.reduce((a, b) => (a > b ? a : b));
  const y = (n: bigint) =>
    max === min ? 70 : 10 + Number(((max - n) * 12000n) / (max - min)) / 100;
  const x = (i: number) => 8 + (584 * i) / r.rows.length;
  function points(k: "base" | "stress") {
    return [r.opening, ...r.rows.map((v) => v[k])]
      .map((v, i) => x(i) + "," + y(v))
      .join(" ");
  }
  return (
    <div className="projection">
      <div className="riskGrid">
        <span>
          <small>Lowest base cash</small>
          <strong>{money(r.low)}</strong>
          <small>First deficit · {r.firstBase ?? "None"}</small>
        </span>
        <span>
          <small>Lowest stressed cash</small>
          <strong>{money(r.stressedLow)}</strong>
          <small>First deficit · {r.firstStress ?? "None"}</small>
        </span>
      </div>
      <svg
        viewBox="0 0 600 140"
        role="img"
        aria-label="Base and stressed cash in AUD. Monthly figures in the table below."
      >
        <rect
          x="0"
          width="600"
          y={y(0n)}
          height={140 - y(0n)}
          fill="currentColor"
          opacity=".055"
        />
        <path d={"M0 " + y(0n) + " H600"} stroke="currentColor" opacity=".5" />
        <polyline
          fill="none"
          points={points("base")}
          stroke="var(--accent)"
          strokeWidth="3"
        />
        <polyline
          fill="none"
          points={points("stress")}
          stroke="var(--stress)"
          strokeWidth="3"
          strokeDasharray="7 4"
        />
        <path
          d={"M" + x(index + 1) + " 0 v140"}
          stroke="currentColor"
          opacity=".5"
        />
        <circle
          cx={x(index + 1)}
          cy={y(point.base)}
          r="5"
          fill="var(--accent)"
        />
        <circle
          cx={x(index + 1)}
          cy={y(point.stress)}
          r="5"
          fill="var(--stress)"
        />
      </svg>
      <div className="heading">
        <small>Opening · {money(r.opening)}</small>
        <small>Shaded below zero</small>
        <small>{r.rows.at(-1)?.month}</small>
      </div>
      <div className="heading">
        <select
          aria-label="Inspect forecast month"
          value={index}
          onChange={(e) => select(Number(e.target.value))}
        >
          {r.rows.map((v, i) => (
            <option key={v.month} value={i}>
              {v.month}
            </option>
          ))}
        </select>
        <output aria-live="polite">
          <b>━ Base {money(point.base)}</b>{" "}
          <span className="deficit">┄ Stress {money(point.stress)}</span>
        </output>
      </div>
      <details>
        <summary>Monthly cash flows · {r.rows.length} months</summary>
        <div className="ledger">
          <table>
            <thead>
              <tr>
                {[
                  "Month",
                  "Receipts",
                  "Payments",
                  "Base close",
                  "Stress in",
                  "Stress out",
                  "Stress close",
                ].map((v) => (
                  <th key={v}>{v}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {r.rows.map((row, i) => (
                <tr key={i}>
                  <td>{row.month}</td>
                  {[
                    row.receipts,
                    row.payments,
                    row.base,
                    row.reduced,
                    row.increased,
                    row.stress,
                  ].map((n, j) => (
                    <td key={j} className={n < 0n ? "deficit" : ""}>
                      {money(n)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
function Editor({
  initial,
  papers,
  cancel,
  commit,
}: {
  initial: Closing;
  papers: Event[];
  cancel: () => void;
  commit: (p: Closing) => void;
}) {
  const [p, set] = useState(initial),
    [error, fail] = useState("");
  const [amounts, enter] = useState({
    opening: decimal(BigInt(p.opening)),
    drop: decimal(p.drop),
    rise: decimal(p.rise),
  });
  const [csv, type] = useState(
    p.flows
      .map((f) =>
        [
          f.month,
          decimal(BigInt(f.receipts)),
          decimal(BigInt(f.payments)),
        ].join(","),
      )
      .join("\n"),
  );
  const [importError, reportError] = useState("");
  async function loadFlowFile(file: File) {
    try {
      if (file.size > 10000) throw Error("Use a CSV up to 10 KB.");
      const data = await file.text();
      if (!parseFlows(data).length)
        throw Error("The file contains no monthly amounts.");
      type(data);
      fail("");
      reportError("");
    } catch (e) {
      reportError((e as Error).message);
    }
  }
  function change(patch: Partial<Closing>) {
    fail("");
    set((prev) => ({ ...prev, ...patch }));
  }
  function revise(i: number, patch: Partial<Matter>) {
    change({
      matters: p.matters.map((v, j) => (i === j ? { ...v, ...patch } : v)),
    });
  }
  function inputs() {
    const percent = (v: string) => {
      const n = Number(toCents(v));
      if (n < 0 || n > 10000)
        throw Error("Use a percentage between 0 and 100.");
      return n;
    };
    return {
      opening: toCents(amounts.opening),
      drop: percent(amounts.drop),
      rise: percent(amounts.rise),
      flows: parseFlows(csv),
    };
  }
  let preview: Result | undefined,
    warning = "";
  try {
    const data = inputs();
    const result = closingSchema.safeParse({ ...p, ...data, ready: false });
    if (!result.success) warning = result.error.issues[0].message;
    else preview = forecast(data);
  } catch (e) {
    warning = (e as Error).message;
  }
  function save(ready: boolean) {
    try {
      const result = closingSchema.safeParse({ ...p, ...inputs(), ready });
      if (!result.success) return fail(result.error.issues[0].message);
      for (const key of keys(names))
        if (p[key] && !papers.some((e) => e.id === p[key]))
          return fail("Replace or detach outdated workpaper links.");
      commit(result.data);
    } catch (e) {
      fail((e as Error).message);
    }
  }
  function note(key: keyof typeof texts) {
    return (
      <label key={key}>
        {texts[key]}
        <textarea
          name={key}
          maxLength={5000}
          value={p[key]}
          onChange={(e) => change({ [key]: e.target.value })}
        />
      </label>
    );
  }
  function paper(key: keyof typeof names) {
    return (
      <label>
        {names[key]}
        <select
          name={key}
          value={p[key] ?? ""}
          onChange={(e) => change({ [key]: e.target.value || null })}
        >
          <option value="">Select submitted workpaper</option>
          {p[key] && !papers.some((v) => v.id === p[key]) && (
            <option disabled value={p[key]!}>
              Outdated reference
            </option>
          )}
          {papers.map((e) => (
            <option key={e.id} value={e.id}>
              {e.payload.kind === "paper" && e.payload.title} ·{" "}
              {e.id.slice(0, 8)}
            </option>
          ))}
        </select>
      </label>
    );
  }
  const labels = {
    opening: "Opening cash · AUD",
    drop: "Receipts decline · %",
    rise: "Payments increase · %",
  };
  return (
    <>
      <div className="heading">
        <h2>Finalisation</h2>
        <button onClick={cancel}>Cancel</button>
      </div>
      <section className="group">
        <h3>Reporting dates</h3>
        <div className="riskGrid">
          {keys(dates).map((k) => (
            <label key={k}>
              {dates[k]}
              <input
                type="date"
                name={k}
                value={p[k] ?? ""}
                onChange={(e) => change({ [k]: e.target.value || null })}
              />
            </label>
          ))}
        </div>
        <small>
          Check the edition applicable to this engagement. Explain the
          assessment horizon and any extension requested from management.
        </small>
        {horizonWarning(p) && <p role="status">{horizonWarning(p)}</p>}
        {note("basis")}
      </section>
      <section className="group">
        <h3>Cash flow sensitivity · ASA 570</h3>
        <div className="riskGrid">
          {keys(labels).map((k) => (
            <label key={k}>
              {labels[k]}
              <input
                name={k}
                inputMode="decimal"
                value={amounts[k]}
                onChange={(e) => {
                  enter({ ...amounts, [k]: e.target.value });
                  fail("");
                }}
              />
            </label>
          ))}
        </div>
        <label>
          Load forecast CSV {csv.trim() ? "and replace monthly rows" : ""}
          <input
            type="file"
            accept=".csv,.tsv"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) loadFlowFile(f);
            }}
          />
        </label>
        {importError && <p role="alert">{importError}</p>}
        <label>
          Monthly forecast · AUD
          <textarea
            name="flows"
            className="cashInput"
            maxLength={10000}
            value={csv}
            placeholder={
              "month,receipts,payments\n2026-07,35000,33000\n2026-08,36000,34000"
            }
            onChange={(e) => {
              type(e.target.value);
              fail("");
            }}
          />
        </label>
        <small>
          Paste comma or tab separated rows from the month after period end.
          Include each month through the horizon. Use positive receipts and
          payments or zero. Check opening cash includes any partial month.
          Stress percentages apply to every month.
        </small>
        {warning && <p role="status">{warning}</p>}
        {preview && <Projection result={preview} />}
      </section>
      <section className="group">
        <h3>Going concern assessment</h3>
        {!papers.length && (
          <p>
            Save a draft before leaving. In Workpapers, submit the ASA 570 and
            ASA 560 procedures so you can link them here.
          </p>
        )}
        {paper("forecastPaper")}
        {note("management")}
        {note("financing")}
        {note("stressReview")}
        <label>
          Going concern conclusion
          <select
            name="conclusion"
            value={p.conclusion}
            onChange={(e) =>
              change({ conclusion: e.target.value as Closing["conclusion"] })
            }
          >
            {conclusions.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
      </section>
      <section className="group">
        <h3>Subsequent events · ASA 560</h3>
        {paper("eventsPaper")}
        {keys(procedures).map(note)}
        <small>
          Include facts learned after the report date. Record when each matter
          occurred and when you learned of it. If none were found, explain the
          work performed and your conclusion.
        </small>
        {p.matters.map((m, i) => (
          <fieldset key={m.id}>
            <legend>
              Event {i + 1} · {timing(p, m)}
            </legend>
            <div className="riskGrid">
              <label>
                Occurred
                <input
                  type="date"
                  name="occurred"
                  value={m.occurred ?? ""}
                  onChange={(e) =>
                    revise(i, { occurred: e.target.value || null })
                  }
                />
              </label>
              <label>
                Discovered
                <input
                  type="date"
                  name="known"
                  value={m.known ?? ""}
                  onChange={(e) => revise(i, { known: e.target.value || null })}
                />
              </label>
              <label>
                Treatment
                <select
                  name="treatment"
                  value={m.treatment}
                  onChange={(e) =>
                    revise(i, {
                      treatment: e.target.value as Matter["treatment"],
                    })
                  }
                >
                  {treatments.map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
            </div>
            <label>
              Event and evidence
              <textarea
                name="description"
                value={m.description}
                onChange={(e) => revise(i, { description: e.target.value })}
              />
            </label>
            <label>
              Basis, action taken and financial effect
              <textarea
                name="action"
                value={m.action}
                onChange={(e) => revise(i, { action: e.target.value })}
              />
            </label>
            {(m.followUp || (m.known && p.report && m.known >= p.report)) && (
              <label>
                Record timing on the report or issue date, discussions,
                amendments and steps to prevent inappropriate reliance
                <textarea
                  name="followUp"
                  value={m.followUp}
                  onChange={(e) => revise(i, { followUp: e.target.value })}
                />
              </label>
            )}
            <div className="heading">
              <label className="check">
                <input
                  type="checkbox"
                  name="resolved"
                  checked={m.resolved}
                  onChange={(e) => revise(i, { resolved: e.target.checked })}
                />
                Action complete
              </label>
              <button
                aria-label={"Remove event " + (i + 1)}
                onClick={() =>
                  change({ matters: p.matters.filter((v) => v.id !== m.id) })
                }
              >
                <Trash2 />
                Remove
              </button>
            </div>
          </fieldset>
        ))}
        <button
          disabled={p.matters.length >= 200}
          onClick={() =>
            change({
              matters: [
                ...p.matters,
                {
                  id: uuid(),
                  occurred: null,
                  known: null,
                  description: "",
                  treatment: "Pending",
                  action: "",
                  followUp: "",
                  resolved: false,
                },
              ],
            })
          }
        >
          <Plus />
          Add event
        </button>
        {note("eventConclusion")}
      </section>
      <section className="group">
        <h3>Reporting</h3>
        {note("implications")}
        <small>
          Assess the effect on the opinion and any separate sections. Record
          financial differences in Misstatements. A cash deficit alone does not
          determine the opinion.
        </small>
      </section>
      {error && <p role="alert">{error}</p>}
      <div className="heading">
        <button onClick={() => save(false)}>Save finalisation draft</button>
        <button className="primary" onClick={() => save(true)}>
          Submit finalisation for review
        </button>
      </div>
    </>
  );
}
export function Finalisation(props: Screen) {
  const { events, append, canPrepare, openPaper } = props;
  const {
    closing: { group, status },
    papers,
    invalid,
  } = readiness(events);
  const available = papers
    .flat()
    .filter(
      (e) =>
        e.payload.kind === "paper" && e.payload.ready && !invalid.has(e.target),
    );
  const [editor, edit] = useState<{ data: Closing; parents: string[] }>();
  function start(data: Closing) {
    edit({ data, parents: group.map((e) => e.id) });
  }
  if (editor)
    return (
      <div className="closing">
        <Editor
          initial={editor.data}
          papers={available}
          cancel={() => edit(undefined)}
          commit={(p) =>
            append(p, closingTarget(events[0].eng), editor.parents, () =>
              edit(undefined),
            )
          }
        />
      </div>
    );
  return (
    <div className="closing">
      <div className="heading">
        <h2>Finalisation</h2>
        {!!group.length && <b className="riskStatus">{status}</b>}
      </div>
      {!group.length && (
        <section className="empty">
          <CalendarCheck />
          <h3>Going concern and subsequent events</h3>
          <p>
            Compare cash forecasts under stress, assess later facts and document
            how both affect the auditor’s report.
          </p>
          {canPrepare && (
            <button className="primary" onClick={() => start(blank)}>
              Start finalisation
            </button>
          )}
        </section>
      )}
      {status === "Conflict" && (
        <p className="conflict">
          Compare the competing assessments. Choose one as the starting point
          and reconcile both before saving.
        </p>
      )}
      {status === "Reassess" && (
        <p role="alert">
          Supporting work changed. Reassess the conclusions and replace outdated
          links.
        </p>
      )}
      {status === "Pending paper review" && (
        <p>Review the linked workpapers before finalisation.</p>
      )}
      {group.map((e) => {
        const p = e.payload;
        if (p.kind !== "closing") return null;
        return (
          <article className="group" key={e.id}>
            <div className="heading">
              <h3>Going concern · ASA 570</h3>
              {canPrepare && (
                <button onClick={() => start(p)}>
                  {status === "Conflict"
                    ? "Use this assessment"
                    : "Revise finalisation"}
                </button>
              )}
            </div>
            <strong>{p.conclusion}</strong>
            <div className="riskGrid">
              {keys(dates).map((k) => (
                <span key={k}>
                  <small>{dates[k]}</small>
                  {p[k] ?? "—"}
                </span>
              ))}
            </div>
            <p>{p.basis}</p>
            {horizonWarning(p) && <p role="status">{horizonWarning(p)}</p>}
            <p>
              Receipts down {decimal(p.drop)}% · Payments up {decimal(p.rise)}%
              · AUD
            </p>
            <Projection result={forecast(p)} />
            {(["management", "financing", "stressReview"] as const).map((k) => (
              <p key={k}>
                <small>{texts[k]}</small>
                {p[k] || "—"}
              </p>
            ))}
            <h3>Subsequent events · ASA 560</h3>
            <p>
              <small>Procedures</small>
              {p.procedures}
            </p>
            <p>
              <small>Representations</small>
              {p.representations}
            </p>
            {!p.matters.length && <p>No events recorded.</p>}
            {p.matters.map((m) => (
              <section className="matter" key={m.id}>
                <b>
                  {m.treatment} · {m.resolved ? "Resolved" : "Open"}
                </b>
                <small>
                  Occurred {m.occurred ?? "—"} · Discovered {m.known ?? "—"} ·{" "}
                  {timing(p, m)}
                </small>
                <p>{m.description}</p>
                <p>{m.action}</p>
                {m.followUp && <p>{m.followUp}</p>}
              </section>
            ))}
            <p>{p.eventConclusion}</p>
            <h3>Reporting implications</h3>
            <p>{p.implications}</p>
            {keys(names).map((k) => {
              const ref = events.find((v) => v.id === p[k]);
              return (
                ref?.payload.kind === "paper" && (
                  <button
                    className="doc"
                    key={k}
                    onClick={() => openPaper(ref.target)}
                  >
                    {names[k]} · {ref.payload.title} · {ref.id.slice(0, 8)}
                  </button>
                )
              );
            })}
            {["Awaiting review", "Reviewed"].includes(status) ? (
              <Sign e={e} {...props} />
            ) : (
              <small>
                {e.by} · {new Date(e.at).toLocaleString()}
              </small>
            )}
          </article>
        );
      })}
    </div>
  );
}
