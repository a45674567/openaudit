import { isFrozen } from "./core";
import { useState } from "react";
import { amount, current, decimal, money, uuid } from "./core";
import { Sign, type Props } from "./engagement";
import { draw, type Item } from "./audit";
import {
  discoverySize,
  hits,
  project,
  checkTests,
  verifySample,
  evaluationStatus,
} from "./sampling";

type Evaluation = Item<"evaluation">;
type Result = ReturnType<typeof project>;

export function Sampling(props: Props) {
  const { events, append } = props,
    { rows, heads } = current(events),
    [active, open] = useState(""),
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
        <button disabled={isFrozen(events) || !rows.length} className="primary">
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
            <details
              key={e.id}
              open={active === e.id}
              onToggle={(f) => {
                if (f.currentTarget.open) open(e.id);
                else open((v) => (v === e.id ? "" : v));
              }}
            >
              <summary>
                {s.method} · {s.size} of {s.count} · {e.by}
                {heads.has(e.id) ? " · Evaluation saved" : ""}
              </summary>
              {active === e.id && (
                <EvaluationPanel {...props} sample={s} id={e.id} />
              )}
            </details>
          );
        })}
      {!!rows.length && <Discovery key={rows.length} count={rows.length} />}
    </>
  );
}
function Totals({ result, tolerance }: { result: Result; tolerance: number }) {
  return (
    <section className="projection" aria-label="Sample projection">
      <h3>Misstatement estimate · AUD</h3>
      <div className="ledger">
        <table>
          <thead>
            <tr>
              <th>Basis</th>
              <th>Net</th>
              <th>Absolute</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Observed once per item</td>
              <td>{money(result.observed)}</td>
              <td>{money(result.observedAbsolute)}</td>
            </tr>
            <tr>
              <td>Projected population</td>
              <td>{money(result.net)}</td>
              <td>{money(result.gross)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>
        Projected overstatement {money(result.over)} · Understatement{" "}
        {money(result.under)}
      </p>
      <p role={result.atLimit ? "alert" : "status"}>
        {result.atLimit
          ? "At or above tolerance. Investigate and consider extending testing."
          : "Below tolerance before allowing for sampling risk."}{" "}
        Tolerable misstatement {money(tolerance)}.
      </p>
      <p>
        Projections include sampled items. Do not add observed differences
        again. These are point estimates without confidence bounds. Assess
        sampling risk separately.
      </p>
    </section>
  );
}
function EvaluationPanel({
  events,
  actor,
  pick,
  append,
  sample: s,
  id,
}: Props & { sample: Item<"sample">; id: string }) {
  const { rows, state, heads, approved } = current(events);
  const byId = new Map(events.map((e) => [e.id, e]));
  const group = heads.get(id) || [];
  const status = group.length
    ? evaluationStatus(group, byId, rows.length, state, approved)
    : "Not evaluated";
  const map = new Map(rows.map((r) => [r.id, r]));
  const multiplicity = hits(s),
    selected = Array.from(multiplicity);
  const [base, choose] = useState<string>(),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const [preview, show] = useState<{
    result: Result;
    tolerance: number;
    key: string;
  }>();
  const start = group.find((e) => e.id === base)?.payload;
  const prior = start?.kind === "evaluation" ? start : undefined;
  const previous = new Map(prior?.tests.map((t) => [t.row, t]));
  const changed = rows.length !== s.count;
  const canEvaluate = !changed && s.size <= 2000 && rows.length <= 100000;
  const revisions = group.map((e) => e.id).sort();
  const evidenceKey = selected
    .map(([row]) =>
      state(row)
        .versions.map((e) => e.id)
        .sort()
        .join(","),
    )
    .join("|");
  const key = JSON.stringify([revisions, evidenceKey, rows.length]);
  const ready = preview?.key === key;
  async function run(fn: () => Promise<void>) {
    wait(true);
    fail("");
    try {
      await fn();
    } catch (err) {
      fail(String(err));
    } finally {
      wait(false);
    }
  }
  function edit(source: string) {
    choose(source);
    show(undefined);
    fail("");
  }
  async function submit(f: React.FormEvent<HTMLFormElement>) {
    f.preventDefault();
    const action = (f.nativeEvent as SubmitEvent).submitter?.id;
    const data = new FormData(f.currentTarget);
    const value = (k: string) => String(data.get(k) ?? "").trim();
    await run(async () => {
      await verifySample(rows, s);
      const tolerance = value("tolerance") ? amount(value("tolerance")) : null;
      if (tolerance !== null && tolerance <= 0)
        throw Error("Enter a positive tolerable misstatement.");
      const tests = selected.map(([row]) => {
        const decision = state(row);
        return {
          row,
          revision: decision.decision ? decision.versions[0].id : undefined,
          audited: value(row) ? amount(value(row)) : null,
          finding: value("note" + row),
        };
      });
      const p: Evaluation = {
        kind: "evaluation",
        members: events
          .filter((e) => e.payload.kind === "row")
          .map((e) => e.id),
        tests,
        tolerance,
        assessment: value("assessment"),
        conclusion: value("conclusion"),
        ready: action === "submitEvaluation",
        retired: false,
        scope: data.has("scopeSample"),
      };
      if (action !== "draftEvaluation") {
        if (!tolerance) throw Error("Set tolerable misstatement.");
        if (tests.some((t) => !t.revision))
          throw Error(
            "Save a testing decision for every selected item and resolve evidence conflicts first.",
          );
        if (tests.some((t) => t.audited === null))
          throw Error("Enter every audited amount, including zero.");
        const result = project(rows, s, tests, tolerance);
        if (!p.ready) {
          show({ result, tolerance, key });
          return;
        }
        if (!ready)
          throw Error("Preview the current projection before submitting.");
        if (!p.assessment || !p.conclusion)
          throw Error(
            "Document sampling risk, follow-up work and your conclusion.",
          );
        checkTests(s, p, rows, byId);
      }
      await append(p, id, revisions);
      edit("");
    });
  }
  return (
    <section className="evaluation">
      <p>{s.rationale}</p>
      <p>
        Seed {s.seed}
        <br />
        Population {s.population}
      </p>
      <button
        disabled={busy}
        onClick={() =>
          run(async () => {
            await verifySample(rows, s);
            alert("Sample verified");
          })
        }
      >
        Verify selection
      </button>
      <h3>
        {selected.length} distinct items · {status}
      </h3>
      <p>
        Recorded less audited gives the difference. Positive amounts indicate
        overstatement.{" "}
        {s.method === "Monetary unit"
          ? "Each hit contributes its error fraction × population value ÷ draws. Test a repeated item once."
          : s.method === "Stratified"
            ? "Expand the average error separately for each side of the AUD 1,000 split."
            : "Expand the mean signed and absolute errors by the population size."}
      </p>
      {group.length > 1 && (
        <p className="conflict">
          Compare each revision. Selecting a starting revision and saving
          reconciles all versions.
        </p>
      )}
      {!canEvaluate && (
        <p role="alert">
          {changed
            ? "Population changed. Retire any existing evaluation and draw a new sample."
            : "Evaluation supports 2,000 selections and 100,000 population rows."}
        </p>
      )}
      {!canEvaluate && (
        <details>
          <summary>Original selections</summary>
          {selected.map(([id, count]) => {
            const r = map.get(id);
            return (
              r && (
                <button
                  type="button"
                  key={id}
                  className="doc"
                  onClick={() => pick(r)}
                >
                  {r.supplier} · {r.invoice} · {money(r.cents)} · {count} hits
                </button>
              )
            );
          })}
        </details>
      )}
      {group.map((e) => {
        const p = e.payload;
        if (p.kind !== "evaluation") return null;
        const currentResult =
          !p.retired &&
          p.ready &&
          ["Reviewed", "Awaiting review"].includes(status)
            ? project(rows, s, p.tests, p.tolerance!)
            : null;
        return (
          <section className="group" key={e.id}>
            <strong>
              {e.by} · {new Date(e.at).toLocaleString()} ·{" "}
              {p.retired ? "Retirement" : p.ready ? "Evaluation" : "Draft"}
            </strong>
            {!p.retired && (
              <>
                <p>
                  {p.tests.filter((t) => t.audited !== null).length} amounts
                  entered ·{" "}
                  {p.scope ? "Sampling scope requested" : "Full testing scope"}{" "}
                  · Tolerance {p.tolerance ? money(p.tolerance) : "unset"}
                </p>
                <div className="ledger">
                  <table aria-label="Saved sample tests">
                    <thead>
                      <tr>
                        <th>Transaction</th>
                        <th>Recorded</th>
                        <th>Audited</th>
                        <th>Difference</th>
                        <th>Hits</th>
                        <th>Finding</th>
                      </tr>
                    </thead>
                    <tbody>
                      {p.tests.map((t) => {
                        const r = map.get(t.row);
                        return (
                          r && (
                            <tr key={t.row}>
                              <td>
                                <button type="button" onClick={() => pick(r)}>
                                  {r.invoice || r.supplier}
                                </button>
                              </td>
                              <td>{money(r.cents)}</td>
                              <td>
                                {t.audited === null ? "—" : money(t.audited)}
                              </td>
                              <td>
                                {t.audited === null
                                  ? "—"
                                  : money(BigInt(r.cents) - BigInt(t.audited))}
                              </td>
                              <td>{multiplicity.get(t.row)}</td>
                              <td>{t.finding || "—"}</td>
                            </tr>
                          )
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
            {currentResult && (
              <Totals result={currentResult} tolerance={p.tolerance!} />
            )}
            <p>{p.assessment}</p>
            <p>{p.conclusion}</p>
            {p.ready &&
              ["Reviewed", "Retired", "Awaiting review"].includes(status) && (
                <Sign {...{ e, events, actor, append }} />
              )}
            {canEvaluate && (
              <button onClick={() => edit(e.id)}>
                {group.length > 1 ? "Use this revision" : "Revise evaluation"}
              </button>
            )}
          </section>
        );
      })}
      {canEvaluate && (!group.length || prior) && (
        <form
          key={base || "new"}
          className="group"
          onSubmit={submit}
          onChange={(e) => {
            if (
              ["assessment", "conclusion", "scopeSample"].includes(
                e.target.name,
              )
            )
              return;
            show(undefined);
          }}
        >
          <p>
            Save a draft before opening evidence. Submitting binds this
            evaluation to the current testing decisions.
          </p>
          <div className="sampleItems">
            {selected.map(([row, count]) => {
              const r = map.get(row),
                old = previous.get(row),
                decision = state(row);
              return (
                r && (
                  <div key={row} className="sampleItem">
                    <button type="button" onClick={() => pick(r)}>
                      {r.supplier} · {r.invoice} · {money(r.cents)}
                      {count > 1 ? " · " + count + " hits" : ""} ·{" "}
                      {decision.status}
                    </button>
                    <label>
                      Audited AUD
                      <input
                        name={row}
                        defaultValue={
                          old?.audited != null ? decimal(old.audited) : ""
                        }
                        placeholder="0.00"
                      />
                    </label>
                    <label>
                      Finding
                      <input
                        name={"note" + row}
                        maxLength={1000}
                        defaultValue={old?.finding}
                        placeholder="Explain differences or exceptions"
                      />
                    </label>
                  </div>
                )
              );
            })}
          </div>
          <label>
            Tolerable misstatement (AUD)
            <input
              name="tolerance"
              defaultValue={prior?.tolerance ? decimal(prior.tolerance) : ""}
            />
          </label>
          <button id="previewEvaluation" disabled={busy}>
            Preview projection
          </button>
          {ready && preview && (
            <Totals result={preview.result} tolerance={preview.tolerance} />
          )}
          <label>
            Sampling risk, exceptions and follow-up work
            <textarea
              name="assessment"
              maxLength={10000}
              defaultValue={prior?.assessment}
            />
          </label>
          <label>
            Evaluation conclusion
            <textarea
              name="conclusion"
              maxLength={10000}
              defaultValue={prior?.conclusion}
            />
          </label>
          <label className="check">
            <input
              name="scopeSample"
              type="checkbox"
              defaultChecked={prior?.scope}
            />
            Use this sample for transaction coverage after independent review
          </label>
          <p>
            All active evaluations must be independently reviewed and opt in.
            Only untouched rows outside the samples are excluded. All testing
            decisions still require review.
          </p>
          <button disabled={isFrozen(events) || busy} id="draftEvaluation">
            Save evaluation draft
          </button>
          <button
            disabled={isFrozen(events) || !ready || busy}
            id="submitEvaluation"
            className="primary"
          >
            Submit evaluation for review
          </button>
        </form>
      )}
      {group.length > 0 && status !== "Retired" && (
        <details>
          <summary>Retire this evaluation</summary>
          <form
            onSubmit={(f) => {
              f.preventDefault();
              const conclusion = String(
                new FormData(f.currentTarget).get("reason"),
              ).trim();
              const prev = group[0].payload;
              if (prev.kind === "evaluation" && conclusion)
                run(() =>
                  append(
                    {
                      ...prev,
                      ready: true,
                      retired: true,
                      scope: false,
                      tests: [],
                      assessment: "",
                      conclusion,
                      tolerance: null,
                    },
                    id,
                    revisions,
                  ),
                );
            }}
          >
            <label>
              Reason for retiring this evaluation
              <textarea required name="reason" maxLength={10000} />
            </label>
            <button disabled={isFrozen(events) || busy}>
              Submit retirement for review
            </button>
          </form>
        </details>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

function Discovery({ count }: { count: number }) {
  const [minimum, set] = useState(1),
    [level, choose] = useState(95);
  return (
    <details className="group">
      <summary>Discovery sampling planner</summary>
      <p>
        For simple random selection without replacement, plan to detect at least
        one exception if the population contains the stated minimum. No
        conclusion about misstatement or audit sufficiency follows.
      </p>
      <label>
        Minimum exceptions in the population
        <input
          type="number"
          min={1}
          max={count}
          value={minimum || ""}
          onChange={(e) => set(Number(e.target.value))}
        />
      </label>
      <label>
        Detection probability
        <select value={level} onChange={(e) => choose(Number(e.target.value))}>
          {[90, 95, 99].map((x) => (
            <option key={x} value={x}>
              {x}%
            </option>
          ))}
        </select>
      </label>
      <p role="status">
        {Number.isSafeInteger(minimum) &&
        minimum > 0 &&
        minimum <= count &&
        count <= 10000000
          ? "Select at least " +
            discoverySize(count, minimum, level) +
            " of " +
            count +
            " using Random. Record assumptions in the justification."
          : "Check population and exception count."}
      </p>
    </details>
  );
}
