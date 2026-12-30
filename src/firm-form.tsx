import { useState } from "react";
import {
  areas,
  activities,
  impacts,
  outcomes,
  results,
  confirmations,
  firmState,
  targetFor,
  type Kind,
  type Entry,
} from "./firm";
import { fields } from "./firm-files";
import { uuid } from "./core";
import { identity } from "./quality";
import { ZodError } from "zod";
export const titles: Record<Kind, string> = {
  Methodology: "Methodology edition",
  Assignment: "Staff assignment",
  System: "Quality system",
  Risk: "Quality risk",
  Confirmation: "Independence confirmation",
  Monitoring: "Monitoring activity",
  Remediation: "Remediation assessment",
  Evaluation: "System evaluation",
};
const labels: Record<string, string> = {
  start: "Start date",
  end: "End date",
  tenure: "Years on engagement including this period",
  limit: "Maximum years under the applicable policy",
  budget: "Budget hours",
  actual: "Hours recorded",
  rate: "Rate per hour (AUD)",
  competence: "Skills and supervision",
  conflictCheck: "Independence, conflicts and rotation checks",
  decision: "Staffing decision",
  firm: "Firm name",
  accountable: "Ultimate responsibility and accountability",
  operations: "Operational responsibility",
  ethics: "Independence lead",
  monitor: "Monitoring and remediation lead",
  authority: "Authority, competence, time and access to leadership",
  scope: "Firm circumstances, engagement types and changes affecting quality",
  network:
    "Network requirements, services, adaptations and monitoring results, or why inapplicable",
  policy:
    "Acceptance, continuance and ASQM 2 review criteria, including legal triggers",
  complaints:
    "Ethics threats, breaches, complaints and investigation procedures",
  communications: "Internal and external communication responsibilities",
  retention: "Documentation retention policy and legal requirements",
  personnel: "People required to be independent, one name per line",
  partners: "Engagement partners in the inspection cycle, one per line",
  cycle: "Inspection cycle in years",
  selection: "Selection rationale, scope and timing",
  firstDue: "First evaluation due",
  area: "Component",
  objective: "Quality objective",
  risk: "What could prevent the objective being achieved?",
  assessment: "Assessment and supporting evidence, including aggregate effects",
  response: "Response and how it addresses this risk",
  owner: "Responsible person",
  frequency: "Frequency",
  evidence: "Evidence or controlled document reference",
  person: "Person",
  status: "Confirmation status",
  action: "Actions, timing and evidence, or explain why none",
  riskId: "Quality risk revision",
  activity: "Activity",
  inspector: "Person performing the work",
  objectivity: "Competence, time and safeguards for objectivity",
  reference: "Completed engagement reference",
  partner: "Engagement partner",
  team: "Engagement team, one name per line including the partner",
  reviewer: "Engagement quality reviewer, blank if none",
  completed: "Completion date",
  procedures: "Work performed and supporting evidence",
  findings: "Findings",
  impact: "Effect on the quality system",
  reason:
    "Assessment of severity and pervasiveness, individually and in aggregate",
  cause: "Root cause analysis",
  due: "Action due",
  communication:
    "Recipients, timing and communications to leadership, teams and external parties as applicable",
  finding: "Finding revision",
  outcome: "Outcome",
  implementation: "Design, implementation and evidence",
  testing: "Effectiveness testing and results, or outstanding work",
  next: "Modified actions, timing or basis for closure",
  conclusion: "Conclusion under ASQM 1 paragraph 54",
  coverage: "Monitoring coverage, gaps, changes and network findings",
  performance: "Leadership performance evaluation and follow-up",
  basis: "Supporting revision",
  change: "What changed and how competing edits were reconciled",
};
export function describe(e: Entry) {
  const d = e.data;
  switch (d.kind) {
    case "Methodology":
      return d.title + " · Edition " + d.edition + " · " + d.status;
    case "Assignment":
      return d.reference + " · " + d.person + " · " + d.start + " to " + d.end;
    case "System":
      return d.firm;
    case "Risk":
      return d.risk;
    case "Monitoring":
      return d.findings;
    case "Remediation":
      return d.outcome;
    case "Confirmation":
      return d.person + " · " + d.status;
    case "Evaluation":
      return d.conclusion;
  }
}
export function Details({ entry: e }: { entry: Entry }) {
  return (
    <details className="qRecord">
      <summary>
        {e.date} · {e.by} · {describe(e)}
      </summary>
      <small>
        {e.id} · Recorded {e.at}
      </small>
      {e.change && <p>{e.change}</p>}
      {fields(e.data).map(([k, v], i) => (
        <p key={i}>
          <small>{labels[k] || k}</small>
          {v || "—"}
        </p>
      ))}
      {e.system && <small>System · {e.system}</small>}
      {e.parents.map((p) => (
        <small key={p}>Revises · {p}</small>
      ))}
    </details>
  );
}
export type Edit = {
  kind: Kind;
  target?: string;
  person?: string;
  finding?: Entry;
};
type State = ReturnType<typeof firmState>;
export function FirmForm({
  edit,
  state,
  by,
  today,
  close,
  submit,
}: {
  edit: Edit;
  state: State;
  by: string;
  today: string;
  close: () => void;
  submit: (raw: unknown) => Promise<void>;
}) {
  // Keep the exact revisions visible when the editor opened, even during sync.
  const [initial] = useState(state),
    { kind: k, target, person, finding } = edit;
  const parents = target ? (initial.heads.get(target) ?? []) : [];
  // Annual assessments and attestations require a fresh decision.
  const defaults =
    parents[0] && !["Evaluation", "Confirmation", "Remediation"].includes(k)
      ? Object.fromEntries(fields(parents[0].data))
      : {};
  const [activity, setActivity] = useState(defaults.activity || activities[0]),
    [impact, setImpact] = useState(defaults.impact || impacts[0]),
    [result, setResult] = useState(""),
    [error, setError] = useState(""),
    [saving, setSaving] = useState(false);
  const inspection = activity === activities[0],
    deficiency = impact !== impacts[0];
  const leader = initial.system?.data;
  const required =
    k === "Evaluation"
      ? leader?.accountable
      : k === "Remediation"
        ? leader?.monitor
        : undefined;
  const allowed = !required || identity(required) === identity(by);
  function input(key: string, type = "text", value = defaults[key] ?? "") {
    return (
      <label key={key}>
        {k === "Assignment" && key === "reference"
          ? "Job reference"
          : labels[key]}
        <input
          required={key !== "reviewer"}
          type={type}
          name={key}
          defaultValue={value}
          maxLength={160}
          min={type === "number" ? 1 : undefined}
          max={type === "number" ? 100 : undefined}
        />
      </label>
    );
  }
  function notes(...keys: string[]) {
    return keys.map((key) => (
      <label key={key}>
        {key === "action" &&
        k === "Evaluation" &&
        result &&
        result !== results[0]
          ? "Prompt corrective action, responsible persons and timing"
          : labels[key]}
        <textarea
          name={key}
          required
          maxLength={5000}
          defaultValue={defaults[key] ?? ""}
        />
      </label>
    ));
  }
  function choice(
    key: string,
    values: readonly string[],
    change?: (s: string) => void,
  ) {
    return (
      <label>
        {labels[key]}
        <select
          name={key}
          defaultValue={defaults[key] ?? ""}
          required
          onChange={(e) => change?.(e.target.value)}
        >
          {!["activity", "impact"].includes(key) && (
            <option value="">Choose…</option>
          )}
          {values.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
    );
  }
  return (
    <form
      className="group"
      onSubmit={async (ev) => {
        ev.preventDefault();
        const values = Object.fromEntries(
          new FormData(ev.currentTarget),
        ) as Record<string, string>;
        const { date, change = "", ...rest } = values;
        function take(...keys: string[]) {
          const object: Record<string, string> = {};
          for (const key of keys) {
            object[key] = rest[key];
            delete rest[key];
          }
          return object;
        }
        const data: Record<string, unknown> = { kind: k };
        if (k === "System") {
          data.accountable = by;
          data.cycle = Number(rest.cycle);
          delete rest.cycle;
        }
        if (k === "Confirmation") data.person = person;
        if (k === "Remediation") data.finding = finding!.id;
        if (k === "Monitoring") {
          data.inspection = inspection
            ? take("reference", "partner", "team", "reviewer", "completed")
            : null;
          data.remedy = deficiency
            ? take("cause", "action", "owner", "due")
            : null;
        }
        if (k === "Evaluation") data.basis = initial.basis;
        Object.assign(data, rest);
        const id = uuid();
        setSaving(true);
        try {
          await submit({
            id,
            at: new Date().toISOString(),
            by,
            date,
            change,
            data,
            system: k === "System" ? null : initial.system?.id,
            parents: parents.map((p) => p.id),
            target: target ?? targetFor(data as Entry["data"], id),
          });
          close();
        } catch (e) {
          setError(
            e instanceof ZodError
              ? e.issues
                  .map((i) => i.path.join(".") + " · " + i.message)
                  .join("\n")
              : String(e),
          );
          setSaving(false);
        }
      }}
    >
      <div className="firmRow">
        <h3>{titles[k]}</h3>
        <button type="button" onClick={close}>
          Cancel
        </button>
      </div>
      <small>Recorded by {by}</small>
      {parents.length === 1 &&
        ["Evaluation", "Confirmation", "Remediation"].includes(k) && (
          <Details entry={parents[0]} />
        )}
      {parents.length > 1 && (
        <>
          <b>Compare all versions before reconciling</b>
          {parents.map((e) => (
            <Details key={e.id} entry={e} />
          ))}
        </>
      )}
      {!allowed && (
        <p role="alert">This assessment must be recorded by {required}.</p>
      )}
      <label>
        {k === "Evaluation" ? "Evaluate as at" : "Record date"}
        <input name="date" type="date" required defaultValue={today} />
      </label>
      {k === "System" && (
        <>
          <h3>Governance and responsibilities</h3>
          <p>Saving assigns ultimate accountability to {by}.</p>
          {input("firm")}
          {input("operations")}
          {input("ethics")}
          {input("monitor")}
          {notes("authority", "scope", "network")}
          <h3>Firm policies</h3>
          {notes("policy", "complaints", "communications", "retention")}
          <h3>Annual and cyclical monitoring</h3>
          {notes("personnel", "partners")}
          {input("cycle", "number", defaults.cycle ?? "3")}
          {notes("selection")}
          {input("firstDue", "date")}
        </>
      )}
      {k === "Assignment" && (
        <>
          {input("reference")}
          {input("tenure", "number")}
          {input("limit", "number")}
          {choice(
            "person",
            leader?.personnel
              .split("\n")
              .map((s) => s.trim())
              .filter(Boolean) ?? [],
          )}
          {input("start", "date")}
          {input("end", "date")}
          {input("budget")}
          {input("actual")}
          {input("rate")}
          {notes("competence", "conflictCheck")}
          {choice("decision", ["Pending", "Proceed", "Decline"])}
        </>
      )}
      {k === "Risk" && (
        <>
          {choice("area", areas)}
          {notes("objective", "risk", "assessment", "response")}
          {input("owner")}
          {input("frequency")}
          {notes("evidence")}
        </>
      )}
      {k === "Confirmation" && (
        <>
          <b>{person}</b>
          <p>
            Record the signed confirmation held by the firm or describe the
            missing evidence.
          </p>
          {choice("status", confirmations)}
          {notes("evidence", "action")}
        </>
      )}
      {k === "Monitoring" && (
        <>
          <label>
            {labels.riskId}
            <select name="riskId" required defaultValue={defaults.riskId ?? ""}>
              <option value="">Choose…</option>
              {initial.risks.map((e) => (
                <option key={e.id} value={e.id}>
                  {describe(e)}
                </option>
              ))}
            </select>
          </label>
          {choice("activity", activities, setActivity)}
          {input("inspector")}
          {notes("objectivity")}
          {inspection && (
            <>
              <h3>Completed engagement</h3>
              {input("reference")}
              {input("completed", "date")}
              {input("partner")}
              {notes("team")}
              {input("reviewer")}
            </>
          )}
          {notes("selection", "procedures", "findings")}
          {choice("impact", impacts, setImpact)}
          {notes("reason")}
          {deficiency && (
            <>
              <h3>Remedial action</h3>
              {notes("cause", "action")}
              {input("owner")}
              {input("due", "date")}
            </>
          )}
          {notes("communication")}
        </>
      )}
      {k === "Remediation" && (
        <>
          {finding && <Details entry={finding} />}
          {choice("outcome", outcomes)}
          {notes("implementation", "testing", "next")}
        </>
      )}
      {k === "Evaluation" && (
        <>
          <p>
            {initial.basis.length} supporting revisions · {initial.open.length}{" "}
            open deficiencies · {initial.pending.length} overdue actions
          </p>
          {initial.open.map((f) => (
            <Details key={f.id} entry={f} />
          ))}
          <p>
            {initial.inspections.filter((i) => i.needed).length} partners and{" "}
            {initial.independence.filter((i) => i.needed).length} independence
            records need follow-up. Consider these gaps and the cumulative
            effect of findings.
          </p>
          {notes("coverage", "assessment")}
          {choice("conclusion", results, setResult)}
          {notes("action", "communication", "performance")}
        </>
      )}
      {!!parents.length && notes("change")}
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={!allowed || saving}>
        {parents.length > 1 ? "Reconcile versions" : "Save record"}
      </button>
    </form>
  );
}
