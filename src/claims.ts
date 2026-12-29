import { contractLinks, contractRefs, validateContracts } from "./contracts.ts";
import { z } from "zod";
import type { Event } from "./core.ts";
import type { Report } from "./reporting.ts";
import { identity } from "./quality.ts";

export const treatments = [
  "Unassessed",
  "Provision",
  "Contingent liability",
  "Other treatment",
] as const;
export const sources = ["Management", "Auditor discovery"] as const;
export const routes = ["External", "In-house"] as const;
export const outcomes = [
  "Pending",
  "Response received",
  "Incomplete response",
  "Permission refused",
  "Counsel declined",
  "Communication prohibited",
  "No response after follow-up",
  "No external counsel",
] as const;
export const disagreements = [
  "Unassessed",
  "No material disagreement",
  "Management adopted counsel’s evaluation",
  "Discussion sought with both parties",
] as const;
export const results = [
  "Unassessed",
  "Sufficient evidence",
  "Insufficient evidence",
] as const;
const note = z.string().trim().max(4000),
  name = z.string().trim().max(300),
  date = z.iso.date().nullable(),
  ref = z.uuid().nullable();
const aud = z
  .string()
  .trim()
  .regex(
    /^(?:[0-9]{1,15}(?:\.[0-9]{1,2})?)?$/,
    "Enter a non-negative AUD amount with at most two decimal places.",
  );
const claim = z.object({
  id: z.uuid(),
  title: name,
  source: z.enum(sources),
  risk: z.boolean(),
  management: note,
  exposure: aud,
  treatment: z.enum(treatments),
  provision: aud,
  assessment: note,
  disclosure: note,
});
const enquiry = z.object({
  id: z.uuid(),
  route: z.enum(routes),
  counsel: name,
  address: note,
  items: z.array(z.uuid()).max(100),
  due: date,
  sent: date,
  dispatch: note,
  outcome: z.enum(outcomes),
  received: date,
  asAt: date,
  doc: ref,
  page: z.number().int().min(1).max(100000),
  disagreement: z.enum(disagreements),
  discussion: note,
  assessment: note,
  alternatives: note,
  result: z.enum(results),
});
const schema = z.object({
  kind: z.literal("claims"),
  contracts: contractLinks,
  ready: z.boolean(),
  periodEnd: date,
  reportDate: date,
  enquiries: note,
  minutes: note,
  expenses: note,
  otherRisk: z.boolean(),
  inHouse: z.boolean(),
  strategy: note,
  matters: z.array(claim).max(100),
  requests: z.array(enquiry).max(20),
  replyTo: note,
  updateDate: date,
  update: note,
  request: note,
  letter: ref,
  paper: ref,
  conclusion: note,
  resolution: note,
});
export type Claims = z.infer<typeof schema>;
export type Claim = z.infer<typeof claim>;
export type Enquiry = z.infer<typeof enquiry>;
export const claimFields = {
  enquiries: "Enquiries of management, in-house counsel and others",
  minutes:
    "Governance minutes and correspondence with external counsel inspected",
  expenses: "Legal expense accounts reviewed and unexplained items followed up",
  strategy: "Risk assessment, counsel selection and reasons for the approach",
  replyTo: "Auditor and direct return address for letters",
  update:
    "New referrals since the requests and follow-up through the report date",
  request: "Management representation request, response and evidence reference",
  conclusion:
    "Overall conclusion, remaining limitations and opinion implications",
  resolution: "How the competing claims and responses were reconciled",
};
export function claimsTarget(eng: string) {
  return (parseInt(eng[0], 16) ^ 9).toString(16) + eng.slice(1);
}
export function initialClaims(): Claims {
  return {
    kind: "claims",
    ready: false,
    periodEnd: null,
    reportDate: null,
    enquiries: "",
    minutes: "",
    expenses: "",
    otherRisk: false,
    inHouse: false,
    strategy: "",
    matters: [],
    requests: [],
    replyTo: "",
    updateDate: null,
    update: "",
    request: "",
    letter: null,
    paper: null,
    conclusion: "",
    resolution: "",
  };
}
export function newClaim(id: string): Claim {
  return {
    id,
    title: "",
    source: sources[0],
    risk: false,
    management: "",
    exposure: "",
    treatment: treatments[0],
    provision: "",
    assessment: "",
    disclosure: "",
  };
}
export function newEnquiry(id: string): Enquiry {
  return {
    id,
    route: "External",
    counsel: "",
    address: "",
    items: [],
    due: null,
    sent: null,
    dispatch: "",
    outcome: "Pending",
    received: null,
    asAt: null,
    doc: null,
    page: 1,
    disagreement: disagreements[0],
    discussion: "",
    assessment: "",
    alternatives: "",
    result: results[0],
  };
}
export function cents(s: string) {
  if (!s || !aud.safeParse(s).success) return 0n;
  const [a, b = ""] = s.trim().split(".");
  return BigInt(a) * 100n + BigInt(b.padEnd(2, "0"));
}
export const totalProvision = (p: Claims) =>
  p.matters.reduce(
    (n, m) => n + (m.treatment === "Provision" ? cents(m.provision) : 0n),
    0n,
  );
