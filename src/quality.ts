import { z } from "zod";
import type { Event } from "./core.ts";

const note = z.string().trim().max(5000);
const required = note.min(1, "Complete every required assessment.");
const name = z.string().trim().max(160);
const date = z.iso.date();
const basis = z
  .array(z.uuid())
  .min(1)
  .refine(
    (ids) => ids.every((id, i) => !i || id > ids[i - 1]),
    "Use unique work revisions in ascending order.",
  );
export const outcomes = [
  "In progress",
  "Concerns raised",
  "Withdrawn",
  "Complete",
] as const;
const plan = z.object({
  stage: z.literal("Plan"),
  date,
  required: z.boolean(),
  scope: required,
  ethics: required,
  acceptance: required,
  resources: required,
  supervision: required,
  monitoring: required,
  consultation: required,
  reviewer: name,
  appointment: note,
  eligibility: note,
  formerPartner: z.boolean(),
  servedUntil: date.nullable(),
  years: z.number().int().min(2).max(100),
  change: note,
});
const review = z.object({
  stage: z.literal("Review"),
  date,
  plan: z.uuid(),
  basis,
  report: z.uuid().nullable(),
  outcome: z.enum(outcomes),
  eligibility: note,
  monitoring: note,
  discussions: note,
  judgements: z
    .array(z.object({ source: z.uuid(), assessment: required }))
    .max(200),
  independence: note,
  consultation: note,
  involvement: note,
  statements: note,
  assistance: note,
  concerns: note,
  resolution: note,
  conclusion: required,
  notification: note,
});
const response = z.object({
  stage: z.literal("Response"),
  plan: z.uuid(),
  date,
  response: required,
});
const release = z.object({
  stage: z.literal("Clearance"),
  date,
  plan: z.uuid(),
  basis,
  report: z.uuid(),
  ethics: required,
  differences: required,
  evidence: required,
  involvement: required,
  conclusion: required,
});
export type Plan = z.infer<typeof plan>;
export type Review = z.infer<typeof review>;
export type Clearance = z.infer<typeof release>;
const record = z.discriminatedUnion("stage", [plan, review, response, release]);
export type Quality = z.infer<typeof record>;
export const identity = (s: string) =>
  s.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
export function qualityTarget(eng: string) {
  return (parseInt(eng[0], 16) ^ 2).toString(16) + eng.slice(1);
}
export function canRecordQuality(role: string | undefined, p: Quality) {
  return !role || role === (p.stage === "Review" ? "reviewer" : "manager");
}
function issue(p: Quality) {
  if (p.stage === "Plan") {
    if (!p.required) {
      if (
        p.reviewer ||
        p.appointment ||
        p.eligibility ||
        p.formerPartner ||
        p.servedUntil
      )
        return "Clear the appointment when a review is not required.";
      return;
    }
    if (!p.reviewer || !p.appointment || !p.eligibility)
      return "Record the reviewer, appointment authority and eligibility checks.";
    if (p.formerPartner !== !!p.servedUntil)
      return "Record when the former engagement partner ceased serving.";
    if (p.servedUntil) {
      // A leap day anniversary in a non-leap year rolls forward to 1 March.
      const end = new Date(p.servedUntil + "T00:00:00Z");
      end.setUTCFullYear(end.getUTCFullYear() + p.years);
      if (!(end.getTime() <= Date.parse(p.date)))
        return "The required cooling-off period has not elapsed at appointment.";
    }
  }
  if (p.stage === "Review") {
    if (p.outcome === "In progress" && p.concerns)
      return "Use Concerns raised to request a partner response.";
    if (new Set(p.judgements.map((j) => j.source)).size !== p.judgements.length)
      return "Combine assessments of the same revision.";
    if (
      ["Withdrawn", "Concerns raised"].includes(p.outcome) &&
      (!p.concerns || !p.notification)
    )
      return "Record the concern or impairment and who was notified, including escalation where necessary.";
    if (p.outcome === "Complete") {
      if (p.concerns) return "Resolve outstanding concerns before completion.";
      if (!p.judgements.length)
        return "Evaluate at least one significant judgement against selected documentation.";
      if (
        !p.report ||
        !p.eligibility ||
        !p.discussions ||
        !p.monitoring ||
        !p.independence ||
        !p.consultation ||
        !p.involvement ||
        !p.statements ||
        !p.assistance ||
        !p.notification
      )
        return "Complete each evaluation, review the proposed report and record notification to the partner.";
    }
  }
}
export const qualitySchema = z.object({
  kind: z.literal("quality"),
  record: record.superRefine((p, ctx) => {
    const message = issue(p);
    if (message) ctx.addIssue({ code: "custom", message });
  }),
});
export function qualityRecord(e?: Event) {
  return e?.payload.kind === "quality" ? e.payload.record : undefined;
}
export function workIds(events: Event[]) {
  return events
    .filter(
      (e) => !["quality", "checkpoint", "filing"].includes(e.payload.kind),
    )
    .map((e) => e.id)
    .sort();
}
function same(a: string[], b: string[]) {
  return a.length === b.length && a.every((id, i) => b[i] === id);
}
export const judgementKinds = [
  "paper",
  "estimate",
  "group",
  "related",
  "representations",
  "laws",
  "claims",
  "services",
  "procedures",
  "governance",
  "report",
  "risk",
  "lead",
  "register",
  "confirmation",
  "closing",
  "evaluation",
];

