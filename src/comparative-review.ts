// A receipt binds the two reporting revisions to a separate local schedule.
// Neither the source engagement nor its comparative balances sync with it.
import { z } from "zod";
import type { Event } from "./core.ts";
import { identity } from "./quality.ts";
import { paper } from "./pilot.ts";

export const comparativeKey = "org.openaudit.comparative-review";
export const replayKey = "org.openaudit.comparative-replay";
const digest = z.string().regex(/^[0-9a-f]{64}$/);
const receipt = z.strictObject({
  report: z.uuid(),
  prior: z.uuid(),
  snapshot: digest,
  comparison: digest,
  schedule: digest,
  changes: z.int().min(0).max(500),
});
export const comparativeReview = receipt
  .extend({
    checkedBy: z.string().trim().min(1).max(160),
    previous: z.uuid().nullable(),
  })
  .refine((r) => r.report !== r.prior && !!identity(r.checkedBy));
export type ComparativeReview = z.infer<typeof comparativeReview>;
export function comparativeRecord(e?: Event) {
  const raw = e?.extensions?.[comparativeKey];
  if (raw !== undefined) return comparativeReview.parse(raw);
}
export function comparativeEvent(e: Event) {
  return (
    e.extensions?.[comparativeKey] !== undefined ||
    e.extensions?.[replayKey] !== undefined
  );
}
export function replayReceipt(record: ComparativeReview) {
  const { checkedBy, previous, ...data } = record;
  return receipt.parse(data);
}
export function replayMatches(e: Event, source: Event) {
  const data = comparativeRecord(source),
    checked = receipt.safeParse(e.extensions?.[replayKey]);
  return (
    data &&
    checked.success &&
    e.payload.kind === "review" &&
    identity(e.by) !== identity(data.checkedBy) &&
    JSON.stringify(checked.data) === JSON.stringify(replayReceipt(data))
  );
}

export function validateComparative(e: Event, byId: Map<string, Event>) {
  const p = e.payload,
    check = comparativeRecord(e);
  if (e.extensions?.[replayKey] !== undefined) {
    const source = p.kind === "review" ? byId.get(p.revision) : undefined;
    if (!source || !replayMatches(e, source))
      throw Error("Check the comparative replay receipt.");
  }
  if (p.kind !== "paper") {
    if (check) throw Error("Expected a comparative workpaper.");
    return;
  }
  const parents = e.parents.map((id) => byId.get(id));
  if (!check) {
    if (parents.some((v) => v?.extensions?.[comparativeKey] !== undefined))
      throw Error("Keep the comparative record attached.");
    return;
  }
  if (!identity(e.by)) throw Error("Identify the comparative preparer.");
  const inherited = parents.some(
    (v) =>
      v?.target === e.target &&
      v.eng === e.eng &&
      JSON.stringify(comparativeRecord(v)) === JSON.stringify(check),
  );
  if (inherited) return;
  if (p.ready || identity(e.by) !== identity(check.checkedBy))
    throw Error("Save the comparison as a draft under the checker’s name.");
  if (
    check.previous === null
      ? parents.length !== 0
      : parents.length !== 1 ||
        parents[0]?.id !== check.previous ||
        parents[0].target !== e.target ||
        parents[0].eng !== e.eng ||
        check.previous === e.id ||
        !comparativeRecord(parents[0])
  )
    throw Error("Check the previous comparative revision.");
}

export function comparativePaper(record: ComparativeReview) {
  const draft = paper(
    "Comparative reconciliation",
    "Check the reporting entity and prior snapshot. Reperform the schedule, examine supporting evidence and assess presentation and disclosure.",
    "ASA 710",
  );
  draft.owner = record.checkedBy;
  draft.assertion = "Presentation";
  draft.risk =
    "Comparative amounts could be misstated or reclassifications inadequately disclosed.";
  draft.result = [
    "Local comparison · " +
      record.changes +
      " recorded adjustments · no open accounts or presentation references.",
    "Current report " + record.report,
    "Prior report " + record.prior,
    "Prior snapshot SHA-256 " + record.snapshot,
    "Canonical adjustments SHA-256 " + record.schedule,
    "Keep the supporting files separately. Obtain independent review of the adjustments and supporting evidence.",
  ].join("\n");
  return draft;
}
