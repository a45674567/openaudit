import { compare } from "./balance";
import { useState } from "react";
import {
  amount,
  current,
  decimal,
  money,
  uuid,
  type Event,
  type Row,
} from "./core";
import { draw, levels, readiness, type Append, type Item } from "./audit";
import { Plus, ChevronLeft, ShieldCheck } from "lucide-react";
type Props = {
  events: Event[];
  append: Append;
  pick: (row: Row) => void;
  actor: string;
};
const templates = [
  [
    "ASA 240",
    "Journal entries",
    "Occurrence",
    "Examine unusual postings and corroborate the rationale for selected journals.",
  ],
  [
    "ASA 315 / 330",
    "Risk response",
    "Completeness",
    "Document the risk and perform the planned response.",
  ],
  [
    "ASA 450",
    "Misstatements",
    "Accuracy",
    "Quantify the difference and assess management’s correction.",
  ],
  [
    "ASA 500",
    "Invoice testing",
    "Occurrence",
    "Agree selected ledger items to source documents.",
  ],
  [
    "ASA 505",
    "External confirmation",
    "Existence",
    "Document control of the request, responses and alternative work.",
  ],
  [
    "ASA 520",
    "Analytical procedures",
    "Accuracy",
    "Compare actual results to an independent expectation and investigate differences.",
  ],
  [
    "ASA 530",
    "Sampling",
    "Completeness",
    "Reconcile the population and document sample design, exceptions and evaluation.",
  ],
  [
    "ASA 540",
    "Estimates",
    "Valuation",
    "Evaluate management’s assumptions, data and estimation method.",
  ],
  [
    "ASA 570",
    "Going concern",
    "Presentation",
    "Evaluate forecasts, financing and relevant disclosures.",
  ],
  [
    "ASA 700",
    "Reporting",
    "Presentation",
    "Document the basis for the proposed report and unresolved matters.",
  ],
];
export function Sign({
  e,
  actor,
  events,
  append,
}: { e: Event } & Omit<Props, "pick">) {
  const reviews = events.filter(
    (x) => x.payload.kind === "review" && x.payload.revision === e.id,
  );
  return (
    <section className="group">
      <strong>
        Prepared by {e.by} · {new Date(e.at).toLocaleString()}
      </strong>
      {reviews.length ? (
        reviews.map((x) => (
          <p key={x.id}>
            Reviewed by {x.by} · {new Date(x.at).toLocaleString()}
            <br />
            {x.payload.kind === "review" && x.payload.text}
          </p>
        ))
      ) : e.by === actor ? (
        <p>Another auditor must review this revision.</p>
      ) : (
        <form
          onSubmit={(f) => {
            f.preventDefault();
            const scope = String(
              new FormData(f.currentTarget).get("scope"),
            ).trim();
            if (!scope) return;
            append(
              {
                kind: "review",
                revision: e.id,
                text: scope,
              },
              e.target,
            );
          }}
        >
          <label>
            Extent and outcome of review
            <textarea name="scope" required />
          </label>
          <button className="primary">
            <ShieldCheck />
            Approve revision
          </button>
        </form>
      )}
    </section>
  );
}
export function Papers(props: Props) {
  const { events, actor, append, pick } = props,
    { rows, state } = current(events),
    { papers, reviewed, invalid, exposure, net } = readiness(events);
  const [target, set] = useState(""),
    [index, choose] = useState(0),
    [query, search] = useState("");
  const group = papers.find((g) => g[0].target === target) || [],
    e = group[index] || group[0],
    p = e?.payload.kind === "paper" ? e.payload : undefined;
  const [tpl, change] = useState(3),
    [links, link] = useState<string[]>([]);
  function edit(id: string, data?: Item<"paper">, i = 0) {
    set(id);
    choose(i);
    link(data?.evidence.map((l) => l.row) || []);
    search("");
  }
  const eligible = rows.filter((r) => state(r.id).decision);
  const linked = eligible.filter((r) => links.includes(r.id));
  if (!target)
    return (
      <>
        <div className="heading">
          <h2>Workpapers</h2>
          <button className="primary" onClick={() => edit(uuid())}>
            <Plus />
            New workpaper
          </button>
        </div>
        <p>
          {reviewed} of {papers.length} reviewed · Uncorrected differences{" "}
          {money(net)} net / {money(exposure)} absolute
        </p>
        <div className="group">
          {papers.map((g) => {
            const e = g[0],
              p = e.payload;
            if (p.kind !== "paper") return null;
            return (
              <button
                className="doc"
                key={e.target}
                onClick={() => edit(e.target, p)}
              >
                <span>
                  {p.title}
                  <small>
                    {p.standard} · {p.owner || "Unassigned"} · {p.assessment}{" "}
                    risk
                  </small>
                </span>
                <span className="grow" />
                {g.length > 1
                  ? "Conflict"
                  : invalid.has(e.target)
                    ? "Evidence changed"
                    : state(e.target).status === "Reviewed"
                      ? "Reviewed"
                      : p.ready
                        ? "Awaiting review"
                        : "Draft"}
              </button>
            );
          })}
          {!papers.length && (
            <p>
              Start from a procedure template, identify the risk and link your
              testing results.
            </p>
          )}
        </div>
      </>
    );
  return (
    <>
      <button onClick={() => set("")}>
        <ChevronLeft />
        Workpapers
      </button>
      <h2>{p?.title || "New workpaper"}</h2>
      {group.length > 1 && (
        <div className="conflict">
          Concurrent workpapers. Choose a starting revision, reconcile the
          differences and save.
          {group.map((v, i) => (
            <details key={v.id}>
              <summary>
                {v.by} · {v.at}
              </summary>
              <pre>{JSON.stringify(v.payload, null, 2)}</pre>
              <button
                onClick={() =>
                  v.payload.kind === "paper" && edit(target, v.payload, i)
                }
              >
                Use this version
              </button>
            </details>
          ))}
        </div>
      )}
      {invalid.has(target) && (
        <p role="alert">
          Review changed evidence before saving. Saving updates references to
          current decisions.
        </p>
      )}
      {!p && (
        <label>
          Procedure template
          <select value={tpl} onChange={(v) => change(Number(v.target.value))}>
            {templates.map(([code, name], i) => (
              <option value={i} key={code}>
                {code} · {name}
              </option>
            ))}
          </select>
        </label>
      )}
      <form
        className="group"
        key={(e?.id || target) + tpl}
        onSubmit={(f) => {
          f.preventDefault();
          const form = new FormData(f.currentTarget),
            read = (k: string) => String(form.get(k) || "").trim();
          const ready =
            (f.nativeEvent as SubmitEvent).submitter?.id === "submit";
          let adjustment = 0;
          try {
            adjustment = amount(read("adjustment") || "0");
          } catch {
            return alert(
              "Enter an AUD amount with at most two decimal places.",
            );
          }
          const data: Item<"paper"> = {
            kind: "paper",
            title: read("title"),
            owner: read("owner"),
            standard: read("standard"),
            risk: read("risk"),
            assertion: read("assertion"),
            assessment: read("assessment") as Item<"paper">["assessment"],
            procedure: read("procedure"),
            result: read("result"),
            conclusion: read("conclusion"),
            adjustment,
            corrected: form.has("corrected"),
            ready,
            evidence: linked.map((r) => ({
              row: r.id,
              revision: state(r.id).versions[0].id,
            })),
          };
          if (
            ready &&
            [
              data.risk,
              data.assertion,
              data.procedure,
              data.result,
              data.conclusion,
              data.owner,
            ].some((x) => !x)
          )
            return alert(
              "Complete the owner, risk, assertion, procedure, results and conclusion first.",
            );
          if (links.length !== linked.length)
            return alert("Resolve the linked evidence conflicts first.");
          append(
            data,
            target,
            group.map((v) => v.id),
          );
        }}
      >
        <label>
          Title
          <input
            required
            name="title"
            defaultValue={p?.title ?? templates[tpl][1]}
          />
        </label>
        <label>
          Assigned to
          <input name="owner" defaultValue={p?.owner ?? actor} />
        </label>
        <label>
          Methodology reference
          <input
            name="standard"
            defaultValue={p?.standard ?? templates[tpl][0]}
          />
        </label>
        <label>
          Identified risk
          <textarea name="risk" defaultValue={p?.risk} />
        </label>
        <label>
          Risk assessment
          <select name="assessment" defaultValue={p?.assessment || "Moderate"}>
            {["Low", "Moderate", "High", "Significant"].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          Financial statement assertion
          <input
            name="assertion"
            defaultValue={p?.assertion ?? templates[tpl][2]}
          />
        </label>
        <label>
          Audit procedure
          <textarea
            name="procedure"
            defaultValue={p?.procedure ?? templates[tpl][3]}
          />
        </label>
        <h3>Supporting decisions · {linked.length}</h3>
        <input
          placeholder="Find tested transactions"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <div className="choicesList">
          {eligible
            .filter((r) =>
              [r.invoice, r.supplier]
                .join(" ")
                .toLowerCase()
                .includes(query.toLowerCase()),
            )
            .slice(0, 100)
            .map((r) => (
              <label className="check" key={r.id}>
                <input
                  type="checkbox"
                  checked={links.includes(r.id)}
                  onChange={(f) =>
                    link(
                      f.target.checked
                        ? [...links, r.id]
                        : links.filter((id) => id !== r.id),
                    )
                  }
                />
                {r.supplier} · {r.invoice} · {state(r.id).decision?.status}
              </label>
            ))}
        </div>
        {linked.map((r) => (
          <button type="button" key={r.id} onClick={() => pick(r)}>
            Inspect {r.invoice} · {money(r.cents)}
          </button>
        ))}
        <label>
          Results and exceptions
          <textarea name="result" defaultValue={p?.result} />
        </label>
        <label>
          Signed misstatement (AUD)
          <input name="adjustment" defaultValue={decimal(p?.adjustment || 0)} />
        </label>
        <label className="check">
          <input
            type="checkbox"
            name="corrected"
            defaultChecked={p?.corrected}
          />
          Corrected by management
        </label>
        <label>
          Conclusion
          <textarea name="conclusion" defaultValue={p?.conclusion} />
        </label>
        <button>Save draft</button>
        <button id="submit" className="primary">
          Submit for review
        </button>
      </form>
      {p?.ready && !invalid.has(target) && <Sign {...props} e={e} />}
    </>
  );
}
export function Materiality(props: Props) {
  const { events, append } = props,
    { thresholds } = readiness(events),
    e = thresholds[0],
    p = e?.payload.kind === "threshold" ? e.payload : undefined;
  const [err, set] = useState("");
  const l = p && levels(p.benchmark, p.rate, p.performance);
  // One target per engagement for this calculation, separate from the legacy plan.
  const id = events[0].eng,
    target = id.slice(0, -1) + (id.endsWith("0") ? "1" : "0");
  return (
    <>
      <h2>Materiality · ASA 320</h2>
      {thresholds.length > 1 && (
        <div className="conflict">
          Reconcile all versions before saving.
          {thresholds.map((v) => (
            <pre key={v.id}>{JSON.stringify(v.payload, null, 2)}</pre>
          ))}
        </div>
      )}
      <form
        className="group"
        key={e?.id || id}
        onSubmit={(f) => {
          f.preventDefault();
          const fields = new FormData(f.currentTarget),
            val = (k: string) => String(fields.get(k)).trim();
          try {
            const benchmark = amount(val("benchmark")),
              rate = amount(val("rate")),
              performance = amount(val("performance"));
            if (
              benchmark <= 0 ||
              Math.min(rate, performance) <= 0 ||
              Math.max(rate, performance) > 10000 ||
              levels(benchmark, rate, performance).performance < 1
            )
              throw Error(
                "Use positive amounts and percentages up to 100. The result must be at least one cent.",
              );
            set("");
            append(
              {
                kind: "threshold",
                basis: val("basis"),
                benchmark,
                rate,
                performance,
                rationale: val("why"),
              },
              e?.target || target,
              thresholds.map((v) => v.id),
            );
          } catch (e) {
            set(String(e));
          }
        }}
      >
        <label>
          Benchmark name
          <input required name="basis" defaultValue={p?.basis} />
        </label>
        <label>
          Benchmark (AUD)
          <input
            required
            name="benchmark"
            defaultValue={p && decimal(p.benchmark)}
          />
        </label>
        <label>
          Overall materiality (%)
          <input name="rate" required defaultValue={p && decimal(p.rate)} />
        </label>
        <label>
          Performance materiality (% of overall)
          <input
            name="performance"
            required
            defaultValue={p && decimal(p.performance)}
          />
        </label>
        <label>
          Basis for judgement
          <textarea name="why" required defaultValue={p?.rationale} />
        </label>
        {err && <p role="alert">{err}</p>}
        <button className="primary">Calculate and save</button>
      </form>
      {l && thresholds.length === 1 && (
        <>
          <p>
            Overall {money(l.overall)} · Performance {money(l.performance)}
          </p>
          <Sign {...props} e={e} />
        </>
      )}
    </>
  );
}
export function Completion({ events, append }: Props) {
  const { issues, signed, checkpoints, basis, net, exposure, balances } =
    readiness(events);
  return (
    <>
      <h2>Completion review</h2>
      <p>
        Uncorrected differences · {money(net)} net · {money(exposure)} absolute
      </p>
      {balances.length > 0 && (
        <section className="group">
          <h3>Trial balances</h3>
          {balances.flatMap((g) =>
            g.map((e) => {
              const p = e.payload;
              if (p.kind !== "balance") return null;
              const ledger = events.find((l) => l.id === e.target)?.payload;
              const result = compare(p);
              const approved = events.find(
                (v) =>
                  v.payload.kind === "review" && v.payload.revision === e.id,
              );
              return (
                <details key={e.id}>
                  <summary>
                    {p.source} · {result.exceptions} exceptions ·{" "}
                    {g.length > 1
                      ? "Conflict"
                      : approved
                        ? "Reviewed by " + approved.by
                        : "Awaiting review"}
                  </summary>
                  <p>
                    {ledger?.kind === "ledger" && ledger.source} ·{" "}
                    {p.trial.length} trial balance accounts · {result.missing}{" "}
                    missing from trial balance
                  </p>
                  <p>{p.investigation}</p>
                  <p>{p.conclusion}</p>
                </details>
              );
            }),
          )}
        </section>
      )}
      {issues.map((t) => (
        <p key={t}>{t}</p>
      ))}
      {events
        .filter(
          (e) =>
            (e.payload.kind === "ledger" &&
              (e.payload.imbalances ||
                e.payload.rejected ||
                !e.payload.accepted)) ||
            (e.payload.kind === "batch" && e.payload.rejected.length),
        )
        .map((e) => {
          const resolution = events.find(
            (v) => v.payload.kind === "resolution" && v.payload.source === e.id,
          );
          const p = e.payload;
          return (
            <div className="group" key={e.id}>
              <strong>
                {"source" in p ? p.source : ""} · {e.at}
              </strong>
              {resolution?.payload.kind === "resolution" ? (
                <p>
                  {resolution.by} · {resolution.payload.reason}
                </p>
              ) : (
                <form
                  onSubmit={(f) => {
                    f.preventDefault();
                    append({
                      kind: "resolution",
                      source: e.id,
                      reason: String(
                        new FormData(f.currentTarget).get("reason"),
                      ),
                    });
                  }}
                >
                  <label>
                    Reconciliation and corrective work
                    <textarea name="reason" required />
                  </label>
                  <button>Record resolution</button>
                </form>
              )}
            </div>
          );
        })}
      <p>
        {signed.length
          ? "Current assessment recorded"
          : checkpoints.length
            ? "Work has changed since the last assessment. Review again."
            : "No assessment recorded."}
      </p>
      <form
        className="group"
        onSubmit={(f) => {
          f.preventDefault();
          const fields = new FormData(f.currentTarget);
          append({
            kind: "checkpoint",
            basis,
            summary: String(fields.get("summary")),
            report: String(fields.get("report")),
            quality: String(fields.get("quality")),
          });
        }}
      >
        <label>
          Overall conclusion
          <textarea name="summary" required />
        </label>
        <label>
          Engagement quality review, independence and outstanding matters
          <textarea name="quality" required />
        </label>
        <label>
          Proposed reporting position
          <textarea name="report" required />
        </label>
        <p>
          Records an internal assessment against this revision. Changes require
          reassessment.
        </p>
        <button
          className="primary"
          disabled={issues.length > 0 || !!signed.length}
        >
          Record assessment
        </button>
      </form>
      {checkpoints
        .slice()
        .reverse()
        .map(
          (e) =>
            e.payload.kind === "checkpoint" && (
              <details key={e.id}>
                <summary>
                  {signed.includes(e) ? "Current" : "Superseded"} · {e.by} ·{" "}
                  {e.at}
                </summary>
                <p>{e.payload.summary}</p>
                <p>{e.payload.quality}</p>
                <p>{e.payload.report}</p>
              </details>
            ),
        )}
    </>
  );
}
export function Sampling({ events, append, pick }: Props) {
  const { rows, state } = current(events),
    map = new Map(rows.map((r) => [r.id, r])),
    [error, set] = useState("");
  return (
    <>
      <h2>Sample selection</h2>
      <p>
        {rows.length} accepted rows, ordered by stable ID. Check completeness
        and rejected items before selection. Monetary unit draws can repeat.
        Stratification splits absolute amounts at AUD 1,000.
      </p>
      <form
        className="group"
        onSubmit={async (f) => {
          f.preventDefault();
          const data = new FormData(f.currentTarget);
          try {
            set("");
            const s = await draw(
              rows,
              String(data.get("method")) as Item<"sample">["method"],
              Number(data.get("size")),
              uuid(),
            );
            await append({
              kind: "sample",
              ...s,
              rationale: String(data.get("reason")),
            });
          } catch (e) {
            set(String(e));
          }
        }}
      >
        <label>
          Method
          <select name="method">
            {["Random", "Systematic", "Stratified", "Monetary unit"].map(
              (m) => (
                <option key={m}>{m}</option>
              ),
            )}
          </select>
        </label>
        <label>
          Number of selections
          <input type="number" name="size" min="1" max={rows.length} required />
        </label>
        <label>
          Population, purpose and sample size justification
          <textarea required name="reason" />
        </label>
        {error && <p role="alert">{error}</p>}
        <button disabled={!rows.length} className="primary">
          Draw sample
        </button>
      </form>
      {events
        .slice()
        .reverse()
        .map((e) => {
          const s = e.payload;
          if (s.kind !== "sample") return null;
          return (
            <details key={e.id}>
              <summary>
                {s.method} · {s.size} of {s.count} · {e.by}
              </summary>
              <p>{s.rationale}</p>
              <p>
                Seed {s.seed}
                <br />
                Population {s.population}
              </p>
              <button
                onClick={async () => {
                  const check = await draw(rows, s.method, s.size, s.seed);
                  alert(
                    check.population === s.population &&
                      check.selected.join() === s.selected.join()
                      ? "Sample verified"
                      : "Population or selections differ",
                  );
                }}
              >
                Verify selection
              </button>
              {s.selected.map((id, i) => {
                const r = map.get(id);
                return (
                  r && (
                    <button className="doc" key={i} onClick={() => pick(r)}>
                      {r.supplier} · {r.invoice} · {money(r.cents)} ·{" "}
                      {state(r.id).status}
                    </button>
                  )
                );
              })}
            </details>
          );
        })}
    </>
  );
}
