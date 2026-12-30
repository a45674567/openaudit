import { ProgrammeRecord } from "./methods-ui";
import { canUse, departures, programmeInfo, programmeKey } from "./programme";
import type { Event } from "./core";
import { useState } from "react";
import {
  ArrowLeft,
  Plus,
  FilePlus2,
  ClipboardCheck,
  ListChecks,
  Trash2,
} from "lucide-react";
import { readiness } from "./audit";
import { uuid } from "./core";
import { Sign, type Props } from "./engagement";
import {
  assertions,
  methods,
  ratings,
  riskSchema,
  type Risk,
  type Step,
  type PaperStart,
} from "./risk";

type Assertion = Step["assertion"];
type Entry = ReturnType<typeof readiness>["risks"][number];
type Editor = { target: string; parents: string[]; data: Risk; source?: Event };
type RegisterProps = Props & {
  openPaper: (start: PaperStart) => void;
  canPrepare: boolean;
};
const starters: Record<Assertion, string> = {
  Occurrence:
    "Select recorded transactions and agree them to authorisation, delivery and supporting documents.",
  Existence:
    "Inspect selected items or obtain independent confirmation and reconcile to recorded balances.",
  Completeness:
    "Trace items from independent source records into the ledger and investigate omissions.",
  Accuracy:
    "Recalculate amounts and agree prices and quantities to independent supporting records.",
  "Cut-off":
    "Inspect source documents on both sides of year-end and compare delivery and recognition dates.",
  Classification:
    "Compare the nature of selected transactions with their ledger and financial statement classification.",
  Presentation:
    "Check the description, aggregation and disclosures against the applicable reporting framework.",
  "Rights and obligations":
    "Inspect agreements and title documents for ownership, restrictions and obligations.",
  "Valuation and allocation":
    "Recalculate carrying amounts and challenge assumptions using corroborating evidence.",
  "Overall response":
    "Document changes to staffing, supervision, unpredictability and the timing of audit work.",
};
function empty(owner: string): Risk {
  return {
    kind: "risk",
    area: "",
    description: "",
    owner,
    assessment: "Moderate",
    likelihood: "Moderate",
    magnitude: "Moderate",
    fraud: false,
    controls: "",
    rationale: "",
    assertions: [],
    steps: [],
    ready: false,
    retirement: "",
  };
}
function procedure(assertion: Assertion, owner: string): Step {
  return {
    assertion,
    id: uuid(),
    owner,
    procedure: starters[assertion],
    timing: "",
    method:
      assertion === "Overall response" ? "Overall response" : "Test of details",
  };
}
function RiskEditor({
  editor,
  save,
  cancel,
}: {
  editor: Editor;
  save: (p: Risk, extensions?: Event["extensions"]) => void;
  cancel: () => void;
}) {
  const [risk, set] = useState(editor.data),
    [error, fail] = useState("");
  const info = editor.source && programmeInfo(editor.source);
  const differences = info ? departures(risk, info.basis) : [];
  const [change, explain] = useState(info?.change ?? "");
  const update = (v: Partial<Risk>) => {
    fail("");
    set({ ...risk, ...v });
  };
  const revise = (step: Step, patch: Partial<Step>) =>
    update({
      steps: risk.steps.map((s) => (s.id === step.id ? { ...s, ...patch } : s)),
    });
  function toggle(a: Assertion) {
    if (risk.assertions.includes(a)) {
      if (risk.steps.some((s) => s.assertion === a))
        return fail(
          "Remove the procedures for " + a + " before clearing the assertion.",
        );
      update({ assertions: risk.assertions.filter((x) => x !== a) });
    } else
      update({
        assertions: [...risk.assertions, a],
        steps: [...risk.steps, procedure(a, risk.owner)],
      });
  }
  function submit(f: React.FormEvent<HTMLFormElement>) {
    f.preventDefault();
    const ready = (f.nativeEvent as SubmitEvent).submitter?.id === "submitRisk";
    const parsed = riskSchema.safeParse({ ...risk, ready, retirement: "" });
    if (!parsed.success) return fail(parsed.error.issues[0].message);
    if (ready && differences.length && !change.trim())
      return fail("Explain the changes to the tailored programme.");
    save(
      parsed.data,
      info
        ? {
            [programmeKey]: {
              ...info,
              change: differences.length ? change.trim() : "",
            },
          }
        : undefined,
    );
  }
  return (
    <>
      <div className="heading">
        <button onClick={cancel}>
          <ArrowLeft />
          Cancel
        </button>
        <h2>{editor.parents.length ? "Revise risk" : "New risk"}</h2>
      </div>
      {editor.source && <ProgrammeRecord entry={editor.source} />}
      <form className="riskEditor" onSubmit={submit}>
        <fieldset className="group">
          <legend>Risk assessment · ASA 315</legend>
          <label>
            Account, disclosure or area
            <input
              name="area"
              readOnly={!!info}
              required
              maxLength={240}
              placeholder="e.g. Revenue"
              value={risk.area}
              onChange={(e) => update({ area: e.target.value })}
            />
          </label>
          <label>
            What could go wrong?
            <textarea
              name="description"
              maxLength={10000}
              value={risk.description}
              onChange={(e) => update({ description: e.target.value })}
            />
          </label>
          <div className="riskGrid">
            {(["likelihood", "magnitude", "assessment"] as const).map((k) => (
              <label key={k}>
                {
                  {
                    likelihood: "Likelihood",
                    magnitude: "Magnitude",
                    assessment: "Assessed risk",
                  }[k]
                }
                <select
                  name={k}
                  value={risk[k]}
                  onChange={(e) => update({ [k]: e.target.value })}
                >
                  {(k === "assessment" ? ratings : ratings.slice(0, 3)).map(
                    (v) => (
                      <option key={v}>{v}</option>
                    ),
                  )}
                </select>
              </label>
            ))}
          </div>
          <label className="check">
            <input
              type="checkbox"
              name="fraud"
              checked={risk.fraud}
              onChange={(e) => update({ fraud: e.target.checked })}
            />
            Fraud risk · ASA 240
          </label>
          <label>
            Factors and basis for assessment
            <textarea
              name="rationale"
              maxLength={10000}
              value={risk.rationale}
              onChange={(e) => update({ rationale: e.target.value })}
            />
          </label>
          <label>
            Relevant controls and planned reliance
            <textarea
              name="controls"
              maxLength={10000}
              value={risk.controls}
              onChange={(e) => update({ controls: e.target.value })}
            />
          </label>
          <label>
            Risk owner
            <input
              name="owner"
              maxLength={240}
              value={risk.owner}
              onChange={(e) => update({ owner: e.target.value })}
            />
          </label>
        </fieldset>
        <fieldset className="group">
          <legend>Relevant assertions</legend>
          <p>
            Select each assertion that needs a response. For a financial report
            level risk, choose Overall response alone.
          </p>
          <div className="assertions">
            {assertions.map((a) => (
              <label className="check" key={a}>
                <input
                  type="checkbox"
                  checked={risk.assertions.includes(a)}
                  disabled={
                    !risk.assertions.includes(a) &&
                    !!risk.assertions.length &&
                    (risk.assertions.includes("Overall response") ||
                      a === "Overall response")
                  }
                  onChange={() => toggle(a)}
                />
                {a}
              </label>
            ))}
          </div>
        </fieldset>
        <h2>Audit programme · ASA 330</h2>
        <p>
          Tailor the suggested procedures to this engagement. Specify the nature
          and extent of work and when it will be performed.
        </p>
        {risk.assertions.map((a) => (
          <fieldset className="group" key={a}>
            <legend>{a}</legend>
            {risk.steps
              .filter((s) => s.assertion === a)
              .map((s) => (
                <div key={s.id} className="riskStep">
                  <div className="heading">
                    <select
                      aria-label="Procedure type"
                      value={s.method}
                      onChange={(e) =>
                        revise(s, { method: e.target.value as Step["method"] })
                      }
                    >
                      {methods
                        .filter(
                          (m) =>
                            (m === "Overall response") ===
                            (a === "Overall response"),
                        )
                        .map((m) => (
                          <option key={m}>{m}</option>
                        ))}
                    </select>
                    <button
                      type="button"
                      aria-label={"Remove " + a + " procedure"}
                      onClick={() =>
                        update({
                          steps: risk.steps.filter((v) => s.id !== v.id),
                        })
                      }
                    >
                      <Trash2 />
                    </button>
                  </div>
                  <label>
                    Planned procedure
                    <textarea
                      name="procedure"
                      maxLength={10000}
                      value={s.procedure}
                      onChange={(e) => revise(s, { procedure: e.target.value })}
                    />
                  </label>
                  <div className="riskGrid">
                    <label>
                      Assigned to
                      <input
                        name="assignee"
                        maxLength={240}
                        value={s.owner}
                        onChange={(e) => revise(s, { owner: e.target.value })}
                      />
                    </label>
                    <label>
                      Timing
                      <input
                        name="timing"
                        placeholder="e.g. Year-end"
                        maxLength={240}
                        value={s.timing}
                        onChange={(e) => revise(s, { timing: e.target.value })}
                      />
                    </label>
                  </div>
                </div>
              ))}
            <button
              type="button"
              disabled={risk.steps.length >= 100}
              onClick={() =>
                update({ steps: [...risk.steps, procedure(a, risk.owner)] })
              }
            >
              <Plus />
              Add procedure
            </button>
          </fieldset>
        ))}
        {differences.length > 0 && (
          <section className="programmeRecord">
            <h3>Changes from the original plan</h3>
            <ul>
              {differences.map((d, i) => (
                <li key={i}>{d}</li>
              ))}
            </ul>
            <label>
              Explain changes to planned procedures or risk factors
              <textarea
                name="change"
                maxLength={2000}
                value={change}
                onChange={(e) => explain(e.target.value)}
              />
            </label>
          </section>
        )}
        {!!editor.parents.length && (
          <p>
            Saving a revision requires fresh review of the risk and reassessment
            of all linked workpapers. Earlier versions stay in Activity.
          </p>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="riskActions">
          <button id="saveRisk">Save draft</button>
          <button id="submitRisk" className="primary">
            Submit risk for review
          </button>
        </div>
      </form>
    </>
  );
}
function Procedures({
  item,
  openPaper,
  canPrepare,
  filter,
}: { item: Entry; filter?: string } & Pick<
  RegisterProps,
  "openPaper" | "canPrepare"
>) {
  return (
    <>
      {item.steps
        .filter(({ step }) => !filter || step.assertion === filter)
        .map(({ step, response, linked, stage }) => (
          <div className="riskStep" key={step.id}>
            <div className="heading">
              <strong>
                {step.assertion} · {step.method}
              </strong>
              <span className="riskStatus">{stage}</span>
            </div>
            <p>{step.procedure || "Procedure required"}</p>
            <small>
              {step.owner || "Unassigned"} · {step.timing || "Timing required"}
            </small>
            {linked.map(
              (p) =>
                p.payload.kind === "paper" && (
                  <button
                    className="doc"
                    key={p.id}
                    onClick={() => openPaper({ target: p.target })}
                  >
                    <ClipboardCheck />
                    Open {p.payload.title}
                  </button>
                ),
            )}
            {canPrepare && canUse(item) && (
              <button
                className="startPaper"
                onClick={() => openPaper({ target: uuid(), response })}
              >
                <FilePlus2 />
                {linked.length ? "Add another workpaper" : "Start workpaper"}
              </button>
            )}
          </div>
        ))}
      {item.gaps.map((a) => (
        <p role="alert" key={a}>
          {a} needs a procedure.
        </p>
      ))}
    </>
  );
}
export function Risks(props: RegisterProps) {
  const { events, actor, append, canPrepare } = props;
  const { risks } = readiness(events);
  const [programme, view] = useState(false),
    [query, search] = useState(""),
    [assertion, filter] = useState(""),
    [status, limit] = useState("");
  const [target, select] = useState(""),
    [editor, edit] = useState<Editor>();
  const group = risks.filter((r) => r.e.target === target);
  const visible = risks.filter(
    ({ risk: r, status: s, complete }) =>
      (!query ||
        [
          r.description,
          r.area,
          r.owner,
          ...r.steps.flatMap((t) => [t.owner, t.procedure]),
        ]
          .join(" ")
          .toLowerCase()
          .includes(query.trim().toLowerCase())) &&
      (!assertion || r.assertions.some((a) => a === assertion)) &&
      (!status ||
        (status === "Needs work"
          ? !complete
          : status === "Fraud"
            ? r.fraud
            : status === "Significant"
              ? r.assessment === status
              : status === s)) &&
      (!programme || !r.retirement),
  );
  if (editor)
    return (
      <RiskEditor
        editor={editor}
        cancel={() => edit(undefined)}
        save={(data, extensions) =>
          append(
            data,
            editor.target,
            editor.parents,
            () => {
              select(editor.target);
              edit(undefined);
            },
            [],
            extensions,
          )
        }
      />
    );
  if (target && group.length)
    return (
      <div className="risks">
        <button onClick={() => select("")}>
          <ArrowLeft />
          {programme ? "Audit programme" : "Risk register"}
        </button>
        {group.length > 1 && (
          <p className="conflict">
            Concurrent risk assessments. Compare every version, choose a
            starting point and save the reconciled assessment.
          </p>
        )}
        {group.map((item) => {
          const { risk: r, e, status } = item;
          return (
            <article className="group" key={e.id}>
              <div className="heading">
                <h2>{r.area}</h2>
                <span className="riskStatus">{status}</span>
              </div>
              <p>{r.description}</p>
              <strong>
                {r.assessment} risk{r.fraud ? " · Fraud" : ""}
              </strong>
              <p>
                Likelihood {r.likelihood.toLowerCase()} · Magnitude{" "}
                {r.magnitude.toLowerCase()} · Owner {r.owner || "unassigned"}
              </p>
              <h3>Assessment rationale</h3>
              <p>{r.rationale || "Not recorded"}</p>
              <h3>Controls and reliance</h3>
              <p>{r.controls || "Not recorded"}</p>
              {r.retirement && <p>Retired from programme · {r.retirement}</p>}
              <ProgrammeRecord entry={e} />
              {e.extensions?.[programmeKey] &&
                status === "Awaiting review" &&
                !r.retirement && (
                  <p>
                    Review the selected procedures, exclusions and changes.
                    Approval of this revision unlocks workpaper links.
                  </p>
                )}
              <h3>Audit programme</h3>
              <Procedures item={item} {...props} />
              {group.length === 1 && r.ready ? (
                <Sign e={e} {...props} />
              ) : (
                <p>
                  {e.by} · {new Date(e.at).toLocaleString()}
                </p>
              )}
              {canPrepare && (
                <button
                  onClick={() =>
                    edit({
                      target,
                      parents: group.map((i) => i.e.id),
                      data: r,
                      source: e,
                    })
                  }
                >
                  {group.length > 1
                    ? "Use this revision"
                    : r.retirement
                      ? "Reactivate risk"
                      : "Revise risk"}
                </button>
              )}
              {canPrepare && !r.retirement && group.length === 1 && (
                <details>
                  <summary>Retire risk</summary>
                  <form
                    onSubmit={(f) => {
                      f.preventDefault();
                      const retirement = String(
                        new FormData(f.currentTarget).get("reason"),
                      ).trim();
                      if (retirement)
                        append(
                          { ...r, ready: true, retirement },
                          target,
                          [e.id],
                          undefined,
                          [],
                          e.extensions?.[programmeKey]
                            ? { [programmeKey]: e.extensions[programmeKey] }
                            : undefined,
                        );
                    }}
                  >
                    <label>
                      Reason for retirement
                      <textarea required name="reason" maxLength={10000} />
                    </label>
                    <p>
                      Retirement requires independent review. Reassign or detach
                      previously linked workpapers and submit them for fresh
                      review.
                    </p>
                    <button>Submit retirement for review</button>
                  </form>
                </details>
              )}
            </article>
          );
        })}
      </div>
    );
  const count = new Set(risks.map((r) => r.e.target)).size;
  const closed = new Set(risks.filter((r) => r.complete).map((r) => r.e.target))
    .size;
  return (
    <div className="risks">
      <div className="heading">
        <h2>Risks and responses</h2>
        {canPrepare && (
          <button
            className="primary"
            onClick={() =>
              edit({ target: uuid(), parents: [], data: empty(actor) })
            }
          >
            <Plus />
            New risk
          </button>
        )}
      </div>
      <div className="switchView">
        <button aria-pressed={!programme} onClick={() => view(false)}>
          Risk register
        </button>
        <button aria-pressed={programme} onClick={() => view(true)}>
          Audit programme
        </button>
      </div>
      <p>
        {count} {count === 1 ? "risk" : "risks"} · {count - closed}{" "}
        {count - closed === 1 ? "needs" : "need"} work
      </p>
      <div className="riskGrid">
        <input
          type="search"
          placeholder="Search risks"
          aria-label="Search risks"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <select
          aria-label="Filter assertion"
          value={assertion}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">All assertions</option>
          {assertions.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
        <select
          aria-label="Filter risk"
          value={status}
          onChange={(e) => limit(e.target.value)}
        >
          <option value="">All risks</option>
          {[
            "Needs work",
            "Fraud",
            "Significant",
            "Draft",
            "Conflict",
            "Awaiting review",
            "Reviewed",
            "Retired",
          ].map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
      </div>
      {!visible.length && (
        <div className="empty">
          <ListChecks />
          <p>
            {count
              ? "No risks match this view."
              : "Record a risk and select the assertions it affects to start the audit programme."}
          </p>
        </div>
      )}
      {visible.map((item) => {
        const { e, risk: r, done, steps, status } = item;
        return (
          <article className="group" key={e.id}>
            <button className="doc riskName" onClick={() => select(e.target)}>
              <span>
                {r.area}
                <small>
                  {r.assessment}
                  {r.fraud ? " · Fraud" : ""} · {r.owner || "Unassigned"}
                </small>
              </span>
              <span className="grow" />
              <span className="riskStatus">{status}</span>
            </button>
            <p>{r.description || "No description yet"}</p>
            {r.retirement ? (
              <p>Retirement · {r.retirement}</p>
            ) : (
              <>
                <small>
                  {r.assertions.join(" · ") || "No assertions selected"}
                </small>
                <p>
                  Procedures reviewed · {done} of {steps.length}
                  {item.gaps.length
                    ? " · " +
                      item.gaps.length +
                      (item.gaps.length === 1 ? " gap" : " gaps")
                    : ""}
                </p>
                {programme && (
                  <Procedures item={item} {...props} filter={assertion} />
                )}
              </>
            )}
          </article>
        );
      })}
    </div>
  );
}
