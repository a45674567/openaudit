import { z } from "zod";
import { disclosure } from "./disclosures.ts";
import type { Event } from "./core.ts";

export const returnedKey = "org.openaudit.returned-accounts";
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const issue = z
  .strictObject({
    cell: z
      .string()
      .regex(
        /^(?:(?:Statements|Notes|Accounts|Policies|Sources)![A-N][1-9]\d{0,5}|Word!(?:P[1-9]\d{0,5}|T[1-9]\d{0,5}R[1-9]\d{0,5}C[1-9]\d?))$/,
      ),
    check: z.string().min(1).max(100),
    label: z.string().min(1).max(400),
    expected: z.string().max(10000),
    observed: z.string().max(10000),
    explanation: z.string().trim().max(500),
  })
  .refine((v) => v.expected !== v.observed);
export type Difference = z.infer<typeof issue>;
export const issueId = (v: Difference) => v.cell + " · " + v.check;
export const returned = z
  .strictObject({
    template: disclosure.shape.template,
    report: z.uuid(),
    preparation: digest,
    workbook: digest.optional(),
    word: digest.optional(),
    file: z.string().min(1).max(255),
    checkedBy: z.string().trim().min(1).max(160),
    checks: z.int().positive(),
    findings: z.array(issue).max(500),
    cleared: z.array(issue).max(500),
    previous: z.uuid().nullable(),
    restart: z.boolean(),
  })
  .refine((v) => {
    const all = [...v.findings, ...v.cleared];
    return (
      !!v.workbook !== !!v.word &&
      (!v.word || (/\.docx$/i.test(v.file) && v.findings.length <= v.checks)) &&
      all.every(
        (f) =>
          f.cell.startsWith("Word!") === !!v.word &&
          (!v.word || f.check === "Word comparison"),
      ) &&
      new Set(all.map(issueId)).size === all.length &&
      (!v.restart || v.previous !== null) &&
      (!v.cleared.length || (v.previous !== null && !v.restart))
    );
  });
export type ReturnRecord = z.infer<typeof returned>;
export function wordEvent(e: Event) {
  const r = e.extensions?.[returnedKey];
  return !!r && typeof r === "object" && "word" in r;
}
export function returnRecord(e?: Event) {
  return returned.safeParse(e?.extensions?.[returnedKey]).data;
}

// A changed exception is open again. Dropping an entire baseline is never
// evidence that its exceptions were corrected.
export function retest(next: ReturnRecord, prior?: Event): ReturnRecord {
  const old = returnRecord(prior);
  if (!prior || !old) return next;
  if (!!old.word !== !!next.word)
    throw Error("Use the same file format for retesting.");
  if (old.template !== next.template)
    throw Error("Choose the same reporting template.");
  if (old.report !== next.report || old.preparation !== next.preparation)
    return { ...next, previous: prior.id, restart: true };
  const unmatched = new Map(old.findings.map((f) => [issueId(f), f]));
  const findings = next.findings.map((f) => {
    const before = unmatched.get(issueId(f));
    unmatched.delete(issueId(f));
    return before &&
      before.expected === f.expected &&
      before.observed === f.observed &&
      before.label === f.label
      ? { ...f, explanation: before.explanation }
      : f;
  });
  return {
    ...next,
    previous: prior.id,
    findings,
    cleared: [...unmatched.values()],
  };
}
