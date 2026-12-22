import { z } from "zod";
import type { Event } from "./core.ts";
import { identity } from "./quality.ts";

export const coreClauses = [
  [
    "ASA 580.10",
    "We have fulfilled our responsibilities under the audit engagement for preparing the financial report in accordance with the framework identified above and applicable statutory requirements, including fair presentation where required.",
  ],
  [
    "ASA 580.11(a)",
    "We have provided all relevant information and access agreed in the terms of the audit engagement.",
  ],
  [
    "ASA 580.11(b)",
    "We have recorded all transactions and reflected them in the financial report.",
  ],
] as const;
export const starters = [
  [
    "ASA 502",
    "We have disclosed all known actual or possible litigation and claims relevant to the financial report and have accounted for and disclosed them in accordance with the applicable financial reporting framework.",
  ],
  [
    "ASA 250",
    "We have disclosed every known or suspected instance of non-compliance with laws and regulations whose effects should be considered in preparing the financial report.",
  ],
  [
    "ASA 240",
    "We have disclosed our assessment of fraud risks, known or suspected fraud and allegations affecting the entity, and acknowledge our responsibilities for controls to prevent and detect fraud.",
  ],
  [
    "ASA 450",
    "We consider the uncorrected misstatements in the attached schedule immaterial individually and in aggregate to the financial report as a whole.",
  ],
  [
    "ASA 540",
    "We consider the methods, significant assumptions and data used for accounting estimates and related disclosures appropriate under the applicable framework.",
  ],
  [
    "ASA 550",
    "We have disclosed known related parties, relationships and transactions and appropriately accounted for and disclosed them under the applicable framework.",
  ],
  [
    "ASA 560",
    "We have adjusted or disclosed all subsequent events requiring adjustment or disclosure under the applicable framework.",
  ],
  [
    "ASA 570",
    "We have disclosed our plans for future actions in connection with our going concern assessment and believe those plans are feasible.",
  ],
] as const;
export const responses = [
  "Pending",
  "Provided",
  "Inconsistent",
  "Unreliable",
  "Not provided",
] as const;
export const integrity = [
  "Unassessed",
  "No unresolved integrity concern",
  "Integrity doubts make core representations unreliable",
] as const;
export const forms = [
  "Representation letter",
  "Statutory public statement",
] as const;
const note = z.string().trim().max(5000),
  name = z.string().trim().max(300),
  date = z.iso.date().nullable();
