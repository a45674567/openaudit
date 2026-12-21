import { z } from "zod";
import type { Event } from "./core.ts";

export const methods = ["Point", "Range", "Discounted cash flow"] as const;
export const hierarchy = [
  "Not applicable",
  "Level 1",
  "Level 2",
  "Level 3",
] as const;
export const biases = ["Unassessed", "No indicator", "Possible bias"] as const;
export const conclusions = [
  "Undecided",
  "Reasonable",
  "Misstated",
  "Insufficient evidence",
] as const;
const note = z.string().trim().max(5000);
const cents = z.string().regex(/^(0|-?[1-9]\d{0,37})$/);
const amount = cents.nullable();
const rate = z.number().int().min(0).max(10000).nullable();
const record = z.object({
  kind: z.literal("estimate"),
  title: z.string().trim().min(1, "Name the estimate.").max(160),
  date: z.iso.date().nullable(),
  level: z.enum(hierarchy),
  recorded: amount,
  method: note,
  assumptions: note,
  data: note,
  risk: note,
  approach: z.enum(methods),
  point: amount,
  lower: amount,
  upper: amount,
  flows: z.array(cents).max(50),
  rate,
  shift: rate,
  support: note,
  uncertainty: note,
  disclosures: note,
  prior: amount,
  outcome: amount,
  retrospective: note,
  bias: z.enum(biases),
  biasReview: note,
  conclusion: z.enum(conclusions),
  response: note,
  paper: z.uuid().nullable(),
  ready: z.boolean(),
  retirement: note,
});
export type Estimate = z.infer<typeof record>;