export const hasResponse = (r: Enquiry) =>
  r.outcome === "Response received" || r.outcome === "Incomplete response";
const unavailable = (r: Enquiry) =>
  [
    "Permission refused",
    "Communication prohibited",
    "No external counsel",
  ].includes(r.outcome);
export const limited = (p: Claims) =>
  p.requests.some((r) => r.result === "Insufficient evidence");
export function requestStatus(r: Enquiry, today: string) {
  return r.outcome !== "Pending"
    ? r.outcome
    : !r.sent
      ? "Not sent"
      : r.due && r.due < today
        ? "Overdue"
        : "Outstanding";
}
export function enquiryLetterIssue(p: Claims, r: Enquiry) {
  if (unavailable(r)) return "Direct communication unavailable.";
  if (
    !p.periodEnd ||
    !p.reportDate ||
    !r.due ||
    !p.replyTo ||
    !r.counsel ||
    !r.address
  )
    return "Complete the period, proposed report date, return address, counsel, address and reply deadline.";
  if (
    p.reportDate < p.periodEnd ||
    r.due > p.reportDate ||
    (r.sent && r.sent > r.due)
  )
    return "Check request, due and proposed report dates.";
  if (
    r.items.some((id) => {
      const m = p.matters.find((v) => v.id === id);
      return !m?.title || !m.management;
    })
  )
    return "Complete the title and management evaluation for each selected matter.";
  return "";
}
export function enquiryIssue(p: Claims, r: Enquiry) {
  if (r.outcome === "Pending")
    return "Resolve the outstanding enquiry or document the outcome of follow-up.";
  if (r.outcome === "No external counsel" && r.route !== "External")
    return "Check the counsel route.";
  if (!r.counsel || !r.dispatch)
    return "Identify counsel or absence of counsel and record authorisation, dispatch or restrictions.";
  if (unavailable(r)) {
    // A restriction can be communicated after a legitimate dispatch.
    if (
      r.sent &&
      (r.outcome === "No external counsel" ||
        r.sent > p.reportDate! ||
        (r.due && r.sent > r.due))
    )
      return "Check the original dispatch, restriction and report dates.";
  } else {
    const problem = enquiryLetterIssue(p, r);
    if (problem) return problem;
    if (!r.sent) return "Record when the auditor sent the request.";
  }
  if (hasResponse(r)) {
    if (!r.doc || !r.received || !r.asAt)
      return "Link the response PDF and record coverage and receipt dates.";
    if (
      r.asAt > r.received ||
      r.received < r.sent! ||
      r.received > p.reportDate!
    )
      return "Check response coverage, receipt and report dates.";
    if (
      r.disagreement === disagreements[0] ||
      (r.disagreement !== disagreements[1] && !r.discussion)
    )
      return "Assess any material disagreement and record management’s acceptance or discussions sought with both parties.";
  } else if (
    r.doc ||
    r.asAt ||
    r.received ||
    r.disagreement !== disagreements[0] ||
    r.discussion
  )
    return "Remove response details where there was no reply.";
  if (!r.assessment || r.result === results[0])
    return "Evaluate the evidence and document sufficiency.";
  if (
    (r.outcome !== "Response received" ||
      r.result === "Insufficient evidence") &&
    !r.alternatives
  )
    return "Document follow-up, alternative procedures and results.";
  return "";
}
function issue(p: Claims) {
  const ids = new Set(p.matters.map((m) => m.id));
  if (
    ids.size !== p.matters.length ||
    new Set(p.requests.map((r) => r.id)).size !== p.requests.length
  )
    return "Use distinct claim and enquiry identifiers.";
  if (
    p.requests.some(
      (r) =>
        new Set(r.items).size !== r.items.length ||
        r.items.some((id) => !ids.has(id)),
    )
  )
    return "Check the matters selected for each enquiry.";
  if (!p.ready) return "";
  if (!p.periodEnd || !p.reportDate || p.periodEnd > p.reportDate)
    return "Check the period end and report date.";
  if (!p.enquiries || !p.minutes || !p.expenses || !p.strategy)
    return "Complete the enquiries, inspection, legal expenses and risk assessment.";
  for (const [i, m] of p.matters.entries()) {
    if (
      !m.title ||
      !m.management ||
      !m.assessment ||
      !m.disclosure ||
      m.treatment === treatments[0]
    )
      return (
        "Claim " +
        (i + 1) +
        " · Evaluate each matter, its accounting treatment and disclosure."
      );
    if (m.treatment === "Provision" ? cents(m.provision) <= 0n : !!m.provision)
      return (
        "Claim " +
        (i + 1) +
        " · Enter a positive amount only for a recognised provision."
      );
  }
  const external = p.requests.filter((r) => r.route === "External");
  if (
    (p.otherRisk && !external.length) ||
    p.matters.some(
      (m) => m.risk && !external.some((r) => r.items.includes(m.id)),
    )
  )
    return "Cover each risk with an external enquiry or document why direct communication was unavailable.";
  if (p.inHouse && !p.requests.some((r) => r.route === "In-house"))
    return "Record the in-house counsel representation request or barrier.";
  for (const [i, r] of p.requests.entries()) {
    const message = enquiryIssue(p, r);
    if (message) return "Enquiry " + (i + 1) + " · " + message;
  }
  if (
    !p.update ||
    !p.updateDate ||
    p.updateDate < p.periodEnd ||
    p.updateDate > p.reportDate ||
    p.requests.some((r) => r.sent && r.sent > p.updateDate!)
  )
    return "Document the final enquiry about new referrals after the requests and by the report date.";
  if (!p.request || !p.paper || !p.conclusion)
    return "Complete the written request, reviewed workpaper and reporting conclusion.";
  return "";
}
export const claimsSchema = schema.superRefine((p, ctx) => {
  const message = issue(p);
  if (message) ctx.addIssue({ code: "custom", message });
});
export function claimsRefs(p: Claims) {
  return [
    ...new Set(
      [
        ...contractRefs(p.contracts),
        p.paper,
        p.letter,
        ...p.requests.map((r) => r.doc),
      ].filter((s): s is string => !!s),
    ),
  ];
}
export function validateClaims(e: Event, byId: Map<string, Event>) {
  const p = e.payload;
  if (
    p.kind !== "claims" ||
    e.target !== claimsTarget(e.eng) ||
    !identity(e.by)
  )
    throw Error("Invalid claims register target or preparer.");
  validateContracts(e, byId);
  if (e.parents.length > 1 && !p.resolution)
    throw Error("Explain how the competing registers were reconciled.");
  if (p.paper) {
    const v = byId.get(p.paper);
    if (v?.eng !== e.eng || v.payload.kind !== "paper" || !v.payload.ready)
      throw Error("Invalid claims workpaper.");
  }
  if (p.letter) {
    const v = byId.get(p.letter),
      r = v?.payload;
    if (
      v?.eng !== e.eng ||
      r?.kind !== "representations" ||
      !r.ready ||
      !r.clauses.slice(3).some((c) => c.reference === "ASA 502") ||
      (p.ready &&
        (r.periodEnd !== p.periodEnd || r.reportDate !== p.reportDate))
    )
      throw Error("Link a submitted ASA 502 request with matching dates.");
  }
  for (const r of p.requests)
    if (r.doc) {
      const d = byId.get(r.doc);
      if (
        d?.eng !== e.eng ||
        d.payload.kind !== "doc" ||
        !d.payload.value.claimPages ||
        d.payload.value.claimPages < r.page
      )
        throw Error("Invalid counsel response document or page.");
    }
}
export function claimsReportIssue(p: Report, c?: Claims) {
  if (!p.ready || !p.claims) return "";
  if (
    !c?.ready ||
    c.periodEnd !== p.periodEnd ||
    c.reportDate !== p.reportDate ||
    (c.letter && c.letter !== p.representations)
  )
    return "Align the dates and written representations with the claims register.";
  if (
    limited(c) &&
    (p.matter !== "Evidence limitation" ||
      !["Qualified", "Disclaimer"].includes(p.opinion))
  )
    return "Insufficient litigation evidence · Assess a qualified opinion or disclaimer under ASA 502 and ASA 705.";
  return "";
}
