import { z } from "zod";
import type { Event } from "./core.ts";
import { identity } from "./quality.ts";
import { toCents } from "./balance.ts";

const note = z.string().trim().max(4000),
  date = z.iso.date().nullable(),
  ref = z.uuid().nullable();
const common = {
  periodEnd: date,
  reportDate: date,
  paper: ref,
  ready: z.boolean(),
  conclusion: note,
  resolution: note,
};
export const reports = ["None", "Type 1", "Type 2"] as const;
export const relianceRoutes = [
  "Undecided",
  "No reliance",
  "Type 2 report",
  "Direct tests",
  "Another auditor’s tests",
] as const;
export const evidenceResults = [
  "Pending",
  "Sufficient",
  "Insufficient",
] as const;
export const serviceFields = {
  provider: "Service organisation",
  scope: "Services, significance, contract and interaction with the entity",
  risks: "Affected transactions, accounts, assertions and risks",
  controls: "User controls, design and implementation",
  understanding: "Sources of understanding and additional enquiries or visits",
  reference: "External file or page reference",
  credentials:
    "Service auditor competence, independence and reporting standards",
  coverage: "Relevant systems, controls, period and changes since testing",
  bridge: "Uncovered dates and additional evidence addressing the gap",
  complementary: "Complementary user controls, relevance and work performed",
  subservice: "Subservice organisations, exclusions and separate procedures",
  testing:
    "Tests, control objectives, deviations and implications for reliance",
  response: "Evidence available at the entity and further procedures performed",
  enquiries:
    "Management enquiries about fraud, non-compliance and uncorrected misstatements",
  impact: "Findings, reliance rationale and effect on procedures and reporting",
};
function notes<T extends string>(labels: Record<T, string>) {
  return Object.fromEntries(
    Object.keys(labels).map((k) => [k, note]),
  ) as Record<T, typeof note>;
}
function blank<T extends string>(labels: Record<T, string>) {
  return Object.fromEntries(Object.keys(labels).map((k) => [k, ""])) as Record<
    T,
    string
  >;
}
const service = z.object({
  id: z.uuid(),
  ...notes(serviceFields),
  reportType: z.enum(reports),
  doc: ref,
  start: date,
  end: date,
  issued: date,
  route: z.enum(relianceRoutes),
  evidence: z.enum(evidenceResults),
});
const services = z.object({
  kind: z.literal("services"),
  ...common,
  periodStart: date,
  providers: z.array(service).max(200),
});
export type Services = z.infer<typeof services>;
export type Provider = z.infer<typeof service>;
const empty = {
  ready: false,
  periodEnd: null,
  reportDate: null,
  paper: null,
  conclusion: "",
  resolution: "",
};
export function initialServices(): Services {
  return { ...empty, kind: "services", periodStart: null, providers: [] };
}
export function newProvider(id: string): Provider {
  return {
    id,
    ...blank(serviceFields),
    reportType: "None",
    doc: null,
    start: null,
    end: null,
    issued: null,
    route: "Undecided",
    evidence: "Pending",
  };
}
export function coverageGap(p: Services, s: Provider) {
  if (
    s.reportType !== "Type 2" ||
    !s.start ||
    !s.end ||
    !p.periodStart ||
    !p.periodEnd
  )
    return "";
  if (s.end < p.periodStart || s.start > p.periodEnd)
    return "No overlap with the audit period";
  return [
    s.start > p.periodStart ? "Opening period uncovered" : "",
    s.end < p.periodEnd ? "Closing period uncovered" : "",
  ]
    .filter(Boolean)
    .join(" · ");
}
function providerIssue(p: Services, s: Provider) {
  if (
    s.reportType === "None" &&
    (s.start ||
      s.end ||
      s.issued ||
      s.doc ||
      s.reference ||
      s.credentials ||
      s.coverage ||
      s.bridge)
  )
    return "Remove report details or select a report type.";
  if (
    s.reportType !== "Type 2" &&
    (s.route === "Type 2 report" || s.start || s.bridge)
  )
    return "Only a Type 2 report can support operating effectiveness through report reliance.";
  if (!p.ready) return "";
  if (!s.provider || !s.scope || !s.risks || !s.controls || !s.understanding)
    return "Record the services, risks, sources of understanding and user controls.";
  if (s.reportType !== "None") {
    if (!s.doc && !s.reference)
      return "Attach the assurance report or record its file reference.";
    if (!s.end || !s.issued || s.end > s.issued || s.issued > p.reportDate!)
      return "Check the assessment date, issue date and proposed audit report date.";
    if (!s.credentials || !s.coverage)
      return "Assess the service auditor, reporting standards and scope.";
    if (s.reportType === "Type 2") {
      if (!s.start || s.start > s.end)
        return "Check the Type 2 testing period.";
      if (
        s.route === "Type 2 report" &&
        (s.end < p.periodStart! || s.start > p.periodEnd!)
      )
        return "No overlap with the audit period. Select another basis for reliance.";
      if (coverageGap(p, s) && !s.bridge)
        return "Address the uncovered audit period.";
    }
  }
  if (!s.complementary || !s.subservice)
    return "Assess complementary controls and any subservice exclusions.";
  if (s.route === "Undecided" || (s.route !== "No reliance" && !s.testing))
    return "Select a reliance approach and document any tests of operating effectiveness.";
  if (!s.response || !s.enquiries || s.evidence === "Pending" || !s.impact)
    return "Document further procedures, management enquiries, evidence sufficiency and reporting effects.";
  return "";
}
const amount = z
  .string()
  .trim()
  .max(64)
  .refine((v) => {
    if (!v) return true;
    try {
      toCents(v);
      return true;
    } catch {
      return false;
    }
  }, "Use signed decimal AUD amounts with up to two decimal places.");
