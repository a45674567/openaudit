import { z } from "zod";
import type { Event } from "./core.ts";
import { decimal } from "./core.ts";
import { hash } from "./bytes.ts";
import { identity } from "./quality.ts";
import { paper } from "./pilot.ts";
import { reportSources, mappedFigures, statements } from "./reporting.ts";
import { digitalAccounts } from "./digital.ts";
import { checkDigitalFacts } from "./digital-check.ts";

export const digitalKey = "org.openaudit.digital-review";
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const amount = z
  .string()
  .max(64)
  .regex(/^-?\d+(\.\d{1,2})?$/);
const row = z
  .strictObject({
    concept: z.string().regex(/^Line[1-9]\d*$/),
    periodType: z.enum(["Instant", "Duration"]),
    statement: z.string().min(1).max(100),
    label: z.string().min(1).max(400),
    context: z.enum([
      "CurrentInstant",
      "PriorInstant",
      "CurrentDuration",
      "PriorDuration",
    ]),
    period: z.enum(["Current", "Prior"]),
    note: z.int().positive().nullable(),
    expected: amount,
    observed: amount,
    difference: amount,
    explanation: z.string().trim().max(500),
  })
  .refine((v) => v.difference !== "0.00" || !v.explanation);
export const digitalReview = z.strictObject({
  report: z.uuid(),
  taxonomyHash: digest,
  instanceHash: digest,
  file: z.string().min(1).max(255),
  checkedBy: z.string().trim().min(1).max(160),
  previous: z.uuid().nullable(),
  rows: z.array(row).min(2).max(2000),
});
export type DigitalReview = z.infer<typeof digitalReview>;
export function digitalRecord(e?: Event) {
  const data = e?.extensions?.[digitalKey];
  if (data !== undefined) return digitalReview.parse(data);
}
export function openFacts(record: DigitalReview) {
  return record.rows.filter(
    (r) => r.difference !== "0.00" && !r.explanation.trim(),
  );
}
export function followUp(
  result: ReturnType<typeof checkDigitalFacts> & {
    report: string;
    taxonomyHash: string;
    instanceHash: string;
  },
  file: string,
  actor: string,
  prior?: Event,
): DigitalReview {
  const old = digitalRecord(prior);
  const same =
    old?.report === result.report && old.taxonomyHash === result.taxonomyHash;
  return digitalReview.parse({
    report: result.report,
    taxonomyHash: result.taxonomyHash,
    instanceHash: result.instanceHash,
    file,
    checkedBy: actor,
    previous: prior?.id ?? null,
    rows: result.rows.map((r, i) => {
      const before = same ? old.rows[i] : undefined;
      const unchanged =
        before &&
        before.concept === r.concept &&
        before.context === r.context &&
        before.label === r.label &&
        before.expected === r.expected &&
        before.observed === r.observed;
      return { ...r, explanation: unchanged ? before.explanation : "" };
    }),
  });
}
// Absence on a comparable retest is an observation, never a sign-off.
export function previousDifferences(record: DigitalReview, prior?: Event) {
  const before = digitalRecord(prior);
  if (
    !before ||
    record.previous !== prior?.id ||
    before.report !== record.report ||
    before.taxonomyHash !== record.taxonomyHash
  )
    return [];
  return before.rows.filter(
    (r, i) => r.difference !== "0.00" && record.rows[i]?.difference === "0.00",
  );
}
export function digitalPaper(record: DigitalReview) {
  const draft = paper(
    "Returned XBRL · " + record.file,
    "Compare both periods with the reviewed statements. Reperform the file checks and assess the impact of each difference.",
    "ASA 500",
  );
  draft.owner = record.checkedBy;
  draft.assertion = "Presentation";
  draft.risk =
    "Returned digital statements may differ from the reviewed figures.";
  const changes = record.rows.filter((r) => r.difference !== "0.00");
  draft.result = [
    record.rows.length +
      " facts · " +
      changes.length +
      " differences · " +
      openFacts(record).length +
      " open",
    "Report " + record.report,
    "Instance SHA-256 " + record.instanceHash,
    "Training taxonomy SHA-256 " + record.taxonomyHash,
    "See Reporting → Check returned XBRL and the Digital facts worksheet for the complete comparison.",
    ...changes.map(
      (r) =>
        r.concept +
        " · " +
        r.label +
        " · " +
        r.period +
        " · " +
        r.difference +
        " AUD · " +
        (r.explanation || "Open"),
    ),
  ]
    .join("\n")
    .slice(0, 9900);
  return draft;
}

