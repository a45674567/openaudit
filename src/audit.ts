import { comparativeKey } from "./comparative-review.ts";
import { programmeKey } from "./programme.ts";
import { digitalKey } from "./digital-review.ts";
import { returnedKey } from "./returned.ts";
import { disclosureKey, disclosure } from "./disclosures.ts";
import { changedBasis } from "./verification.ts";
import { usage } from "./settlement.ts";
import { assessmentState } from "./assessment.ts";
import { representationState } from "./representations.ts";
import { relatedState } from "./related.ts";
import { groupState } from "./group.ts";
import { levels } from "./materiality.ts";
export { levels };
import { qualityState, validateQuality, qualityRecord } from "./quality.ts";
import { estimateState, matchesEstimates } from "./estimates.ts";
import { closingStatus } from "./closing.ts";
import { confirmations } from "./confirmations.ts";
import { registerStatus, exposureOf, adjusted } from "./misstatements.ts";
import { leadStatus } from "./leads.ts";
import { matchesRisk, programme } from "./risk.ts";
import { current, type Event } from "./core.ts";
export { draw } from "./sampling.ts";
import { evaluationStatus } from "./sampling.ts";

export type Payload = Event["payload"];
export type Item<K extends Payload["kind"]> = Extract<Payload, { kind: K }>;
export type Append = (
  p: Payload,
  target?: string,
  parents?: string[],
  saved?: () => void,
  attachments?: Event[],
  extensions?: Event["extensions"],
) => Promise<void>;
export function materialityBand(a: bigint, threshold?: Event) {
  const t = threshold?.payload;
  if (t?.kind !== "threshold") return "No materiality selected";
  const l = levels(t.benchmark, t.rate, t.performance),
    v = a < 0n ? -a : a;
  return v >= BigInt(l.overall)
    ? "At or above overall"
    : v >= BigInt(l.performance)
      ? "At or above performance"
      : "Below performance";
}
export function readiness(events: Event[]) {
  events = events.filter((e) => e.payload.kind !== "filing");
  const { heads, state, rows, approved } = current(events);
  const groups = [...heads.values()],
    papers = groups.filter((g) => g[0].payload.kind === "paper");
  const thresholds = groups
    .filter((g) => g[0].payload.kind === "threshold")
    .flat();
  const invalid = new Set<string>(),
    addressed = new Set<string>();
  let exposure = 0n,
    net = 0n,
    reviewed = 0;
  const byId = new Map(events.map((e) => [e.id, e]));
  for (const group of papers) {
    const e = group[0],
      p = e.payload;
    if (p.kind !== "paper") continue;
    if (
      group.length > 1 ||
      changedBasis(e, heads, byId) ||
      (p.response &&
        (state(p.response.risk).versions.length !== 1 ||
          (byId.get(p.response.revision)?.extensions?.[programmeKey] !==
            undefined &&
            !approved.has(p.response.revision)) ||
          !matchesRisk(p, state(p.response.risk).versions[0]))) ||
      p.evidence.some(
        (l) =>
          state(l.row).versions.length !== 1 ||
          state(l.row).versions[0].id !== l.revision,
      )
    )
      invalid.add(e.target);
    if (group.length === 1 && !p.corrected) {
      exposure += BigInt(Math.abs(p.adjustment));
      net += BigInt(p.adjustment);
    }
  }
  const evaluations = groups
    .filter((g) => g[0].payload.kind === "evaluation")
    .map((group) => ({
      group,
      status: evaluationStatus(group, byId, rows.length, state, approved),
    }));
  const scoped = new Set<string>();
  // A second evaluation must never bypass an unresolved or full-scope assessment.
  const active = evaluations.filter((item) => item.status !== "Retired");
  const samplingScope =
    active.length > 0 &&
    active.every(({ group, status }) => {
      const p = group[0].payload;
      return status === "Reviewed" && p.kind === "evaluation" && p.scope;
    });
  if (samplingScope)
    for (const { group } of active) {
      const p = group[0].payload;
      if (p.kind === "evaluation") for (const t of p.tests) scoped.add(t.row);
    }
  const issues: string[] = [];
  if (usage(events).problems.size)
    issues.push("Resolve conflicting invoice allocations in Analytics.");
  const closingGroup =
    groups.find((g) => g[0].payload.kind === "closing") ?? [];
  const closing = {
    group: closingGroup,
    status: closingStatus(closingGroup, byId, heads, approved, invalid),
  };
  if (closingGroup.length && closing.status !== "Reviewed")
    issues.push(
      "Complete and independently review going concern and subsequent events.",
    );
  const requests = confirmations(events, byId, heads, approved, invalid);
  if (requests.some((r) => !r.complete))
    issues.push(
      "Resolve and independently review each external confirmation or withdrawal.",
    );
  const leads = groups
    .filter((g) => g[0].payload.kind === "lead")
    .map((group) => ({
      group,
      status: leadStatus(group, byId, heads, approved, invalid),
    }));
  if (leads.some((l) => !["Reviewed", "Retired"].includes(l.status)))
    issues.push(
      "Resolve and review lead schedules and their supporting records.",
    );
  const register = groups.find((g) => g[0].payload.kind === "register") ?? [];
  const status = register.length
    ? registerStatus(
        register,
        byId,
        heads,
        approved,
        invalid,
        thresholds,
        papers,
      )
    : "Not started";
  const assessment =
    register.length === 1 && register[0].payload.kind === "register"
      ? register[0].payload
      : undefined;
  if (register.length && status !== "Reviewed")
    issues.push(
      "Reconcile and independently review the misstatement register and its sources.",
    );
  const totals = assessment ? exposureOf(assessment) : undefined;
  if (totals && status === "Reviewed") {
    net = totals.net;
    exposure = totals.gross;
  }
  const adjustedBalances =
    assessment && ["Reviewed", "Awaiting review"].includes(status)
      ? [
          ...new Set(
            assessment.items.flatMap((d) => (d.balance ? [d.balance] : [])),
          ),
        ].flatMap((id) => {
          const b = byId.get(id)?.payload;
          if (b?.kind !== "balance") return [];
          const mapping = leads.find(
            (l) =>
              l.status === "Reviewed" &&
              l.group[0].payload.kind === "lead" &&
              l.group[0].payload.balance === id,
          )?.group[0];
          const lead =
            mapping?.payload.kind === "lead" ? mapping.payload : undefined;
          return [
            {
              id,
              source: b.source,
              mapping: mapping?.id,
              ...adjusted(assessment, id, b.trial, lead),
            },
          ];
        })
      : [];
  const misstatements = {
    register,
    status,
    assessment,
    comparison:
      totals && assessment
        ? materialityBand(totals.gross, byId.get(assessment.threshold ?? ""))
        : undefined,
    totals,
    adjustedBalances,
  };
  const estimates = estimateState(groups, byId, heads, approved, invalid);
  if (estimates.blocked)
    issues.push(
      "Resolve and independently review accounting estimates and retirements.",
    );
  const representations = representationState(
    groups,
    byId,
    heads,
    approved,
    invalid,
  );
  if (representations.blocked)
    issues.push(
      "Resolve outstanding written representations and independently review the assessment.",
    );
  const services = assessmentState(
      "services",
      groups,
      byId,
      heads,
      approved,
      invalid,
    ),
    procedures = assessmentState(
      "procedures",
      groups,
      byId,
      heads,
      approved,
      invalid,
    );
  if (services.blocked)
    issues.push("Complete and independently review service organisations.");
  if (procedures.blocked)
    issues.push("Complete and independently review analytical procedures.");
  const governance = assessmentState(
    "governance",
    groups,
    byId,
    heads,
    approved,
    invalid,
  );
  if (governance.blocked)
    issues.push(
      "Complete and independently review governance communications and control deficiencies.",
    );
  const claims = assessmentState(
    "claims",
    groups,
    byId,
    heads,
    approved,
    invalid,
    representations.id,
  );
  if (claims.blocked)
    issues.push(
      "Resolve litigation enquiries and independently review the claims assessment.",
    );
  const laws = assessmentState(
    "laws",
    groups,
    byId,
    heads,
    approved,
    invalid,
    representations.id,
  );
  if (laws.blocked)
    issues.push(
      "Complete and independently review the laws and regulations assessment.",
    );
  const related = relatedState(events, byId, heads, approved, invalid);
  if (related.blocked)
    issues.push(
      "Resolve and independently review related parties, transactions and linked work.",
    );
  const groupAudit = groupState(groups, byId, heads, approved, invalid);
  if (groupAudit.blocked)
    issues.push(
      "Resolve and independently review the group audit and its sources.",
    );
  const reports = groups.find((g) => g[0].payload.kind === "report") ?? [];
  function reportStatus() {
    if (!reports.length) return "Not started";
    if (reports.length !== 1) return "Conflict";
    const e = reports[0],
      p = e.payload;
    if (p.kind !== "report" || !p.ready) return "Draft";
    if (
      services.blocked ||
      procedures.blocked ||
      p.services !== services.id ||
      p.procedures !== procedures.id ||
      governance.blocked ||
      p.governanceRevision !== governance.id ||
      claims.blocked ||
      p.claims !== claims.id ||
      laws.blocked ||
      p.laws !== laws.id ||
      representations.blocked ||
      p.representations !== representations.id ||
      related.blocked ||
      p.related !== related.id ||
      groupAudit.blocked ||
      p.group !== groupAudit.id ||
      estimates.blocked ||
      !matchesEstimates(p.estimates, estimates.ids) ||
      !leads.some((l) => l.status === "Reviewed" && l.group[0].id === p.lead) ||
      (register.length
        ? status !== "Reviewed" || register[0].id !== p.register
        : !!p.register) ||
      (closing.group.length
        ? closing.status !== "Reviewed" || closing.group[0].id !== p.closing
        : !!p.closing)
    )
      return "Reassess";
    return approved.has(e.id) ? "Reviewed" : "Awaiting review";
  }
  const reporting = { group: reports, status: reportStatus() };
  if (reports.length && reporting.status !== "Reviewed")
    issues.push(
      "Reconcile and independently review the financial statements and draft auditor’s report.",
    );
  // The report ID alone can stay unchanged after a dependent source
  // reopens (for example a revised group return). Its comparison cannot
  // count as reviewed or be submitted while that report is under review.
  for (const [e] of papers) {
    const p = e.payload;
    if (p.kind !== "paper") continue;
    if (
      reporting.status !== "Reviewed" &&
      (e.extensions?.[digitalKey] !== undefined ||
        e.extensions?.[comparativeKey] !== undefined)
    )
      invalid.add(e.target);
    const checklist = e.extensions?.[disclosureKey];
    if (
      reporting.status !== "Reviewed" &&
      (checklist !== undefined || e.extensions?.[returnedKey] !== undefined)
    )
      invalid.add(e.target);
    if (checklist !== undefined) {
      const links =
        disclosure.safeParse(checklist).data?.assessment?.evidence?.returns;
      if (
        links?.some((link) => {
          const source = byId.get(link.revision);
          return !source || invalid.has(source.target);
        })
      )
        invalid.add(e.target);
    }
    if (p.ready && !invalid.has(e.target) && approved.has(e.id)) {
      reviewed++;
      for (const l of p.evidence) addressed.add(l.row);
    }
  }
  // Explicit scope only excludes untouched rows. Every existing decision still needs review.
  const outstanding = rows.filter(
    (r) =>
      (!samplingScope || scoped.has(r.id) || state(r.id).versions.length > 0) &&
      (state(r.id).status !== "Reviewed" ||
        (state(r.id).decision?.status !== "Matched" && !addressed.has(r.id))),
  ).length;
  const risks = programme(groups, papers, invalid, approved);
  if (risks.some((r) => !["Reviewed", "Retired"].includes(r.status)))
    issues.push(
      "Resolve and independently review each risk assessment or retirement.",
    );
  if (
    risks.some(
      (r) => !r.risk.retirement && (r.gaps.length || r.done !== r.steps.length),
    )
  )
    issues.push(
      "Complete and review all assertion responses in the audit programme.",
    );
  if (evaluations.some((v) => !["Reviewed", "Retired"].includes(v.status)))
    issues.push(
      "Complete or retire each saved sample evaluation and obtain independent review.",
    );
  const reconciled = new Set(
    events.flatMap((e) =>
      e.payload.kind === "resolution" ? [e.payload.source] : [],
    ),
  );
  const balances = groups.filter((g) => g[0].payload.kind === "balance");
  if (balances.some((g) => g.length !== 1 || !approved.has(g[0].id)))
    issues.push(
      "Independently review each trial balance reconciliation in Analytics.",
    );
  if (!papers.length || reviewed !== papers.length)
    issues.push("Complete and independently review each workpaper.");
  const reviewedThreshold =
    thresholds.length === 1 && approved.has(thresholds[0].id)
      ? thresholds[0]
      : undefined;
  if (!reviewedThreshold) issues.push("Set and review materiality.");
  if (groups.some((g) => g.length > 1))
    issues.push("Resolve conflicting revisions.");
  if (outstanding)
    issues.push(outstanding + " transaction(s) need matching or review.");
  if (
    events.some(
      (e) =>
        !reconciled.has(e.id) &&
        e.payload.kind === "ledger" &&
        (e.payload.rejected || e.payload.imbalances || !e.payload.accepted),
    )
  )
    issues.push("Resolve ledger reconciliation exceptions.");
  if (
    events.some(
      (e) =>
        !reconciled.has(e.id) &&
        e.payload.kind === "batch" &&
        e.payload.rejected.length,
    )
  )
    issues.push("Document rejected import rows in your quality assessment.");
  const quality = qualityState(
    events,
    heads,
    byId,
    reporting.status === "Reviewed" ? reports[0] : undefined,
    issues,
  );
  if (quality.blocked)
    issues.push(
      "Complete engagement quality review and partner clearance in Quality.",
    );
  const basis = events
    .filter((e) => e.payload.kind !== "checkpoint")
    .map((e) => e.id)
    .sort();
  const checkpoints = events.filter((e) => e.payload.kind === "checkpoint");
  const signed = issues.length
    ? []
    : checkpoints.filter(
        (e) =>
          e.payload.kind === "checkpoint" &&
          e.payload.basis.length === basis.length &&
          e.payload.basis.every((v, i) => v === basis[i]),
      );
  return {
    quality,
    services,
    procedures,
    governance,
    claims,
    laws,
    representations,
    related,
    groupAudit,
    estimates,
    reporting,
    closing,
    requests,
    misstatements,
    leads,
    risks,
    evaluations,
    samplingScope,
    balances,
    papers,
    thresholds,
    reviewedThreshold,
    issues,
    invalid,
    reviewed,
    net,
    exposure,
    basis,
    signed,
    checkpoints,
  };
}

export function checkQuality(e: Event, byId: Map<string, Event>) {
  validateQuality(e, byId);
  const p = qualityRecord(e);
  if (
    p?.stage === "Clearance" ||
    (p?.stage === "Review" && p.outcome === "Complete")
  ) {
    const a = readiness(p.basis.map((id) => byId.get(id)!));
    if (a.quality.report?.id !== p.report || a.reporting.status !== "Reviewed")
      throw Error(
        "Reassess and review the report before completing quality review.",
      );
    if (p.stage === "Clearance" && a.issues.length)
      throw Error("Resolve outstanding audit work before partner clearance.");
  }
}
