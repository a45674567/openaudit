import { z } from "zod";
import { library, type Area } from "./methods.ts";
import { assertions, methods } from "./risk.ts";

export const triggers = {
  always: "Always",
  exposure: "Yes to the area question",
  significant: "Significant risk",
  fraud: "Fraud risk",
  reliance: "Planned reliance on controls",
  outsourced: "Outsourced processing",
};
export const ruleAssertions = assertions.filter(
  (a) => a !== "Overall response",
);
export const ruleMethods = methods.filter((m) => m !== "Overall response");
const wording = z
  .string()
  .trim()
  .min(1)
  .max(1500)
  .refine(
    (v) =>
      !/^[-+=@]/.test(v) && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v),
    "Use plain text without formula prefixes or control characters.",
  );
const rule = z.strictObject({
  when: z.enum(Object.keys(triggers) as (keyof typeof triggers)[]),
  assertion: z.enum(ruleAssertions),
  method: z.enum(ruleMethods),
  procedure: wording,
});
export type Rule = z.infer<typeof rule>;
export const content = z.strictObject({
  title: wording.max(120),
  area: z.enum(Object.keys(library) as Area[]),
  edition: z.int().min(1).max(10000),
  rules: z
    .array(rule)
    .min(1)
    .max(8)
    .refine(
      (rows) =>
        new Set(rows.map((r) => r.procedure.toLowerCase())).size ===
        rows.length,
      "Use distinct procedure wording.",
    ),
});
const date = z.iso
  .date()
  .refine(
    (s) => s >= "1900" && s < "9900",
    "Use a year from 1900 through 9899.",
  );
const period = z
  .strictObject({
    label: wording.max(120),
    start: date,
    end: date,
    standards: wording,
  })
  .refine(
    (p) => p.start <= p.end,
    "The reporting period must end on or after its start.",
  );
export const periodReview = z.strictObject({
  start: date,
  end: date,
  note: wording,
});
export type PeriodReview = z.infer<typeof periodReview>;
export const methodology = content.extend({
  // Undated records remain readable in historical firm journals.
  period: period.optional(),
  kind: z.literal("Methodology"),
  status: z.enum(["Draft", "Approved", "Withdrawn"]),
});
// A distribution file contains only the public rules and revision references.
// Review notes, staff, system links and the rest of the firm journal stay private.
export const editionSchema = content
  .extend({
    series: z.uuid(),
    revision: z.uuid(),
    format: z.enum(["OpenAudit Methodology 1", "OpenAudit Methodology 2"]),
    period: period.optional(),
  })
  .refine(
    (e) => (e.format === "OpenAudit Methodology 2") === !!e.period,
    "Only format 2 editions include a mandatory reporting period.",
  );
export type Edition = z.infer<typeof editionSchema>;
export async function readEdition(file: File) {
  if (!file.name.toLowerCase().endsWith(".json") || file.size > 128000)
    throw Error("Choose a methodology JSON file up to 128 KB.");
  try {
    return editionSchema.parse(JSON.parse(await file.text()));
  } catch {
    throw Error(
      "Invalid methodology edition. Use the unchanged file from Firm quality.",
    );
  }
}