function reviewedBasis(
  e: Event,
  record: DigitalReview,
  byId: Map<string, Event>,
) {
  const source = byId.get(record.report);
  const p = source?.payload;
  if (source?.eng !== e.eng || p?.kind !== "report" || !p.ready)
    throw Error("Check the digital reporting source.");
  const links = reportSources(p, byId);
  if (!links) throw Error("Missing digital reporting source.");
  const figures = mappedFigures(p, links);
  const { lines, complete, checks } = statements(p, figures);
  if (!complete || checks.some((c) => c.current || c.prior))
    throw Error("Unbalanced digital reporting source.");
  const notes = new Map(figures.map((f, i) => [f.caption, i + 1]));
  const facts = lines.map((l, i) => ({
    line: i + 1,
    statement: l.statement,
    label: l.label,
    total: l.total,
    current: decimal(l.current),
    prior: decimal(l.prior),
    note: l.caption ? notes.get(l.caption)! : null,
  }));
  return { engagement: e.eng, period: p.periodEnd, unit: "AUD", facts };
}

// Resolve archived revisions, not today's accountBasis. Rebuild the expected
// values and row order from the exact saved report and financial sources.
export function validateDigital(e: Event, byId: Map<string, Event>) {
  const r = digitalRecord(e);
  if (!r) return;
  if (e.payload.kind !== "paper" || !identity(e.by) || !identity(r.checkedBy))
    throw Error("Expected a digital workpaper and checker.");
  const parents = e.parents.map((id) => byId.get(id));
  const inherited = parents.some(
    (v) =>
      v?.target === e.target &&
      v.eng === e.eng &&
      JSON.stringify(digitalRecord(v)) === JSON.stringify(r),
  );
  if (!inherited) {
    if (e.payload.ready || identity(e.by) !== identity(r.checkedBy))
      throw Error(
        "Save the digital comparison as a draft under the checker’s name.",
      );
    if (
      r.previous === null
        ? e.parents.length !== 0
        : e.parents.length !== 1 ||
          e.parents[0] !== r.previous ||
          r.previous === e.id ||
          parents[0]?.eng !== e.eng ||
          parents[0].target !== e.target ||
          !digitalRecord(parents[0])
    )
      throw Error("Invalid prior digital comparison.");
  }
  if (e.payload.ready && openFacts(r).length)
    throw Error("Resolve open digital differences before review.");
  const basis = reviewedBasis(e, r, byId);
  const actual = checkDigitalFacts(
    basis,
    r.rows.map((v) => ({ ...v, value: v.observed })),
  );
  if (
    actual.rows.some((v, i) =>
      Object.entries(v).some(
        ([k, value]) => r.rows[i][k as keyof typeof v] !== value,
      ),
    )
  )
    throw Error("Digital facts differ from the reviewed statement comparison.");
}

export async function checkDigitalTaxonomies(
  batch: Event[],
  byId: Map<string, Event>,
) {
  const hashes = new Map<string, string>();
  for (const e of batch) {
    const r = digitalRecord(e);
    if (!r) continue;
    if (!hashes.has(r.report)) {
      const { taxonomy } = digitalAccounts(reviewedBasis(e, r, byId), e.eng);
      hashes.set(r.report, await hash(new TextEncoder().encode(taxonomy)));
    }
    if (hashes.get(r.report) !== r.taxonomyHash)
      throw Error("Digital taxonomy fingerprint differs from the report.");
  }
}
