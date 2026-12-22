import { z } from "zod";
import type { Event } from "./core.ts";
import { identity } from "./quality.ts";

export const significance = [
  "Unassessed",
  "Significant",
  "Significant in combination",
  "Other",
] as const;
export const managementRoutes = [
  "Communicate",
  "Inappropriate",
  "Already informed by others",
  "Does not merit attention",
] as const;
export const stages = [
  "Open",
  "In progress",
  "Reported fixed",
  "Verified",
  "Risk accepted",
] as const;
export const audiences = ["Governance", "Management"] as const;
export const channels = ["Written", "Oral"] as const;
export const topics = [
  "Planning",
  "Ethics and independence",
  "Significant findings",
] as const;
export const feedback = ["Unassessed", "Adequate", "Inadequate"] as const;
export const governanceFields = {
  recipients:
    "Governance structure, appropriate recipients and any overlap with management",
  process: "Agreed form, timing and expected content of communications",
  scope: "Planned scope, timing and significant risks",
  ethics: "Applicable ethical and independence requirements",
  independence: "Independence statement, relationships, threats and safeguards",
  fees: "Audit and non-audit fees by category, including network firms and controlled entities",
  declaration:
    "Independence statement under section 307C of the Corporations Act",
  practices:
    "Accounting policies, estimates and disclosures, including qualitative concerns",
  difficulties:
    "Significant difficulties, management discussions and written requests",
  findings: "Report implications and other significant findings",
  controls:
    "Work performed to identify control deficiencies and assess them individually and together",
  evaluation: "Timeliness, two-way exchange, feedback and follow-up",
  consequences:
    "Effects on assessed risks, ability to obtain evidence and actions taken",
  conclusion: "Conclusion and implications for reporting",
  resolution: "How the competing records were reconciled",
};
export const topicFields = {
  Planning: ["process", "scope"],
  "Ethics and independence": ["ethics", "independence", "fees", "declaration"],
  "Significant findings": ["practices", "difficulties", "findings"],
} as const;
const note = z.string().trim().max(4000),
  name = z.string().trim().max(300),
  date = z.iso.date().nullable();