// Replay each transition against its original evidence. Later edits are retained
// and invalidate reliance in qualityState, without invalidating historical files.
export function validateQuality(e: Event, byId: Map<string, Event>) {
  const p = qualityRecord(e);
  if (!p || e.target !== qualityTarget(e.eng) || !identity(e.by))
    throw Error("Invalid quality target or actor.");
  const get = (id: string) => {
    const v = byId.get(id);
    if (!v || v.eng !== e.eng || id === e.id)
      throw Error("Missing quality reference.");
    return v;
  };
  const parents = e.parents.map(get);
  if (
    new Set(e.parents).size !== parents.length ||
    parents.some((v) => v.target !== e.target || !qualityRecord(v))
  )
    throw Error("Invalid quality parent.");
  const parent = qualityRecord(parents[0]);
  if (p.stage === "Plan") {
    if (p.required && identity(e.by) === identity(p.reviewer))
      throw Error("The partner cannot review their own engagement.");
    if (parents.length && !p.change)
      throw Error(
        "Explain the plan change and how earlier concerns were addressed.",
      );
    const partners = new Set<string>();
    for (const prev of parents) {
      const r = qualityRecord(prev)!;
      const prior = r.stage === "Plan" ? r : qualityRecord(get(r.plan));
      if (prior?.stage !== "Plan") throw Error("Missing prior quality plan.");
      partners.add(identity((r.stage === "Plan" ? prev : get(r.plan)).by));
      if (p.date < r.date)
        throw Error("Do not backdate a replacement appointment.");
      if (prior.required && !p.required)
        throw Error(
          "Retain the required independent review on a replacement plan.",
        );
      if (
        r.stage === "Review" &&
        r.outcome === "Withdrawn" &&
        identity(p.reviewer) === identity(prior.reviewer)
      )
        throw Error("Appoint a replacement reviewer after withdrawal.");
    }
    if (parents.length && !partners.has(identity(e.by)))
      throw Error("Only the engagement partner may revise this plan.");
    return;
  }
  const appointment = get(p.plan),
    a = qualityRecord(appointment);
  if (
    parents.length !== 1 ||
    !parent ||
    a?.stage !== "Plan" ||
    (parent.stage === "Plan" ? parents[0].id : parent.plan) !== p.plan
  )
    throw Error("Link the current quality plan.");
  if (p.date < parent.date)
    throw Error("The action predates the prior quality step.");
  if (p.stage !== "Review" && identity(e.by) !== identity(appointment.by))
    throw Error("Only the named engagement partner may respond or clear.");
  if (p.stage === "Response") {
    if (parent.stage !== "Review" || parent.outcome !== "Concerns raised")
      throw Error("No open review concern.");
    return;
  }
  const work = p.basis.map(get);
  if (
    work.some((v) =>
      ["quality", "checkpoint", "filing"].includes(v.payload.kind),
    ) ||
    !work.some((v) => v.payload.kind === "eng")
  )
    throw Error("Invalid quality work basis.");
  const superseded = new Set(work.flatMap((v) => v.parents));
  const reviewed = new Set(
    work.flatMap((v) =>
      v.payload.kind === "review" ? [v.payload.revision] : [],
    ),
  );
  const source = (id: string) => {
    const v = get(id);
    if (
      !p.basis.includes(id) ||
      superseded.has(id) ||
      !reviewed.has(id) ||
      work.some(
        (x) =>
          x.target === v.target &&
          x.id !== v.id &&
          x.payload.kind === v.payload.kind &&
          !superseded.has(x.id),
      )
    )
      throw Error("Use an unambiguous, reviewed source revision.");
    return v.payload;
  };
  if (p.report) {
    const report = source(p.report);
    if (report.kind !== "report" || !report.ready || !report.reportDate)
      throw Error("Invalid quality report link.");
    if (
      (p.stage === "Clearance" && p.date !== report.reportDate) ||
      (p.stage === "Review" &&
        p.outcome === "Complete" &&
        p.date > report.reportDate)
    )
      throw Error(
        "The proposed report date must follow or coincide with the review. Clearance uses the proposed report date.",
      );
  }
  if (p.stage === "Review") {
    if (
      !a.required ||
      identity(e.by) !== identity(a.reviewer) ||
      (p.outcome !== "Withdrawn" &&
        work.some((v) => identity(v.by) === identity(e.by)))
    )
      throw Error(
        "The appointed reviewer must be independent of the engagement team.",
      );
    if (
      parent.stage === "Review" &&
      (parent.outcome === "Withdrawn" ||
        (parent.outcome === "Concerns raised" && p.outcome !== "Withdrawn"))
    )
      throw Error(
        "Obtain a partner response or replacement appointment first.",
      );
    if (
      parent.stage === "Response" &&
      p.outcome !== "Withdrawn" &&
      !p.resolution
    )
      throw Error("Evaluate the partner’s response.");
    for (const j of p.judgements) {
      const v = source(j.source);
      if (
        !judgementKinds.includes(v.kind) ||
        (v.kind === "report" &&
          ((!v.kam && !v.otherInformation) || j.source !== p.report)) ||
        !("ready" in v) ||
        !v.ready ||
        ("retirement" in v && v.retirement) ||
        ("retired" in v && v.retired)
      )
        throw Error("Select an active reviewed judgement.");
    }
  } else if (a.required) {
    if (
      parent.stage !== "Review" ||
      parent.outcome !== "Complete" ||
      parent.report !== p.report ||
      !same(parent.basis, p.basis)
    )
      throw Error(
        "Clearance requires a completed independent review of this work and report.",
      );
  } else if (parent.stage !== "Plan" && parent.stage !== "Clearance")
    throw Error("Invalid partner clearance.");
}

