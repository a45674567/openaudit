import { methodology, editionSchema, type Edition } from "./methodology.ts";
import { z } from "zod";
import { identity } from "./quality.ts";

// Firm records never enter a client's engagement event stream.
export const areas = [
  "Governance and leadership",
  "Relevant ethical requirements",
  "Acceptance and continuance",
  "Engagement performance",
  "Resources",
  "Information and communication",
  "Risk assessment process",
  "Monitoring and remediation",
] as const;
export const results = [
  "Reasonable assurance",
  "Except for severe, non-pervasive deficiencies",
  "No reasonable assurance",
] as const;
export const impacts = [
  "No deficiency",
  "Other deficiency",
  "Severe, not pervasive",
  "Severe and pervasive",
] as const;
export const activities = [
  "Completed engagement inspection",
  "Control testing",
  "Complaint or allegation",
  "Ethics breach",
  "External or network review",
  "Other monitoring",
] as const;
export const outcomes = [
  "Implemented, awaiting testing",
  "Ineffective",
  "Effective",
] as const;
export const confirmations = ["Confirmed", "Exception", "Outstanding"] as const;
const text = z
    .string()
    .trim()
    .min(1, "Complete all required fields.")
    .max(5000),
  name = text.max(160),
  date = z.iso
    .date()
    .refine(
      (s) => s.slice(0, 4) >= "1900" && s.slice(0, 4) < "9900",
      "Use a four-digit year between 1900 and 9899.",
    );
export const people = (s: string) =>
  s
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);
const roster = text.refine(
  (s) =>
    people(s).every((n) => n.length <= 160) &&
    new Set(people(s).map(identity)).size === people(s).length,
  "Enter distinct names, one per line.",
);
const system = z.strictObject({
  kind: z.literal("System"),
  firm: name,
  accountable: name,
  operations: name,
  ethics: name,
  monitor: name,
  authority: text,
  scope: text,
  network: text,
  policy: text,
  complaints: text,
  communications: text,
  retention: text,
  personnel: roster,
  partners: roster,
  cycle: z.number().int().min(1).max(100),
  selection: text,
  firstDue: date,
});
const risk = z.strictObject({
  kind: z.literal("Risk"),
  area: z.enum(areas),
  objective: text,
  risk: text,
  assessment: text,
  response: text,
  owner: name,
  frequency: name,
  evidence: text,
});
const confirmation = z.strictObject({
  kind: z.literal("Confirmation"),
  person: name,
  status: z.enum(confirmations),
  evidence: text,
  action: text,
});
const monitoring = z.strictObject({
  kind: z.literal("Monitoring"),
  riskId: z.uuid(),
  activity: z.enum(activities),
  inspector: name,
  objectivity: text,
  inspection: z
    .strictObject({
      reference: name,
      partner: name,
      team: roster,
      reviewer: z.string().trim().max(160),
      completed: date,
    })
    .nullable(),
  selection: text,
  procedures: text,
  findings: text,
  impact: z.enum(impacts),
  reason: text,
  remedy: z
    .strictObject({ cause: text, action: text, owner: name, due: date })
    .nullable(),
  communication: text,
});
const follow = z.strictObject({
  kind: z.literal("Remediation"),
  finding: z.uuid(),
  outcome: z.enum(outcomes),
  implementation: text,
  testing: text,
  next: text,
});
const evaluation = z.strictObject({
  kind: z.literal("Evaluation"),
  conclusion: z.enum(results),
  basis: z.array(z.uuid()).min(1),
  assessment: text,
  coverage: text,
  performance: text,
  communication: text,
  action: text,
});
const assignment = z
  .strictObject({
    kind: z.literal("Assignment"),
    reference: name,
    person: name,
    start: date,
    end: date,
    budget: z.string().regex(/^\d{1,5}(?:\.\d{1,2})?$/),
    actual: z.string().regex(/^\d{1,5}(?:\.\d{1,2})?$/),
    rate: z.string().regex(/^\d{1,5}(?:\.\d{1,2})?$/),
    tenure: z
      .string()
      .regex(/^([1-9]\d?|100)$/)
      .optional(),
    limit: z
      .string()
      .regex(/^([1-9]\d?|100)$/)
      .optional(),
    conflictCheck: text,
    competence: text,
    decision: z.enum(["Pending", "Proceed", "Decline"]),
  })
  .refine(
    (d) =>
      d.end >= d.start &&
      Number(d.budget) > 0 &&
      !!d.tenure === !!d.limit &&
      !(d.decision === "Proceed" && Number(d.tenure) > Number(d.limit)),
    "Check dates, budget and rotation. Do not proceed beyond the specified tenure limit.",
  );
