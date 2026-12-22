import { z } from "zod";
import type { Event } from "./core.ts";
import { identity } from "./quality.ts";
import type { Report } from "./reporting.ts";

export const categories = [
  "Direct financial effect",
  "Other relevant law",
] as const;
export const stages = [
  "Investigating",
  "Suspected",
  "Identified",
  "Ruled out",
] as const;
export const effects = [
  "Unassessed",
  "No material effect",
  "Material effect adequately reflected",
  "Material effect inadequately reflected",
  "Potentially material limitation imposed by management or governance",
  "Circumstantial limitation",
] as const;
export const channels = [
  "Undecided",
  "Communicated",
  "Prohibited by law",
  "Clearly inconsequential",
  "All governance members already aware through management",
] as const;
export const externalActions = [
  "Undecided",
  "Reporting required",
  "Voluntary report appropriate",
  "No external report",
  "Reporting prohibited",
] as const;
export const escalationPaths = [
  "Unassessed",
  "No involvement suspected",
  "Higher authority notified",
  "No higher authority or uncertain response",
  "Communication prohibited",
] as const;
const note = z.string().trim().max(4000),
  date = z.iso.date().nullable();
const obligation = z.object({
  id: z.uuid(),
  law: note,
  category: z.enum(categories),
  exposure: note,
  testing: note,
});
const matter = z.object({
  obligation: z.uuid().nullable(),
  facts: note,
  found: date,
  owner: note,
  due: date,
  stage: z.enum(stages),
  procedures: note,
  effect: z.enum(effects),
  impact: note,
  intentional: z.boolean(),
  discussion: note,
  governance: z.enum(channels),
  communicated: date,
  record: note,
  escalation: z.enum(escalationPaths),
  advice: note,
  external: z.enum(externalActions),
  reported: date,
  decision: note,
  implications: note,
});
const schema = z.object({
  kind: z.literal("laws"),
  ready: z.boolean(),
  periodEnd: date,
  reportDate: date,
  framework: note,
  controls: note,
  enquiries: note,
  correspondence: note,
  obligations: z.array(obligation).max(100),
  matters: z.array(matter).max(100),
  request: note,
  letter: z.uuid().nullable(),
  paper: z.uuid().nullable(),
  conclusion: note,
  resolution: note,
});
export type Laws = z.infer<typeof schema>;
export type Obligation = z.infer<typeof obligation>;
export type Matter = z.infer<typeof matter>;
export function lawsTarget(eng: string) {
  return (parseInt(eng[0], 16) ^ 7).toString(16) + eng.slice(1);
}
export function initialLaws(): Laws {
  return {
    kind: "laws",
    ready: false,
    periodEnd: null,
    reportDate: null,
    framework: "",
    controls: "",
    enquiries: "",
    correspondence: "",
    obligations: [],
    matters: [],
    request: "",
    letter: null,
    paper: null,
    conclusion: "",
    resolution: "",
  };
}
export function newMatter(obligation: string | null): Matter {
  return {
    obligation,
    facts: "",
    found: null,
    owner: "",
    due: null,
    stage: stages[0],
    procedures: "",
    effect: effects[0],
    impact: "",
    intentional: false,
    discussion: "",
    governance: channels[0],
    communicated: null,
    record: "",
    escalation: escalationPaths[0],
    advice: "",
    external: externalActions[0],
    reported: null,
    decision: "",
    implications: "",
  };
}
export const sendsReport = (m: Matter) =>
  m.external === externalActions[1] || m.external === externalActions[2];
