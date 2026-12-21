import { z } from "zod";
import type { Event } from "./core.ts";
import { toCents } from "./balance.ts";

const note = z.string().trim().max(5000);
const date = z.iso.date().nullable();
const signed = z.string().regex(/^(0|-?[1-9]\d{0,37})$/);
const amount = signed.refine(
  (v) => !v.startsWith("-"),
  "Use non-negative cash flows.",
);
const rate = z.number().int().min(0).max(10000);
export const conclusions = [
  "Undecided",
  "Basis appropriate, no material uncertainty",
  "Basis appropriate, material uncertainty",
  "Basis inappropriate",
  "Insufficient evidence",
] as const;
export const treatments = [
  "Pending",
  "Adjust",
  "Disclose",
  "No change",
  "Reconsider report",
] as const;
export const flowSchema = z.object({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  receipts: amount,
  payments: amount,
});
export type Flow = z.infer<typeof flowSchema>;
const matter = z.object({
  id: z.uuid(),
  occurred: date,
  known: date,
  description: note,
  treatment: z.enum(treatments),
  action: note,
  followUp: note,
  resolved: z.boolean(),
});
export type Matter = z.infer<typeof matter>;
const record = z.object({
  kind: z.literal("closing"),
  periodEnd: date,
  approval: date,
  report: date,
  issue: date,
  through: date,
  horizon: date,
  basis: note,
  opening: signed,
  drop: rate,
  rise: rate,
  flows: z.array(flowSchema).max(60),
  forecastPaper: z.uuid().nullable(),
  management: note,
  financing: note,
  stressReview: note,
  conclusion: z.enum(conclusions),
  procedures: note,
  representations: note,
  eventsPaper: z.uuid().nullable(),
  matters: z.array(matter).max(200),
  eventConclusion: note,
  implications: note,
  ready: z.boolean(),
});
export type Closing = z.infer<typeof record>;