const data = z.discriminatedUnion("kind", [
  system,
  risk,
  confirmation,
  monitoring,
  follow,
  evaluation,
  assignment,
  methodology,
]);
export const firmEntry = z.strictObject({
  id: z.uuid(),
  target: z.string().min(1).max(200),
  parents: z.array(z.uuid()),
  at: z.iso.datetime(),
  by: name,
  date,
  system: z.uuid().nullable(),
  change: z.string().trim().max(5000),
  data,
});
export type Entry = z.infer<typeof firmEntry>;
export type Kind = Entry["data"]["kind"];
export type Item<K extends Kind> = Entry & {
  data: Extract<Entry["data"], { kind: K }>;
};
export type FirmRole = "director" | "officer";
export function canWrite(role: FirmRole | undefined, k: Kind) {
  return role !== "officer" || !["System", "Evaluation"].includes(k);
}
export function anniversary(iso: string, years = 1) {
  const year = Number(iso.slice(0, 4)) + years;
  const day = year + iso.slice(4);
  return new Date(day + "T00:00:00Z").toISOString().slice(0, 10) === day
    ? day
    : year + "-02-28";
}
export function targetFor(d: Entry["data"], id: string) {
  switch (d.kind) {
    case "System":
    case "Evaluation":
      return d.kind;
    case "Confirmation":
      return "person/" + identity(d.person);
    case "Remediation":
      return "remedy/" + d.finding;
    default:
      return id;
  }
}
export const same = (a: string[], b: string[]) =>
  a.length === b.length &&
  JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
export function groupHeads(entries: Entry[]) {
  const past = new Set(entries.flatMap((e) => e.parents)),
    heads = new Map<string, Entry[]>();
  for (const e of entries)
    if (!past.has(e.id))
      heads.set(e.target, [...(heads.get(e.target) || []), e]);
  return heads;
}
export function select<K extends Kind>(entries: Entry[], k: K) {
  return entries.filter((e): e is Item<K> => e.data.kind === k);
}
function openItems(entries: Entry[]) {
  const done = new Set(
    select(entries, "Remediation")
      .filter((e) => e.data.outcome === "Effective")
      .map((e) => e.data.finding),
  );
  return select(entries, "Monitoring").filter(
    (e) => !!e.data.remedy && !done.has(e.id),
  );
}
function requireThat(ok: unknown, message: string): asserts ok {
  if (!ok) throw Error(message);
}

