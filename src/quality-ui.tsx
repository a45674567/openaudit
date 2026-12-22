import { variance } from "./procedures";
import { isFrozen } from "./core";
import { useState } from "react";
import { ClipboardCheck, Users, FileCheck2, X, Plus } from "lucide-react";
import { current, event, type Event } from "./core";
import { readiness, checkQuality } from "./audit";
import type { Props } from "./engagement";
import {
  identity,
  judgementKinds,
  outcomes,
  qualityRecord,
  qualitySchema,
  qualityTarget,
  type Quality,
  type Review,
} from "./quality";

type Desk = Props & { role?: string; open: (name: string) => void };
type Stage = Quality["stage"];
type State = ReturnType<typeof readiness>["quality"];
const fields = {
  Plan: {
    scope:
      "Reason for the review decision, including firm policy, entity and legal requirements",
    ethics: "Independence, ethical requirements, threats and safeguards",
    acceptance: "Acceptance, continuance and new information",
    resources: "Team competence, time, specialists and resources",
    supervision:
      "Planned direction, supervision and review of significant matters",
    monitoring: "Firm monitoring findings and action on deficiencies",
    consultation:
      "Consultations and how differences of opinion will be resolved",
    appointment:
      "Who authorised the appointment and their competence and authority",
    eligibility:
      "Reviewer competence, time, authority, objectivity, independence and legal eligibility",
    change:
      "Reason for replacement or reconciliation and treatment of earlier concerns",
  },
  Review: {
    eligibility:
      "Confirm ongoing eligibility, independence from the team and safeguards",
    monitoring:
      "Engagement circumstances and relevant firm monitoring or remediation findings",
    discussions:
      "Discussions with the partner and team during planning, performance and reporting",
    independence:
      "Evaluate the basis for the partner’s independence determination",
    consultation:
      "Evaluate consultations, implementation and differences of opinion",
    involvement: "Evaluate the partner’s involvement throughout the engagement",
    statements:
      "Financial report, proposed auditor’s report and key audit matters where applicable",
    assistance:
      "Assistants, eligibility, direction, supervision and review of their work, or none",
    concerns: "Unresolved concerns or impaired eligibility",
    resolution: "Evaluation of the response and how concerns were resolved",
    conclusion: "Work performed, timing and basis for the review outcome",
    notification:
      "Notification to partner, escalation to firm or withdrawal notice, with recipients and timing",
  },
  Response: {
    response:
      "Action taken, consultations, resolution and evidence provided to the reviewer",
  },
  Clearance: {
    ethics: "Final ethics and independence determination",
    differences:
      "Consultations, differences resolved and conclusions implemented",
    evidence:
      "Sufficient appropriate evidence, significant judgements and review of reporting",
    involvement:
      "Stand back and assess your involvement, supervision and review throughout the audit",
    conclusion: "Basis for the reporting conclusion and internal clearance",
  },
};
function documentation(e?: Event) {
  const p = e?.payload;
  if (!e || !p) return "Missing source";
  if (p.kind === "services" || p.kind === "procedures")
    return [
      p.kind === "services"
        ? "ASA 402 · Service organisations"
        : "ASA 520 · Analytical procedures",
      e.by,
      e.id.slice(0, 8),
    ].join(" · ");
  if (p.kind === "report" && p.otherInformation)
    return [
      p.kam ? "ASA 701 / 720" : "ASA 720",
      "Other information",
      e.by,
      e.id.slice(0, 8),
    ].join(" · ");
  if (p.kind === "report" && p.kam)
    return ["ASA 701", "Key audit matters", e.by, e.id.slice(0, 8)].join(" · ");
  const title =
    "title" in p
      ? p.title
      : "area" in p
        ? p.area
        : "party" in p
          ? p.party
          : "source" in p
            ? p.source
            : "";
  return [p.kind, title, e.by, e.id.slice(0, 8)].filter(Boolean).join(" · ");
}
function Source({ e }: { e?: Event }) {
  const p = e?.payload;
  if (!p || !judgementKinds.includes(p.kind)) return null;
  return (
    <details>
      <summary>{documentation(e)}</summary>
      <p>{e?.id}</p>
      {p.kind === "services" &&
        p.providers.map((s) => (
          <div key={s.id}>
            <strong>
              {s.provider} · {s.reportType} · {s.route}
            </strong>
            <p>{s.coverage}</p>
            <p>{s.bridge}</p>
            <p>{s.complementary}</p>
            <p>{s.subservice}</p>
            <p>{s.testing}</p>
            <p>{s.response}</p>
            <p>
              {s.evidence} · {s.impact}
            </p>
          </div>
        ))}
      {p.kind === "procedures" &&
        p.comparisons.map((c) => (
          <div key={c.id}>
            <strong>
              {c.area} · {c.purpose}
            </strong>
            <p>{c.basis}</p>
            <p>
              Expected {c.expected} · Actual {c.actual} · Difference{" "}
              {variance(c)?.difference} · Threshold {c.limit} AUD
            </p>
            <p>{c.enquiry}</p>
            <p>{c.corroboration}</p>
            <p>{c.result}</p>
          </div>
        ))}
      {p.kind === "report" && p.otherInformation && (
        <>
          <strong>Other information</strong>
          {p.otherInformation.documents.map((d) => (
            <div key={d.id}>
              <strong>
                {d.title} · {d.received ? d.outcome : "Expected"}
              </strong>
              <p>{d.received ? d.work : d.request}</p>
              <p>{d.knowledge}</p>
              <p>{d.concerns}</p>
              <p>{d.investigation}</p>
              <p>{d.correction}</p>
              <p>{d.escalation}</p>
              <p>{d.response}</p>
              <p>{d.description}</p>
            </div>
          ))}
          <p>{p.otherInformation.modification}</p>
          <p>{p.otherInformation.conclusion}</p>
        </>
      )}
      {p.kind === "report" && p.kam ? (
        <>
          <p>
            {p.kam.mandate} · {p.kam.basis}
          </p>
          <p>{p.kam.risks}</p>
          <p>{p.kam.judgements}</p>
          <p>{p.kam.events}</p>
          {p.kam.candidates.map((c) => (
            <div key={c.id}>
              <strong>
                {c.title} · {c.outcome}
              </strong>
              <p>{c.attention}</p>
              <p>{c.reasoning}</p>
              {c.outcome === "Describe in report" ? (
                <>
                  <p>{c.disclosure}</p>
                  <p>{c.why}</p>
                  <p>{c.how}</p>
                </>
              ) : (
                <p>{c.restriction}</p>
              )}
            </div>
          ))}
          <p>{p.kam.conclusion}</p>
          <p>{p.kam.record}</p>
        </>
      ) : (
        Object.entries(p).map(([key, value]) =>
          typeof value === "string" && value && key !== "kind" ? (
            <p key={key}>
              <small>{key}</small>
              {value}
            </p>
          ) : null,
        )
      )}
    </details>
  );
}
function RecordDetails({ e, byId }: { e: Event; byId: Map<string, Event> }) {
  const p = qualityRecord(e)!;
  const labels: Record<string, string> = fields[p.stage];
  return (
    <details className="qRecord">
      <summary>
        {p.stage === "Review" ? p.outcome : p.stage} · {e.by} · {p.date}
      </summary>
      <small>
        Revision {e.id} · Recorded {e.at}
      </small>
      {p.stage === "Plan" && (
        <p>
          {p.required
            ? "Reviewer · " + p.reviewer
            : "Independent review not required"}
          {p.formerPartner &&
            " · Former partner until " +
              p.servedUntil +
              " · " +
              p.years +
              " years cooling-off"}
        </p>
      )}
      {Object.entries(p).map(([k, v]) =>
        labels[k] && v ? (
          <p key={k}>
            <small>{labels[k]}</small>
            {String(v)}
          </p>
        ) : null,
      )}
      {p.stage === "Review" &&
        p.judgements.map((j) => (
          <div key={j.source}>
            <Source e={byId.get(j.source)} />
            <p>{j.assessment}</p>
          </div>
        ))}
      {"basis" in p && (
        <small>
          {p.basis.length} work revisions · Report{" "}
          {p.report ?? "not yet linked"}
        </small>
      )}
    </details>
  );
}