// Work backwards through the year-end flows, retaining a common denominator.
// Round the aggregate once to the nearest cent, half away from zero.
export function presentValue(flows: string[], bp: number) {
  if (
    !Number.isSafeInteger(bp) ||
    bp < 0 ||
    bp > 10000 ||
    !flows.length ||
    flows.length > 50
  )
    throw Error("Invalid cash flow scenario.");
  let numerator = 0n,
    denominator = 1n;
  for (let i = flows.length - 1; i >= 0; i--) {
    numerator = (numerator + BigInt(flows[i]) * denominator) * 10000n;
    denominator *= 10000n + BigInt(bp);
  }
  const magnitude = numerator < 0n ? -numerator : numerator;
  return (
    (numerator < 0n ? -1n : 1n) * ((magnitude + denominator / 2n) / denominator)
  );
}
function boundsIssue(p: Estimate) {
  if (
    p.approach === "Range" &&
    p.lower !== null &&
    p.upper !== null &&
    BigInt(p.lower) > BigInt(p.upper)
  )
    return "The lower bound exceeds the upper bound.";
  if (p.approach === "Discounted cash flow" && p.shift !== null) {
    if (!p.shift) return "Set a positive sensitivity shift.";
    if (p.rate !== null && (p.rate - p.shift < 0 || p.rate + p.shift > 10000))
      return "Keep all three discount rates between 0% and 100%.";
  }
  return "";
}
export function estimateResults(p: Estimate) {
  const recorded = p.recorded === null ? null : BigInt(p.recorded);
  const retrospective =
    p.prior === null || p.outcome === null
      ? null
      : BigInt(p.prior) - BigInt(p.outcome);
  let low: bigint | null = null,
    high: bigint | null = null;
  const scenarios: { rate: number; value: bigint }[] = [];
  if (p.approach === "Point" && p.point !== null) low = high = BigInt(p.point);
  if (
    p.approach === "Range" &&
    p.lower !== null &&
    p.upper !== null &&
    !boundsIssue(p)
  ) {
    low = BigInt(p.lower);
    high = BigInt(p.upper);
  }
  if (
    p.approach === "Discounted cash flow" &&
    p.flows.length &&
    p.rate !== null &&
    p.shift !== null &&
    !boundsIssue(p)
  ) {
    for (const rate of [p.rate - p.shift, p.rate, p.rate + p.shift])
      scenarios.push({ rate, value: presentValue(p.flows, rate) });
    low = high = scenarios[1].value;
  }
  const delta =
    recorded === null || low === null || high === null
      ? null
      : recorded < low
        ? recorded - low
        : recorded > high
          ? recorded - high
          : 0n;
  const position =
    delta === null
      ? "Incomplete"
      : delta < 0n
        ? "Below"
        : delta > 0n
          ? "Above"
          : p.approach === "Range"
            ? "Within range"
            : "Agrees";
  const repeated =
    delta !== null &&
    retrospective !== null &&
    ((delta > 0n && retrospective > 0n) || (delta < 0n && retrospective < 0n));
  return {
    recorded,
    low,
    high,
    scenarios,
    delta,
    position,
    retrospective,
    repeated,
  };
}
export function estimateIssue(p: Estimate) {
  if (
    (p.approach !== "Point" && p.point !== null) ||
    (p.approach !== "Range" && (p.lower !== null || p.upper !== null)) ||
    (p.approach !== "Discounted cash flow" &&
      (p.flows.length || p.rate !== null || p.shift !== null))
  )
    return "Remove inputs for other approaches.";
  const issue = boundsIssue(p);
  if (issue) return issue;
  if (p.retirement)
    return p.ready && !p.paper
      ? ""
      : "Submit retirement for review without a current workpaper.";
  if (!p.ready) return "";
  if (
    !p.date ||
    p.recorded === null ||
    !p.method ||
    !p.assumptions ||
    !p.data ||
    !p.risk
  )
    return "Document the measurement date, recorded amount, method, assumptions, data and assessed risk.";
  const r = estimateResults(p);
  if (r.delta === null || !p.support)
    return "Complete the independent estimate and document the evidence supporting it.";
  if (!p.uncertainty || !p.disclosures)
    return "Assess estimation uncertainty, sensitivity and disclosures.";
  if ((p.prior === null) !== (p.outcome === null) || !p.retrospective)
    return "Provide both prior amounts or leave both blank. Explain the retrospective review or why it was unavailable.";
  if (p.bias === "Unassessed" || !p.biasReview)
    return "Assess possible management bias and its implications.";
  if (p.approach === "Range" && r.delta !== 0n && p.conclusion === "Reasonable")
    return "Resolve the amount outside the supported range or revise the conclusion.";
  if (p.conclusion === "Undecided" || !p.response)
    return "Conclude and document the treatment of differences and reporting implications.";
  if (!p.paper) return "Link a submitted workpaper.";
  return "";
}
export const estimateSchema = record.superRefine((p, ctx) => {
  // Refinements on strings may already have failed. Avoid converting invalid text to bigint.
  if (!rate.safeParse(p.rate).success || !rate.safeParse(p.shift).success)
    return;
  if (
    ![
      p.recorded,
      p.prior,
      p.outcome,
      p.point,
      p.lower,
      p.upper,
      ...p.flows,
    ].every((v) => v === null || cents.safeParse(v).success)
  )
    return;
  const message = estimateIssue(p);
  if (message) ctx.addIssue({ code: "custom", message });
});
export function validateEstimate(e: Event, byId: Map<string, Event>) {
  const p = e.payload;
  if (p.kind !== "estimate" || e.target === e.eng)
    throw Error("Invalid estimate target");
  if (!p.paper) return;
  const source = byId.get(p.paper)?.payload;
  if (source?.kind !== "paper" || !source.ready)
    throw Error("Invalid estimate workpaper");
}
export function estimateState(
  groups: Event[][],
  byId: Map<string, Event>,
  heads: Map<string, Event[]>,
  approved: Set<string>,
  invalid: Set<string>,
) {
  const cases = groups
    .filter((g) => g[0].payload.kind === "estimate")
    .map((group) => {
      const versions = group.flatMap((e) => {
        const p = e.payload;
        if (p.kind !== "estimate") return [];
        const source = byId.get(p.paper ?? "");
        const current = source && heads.get(source.target);
        const status =
          group.length > 1
            ? "Conflict"
            : p.paper &&
                (!source ||
                  invalid.has(source.target) ||
                  current?.length !== 1 ||
                  current[0].id !== p.paper)
              ? "Reassess"
              : !p.ready
                ? "Draft"
                : p.paper && !approved.has(p.paper)
                  ? "Pending paper review"
                  : !approved.has(e.id)
                    ? "Awaiting review"
                    : p.retirement
                      ? "Retired"
                      : "Reviewed";
        return [{ e, p, status, result: estimateResults(p), source }];
      });
      return { versions, status: versions[0].status, target: group[0].target };
    });
  const blocked = cases.some(
    (c) => !["Reviewed", "Retired"].includes(c.status),
  );
  const ids = cases
    .filter((c) => c.status === "Reviewed" || c.status === "Retired")
    .map((c) => c.versions[0].e.id)
    .sort();
  const active = cases
    .filter((c) => c.status !== "Conflict" && !c.versions[0].p.retirement)
    .map((c) => c.versions[0]);
  return { cases, blocked, ids, active };
}
export function matchesEstimates(ids: string[] | undefined, current: string[]) {
  return (
    (ids?.length ?? 0) === current.length &&
    current.every((id, i) => id === ids?.[i])
  );
}