// One stream per engagement, including simultaneous first drafts on disconnected devices.
// Change one bit outside the UUID version and variant fields.
export function closingTarget(eng: string) {
  return (parseInt(eng[0], 16) ^ 8).toString(16) + eng.slice(1);
}
export function nextMonth(month: string) {
  const [y, m] = month.split("-").map(Number);
  return (
    String(y + Number(m === 12)).padStart(4, "0") +
    "-" +
    String((m % 12) + 1).padStart(2, "0")
  );
}
export function parseFlows(source: string): Flow[] {
  if (!source.trim()) return [];
  const rows = source
    .trim()
    .split(/\r?\n/)
    .map((s) => s.split(/[,\t]/).map((v) => v.trim()));
  if (rows[0].join(",").toLowerCase() === "month,receipts,payments")
    rows.shift();
  if (rows.length > 60) throw Error("Use up to 60 monthly rows.");
  return rows.map((row, i) => {
    try {
      if (row.length === 3)
        return flowSchema.parse({
          month: row[0],
          receipts: toCents(row[1]),
          payments: toCents(row[2]),
        });
    } catch {}
    throw Error(
      "Check row " +
        (i + 1) +
        ". Use YYYY-MM and two non-negative AUD amounts without thousands separators.",
    );
  });
}
export function forecast(
  p: Pick<Closing, "opening" | "drop" | "rise" | "flows">,
) {
  const opening = BigInt(p.opening);
  let base = opening,
    stress = opening,
    low = opening,
    stressedLow = opening;
  const scale = (v: bigint, bp: number) => (v * BigInt(bp) + 5000n) / 10000n;
  const rows = p.flows.map((f) => {
    const receipts = BigInt(f.receipts),
      payments = BigInt(f.payments),
      reduced = scale(receipts, 10000 - p.drop),
      increased = scale(payments, 10000 + p.rise);
    base += receipts - payments;
    stress += reduced - increased;
    if (base < low) low = base;
    if (stress < stressedLow) stressedLow = stress;
    return {
      month: f.month,
      receipts,
      payments,
      base,
      reduced,
      increased,
      stress,
    };
  });
  const first = (k: "stress" | "base") =>
    opening < 0n ? "Opening" : (rows.find((r) => r[k] < 0n)?.month ?? null);
  return {
    opening,
    rows,
    low,
    stressedLow,
    firstBase: first("base"),
    firstStress: first("stress"),
  };
}
export function timing(p: Closing, m: Matter) {
  return !m.known || !p.report
    ? "Dates pending"
    : m.known === p.report
      ? "On report date"
      : m.known < p.report
        ? "Through report"
        : m.known === p.issue
          ? "On issue date"
          : p.issue && m.known > p.issue
            ? "After issue"
            : "After report, before issue";
}
// Prompt for judgement about the applicable edition and assessment period.
export function horizonWarning(p: Closing) {
  if (!p.approval || !p.horizon) return "";
  const year = Number(p.approval.slice(0, 4)) + 1;
  const anniversary =
    String(year).padStart(4, "0") +
    (p.approval.endsWith("-02-29") ? "-02-28" : p.approval.slice(4));
  return p.horizon < anniversary
    ? "The horizon is less than 12 months from approval. Check the applicable assessment period and document any extension or limitation."
    : "";
}
export function closingIssue(p: Closing) {
  if (new Set(p.matters.map((m) => m.id)).size !== p.matters.length)
    return "Duplicate event ID.";
  const ordered = [p.periodEnd, p.approval, p.report, p.issue].filter(
    (d): d is string => !!d,
  );
  if (ordered.some((d, i) => i > 0 && d < ordered[i - 1]))
    return "Check the period end, approval, report and issue dates in that order.";
  if (p.periodEnd && p.through && p.through < p.periodEnd)
    return "Procedures cannot end before period end.";
  if (p.report && p.horizon && p.horizon <= p.report)
    return "The assessment horizon must extend beyond the audit report.";
  let previous = p.periodEnd?.slice(0, 7);
  for (const row of p.flows) {
    if (previous && row.month !== nextMonth(previous))
      return (
        "Expected " +
        nextMonth(previous) +
        ". Enter consecutive months after period end."
      );
    previous = row.month;
  }
  for (const m of p.matters) {
    if (m.known && m.occurred && m.known < m.occurred)
      return "Discovery cannot precede occurrence.";
    if (m.known && p.periodEnd && m.known <= p.periodEnd)
      return "Enter matters discovered after period end.";
  }
  if (!p.ready) return "";
  if (!p.periodEnd || !p.approval || !p.report || !p.through || !p.horizon)
    return "Complete all dates except issue if the financial report has not been issued.";
  if (p.through < p.report)
    return "Extend and document subsequent-event procedures through the report date for this workflow.";
  if (!p.flows.length || p.flows.at(-1)!.month < p.horizon.slice(0, 7))
    return "Forecast through the selected assessment horizon.";
  if (!p.drop && !p.rise) return "Set a non-zero stress assumption.";
  if (
    !p.basis ||
    !p.management ||
    !p.financing ||
    !p.stressReview ||
    p.conclusion === "Undecided"
  )
    return "Evaluate the period, management assessment, funding, sensitivity and going concern conclusion.";
  if (!p.forecastPaper || !p.eventsPaper)
    return "Link submitted workpapers for both assessments.";
  if (!p.procedures || !p.representations || !p.eventConclusion)
    return "Document subsequent-event procedures, representations and conclusion, including where no matters were found.";
  for (const m of p.matters) {
    if (
      !m.known ||
      !m.occurred ||
      !m.description ||
      !m.action ||
      !m.resolved ||
      m.treatment === "Pending"
    )
      return "Complete and resolve every subsequent event.";
    if (m.known > p.report && !m.followUp)
      return "Document discussions and action on facts learned after the report date.";
  }
  if (!p.implications)
    return "Explain disclosure, communication and reporting implications.";
  return "";
}
export const closingSchema = record.superRefine((p, ctx) => {
  const message = closingIssue(p);
  if (message) ctx.addIssue({ code: "custom", message });
});
export function closingRefs(p: Closing) {
  return [
    ...new Set(
      [p.forecastPaper, p.eventsPaper].filter((s): s is string => !!s),
    ),
  ];
}
export function validateClosing(e: Event, byId: Map<string, Event>) {
  const p = e.payload;
  if (p.kind !== "closing" || e.target !== closingTarget(e.eng))
    throw Error("Invalid finalisation target");
  for (const id of closingRefs(p)) {
    const paper = byId.get(id)?.payload;
    if (paper?.kind !== "paper" || !paper.ready)
      throw Error("Invalid finalisation workpaper");
  }
}
export function closingStatus(
  group: Event[],
  byId: Map<string, Event>,
  heads: Map<string, Event[]>,
  approved: Set<string>,
  invalid: Set<string>,
) {
  if (!group.length) return "Not started";
  if (group.length !== 1) return "Conflict";
  const e = group[0],
    p = e.payload;
  if (p.kind !== "closing") return "Reassess";
  const refs = closingRefs(p);
  for (const id of refs) {
    const paper = byId.get(id),
      g = paper && heads.get(paper.target);
    if (
      !paper ||
      invalid.has(paper.target) ||
      g?.length !== 1 ||
      g[0].id !== id
    )
      return "Reassess";
  }
  if (!p.ready) return "Draft";
  if (refs.some((id) => !approved.has(id))) return "Pending paper review";
  return approved.has(e.id) ? "Reviewed" : "Awaiting review";
}