function Editor({
  stage,
  desk,
  q,
  stop,
  starting,
}: {
  stage: Stage;
  desk: Desk;
  q: State;
  stop: () => void;
  starting: string;
}) {
  const { actor, events, append } = desk;
  const byId = new Map(events.map((v) => [v.id, v]));
  const { approved, heads } = current(events);
  const sources = [...heads.values()]
    .filter((g) => g.length === 1 && approved.has(g[0].id))
    .map((g) => g[0])
    .filter((e) => {
      const p = e.payload;
      return (
        judgementKinds.includes(p.kind) &&
        (p.kind !== "report" ||
          ((p.kam || p.otherInformation) && q.report?.id === e.id)) &&
        "ready" in p &&
        p.ready &&
        !("retired" in p && p.retired) &&
        !("retirement" in p && p.retirement)
      );
    });
  const earlier =
    q.latest?.stage === "Response"
      ? qualityRecord(byId.get(q.head!.parents[0]))
      : q.latest;
  const previous = earlier?.stage === "Review" ? earlier : undefined;
  const resume =
    previous?.outcome === "In progress" ||
    previous?.outcome === "Concerns raised";
  const [required, requireReview] = useState(
    q.listed || (q.plan?.required ?? true),
  );
  const [former, setFormer] = useState(q.plan?.formerPartner ?? false);
  const withdrawalOnly =
    q.impaired ||
    (q.latest?.stage === "Review" && q.latest.outcome === "Concerns raised");
  const [outcome, choose] = useState<Review["outcome"]>(
    withdrawalOnly ? "Withdrawn" : "In progress",
  );
  const [items, change] = useState<Review["judgements"]>(() =>
    resume && !withdrawalOnly
      ? previous!.judgements.filter((j) =>
          sources.some((e) => e.id === j.source),
        )
      : [],
  );
  const [error, fail] = useState("");
  const prior: Record<string, unknown> =
    stage === "Plan"
      ? (q.plan ?? {})
      : resume && stage === "Review"
        ? previous!
        : {};
  const reportDate =
    q.report?.payload.kind === "report" ? q.report.payload.reportDate : null;
  const note = (key: string) => {
    const labels: Record<string, string> = fields[stage];
    return (
      <label key={key}>
        {labels[key]}
        <textarea
          name={key}
          maxLength={5000}
          defaultValue={
            [
              "change",
              "notification",
              "conclusion",
              "concerns",
              "resolution",
            ].includes(key)
              ? ""
              : String(prior[key] ?? "")
          }
        />
      </label>
    );
  };
  function submit(f: React.FormEvent<HTMLFormElement>) {
    f.preventDefault();
    if (starting !== signature(q))
      return fail(
        "Work changed while editing. Reopen the form and reassess the current revisions.",
      );
    const values = Object.fromEntries(new FormData(f.currentTarget));
    const link = {
      plan: q.planEvent?.id,
      basis: q.basis,
      report: q.report?.id ?? null,
    };
    const record =
      stage === "Plan"
        ? {
            ...values,
            stage,
            required,
            formerPartner: required && former,
            reviewer: required ? values.reviewer : "",
            appointment: required ? values.appointment : "",
            eligibility: required ? values.eligibility : "",
            servedUntil: required && former ? values.servedUntil : null,
            years: required && former ? Number(values.years) : 2,
            change: values.change ?? "",
          }
        : stage === "Review"
          ? {
              ...values,
              ...link,
              stage,
              outcome,
              judgements: items,
              concerns: values.concerns ?? "",
            }
          : stage === "Response"
            ? { ...values, stage, plan: q.planEvent?.id }
            : { ...values, ...link, stage, date: reportDate };
    const result = qualitySchema.safeParse({ kind: "quality", record });
    if (!result.success) {
      const i = result.error.issues[0];
      const labels: Record<string, string> = fields[stage];
      const key = String(i.path.at(-1));
      return fail(
        (labels[key] ?? (key === "record" ? "" : key)) + " " + i.message,
      );
    }
    const p = result.data.record;
    if (q.listed && p.stage === "Plan" && !required)
      return fail(
        "Listed entities require independent review under ASQM 1 paragraph 34(f).",
      );
    if (p.stage === "Plan" && required && q.team.has(identity(p.reviewer)))
      return fail(
        "Choose an independent reviewer who has not worked on this engagement.",
      );
    const eng = events[0].eng;
    const e = event(
      eng,
      result.data,
      qualityTarget(eng),
      q.group.map((v) => v.id),
      actor,
    );
    try {
      checkQuality(e, byId);
    } catch (err) {
      return fail((err as Error).message);
    }
    void append(e.payload, e.target, e.parents, stop);
  }
  return (
    <form onSubmit={submit} onChange={() => fail("")}>
      <div className="heading">
        <h2>
          {stage === "Plan"
            ? "Engagement quality plan"
            : stage === "Review"
              ? "Independent review"
              : stage === "Response"
                ? "Partner response"
                : "Partner clearance"}
        </h2>
        <button type="button" onClick={stop}>
          Cancel
        </button>
      </div>
      <section className="group">
        <strong>
          {actor} ·{" "}
          {stage === "Review" ? "Quality reviewer" : "Engagement partner"}
        </strong>
        {stage !== "Clearance" ? (
          <label>
            {stage === "Plan"
              ? "Appointment or decision date"
              : "Procedure date"}
            <input type="date" name="date" required />
          </label>
        ) : (
          <p>Proposed report date · {reportDate}</p>
        )}
        {stage === "Plan" && (
          <>
            <label>
              Independent engagement quality review
              <select
                name="requirement"
                value={required ? "Required" : "Not required"}
                onChange={(e) => requireReview(e.target.value === "Required")}
              >
                <option>Required</option>
                <option disabled={q.listed || q.plan?.required}>
                  Not required
                </option>
              </select>
            </label>
            {note("scope")}
            {q.group.length > 0 && note("change")}
          </>
        )}
        {stage === "Review" && (
          <>
            <label>
              Review outcome
              <select
                name="outcome"
                disabled={withdrawalOnly}
                value={outcome}
                onChange={(e) => choose(e.target.value as Review["outcome"])}
              >
                {outcomes.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            <small>
              Record interim work throughout the engagement. Notify the partner
              of concerns. Escalate unresolved matters to the firm. If
              eligibility is impaired, notify the firm and decline or withdraw.
            </small>
            {previous?.concerns && <p>Prior concerns · {previous.concerns}</p>}
            {q.latest?.stage === "Response" && (
              <p>Partner response · {q.latest.response}</p>
            )}
            {note("eligibility")}
            {note("monitoring")}
            {note("discussions")}
          </>
        )}
        {stage === "Response" && (
          <>
            <p>{previous?.concerns}</p>
            {note("response")}
            <small>
              The independent reviewer evaluates this response before completing
              the review.
            </small>
          </>
        )}
        {stage === "Clearance" && (
          <>
            <p>
              {q.plan?.required
                ? "Review completed by " + q.head?.by + " on " + q.latest?.date
                : "Review assessed as not required"}{" "}
              · {q.basis.length} work revisions
            </p>
            {Object.keys(fields.Clearance).map(note)}
            <small>
              Internal training clearance only. No report is signed, dated or
              issued by this action.
            </small>
          </>
        )}
      </section>
      {stage === "Plan" && (
        <>
          {required && (
            <section className="group">
              <h3>Reviewer eligibility · ASQM 2</h3>
              <label>
                Reviewer account name
                <input
                  name="reviewer"
                  maxLength={160}
                  defaultValue={q.plan?.reviewer}
                />
              </label>
              {note("appointment")}
              {note("eligibility")}
              <label className="check">
                <input
                  type="checkbox"
                  name="formerPartner"
                  checked={former}
                  onChange={(e) => setFormer(e.target.checked)}
                />
                Previously served as engagement partner
              </label>
              {former && (
                <div className="riskGrid">
                  <label>
                    Last day serving
                    <input
                      name="servedUntil"
                      type="date"
                      defaultValue={q.plan?.servedUntil ?? ""}
                      required
                    />
                  </label>
                  <label>
                    Required cooling-off years
                    <input
                      name="years"
                      type="number"
                      min="2"
                      max="100"
                      defaultValue={q.plan?.years ?? 2}
                    />
                  </label>
                </div>
              )}
              <small>
                Confirm the reviewer is outside the team. Apply any longer
                ethical cooling-off requirement. The software checks names and
                dates only.
              </small>
            </section>
          )}
          <section className="group">
            <h3>Engagement responsibilities · ASA 220</h3>
            {[
              "ethics",
              "acceptance",
              "resources",
              "supervision",
              "monitoring",
              "consultation",
            ].map(note)}
          </section>
        </>
      )}
      {stage === "Review" && (
        <>
          <section className="group">
            <h3>Significant judgements</h3>
            <small>
              Select reviewed documentation. Evaluate the basis, exercise of
              professional scepticism, supporting evidence and appropriateness
              of each conclusion.
            </small>
            {!sources.length && (
              <p>Review a workpaper or another supporting assessment first.</p>
            )}
            {items.map((j, i) => (
              <div className="judgement" key={i}>
                <div className="heading">
                  <strong>Judgement {i + 1}</strong>
                  <button
                    type="button"
                    aria-label={"Remove judgement " + (i + 1)}
                    onClick={() => change(items.filter((_, n) => n !== i))}
                  >
                    <X />
                  </button>
                </div>
                <label>
                  Reviewed source
                  <select
                    name={"source" + i}
                    value={j.source}
                    onChange={(e) =>
                      change(
                        items.map((x, n) =>
                          n === i
                            ? { source: e.target.value, assessment: "" }
                            : x,
                        ),
                      )
                    }
                  >
                    <option value="">Select a revision</option>
                    {sources.map((v) => (
                      <option key={v.id} value={v.id}>
                        {documentation(v)}
                      </option>
                    ))}
                  </select>
                </label>
                {j.source && <Source e={byId.get(j.source)} />}
                <label>
                  Reviewer evaluation
                  <textarea
                    name={"assessment" + i}
                    maxLength={5000}
                    value={j.assessment}
                    onChange={(e) =>
                      change(
                        items.map((x, n) =>
                          n === i ? { ...x, assessment: e.target.value } : x,
                        ),
                      )
                    }
                  />
                </label>
              </div>
            ))}
            <button
              type="button"
              disabled={items.length >= sources.length || items.length >= 200}
              onClick={() => change([...items, { source: "", assessment: "" }])}
            >
              <Plus />
              Add judgement
            </button>
          </section>
          <section className="group">
            <h3>Evaluation · ASQM 2</h3>
            {[
              "independence",
              "consultation",
              "involvement",
              "statements",
              "assistance",
            ].map(note)}
            {outcome !== "Complete" && note("concerns")}
            {note("resolution")}
            {note("conclusion")}
            {note("notification")}
            <small>
              Record actual communications. OpenAudit does not send
              notifications. Completion confirms that required procedures are
              complete and all concerns resolved.
            </small>
          </section>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <button className="primary">
        {stage === "Plan"
          ? "Save quality plan"
          : stage === "Review"
            ? "Record review"
            : stage === "Response"
              ? "Record response"
              : "Record internal clearance"}
      </button>
    </form>
  );
}
function signature(q: State) {
  return [...q.group.map((e) => e.id).sort(), ...q.basis].join();
}
export function QualityDesk(desk: Desk) {
  const { events, role, actor, open } = desk;
  const { quality: q } = readiness(events);
  const [editor, edit] = useState<{ stage: Stage; starting: string }>();
  const start = (stage: Stage) => edit({ stage, starting: signature(q) });
  const byId = new Map(events.map((v) => [v.id, v]));
  const { plan, latest, planEvent, status, history, report } = q;
  const partner =
    !isFrozen(events) &&
    (!role || role === "manager") &&
    (!planEvent || identity(planEvent.by) === identity(actor));
  const reviewer =
    !isFrozen(events) &&
    (!role || role === "reviewer") &&
    plan?.required &&
    identity(plan.reviewer) === identity(actor);
  const response =
    latest?.stage === "Review" && latest.outcome === "Concerns raised";
  const canReview = reviewer && status !== "Replacement needed";
  const canClear =
    partner &&
    plan &&
    (!q.listed || plan.required) &&
    !q.workIssues.length &&
    (!plan.required || status === "Review complete") &&
    status !== "Cleared";
  return (
    <div className="quality">
      {editor ? (
        <Editor
          stage={editor.stage}
          desk={desk}
          q={q}
          stop={() => edit(undefined)}
          starting={editor.starting}
        />
      ) : (
        <>
          <div className="heading">
            <h2>Engagement quality</h2>
            <b className="riskStatus">{status}</b>
          </div>
          <div className="qSteps">
            <div>
              <Users />
              <small>Engagement partner</small>
              <strong>{planEvent?.by ?? "Unassigned"}</strong>
            </div>
            <div>
              <ClipboardCheck />
              <small>Independent reviewer</small>
              <strong>
                {plan
                  ? plan.required
                    ? plan.reviewer
                    : "Not required"
                  : "To assess"}
              </strong>
            </div>
            <div>
              <FileCheck2 />
              <small>Proposed report</small>
              <strong>
                {report?.payload.kind === "report"
                  ? report.payload.reportDate
                  : "Review pending"}
              </strong>
            </div>
          </div>
          <section className="group">
            <h3>
              {!history.length
                ? "Assess the engagement · ASA 220"
                : "Review and clearance"}
            </h3>
            {q.listed && (
              <p>
                ASQM 1 paragraph 34(f) requires independent review for a listed
                entity.{" "}
                {plan && !plan.required
                  ? "Revise the quality plan before clearance."
                  : ""}
              </p>
            )}
            {!history.length && (
              <p>
                Record the partner’s quality responsibilities and determine
                whether an independent review is required. Starting a plan holds
                report downloads and completion until internal clearance.
              </p>
            )}
            {q.group.length > 1 && (
              <p className="conflict">
                Compare the competing records below. A partner must reconcile
                them in a replacement plan and obtain fresh review.
              </p>
            )}
            {q.stale && (
              <p role="alert">
                Work changed. Reassess the current documentation and proposed
                report.
              </p>
            )}
            {q.impaired && (
              <p role="alert">
                This reviewer has participated in the engagement. Record the
                impairment and appoint a replacement.
              </p>
            )}
            {status === "Replacement needed" && (
              <p>Reviewer withdrawn. Appoint an eligible replacement.</p>
            )}
            {plan && <p>{plan.scope}</p>}
            {latest?.stage === "Review" && (
              <p>
                {latest.conclusion}
                {latest.concerns && " · " + latest.concerns}
              </p>
            )}
            {latest?.stage === "Response" && <p>{latest.response}</p>}
            {status === "Cleared" && (
              <p>
                {q.head?.by} recorded internal clearance on {latest?.date}. The
                draft remains unsigned and must not be issued.
              </p>
            )}
            <small>
              Acting as {actor} · {role ?? "Self-declared local identity"}
            </small>
            <div className="qActions">
              {partner && (
                <button
                  className={history.length ? "" : "primary"}
                  onClick={() => start("Plan")}
                >
                  {!history.length
                    ? "Start quality plan"
                    : status === "Conflict"
                      ? "Reconcile plans"
                      : "Revise plan"}
                </button>
              )}
              {canReview && (
                <button className="primary" onClick={() => start("Review")}>
                  {response || q.impaired
                    ? "Record withdrawal"
                    : "Evaluate judgements"}
                </button>
              )}
              {partner && response && (
                <button className="primary" onClick={() => start("Response")}>
                  Respond to concern
                </button>
              )}
              {canClear && (
                <button className="primary" onClick={() => start("Clearance")}>
                  Assess clearance
                </button>
              )}
            </div>
            {plan?.required &&
              !reviewer &&
              !response &&
              status !== "Cleared" &&
              status !== "Review complete" && (
                <small>
                  Only the appointed independent reviewer can record their
                  evaluation.
                </small>
              )}
            {!plan && !partner && (
              <p>A firm manager must record the engagement quality plan.</p>
            )}
          </section>
          <section className="group">
            <div className="heading">
              <h3>Supporting work</h3>
              <button onClick={() => open("Reporting")}>View report</button>
            </div>
            {report?.payload.kind === "report" && (
              <p>
                {report.payload.opinion} · {report.id.slice(0, 8)} ·{" "}
                {q.basis.length} work revisions
              </p>
            )}
            {q.workIssues.length ? (
              <details>
                <summary>Outstanding checks · {q.workIssues.length}</summary>
                {q.workIssues.map((t) => (
                  <p key={t}>{t}</p>
                ))}
              </details>
            ) : (
              <p>Underlying audit checks passed.</p>
            )}
          </section>
        </>
      )}
      {history.length > 0 && (
        <section className="group">
          <h3>Review history</h3>
          {history
            .slice()
            .reverse()
            .map((e) => (
              <RecordDetails e={e} key={e.id} byId={byId} />
            ))}
        </section>
      )}
    </div>
  );
}