export const analysisFields = {
  area: "Account or relationship and relevant assertion",
  suitability: "Suitability for the risk, assertion and purpose",
  reliability: "Source, comparability and controls over the data",
  basis: "Independent expectation, assumptions and precision",
  tolerance: "Reason for the acceptable difference",
  source: "Recorded amount source and workpaper reference",
  enquiry: "Management explanation and enquiry date",
  corroboration: "Corroborating evidence and additional procedures",
  result: "Conclusion and effect on further work",
};
export const purposes = ["Substantive", "Overall review", "Both"] as const;
const comparison = z.object({
  id: z.uuid(),
  ...notes(analysisFields),
  purpose: z.enum(purposes),
  performed: date,
  expected: amount,
  actual: amount,
  limit: amount,
  inconsistent: z.boolean(),
});
const analytics = z.object({
  kind: z.literal("procedures"),
  ...common,
  comparisons: z.array(comparison).max(500),
});
export type Procedures = z.infer<typeof analytics>;
export type Comparison = z.infer<typeof comparison>;
export function initialProcedures(): Procedures {
  return { ...empty, kind: "procedures", comparisons: [] };
}
export function newComparison(id: string): Comparison {
  return {
    id,
    ...blank(analysisFields),
    purpose: "Substantive",
    performed: null,
    expected: "",
    actual: "",
    limit: "",
    inconsistent: false,
  };
}
export function variance(c: Comparison) {
  if (!c.expected || !c.actual || !c.limit) return;
  try {
    const diff = BigInt(toCents(c.actual)) - BigInt(toCents(c.expected)),
      absolute = diff < 0n ? -diff : diff,
      limit = BigInt(toCents(c.limit));
    if (limit < 0n) return;
    return {
      difference:
        (diff < 0n ? "-" : "") +
        absolute / 100n +
        "." +
        (absolute % 100n).toString().padStart(2, "0"),
      exceeded: absolute > limit,
      investigate: absolute > limit || c.inconsistent,
    };
  } catch {
    return;
  }
}
function comparisonIssue(p: Procedures, c: Comparison) {
  if (c.limit.startsWith("-") && /[1-9]/.test(c.limit))
    return "Use a non-negative acceptable difference.";
  if (!p.ready) return "";
  if (
    !c.area ||
    !c.performed ||
    c.performed > p.reportDate! ||
    !c.suitability ||
    !c.reliability ||
    !c.basis ||
    !c.tolerance ||
    !c.source
  )
    return "Complete the design, sources and performance date by the proposed report date.";
  const v = variance(c);
  if (!v) return "Enter the expectation, actual and acceptable difference.";
  if (v.investigate && (!c.enquiry || !c.corroboration))
    return "Investigate the difference or inconsistency with management and corroborating evidence.";
  if (!c.result) return "Record the result and implications for the audit.";
  return "";
}
type Register = Services | Procedures;
function issue(p: Register) {
  const rows = p.kind === "services" ? p.providers : p.comparisons;
  if (new Set(rows.map((r) => r.id)).size !== rows.length)
    return "Use unique item identifiers.";
  if (p.ready) {
    if (!p.periodEnd || !p.reportDate || p.periodEnd > p.reportDate)
      return "Check the period end and proposed report date.";
    if (
      p.kind === "services" &&
      (!p.periodStart || p.periodStart > p.periodEnd)
    )
      return "Check the audit period start.";
    if (!rows.length) return "Add at least one item.";
  }
  for (let i = 0; i < rows.length; i++) {
    const problem =
      p.kind === "services"
        ? providerIssue(p, p.providers[i])
        : comparisonIssue(p, p.comparisons[i]);
    if (problem) return "Item " + (i + 1) + " · " + problem;
  }
  if (
    p.ready &&
    p.kind === "procedures" &&
    !p.comparisons.some((c) => c.purpose !== "Substantive")
  )
    return "Include analytical procedures for the overall review near the end of the audit.";
  if (p.ready && (!p.paper || !p.conclusion))
    return "Select a reviewed workpaper and record the overall conclusion.";
  return "";
}
function check(p: Register, ctx: z.RefinementCtx) {
  const message = issue(p);
  if (message) ctx.addIssue({ code: "custom", message });
}
export const servicesSchema = services.superRefine(check);
export const proceduresSchema = analytics.superRefine(check);
export function registerTarget(eng: string, kind: Register["kind"]) {
  return (
    (parseInt(eng[0], 16) ^ (kind === "services" ? 11 : 12)).toString(16) +
    eng.slice(1)
  );
}
export function registerRefs(p: Register) {
  return [
    ...new Set(
      [
        p.paper,
        ...(p.kind === "services" ? p.providers.map((s) => s.doc) : []),
      ].filter((v): v is string => !!v),
    ),
  ];
}
export function validateProcedures(e: Event, byId: Map<string, Event>) {
  const p = e.payload;
  if (
    (p.kind !== "services" && p.kind !== "procedures") ||
    e.target !== registerTarget(e.eng, p.kind) ||
    !identity(e.by)
  )
    throw Error("Invalid assessment target or preparer.");
  if (e.parents.length > 1 && !p.resolution)
    throw Error("Explain how the competing records were reconciled.");
  if (p.paper) {
    const w = byId.get(p.paper);
    if (w?.eng !== e.eng || w.payload.kind !== "paper" || !w.payload.ready)
      throw Error("Invalid assessment workpaper.");
  }
  if (p.kind === "services")
    for (const s of p.providers)
      if (s.doc) {
        const d = byId.get(s.doc);
        if (
          d?.eng !== e.eng ||
          d.payload.kind !== "doc" ||
          !d.payload.value.servicePages
        )
          throw Error("Invalid service assurance report.");
      }
}