const clause = z.object({
  reference: name,
  wording: note,
  status: z.enum(responses),
  doc: z.uuid().nullable(),
  page: z.number().int().min(1).max(100000),
  assessment: note,
});
const evidence = z.object({
  doc: z.uuid(),
  form: z.enum(forms),
  signed: date,
  received: date,
  signers: note,
  basis: note,
});
const schema = z.object({
  kind: z.literal("representations"),
  ready: z.boolean(),
  periodEnd: date,
  reportDate: date,
  periods: note,
  framework: note.max(240),
  auditor: name,
  management: note,
  authority: note,
  terms: note,
  other: note,
  sent: date,
  due: date,
  dispatch: note,
  followUp: note,
  clauses: z.array(clause).min(3).max(100),
  sources: z.array(evidence).max(20),
  integrity: z.enum(integrity),
  reliability: note,
  timing: note,
  implications: note,
  conclusion: note,
  paper: z.uuid().nullable(),
  resolution: note,
});
export type Representations = z.infer<typeof schema>;
export type Clause = z.infer<typeof clause>;
export type Source = z.infer<typeof evidence>;
export function representationTarget(eng: string) {
  return (parseInt(eng[0], 16) ^ 5).toString(16) + eng.slice(1);
}
export function newClause(reference: string, wording: string): Clause {
  return {
    reference,
    wording,
    status: "Pending",
    doc: null,
    page: 1,
    assessment: "",
  };
}
export function initialRepresentations(): Representations {
  return {
    kind: "representations",
    ready: false,
    periodEnd: null,
    reportDate: null,
    periods: "",
    framework: "",
    auditor: "",
    management: "",
    authority: "",
    terms: "",
    other: "",
    sent: null,
    due: null,
    dispatch: "",
    followUp: "",
    clauses: coreClauses.map(([k, v]) => newClause(k, v)),
    sources: [],
    integrity: "Unassessed",
    reliability: "",
    timing: "",
    implications: "",
    conclusion: "",
    paper: null,
    resolution: "",
  };
}
export function outstanding(p: Representations) {
  return p.clauses.filter(
    (c) => c.status === "Pending" || c.status === "Inconsistent",
  );
}
export function disclaimer(p: Representations) {
  return (
    p.integrity === integrity[2] ||
    p.clauses.slice(0, 3).some((c) => c.status === "Not provided")
  );
}
export function progress(p: Representations, today: string) {
  if (!p.sent) return "Not sent";
  if (outstanding(p).length)
    return p.due && p.due < today ? "Overdue" : "Outstanding";
  return p.clauses.some((c) => c.status !== "Provided") || disclaimer(p)
    ? "Exceptions"
    : "Responses recorded";
}
export function requestIssue(p: Representations) {
  if (
    !p.auditor ||
    !p.management ||
    !p.framework ||
    !p.periods ||
    !p.periodEnd ||
    !p.reportDate ||
    !p.due
  )
    return "Identify the auditor, management, framework, all periods and planned dates.";
  if (
    p.reportDate < p.periodEnd ||
    p.due > p.reportDate ||
    (p.sent && p.sent > p.due)
  )
    return "Check the period end, request, due and proposed report dates.";
  if (p.clauses.some((c) => !c.reference || !c.wording))
    return "Complete the reference and requested wording for every item.";
  return "";
}
function issue(p: Representations) {
  if (coreClauses.some(([key], i) => p.clauses[i]?.reference !== key))
    return "Keep all three core representations in order.";
  if (new Set(p.sources.map((s) => s.doc)).size !== p.sources.length)
    return "Use each response document once.";
  if (p.clauses.some((c) => c.doc && !p.sources.some((s) => s.doc === c.doc)))
    return "Select an attached response as evidence.";
  if (!p.ready) return "";
  const problem = requestIssue(p);
  if (problem) return problem;
  if (!p.sent || !p.dispatch) return "Record dispatch and the request date.";
  if (outstanding(p).length)
    return "Resolve pending or inconsistent items before submission.";
  for (const s of p.sources) {
    if (!s.signed || !s.received || !s.signers || !s.basis)
      return "Document each source’s signers, dates and basis for reliance.";
    if (
      s.signed > p.reportDate! ||
      s.received > p.reportDate! ||
      s.signed > s.received ||
      s.signed < p.periodEnd! ||
      (s.form === forms[0] && s.received < p.sent)
    )
      return "Check response dates against the request, period end and proposed report date.";
    if (!p.clauses.some((c) => c.doc === s.doc))
      return "Link every response to an item or remove it from this revision.";
  }
  for (const [i, c] of p.clauses.entries()) {
    if (!c.assessment)
      return (
        c.reference +
        " · Document the evidence assessment or the response to non-provision."
      );
    if (c.status === "Not provided") {
      if (c.doc)
        return "Remove the evidence link for an item that was not provided.";
    } else {
      const source = p.sources.find((s) => s.doc === c.doc);
      if (!source) return c.reference + " · Link a response and page.";
      if (i >= 3 && source.form === forms[1])
        return "Use a letter for additional representations.";
    }
  }
  if (p.clauses.some((c) => c.status !== "Provided") && !p.followUp)
    return "Record discussion with management, follow-up and responses to exceptions.";
  if (!p.authority || !p.terms || !p.other)
    return "Evaluate management authority, engagement terms and other required representations.";
  if (
    !p.paper ||
    p.integrity === integrity[0] ||
    !p.reliability ||
    !p.timing ||
    !p.implications ||
    !p.conclusion
  )
    return "Complete the evaluation, integrity assessment, reporting implications and supporting workpaper.";
  return "";
}
export const representationSchema = schema.superRefine((p, ctx) => {
  const message = issue(p);
  if (message) ctx.addIssue({ code: "custom", message });
});
export function representationRefs(p: Representations) {
  return [...(p.paper ? [p.paper] : []), ...p.sources.map((s) => s.doc)];
}
export function validateRepresentations(e: Event, byId: Map<string, Event>) {
  const p = e.payload;
  if (
    p.kind !== "representations" ||
    e.target !== representationTarget(e.eng) ||
    !identity(e.by)
  )
    throw Error("Invalid representation target or preparer.");
  if (e.parents.length > 1 && !p.resolution)
    throw Error("Explain how the competing representations were reconciled.");
  if (p.paper) {
    const w = byId.get(p.paper);
    if (w?.eng !== e.eng || w.payload.kind !== "paper" || !w.payload.ready)
      throw Error("Invalid representation workpaper.");
  }
  for (const s of p.sources) {
    const v = byId.get(s.doc);
    if (
      v?.eng !== e.eng ||
      v.payload.kind !== "doc" ||
      !v.payload.value.representationPages
    )
      throw Error("Invalid representation document.");
    const pages = v.payload.value.representationPages;
    if (p.clauses.some((c) => c.doc === s.doc && c.page > pages))
      throw Error("Evidence page exceeds the response document.");
  }
}
export function representationState(
  groups: Event[][],
  byId: Map<string, Event>,
  heads: Map<string, Event[]>,
  approved: Set<string>,
  invalid: Set<string>,
) {
  const versions =
    groups.find((g) => g[0].payload.kind === "representations") ?? [];
  const e = versions[0],
    p = e?.payload.kind === "representations" ? e.payload : undefined;
  function statusOf() {
    if (!p) return "Not started";
    if (versions.length !== 1) return "Conflict";
    if (!p.ready) return "Draft";
    const w = byId.get(p.paper ?? ""),
      active = w && heads.get(w.target);
    if (
      !w ||
      active?.length !== 1 ||
      active[0].id !== w.id ||
      invalid.has(w.target)
    )
      return "Reassess";
    if (!approved.has(w.id)) return "Pending source review";
    return approved.has(e.id) ? "Reviewed" : "Awaiting review";
  }
  const status = statusOf();
  return {
    versions,
    status,
    blocked: !!p && status !== "Reviewed",
    id: status === "Reviewed" ? e.id : undefined,
    record: versions.length === 1 ? p : undefined,
  };
}