const deficiency = z.object({
  id: z.uuid(),
  title: name,
  found: date,
  description: note,
  effect: note,
  recommendation: note,
  rating: z.enum(significance),
  group: name,
  basis: note,
  management: z.enum(managementRoutes),
  exception: note,
  response: note,
  owner: name,
  due: date,
  stage: z.enum(stages),
  closed: date,
  verification: note,
});
const communication = z.object({
  id: z.uuid(),
  audience: z.enum(audiences),
  recipient: name,
  subject: name,
  channel: z.enum(channels),
  due: date,
  sent: date,
  topics: z.array(z.enum(topics)).max(topics.length),
  items: z.array(z.uuid()).max(100),
  body: note,
  record: note,
  copy: note,
  doc: z.uuid().nullable(),
});
const schema = z.object({
  kind: z.literal("governance"),
  ready: z.boolean(),
  periodEnd: date,
  reportDate: date,
  recipients: note,
  listed: z.boolean(),
  corporations: z.boolean(),
  controlOpinion: z.boolean(),
  writtenFindings: z.boolean(),
  process: note,
  scope: note,
  ethics: note,
  independence: note,
  fees: note,
  declaration: note,
  practices: note,
  difficulties: note,
  findings: note,
  controls: note,
  deficiencies: z.array(deficiency).max(100),
  communications: z.array(communication).max(100),
  exchange: z.enum(feedback),
  evaluation: note,
  consequences: note,
  conclusion: note,
  paper: z.uuid().nullable(),
  resolution: note,
});
export type Governance = z.infer<typeof schema>;
export type Deficiency = z.infer<typeof deficiency>;
export type Communication = z.infer<typeof communication>;
export function governanceTarget(eng: string) {
  return (parseInt(eng[0], 16) ^ 10).toString(16) + eng.slice(1);
}
export function initialGovernance(): Governance {
  return {
    kind: "governance",
    ready: false,
    periodEnd: null,
    reportDate: null,
    recipients: "",
    listed: false,
    corporations: false,
    controlOpinion: false,
    writtenFindings: false,
    process: "",
    scope: "",
    ethics: "",
    independence: "",
    fees: "",
    declaration: "",
    practices: "",
    difficulties: "",
    findings: "",
    controls: "",
    deficiencies: [],
    communications: [],
    exchange: "Unassessed",
    evaluation: "",
    consequences: "",
    conclusion: "",
    paper: null,
    resolution: "",
  };
}
export function newDeficiency(id: string): Deficiency {
  return {
    id,
    title: "",
    found: null,
    description: "",
    effect: "",
    recommendation: "",
    rating: "Unassessed",
    group: "",
    basis: "",
    management: "Communicate",
    exception: "",
    response: "",
    owner: "",
    due: null,
    stage: "Open",
    closed: null,
    verification: "",
  };
}
export function newCommunication(id: string): Communication {
  return {
    id,
    audience: "Governance",
    recipient: "",
    subject: "",
    channel: "Written",
    due: null,
    sent: null,
    topics: [],
    items: [],
    body: "",
    record: "",
    copy: "",
    doc: null,
  };
}
export function significant(d: Deficiency) {
  return (
    d.rating === "Significant" || d.rating === "Significant in combination"
  );
}
export function finished(d: Deficiency) {
  return d.stage === "Verified" || d.stage === "Risk accepted";
}
export function progress(p: Governance, today: string) {
  const open = p.deficiencies.filter((d) => !finished(d)),
    pending = p.communications.filter((c) => !c.sent);
  return {
    open: open.length,
    late: open.filter((d) => d.due && d.due < today).length,
    pending: pending.length,
    overdue: pending.filter((c) => c.due && c.due < today).length,
    significant: p.deficiencies.filter(significant).length,
  };
}
export function included(p: Governance, c: Communication) {
  return p.deficiencies.filter((d) => c.items.includes(d.id));
}
export function contentIssue(p: Governance, c: Communication) {
  if (!c.recipient || !c.subject || !p.periodEnd)
    return "Enter the recipient, subject and period end.";
  if (!c.items.length && !c.topics.length && !c.body)
    return "Select communication content or enter a message.";
  if (c.audience === "Management" && c.topics.length)
    return "Governance topics cannot be included in a management letter.";
  if (c.topics.includes("Planning") && (!p.process || !p.scope))
    return "Complete planning and timing.";
  if (c.topics.includes("Ethics and independence")) {
    if (
      !p.ethics ||
      (p.listed && (!p.independence || !p.fees)) ||
      (p.corporations && !p.declaration)
    )
      return "Complete ethical requirements and applicable independence statements and fees.";
  }
  if (
    c.topics.includes("Significant findings") &&
    (!p.practices || !p.difficulties || !p.findings)
  )
    return "Complete significant findings and report implications.";
  const items = included(p, c);
  if (
    items.length !== c.items.length ||
    items.some(
      (d) =>
        !d.title || !d.description || !d.effect || d.rating === "Unassessed",
    )
  )
    return "Complete each selected deficiency and its potential effects.";
  if (
    c.audience === "Management" &&
    items.some((d) => d.management !== "Communicate")
  )
    return "Remove deficiencies excluded from management communication.";
  return "";
}
function issue(p: Governance) {
  const ids = new Set(p.deficiencies.map((d) => d.id));
  if (
    ids.size !== p.deficiencies.length ||
    new Set(p.communications.map((c) => c.id)).size !== p.communications.length
  )
    return "Use distinct deficiency and communication IDs.";
  for (const c of p.communications) {
    if (
      c.items.some((id) => !ids.has(id)) ||
      new Set(c.items).size !== c.items.length ||
      new Set(c.topics).size !== c.topics.length
    )
      return "Check communication references and duplicate selections.";
    if (
      c.audience === "Management" &&
      (c.topics.length ||
        included(p, c).some((d) => d.management !== "Communicate"))
    )
      return "Remove restricted items from the management letter.";
    if (c.channel === "Oral" && (c.doc || c.copy))
      return "Use written communication for retained copies.";
  }
  if (!p.ready) return "";
  if (!p.periodEnd || !p.reportDate || p.periodEnd > p.reportDate)
    return "Check the period end and proposed report date.";
  if (!p.recipients || !p.controls)
    return "Identify recipients and document the overall control deficiency assessment.";
  for (const [i, d] of p.deficiencies.entries()) {
    const prefix = "Deficiency " + (i + 1) + " · ";
    if (
      !d.title ||
      !d.found ||
      !d.description ||
      !d.effect ||
      d.rating === "Unassessed" ||
      !d.basis
    )
      return (
        prefix +
        "Complete the finding, potential effects and significance assessment."
      );
    if (d.found > p.reportDate || (d.due && d.due < d.found))
      return prefix + "Check identification, due and report dates.";
    if (
      d.rating === "Significant in combination" &&
      (!d.group ||
        !p.deficiencies.some(
          (o) => o.id !== d.id && o.rating === d.rating && o.group === d.group,
        ))
    )
      return (
        prefix + "Assign at least two deficiencies to the same combination."
      );
    if (
      significant(d) &&
      !["Communicate", "Inappropriate"].includes(d.management)
    )
      return (
        prefix +
        "A significant deficiency requires written management communication unless inappropriate."
      );
    if (d.management !== "Communicate" && !d.exception)
      return prefix + "Explain the management communication exception.";
    if (!d.response)
      return prefix + "Document management’s response or follow-up plan.";
    if (finished(d)) {
      if (!d.closed || d.closed < d.found || !d.verification)
        return (
          prefix + "Record a dated verification or authorised risk acceptance."
        );
    } else if (!d.owner || !d.due || d.closed)
      return (
        prefix +
        "Record a responsible owner and due date for follow-up. Leave closure blank."
      );
  }
  for (const [i, c] of p.communications.entries()) {
    const prefix = "Communication " + (i + 1) + " · ";
    const problem = contentIssue(p, c);
    if (problem) return prefix + problem;
    if (!c.sent || !c.record)
      return (
        prefix +
        "Record the communication date, discussion or delivery evidence and timing assessment."
      );
    if (c.channel === "Written" && !c.copy && !c.doc)
      return prefix + "Attach the retained copy or provide its file reference.";
    if (c.topics.length && c.sent > p.reportDate)
      return prefix + "Record ASA 260 topics by the proposed report date.";
    if (included(p, c).some((d) => d.found! > c.sent!))
      return (
        prefix + "Communication predates identification of the deficiency."
      );
  }
  const board = p.communications.filter((c) => c.audience === "Governance");
  for (const topic of topics) {
    const written =
      topic === "Ethics and independence" ||
      (topic === "Significant findings" && p.writtenFindings);
    if (
      !board.some(
        (c) =>
          c.topics.includes(topic) && (!written || c.channel === "Written"),
      )
    )
      return (
        topic +
        " · Record " +
        (written ? "written " : "") +
        "communication to those charged with governance."
      );
  }
  for (const [i, d] of p.deficiencies.entries()) {
    const prefix = "Deficiency " + (i + 1) + " · ";
    if (
      significant(d) &&
      !board.some((c) => c.channel === "Written" && c.items.includes(d.id))
    )
      return prefix + "Send written communication to governance.";
    if (
      d.management === "Communicate" &&
      !p.communications.some(
        (c) =>
          c.audience === "Management" &&
          c.items.includes(d.id) &&
          (!significant(d) || c.channel === "Written"),
      )
    )
      return (
        prefix +
        (significant(d)
          ? "Record written communication to management."
          : "Record communication to management.")
      );
  }
  if (p.exchange === "Unassessed" || !p.evaluation || !p.paper || !p.conclusion)
    return "Evaluate two-way communication, conclude and select a reviewed workpaper.";
  if (p.exchange === "Inadequate" && !p.consequences)
    return "Evaluate effects on risks and evidence, and document action taken.";
  return "";
}
export const governanceSchema = schema.superRefine((p, ctx) => {
  const message = issue(p);
  if (message) ctx.addIssue({ code: "custom", message });
});
export function governanceRefs(p: Governance) {
  return [
    ...new Set(
      [p.paper, ...p.communications.map((c) => c.doc)].filter(
        (id): id is string => !!id,
      ),
    ),
  ];
}
export function validateGovernance(e: Event, byId: Map<string, Event>) {
  const p = e.payload;
  if (
    p.kind !== "governance" ||
    e.target !== governanceTarget(e.eng) ||
    !identity(e.by)
  )
    throw Error("Invalid governance register target or preparer.");
  if (e.parents.length > 1 && !p.resolution)
    throw Error("Explain how the competing communications were reconciled.");
  if (p.paper) {
    const w = byId.get(p.paper);
    if (w?.eng !== e.eng || w.payload.kind !== "paper" || !w.payload.ready)
      throw Error("Invalid governance workpaper.");
  }
  for (const c of p.communications)
    if (c.doc) {
      const d = byId.get(c.doc);
      if (
        d?.eng !== e.eng ||
        d.payload.kind !== "doc" ||
        !d.payload.value.communicationPages
      )
        throw Error("Invalid governance communication document.");
    }
}
