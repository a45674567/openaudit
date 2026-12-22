import { z } from "zod";
const date = z.iso
  .date()
  .refine(
    (s) => s >= "1900-01-01" && s < "9999-01-01",
    "Use a supported calendar year.",
  );
const note = z.string().trim().min(1, "Document each required item.").max(5000);
const start = z.strictObject({
  stage: z.literal("Report"),
  report: z.uuid(),
  checkpoint: z.uuid(),
  clearance: z.uuid(),
  reference: note,
  corporations: z.boolean(),
  groupDate: date.nullable(),
  days: z.number().int().min(1).max(60),
  retainUntil: date,
  policy: note,
});
const lock = z.strictObject({
  stage: z.literal("Assembly"),
  index: note,
  custody: note,
  late: z.string().trim().max(5000),
  complete: z.literal(true),
  preserved: z.literal(true),
});
export const kinds = [
  "Administrative clarification",
  "Exceptional procedures or conclusions",
] as const;
const addition = z.strictObject({
  stage: z.literal("Addendum"),
  source: z.uuid(),
  type: z.enum(kinds),
  reason: note,
  change: note,
  exceptional: z
    .strictObject({
      procedures: note,
      evidence: note,
      conclusion: note,
      impact: note,
    })
    .nullable(),
  respondsTo: z.uuid().nullable(),
});
const review = z.strictObject({
  stage: z.literal("Review"),
  addition: z.uuid(),
  outcome: z.enum(["Accepted", "Changes required"]),
  extent: note,
});
const retention = z.strictObject({
  stage: z.literal("Retention"),
  action: z.enum(["Extend", "Place hold", "Release hold"]),
  reason: note,
  retainUntil: date,
});
export const filingSchema = z.strictObject({
  kind: z.literal("filing"),
  date,
  previous: z.uuid().nullable(),
  digest: z.string().regex(/^[a-f0-9]{64}$/),
  record: z.discriminatedUnion("stage", [
    start,
    lock,
    addition,
    review,
    retention,
  ]),
});
export type Filing = z.infer<typeof filingSchema>;
export type RecordData = Filing["record"];
// Reserved opening ID makes the write barrier an indexed lookup even on encrypted servers.
export function filingId(eng: string) {
  return (parseInt(eng[0], 16) ^ 1).toString(16) + eng.slice(1);
}