export function matterIssue(m: Matter, reportDate: string | null) {
  if (!m.obligation || !m.facts || !m.found || !m.owner)
    return "Record the obligation, discovery date, circumstances and person responsible.";
  if ((m.due && m.due < m.found) || (reportDate && m.found > reportDate))
    return "Check discovery, follow-up and report dates.";
  if (
    m.stage === stages[0] ||
    !m.procedures ||
    m.effect === effects[0] ||
    !m.impact
  )
    return "Complete the investigation, evidence and financial effect assessment.";
  if (m.stage === "Ruled out" && (m.effect !== effects[1] || m.intentional))
    return "Reconcile the finding with the material effect or intentional conduct.";
  if (!m.discussion || !m.record || m.governance === "Undecided")
    return "Record management discussion, governance communication or the grounds for an exception.";
  if (m.intentional && m.governance === channels[3])
    return "Intentional and material matters cannot be clearly inconsequential.";
  if (m.governance === channels[3] && m.effect !== effects[1])
    return "Reconsider whether this matter is clearly inconsequential.";
  if ((m.governance === channels[1]) !== !!m.communicated)
    return "Record the governance communication date only for a communication made.";
  if (m.escalation === escalationPaths[0] || !m.advice)
    return "Evaluate involvement, higher authority and the need for legal advice.";
  if (m.external === externalActions[0] || !m.decision)
    return "Evaluate legal and ethical duties to report outside the entity.";
  if (sendsReport(m) !== !!m.reported)
    return "Record the external reporting date only for a report made.";
  if (
    [m.communicated, m.reported].some(
      (d) => d && (d < m.found! || (reportDate && d > reportDate)),
    )
  )
    return "Check communication dates against discovery and the report date.";
  if (!m.implications)
    return "Assess risks, reliability of representations and implications for the opinion.";
  return "";
}
export function lawsIssue(p: Laws) {
  const ids = new Set(p.obligations.map((o) => o.id));
  if (
    ids.size !== p.obligations.length ||
    p.matters.some((m) => m.obligation && !ids.has(m.obligation))
  )
    return "Check the obligation references.";
  if (!p.ready) return "";
  if (!p.periodEnd || !p.reportDate || p.periodEnd > p.reportDate)
    return "Check the period end and proposed report date.";
  if (!p.framework || !p.controls || !p.enquiries || !p.correspondence)
    return "Complete the framework, controls, enquiries and inspection of correspondence.";
  if (
    !ids.size ||
    p.obligations.some((o) => !o.law || !o.exposure || !o.testing)
  )
    return "Complete each applicable obligation, possible effects and audit evidence.";
  for (const [i, m] of p.matters.entries()) {
    const message = matterIssue(m, p.reportDate);
    if (message) return "Matter " + (i + 1) + " · " + message;
  }
  if (!p.request || !p.paper || !p.conclusion)
    return "Record the written representation request, reviewed workpaper and overall conclusion.";
  return "";
}
export const lawsSchema = schema.superRefine((p, ctx) => {
  const message = lawsIssue(p);
  if (message) ctx.addIssue({ code: "custom", message });
});
export function lawsRefs(p: Laws) {
  return [p.paper, p.letter].filter((id): id is string => !!id);
}
export function validateLaws(e: Event, byId: Map<string, Event>) {
  const p = e.payload;
  if (p.kind !== "laws" || e.target !== lawsTarget(e.eng) || !identity(e.by))
    throw Error("Invalid laws register target or preparer.");
  if (e.parents.length > 1 && !p.resolution)
    throw Error("Explain how the competing registers were reconciled.");
  if (p.paper) {
    const w = byId.get(p.paper);
    if (w?.eng !== e.eng || w.payload.kind !== "paper" || !w.payload.ready)
      throw Error("Invalid laws workpaper.");
  }
  if (p.letter) {
    const v = byId.get(p.letter),
      r = v?.payload;
    if (
      v?.eng !== e.eng ||
      r?.kind !== "representations" ||
      !r.ready ||
      !r.clauses.slice(3).some((c) => c.reference === "ASA 250") ||
      (p.ready &&
        (r.periodEnd !== p.periodEnd || r.reportDate !== p.reportDate))
    )
      throw Error(
        "Link a submitted ASA 250 request covering the same period and report date.",
      );
  }
}
export function lawsReportIssue(p: Report, laws?: Laws) {
  if (!p.ready || !p.laws) return "";
  if (
    !laws?.ready ||
    laws.periodEnd !== p.periodEnd ||
    laws.reportDate !== p.reportDate ||
    (laws.letter && laws.letter !== p.representations)
  )
    return "Align the dates and written representations with the laws register.";
  const has = (i: number) => laws.matters.some((m) => m.effect === effects[i]);
  if (has(3) && !["Qualified", "Adverse"].includes(p.opinion))
    return "ASA 250.26 · Assess a qualified or adverse opinion for the inadequately reflected material effect.";
  if (has(4) && !["Qualified", "Disclaimer"].includes(p.opinion))
    return "ASA 250.27 · Assess a qualified opinion or disclaimer for the imposed evidence limitation.";
  if (has(3) && !has(4) && p.matter !== "Material misstatement")
    return "Address the material misstatement in Reporting.";
  if (has(4) && !has(3) && p.matter !== "Evidence limitation")
    return "Address the evidence limitation in Reporting.";
  return "";
}
export function lawsState(
  groups: Event[][],
  byId: Map<string, Event>,
  heads: Map<string, Event[]>,
  approved: Set<string>,
  invalid: Set<string>,
  letter?: string,
) {
  const versions = groups.find((g) => g[0].payload.kind === "laws") ?? [];
  const e = versions[0],
    p = e?.payload.kind === "laws" ? e.payload : undefined;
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
      invalid.has(w.target) ||
      (p.letter && p.letter !== letter)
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

export const lawFields = {
  framework: "Applicable legal and regulatory framework",
  controls: "How the entity manages compliance",
  enquiries: "Enquiries of management and governance, including responses",
  correspondence:
    "Regulator and licensing correspondence inspected, including gaps",
  request:
    "Written request for disclosure of known or suspected non-compliance, response and evidence reference",
  conclusion:
    "Overall conclusion and further action, including where no matters were found",
  resolution: "How the competing assessments were reconciled",
};
export const matterFields = {
  facts: "Nature, circumstances and source",
  procedures: "Investigation, procedures, evidence and findings",
  impact: "Actual or possible effects on amounts and disclosures",
  discussion:
    "Management discussion, participants and date, or legal restriction",
  record:
    "Governance recipients, discussion and response, or grounds for exception",
  advice: "Escalation, need for legal advice and actions taken",
  decision:
    "Legal and ethical duties, authority, decision and supporting reference",
  implications:
    "Implications for risk assessment, written representations and the opinion",
};