export function qualityState(
  events: Event[],
  heads: Map<string, Event[]>,
  byId: Map<string, Event>,
  report: Event | undefined,
  issues: string[],
) {
  // A positive indication on any competing live branch takes precedence
  // until the entity classification is reconciled.
  const listed = [...heads.values()].some((group) =>
    group.some(
      ({ payload: p }) =>
        (p.kind === "governance" && p.listed) ||
        (p.kind === "report" &&
          (p.kam?.mandate === "Listed entity" || p.otherInformation?.listed)),
    ),
  );
  const history = events.filter((e) => e.payload.kind === "quality");
  const group = history.length
    ? (heads.get(qualityTarget(history[0].eng)) ?? [])
    : [];
  const head = group.length === 1 ? group[0] : undefined,
    latest = qualityRecord(head);
  const planEvent =
    latest?.stage === "Plan"
      ? head
      : latest
        ? byId.get(latest.plan)
        : undefined;
  const raw = qualityRecord(planEvent),
    plan = raw?.stage === "Plan" ? raw : undefined;
  const basis = workIds(events);
  const team = new Set(
    events
      .filter(
        (e) =>
          e.payload.kind !== "quality" || e.payload.record.stage === "Plan",
      )
      .map((e) => identity(e.by)),
  );
  const impaired = !!plan?.required && team.has(identity(plan.reviewer));
  const stale =
    !!latest &&
    "basis" in latest &&
    (!same(latest.basis, basis) || latest.report !== (report?.id ?? null));
  const workIssues = [...issues];
  if (!report)
    workIssues.push("Obtain a current review of the proposed report.");
  const status = !history.length
    ? "Not started"
    : group.length > 1
      ? "Conflict"
      : !latest || !plan
        ? "Missing plan"
        : latest.stage === "Review" && latest.outcome === "Withdrawn"
          ? "Replacement needed"
          : impaired
            ? "Eligibility conflict"
            : latest.stage === "Review" && latest.outcome === "Concerns raised"
              ? "Concerns raised"
              : latest.stage === "Response"
                ? "Response pending review"
                : stale
                  ? "Reassess"
                  : latest.stage === "Clearance"
                    ? workIssues.length
                      ? "Reassess"
                      : "Cleared"
                    : latest.stage === "Review" && latest.outcome === "Complete"
                      ? "Review complete"
                      : plan.required
                        ? "Review pending"
                        : "Partner assessment";
  const blocked = !!history.length && status !== "Cleared";
  return {
    listed,
    history,
    group,
    head,
    latest,
    planEvent,
    plan,
    basis,
    team,
    impaired,
    stale,
    workIssues,
    report,
    status,
    blocked,
  };
}