// Validate historical links independently of arrival order between replicas.
// A later concurrent revision may invalidate a conclusion without destroying it.
function validate(e: Entry, seen: Map<string, Entry>) {
  const d = e.data,
    k = d.kind;
  function get(id: string) {
    const entry = seen.get(id);
    requireThat(entry, "Missing firm revision.");
    requireThat(
      entry.date <= e.date,
      "A record cannot predate its supporting work.",
    );
    return entry;
  }
  requireThat(
    !seen.has(e.id) && new Set(e.parents).size === e.parents.length,
    "Duplicate revision or parent.",
  );
  const parents = e.parents.map(get);
  requireThat(
    parents.every((p) => p.target === e.target && p.data.kind === k) &&
      e.target === targetFor(d, parents[0]?.target ?? e.id),
    "Wrong firm record target.",
  );
  requireThat(
    !parents.length || e.change,
    "Explain the change and resolution of any competing edits.",
  );
  if (d.kind === "System") {
    requireThat(
      !e.system && identity(e.by) === identity(d.accountable),
      "The accountable leader must record the system.",
    );
    return;
  }
  requireThat(e.system, "Set up the quality system first.");
  const s = get(e.system).data;
  requireThat(s.kind === "System", "Invalid system reference.");
  if (d.kind === "Methodology") {
    const previous = parents
      .map((p) => p.data)
      .filter((p) => p.kind === "Methodology");
    requireThat(
      previous.every((v) => v.area === d.area),
      "An edition must keep the same audit area.",
    );
    if (d.status === "Draft") {
      requireThat(
        d.edition === 1 + Math.max(0, ...previous.map((p) => p.edition)),
        "Create the next numbered edition.",
      );
    } else {
      const source = previous[0];
      const approving = d.status === "Approved";
      requireThat(
        parents.length === 1 &&
          source?.status === (approving ? "Draft" : "Approved") &&
          parents[0].system === e.system &&
          JSON.stringify({ ...source, status: d.status }) === JSON.stringify(d),
        "Approve the unchanged draft or withdraw the unchanged approved edition under the current system.",
      );
      if (approving)
        requireThat(
          identity(e.by) !== identity(parents[0].by),
          "An independent director must approve the edition.",
        );
    }
  }
  if (d.kind === "Assignment")
    requireThat(
      people(s.personnel).some((n) => identity(n) === identity(d.person)),
      "Use an existing staff member.",
    );
  if (d.kind === "Confirmation" && parents.length < 2)
    requireThat(
      people(s.personnel).some((n) => identity(n) === identity(d.person)),
      "Select a person on the independence roster.",
    );
  if (d.kind === "Monitoring") {
    const i = d.inspection;
    requireThat(get(d.riskId).data.kind === "Risk", "Select a quality risk.");
    requireThat(
      !!i === (d.activity === activities[0]),
      "Provide completed engagement details only for an inspection.",
    );
    if (i) {
      requireThat(
        i.completed <= e.date,
        "Select an engagement completed by the inspection date.",
      );
      requireThat(
        ![i.partner, i.reviewer, ...people(i.team)]
          .map(identity)
          .includes(identity(d.inspector)),
        "The inspector cannot be the engagement partner, a team member or the engagement quality reviewer.",
      );
    }
    requireThat(
      !!d.remedy === (d.impact !== impacts[0]),
      "Record a remediation plan for every deficiency.",
    );
    if (d.remedy)
      requireThat(
        d.remedy.due >= e.date,
        "The action is due before the finding date.",
      );
    if (parents.some((p) => p.data.kind === "Monitoring" && p.data.remedy))
      requireThat(d.remedy, "Use effectiveness testing to close a deficiency.");
  }
  if (d.kind === "Remediation") {
    const f = get(d.finding).data;
    requireThat(
      f.kind === "Monitoring" && f.remedy,
      "Follow up an identified deficiency.",
    );
    requireThat(
      identity(e.by) === identity(s.monitor),
      "The monitoring lead must assess implementation and effectiveness.",
    );
  }
  if (d.kind === "Evaluation") {
    requireThat(
      identity(e.by) === identity(s.accountable),
      "The accountable leader must make this evaluation.",
    );
    const basis = d.basis.map(get);
    requireThat(
      d.basis.includes(e.system) &&
        new Set(basis.map((p) => p.target)).size === basis.length &&
        basis.every((p) => p.data.kind !== "Evaluation"),
      "Use one current revision of each supporting record.",
    );
    const open = openItems(basis);
    if (d.conclusion !== results[2])
      requireThat(
        select(basis, "Risk").length && select(basis, "Monitoring").length,
        "Link documented risks and monitoring work before recording positive assurance.",
      );
    if (d.conclusion === results[0])
      requireThat(
        !open.some(
          (f) => f.data.impact === impacts[2] || f.data.impact === impacts[3],
        ),
        "Address severe effects or select an appropriate adverse or except-for conclusion.",
      );
    if (d.conclusion === results[1])
      requireThat(
        open.some((f) => f.data.impact === impacts[2]) &&
          !open.some((f) => f.data.impact === impacts[3]),
        "An except-for conclusion requires severe but non-pervasive effects only.",
      );
  }
}
export function readJournal(raw: unknown): Entry[] {
  const entries = z.array(firmEntry).max(10000).parse(raw);
  const seen = new Map<string, Entry>();
  for (const e of entries) {
    validate(e, seen);
    seen.set(e.id, e);
  }
  return entries;
}
export function firmState(entries: Entry[], today: string) {
  const heads = groupHeads(entries),
    current = [...heads.values()].flat(),
    unique = [...heads.values()].filter((a) => a.length === 1).flat();
  const conflicts = [...heads.values()].filter((a) => a.length > 1);
  const system = select(unique, "System")[0],
    s = system?.data,
    evaluation = select(unique, "Evaluation")[0];
  const basis = current
    .filter((e) => e.data.kind !== "Evaluation")
    .map((e) => e.id)
    .sort();
  const stale = !!evaluation && !same(evaluation.data.basis, basis);
  const due = evaluation ? anniversary(evaluation.date) : s?.firstDue;
  const risks = select(unique, "Risk"),
    monitoring = select(unique, "Monitoring"),
    open = openItems(unique);
  const pending = open.filter((f) => f.data.remedy!.due < today);
  const declarations = select(unique, "Confirmation");
  const independence = people(s?.personnel ?? "").map((person) => {
    const record = declarations.find(
      (e) => identity(e.data.person) === identity(person),
    );
    const due = record ? anniversary(record.date) : undefined;
    return {
      person,
      record,
      due,
      needed:
        !record ||
        record.data.status !== "Confirmed" ||
        due! <= today ||
        record.date > today,
    };
  });
  const inspections = people(s?.partners ?? "").map((partner) => {
    const last = monitoring
      .filter(
        (e) =>
          e.date <= today &&
          identity(e.data.inspection?.partner ?? "") === identity(partner),
      )
      .map((e) => e.date)
      .sort()
      .at(-1);
    const due = last ? anniversary(last, s!.cycle) : undefined;
    return { partner, last, due, needed: !due || due <= today };
  });
  return {
    heads,
    current,
    conflicts,
    system,
    evaluation,
    basis,
    stale,
    due,
    risks,
    monitoring,
    open,
    pending,
    independence,
    inspections,
  };
}
export function appendEntry(entries: Entry[], raw: unknown, role?: FirmRole) {
  const entry = firmEntry.parse(raw);
  const state = firmState(entries, entry.date);
  requireThat(canWrite(role, entry.data.kind), "A firm director is required.");
  requireThat(
    same(
      (state.heads.get(entry.target) || []).map((e) => e.id),
      entry.parents,
    ),
    "A revision arrived. Reopen this record to compare changes.",
  );
  if (entry.data.kind === "Methodology" && entry.data.status !== "Draft")
    requireThat(
      role !== "officer",
      "A firm director must approve or withdraw an edition.",
    );
  if (entry.data.kind !== "System")
    requireThat(
      state.system && entry.system === state.system.id,
      "Review the current system first.",
    );
  if (entry.data.kind === "Evaluation")
    requireThat(
      !state.conflicts.some((group) => group[0].target !== "Evaluation") &&
        same(entry.data.basis, state.basis),
      "Reconcile changes and reassess the evaluation basis first.",
    );
  if (
    (entry.data.kind === "Remediation" && entry.parents.length < 2) ||
    entry.data.kind === "Monitoring"
  ) {
    const ref =
      entry.data.kind === "Monitoring" ? entry.data.riskId : entry.data.finding;
    requireThat(
      [...state.risks, ...state.monitoring].some((e) => e.id === ref),
      "Select a current, uncontested source.",
    );
  }
  validate(entry, new Map(entries.map((e) => [e.id, e])));
  return entry;
}

export function approvedEdition(
  entries: Entry[],
  revision: string,
  today: string,
): Edition {
  const state = firmState(entries, today);
  const e = select(state.current, "Methodology").find(
    (v) => v.id === revision && state.heads.get(v.target)?.length === 1,
  );
  requireThat(
    e &&
      e.data.status === "Approved" &&
      state.system?.id === e.system &&
      e.date <= today,
    "Use a current, uncontested approved edition.",
  );
  const { title, edition, area, rules, period } = e.data;
  requireThat(
    period,
    "Create and approve a new edition with a reporting period.",
  );
  return editionSchema.parse({
    format: "OpenAudit Methodology 2",
    period,
    series: e.target,
    revision: e.id,
    title,
    area,
    edition,
    rules,
  });
}
