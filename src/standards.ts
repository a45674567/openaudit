import { programmeInfo } from "./programme.ts";
import { readiness } from "./audit.ts";
import { filingState } from "./filing.ts";
import { identity, qualityRecord } from "./quality.ts";
import type { Event } from "./core.ts";

type Result = "Attention" | "Recorded" | "Manual";
type Check = {
  code: string;
  reference: string;
  result: Result;
  detail: string;
  revisions: string[];
};
export const criteriaVersion = "0.52.0";

// These are tests of the available documentation. The auditor decides whether
// the underlying evidence, timing, independence and conclusions are appropriate.
export function reviewIssue(e: Event, source?: Event) {
  const p = e.payload;
  if (
    p.kind !== "review" ||
    !source ||
    source.id !== p.revision ||
    source.target !== e.target ||
    source.eng !== e.eng
  )
    return "Check the reviewed revision and engagement.";
  if (!identity(source.by) || !identity(e.by) || !p.text.trim())
    return "Record the preparer, reviewer and review extent.";
  if (identity(source.by) === identity(e.by))
    return "Obtain review from a different person.";
  if (Date.parse(e.at) < Date.parse(source.at))
    return "Check a review timestamp earlier than its source.";
  if ("ready" in source.payload && !source.payload.ready)
    return "Review the submitted revision instead of a draft.";
  return "";
}
export function standards(events: Event[], audit = readiness(events)) {
  const checks: Check[] = [];
  const add = (
    code: string,
    reference: string,
    result: Result,
    detail: string,
    revisions: string[] = [],
  ) => checks.push({ code, reference, result, detail, revisions });
  const byId = new Map(events.map((e) => [e.id, e]));
  const work = audit.papers.flat(),
    invalid: Event[] = [],
    covered = new Set<string>();
  let reviewCount = 0;
  for (const e of events) {
    const p = e.payload;
    if (p.kind !== "review") continue;
    reviewCount++;
    if (reviewIssue(e, byId.get(p.revision))) invalid.push(e);
    else covered.add(p.revision);
  }
  const incomplete = work.filter(
    (e) =>
      e.payload.kind === "paper" &&
      (!e.payload.ready ||
        !identity(e.by) ||
        !covered.has(e.id) ||
        audit.invalid.has(e.target)),
  );
  add(
    "workpapers",
    "ASA 230 ¶¶8–9",
    !work.length || incomplete.length ? "Attention" : "Recorded",
    !work.length
      ? "Document the procedures, evidence and conclusions in Workpapers."
      : incomplete.length
        ? "Submit and review the current workpapers. Resolve conflicts and refresh changed evidence."
        : "Current workpapers have recorded procedures, results, conclusions and reviews.",
    incomplete.map((e) => e.id),
  );
  add(
    "reviews",
    "ASA 230 ¶9",
    invalid.length || !reviewCount ? "Attention" : "Recorded",
    invalid.length
      ? "Check reviewer identity, review extent, chronology and submitted source on the flagged approvals."
      : !reviewCount
        ? "Record the reviewer, date and extent of review."
        : "The recorded approvals identify separate preparers and reviewers, scope and timestamps.",
    invalid.map((e) => e.id),
  );
  // Two devices may each have checked a different set of dates offline.
  // Preserve both histories. An unreviewed retirement still counts as active.
  const plans = audit.risks.flatMap(({ e, status }) => {
    const basis = programmeInfo(e)?.basis;
    return basis?.edition && status !== "Retired"
      ? [{ id: e.id, status, period: basis.edition.period }]
      : [];
  });
  if (plans.length) {
    const dates = new Set(
      plans.flatMap(({ period: p }) => (p ? [p.start + "/" + p.end] : [])),
    );
    const pending = plans.filter((p) => p.period && p.status !== "Reviewed");
    const legacy = plans.filter((p) => !p.period);
    const conflict = dates.size > 1;
    add(
      "methodology-period",
      "ASQM 1 / ASA 220 · Firm methodology",
      conflict || pending.length
        ? "Attention"
        : legacy.length
          ? "Manual"
          : "Recorded",
      conflict
        ? "Inconsistent reporting dates across current plans. Check the engagement terms, reconcile conflicting versions and independently review retirement of incorrect plans."
        : pending.length
          ? "Complete and independently review the period assessments in Risks. Check the reporting dates and applicable compilations."
          : legacy.length
            ? "Legacy plans have no period assessment. Verify applicable dates and standards separately."
            : "Reviewed firm plans record consistent reporting dates and applicability reasons. Verify the referenced compilations, transitions and currency with the firm.",
      plans.map((p) => p.id),
    );
  }
  const q = audit.quality;
  add(
    "applicability",
    "ASQM 1 ¶34(f)",
    !q.plan || (q.listed && !q.plan.required)
      ? "Attention"
      : q.listed
        ? "Recorded"
        : "Manual",
    !q.plan
      ? "Record the partner’s quality plan and assess the need for an independent review."
      : q.listed && !q.plan.required
        ? "A listed entity requires engagement quality review. Revise the plan."
        : q.listed
          ? "The plan requires independent review for the listed entity."
          : "Confirm entity status and any legal, regulatory or firm policy triggers for review.",
    q.planEvent ? [q.planEvent.id] : [],
  );
  const signoff = q.latest?.stage === "Clearance" ? q.latest : undefined;
  const review = signoff ? byId.get(q.head!.parents[0]) : q.head;
  const r = qualityRecord(review);
  const report = q.report?.payload;
  const complete =
    r?.stage === "Review" &&
    r.outcome === "Complete" &&
    r.judgements.length > 0 &&
    !!r.notification.trim() &&
    !q.impaired &&
    !q.stale &&
    report?.kind === "report" &&
    !!report.reportDate &&
    r.date <= report.reportDate &&
    (q.status === "Review complete" || q.status === "Cleared");
  if (q.plan?.required || q.listed)
    add(
      "independent-review",
      "ASA 220 ¶36(d), ASQM 2 ¶¶24–30",
      complete ? "Recorded" : "Attention",
      complete
        ? "The current independent review records judgements and notification by the proposed report date."
        : "Complete the independent review of the current work and resolve concerns before dating the report.",
      review ? [review.id] : [],
    );
  add(
    "clearance",
    "ASA 220 ¶¶32–33, 40–41",
    q.status === "Cleared" && (!q.listed || q.plan?.required)
      ? "Recorded"
      : "Attention",
    q.status === "Cleared" && (!q.listed || q.plan?.required)
      ? "Partner clearance covers the reviewed report and current work."
      : "Resolve outstanding work and confirm partner clearance for the current report.",
    q.head ? [q.head.id] : [],
  );
  add(
    "completion",
    "ASA 220 ¶41",
    audit.signed.length ? "Recorded" : "Attention",
    audit.signed.length
      ? "Completion records the current engagement assessment."
      : "Resolve the Completion issues and record a current assessment.",
    audit.signed.map((e) => e.id),
  );
  const file = filingState(events);
  const outstanding = file.pending || file.returned;
  const delay = !!file.lock && !!file.due && file.lock.payload.date > file.due;
  add(
    "assembly",
    "ASA 230 ¶¶13–16",
    outstanding ? "Attention" : file.lock && !delay ? "Recorded" : "Manual",
    outstanding
      ? "Resolve the outstanding addendum review."
      : delay
        ? "Review the recorded delay against firm policy."
        : file.lock
          ? "Assembly and subsequent review records are present. Confirm custody and retention separately."
          : file.due
            ? "Check assembly against the recorded target " + file.due + "."
            : "Confirm the report date, assembly arrangements and applicable retention obligations.",
    outstanding ? [outstanding.id] : file.lock ? [file.lock.id] : [],
  );
  add(
    "analytics",
    "ASA 520 ¶¶5–7",
    audit.procedures.blocked
      ? "Attention"
      : audit.procedures.id
        ? "Recorded"
        : "Manual",
    audit.procedures.blocked
      ? "Complete and review the analytical procedures register."
      : audit.procedures.id
        ? "An overall comparison and any required investigations are documented. Check precision and timing."
        : "Locate the overall analytical review near the end of the audit and check investigations.",
    audit.procedures.versions.map((e) => e.id),
  );
  if (audit.services.versions.length)
    add(
      "outsourcing",
      "ASA 402 ¶¶9–22",
      audit.services.blocked ? "Attention" : "Recorded",
      audit.services.blocked
        ? "Review the current service organisation assessment."
        : "Check coverage, complementary controls and evidence sufficiency against the linked work.",
      audit.services.versions.map((e) => e.id),
    );
  return {
    criteriaVersion,
    attention: checks.filter((c) => c.result === "Attention").length,
    manual: checks.filter((c) => c.result === "Manual").length,
    checks,
  };
}
