import { z } from "zod";
import type { Event } from "./core.ts";

const field = z
  .string()
  .trim()
  .min(1)
  .max(160)
  .regex(/^[^\r\n]+$/);
const note = z.string().trim().max(5000);
const cents = z.string().regex(/^(0|-?[1-9]\d{0,37})$/);
const date = z.iso.date();
export const letterSchema = z
  .object({
    kind: z.literal("letter"),
    side: z.enum(["Debtor", "Creditor"]),
    mode: z.enum(["Positive", "Negative"]),
    party: field,
    address: field,
    replyTo: field,
    asOf: date,
    due: date,
    book: cents,
    verification: note.min(1),
    selection: note.min(1),
    negativeBasis: note,
    essential: z.boolean(),
  })
  .refine(
    (l) => l.due >= l.asOf,
    "Set a due date on or after the balance date.",
  )
  .refine(
    (l) => l.mode !== "Negative" || (!l.essential && !!l.negativeBasis),
    "Document the conditions for a negative request. Use a positive request if a direct reply is essential.",
  );
export type Letter = z.infer<typeof letterSchema>;
export const outcomes = [
  "Awaiting reply",
  "Direct reply",
  "No response",
  "Unreliable reply",
  "Management refusal",
  "Withdrawn",
] as const;
export const roles = ["Direct reply", "Alternative", "Supporting"] as const;
export const confirmationSchema = z
  .object({
    kind: z.literal("confirmation"),
    sent: date.nullable(),
    dispatch: note,
    followUp: note,
    outcome: z.enum(outcomes),
    received: date.nullable(),
    confirmed: cents.nullable(),
    reliability: note,
    alternatives: note,
    conclusion: note,
    reconciliation: z
      .array(
        z.object({
          reason: z.string().trim().min(1).max(500),
          amount: cents.refine((v) => v !== "0"),
        }),
      )
      .max(100),
    evidence: z
      .array(
        z.object({
          revision: z.uuid(),
          page: z.number().int().min(1).max(100000),
          role: z.enum(roles),
        }),
      )
      .max(20),
    paper: z.uuid().nullable(),
    ready: z.boolean(),
  })
  .refine(
    (p) =>
      new Set(p.evidence.map((v) => v.revision + "/" + v.page)).size ===
      p.evidence.length,
    "Link each PDF page once.",
  );
export type Confirmation = z.infer<typeof confirmationSchema>;
export type Evidence = Confirmation["evidence"][number];

export function difference(l: Letter, p: Confirmation) {
  const delta =
    p.confirmed === null ? null : BigInt(p.confirmed) - BigInt(l.book);
  const explained = p.reconciliation.reduce(
    (sum, r) => sum + BigInt(r.amount),
    0n,
  );
  return {
    delta,
    explained,
    residual: delta === null ? null : delta - explained,
  };
}
export function confirmationIssue(l: Letter, p: Confirmation) {
  const reply = p.outcome === "Direct reply",
    unreliable = p.outcome === "Unreliable reply";
  if (p.sent && p.sent < l.asOf)
    return "Dispatch cannot precede the balance date.";
  if (p.sent && !p.dispatch)
    return "Record the dispatch channel and reference.";
  if (p.received && (!p.sent || p.received < p.sent))
    return "Receipt must be on or after dispatch.";
  if (!reply && (p.confirmed !== null || p.reconciliation.length))
    return "Only a direct reply can confirm an amount.";
  if (!reply && !unreliable && p.received)
    return "A receipt date requires a reply.";
  if (p.outcome === "Management refusal" && p.sent)
    return "Management refusal applies before dispatch.";
  if (!p.ready) return "";
  if (!p.conclusion) return "Document the conclusion or reason for withdrawal.";
  if (p.outcome === "Withdrawn") return "";
  if (p.outcome === "Awaiting reply")
    return "Record the outcome before submitting.";
  if (!p.sent && p.outcome !== "Management refusal")
    return "Record dispatch before submitting.";
  if (!reply && l.essential)
    return "A positive response was assessed as essential. Escalate its absence. Alternative procedures cannot close this case.";
  if (reply || unreliable) {
    if (!p.received || !p.reliability)
      return "Record the reply date and how you evaluated reliability.";
  }
  if (reply) {
    if (
      p.confirmed === null ||
      !p.evidence.some((e) => e.role === "Direct reply")
    )
      return "Record the confirmed balance and link a direct written reply.";
    if (difference(l, p).residual !== 0n)
      return "Reconcile the full difference between the confirmed and recorded balances.";
  } else {
    if (
      !p.followUp ||
      !p.alternatives ||
      !p.evidence.some((e) => e.role === "Alternative")
    )
      return "Document follow-up and alternative procedures and link alternative evidence.";
  }
  return "";
}
export function confirmationRefs(p: Confirmation) {
  return [
    ...new Set([
      ...p.evidence.map((v) => v.revision),
      ...(p.paper ? [p.paper] : []),
    ]),
  ];
}
export function validateConfirmation(e: Event, byId: Map<string, Event>) {
  const p = e.payload,
    l = byId.get(e.target)?.payload;
  if (p.kind !== "confirmation" || l?.kind !== "letter")
    throw Error("Unknown confirmation request");
  const issue = confirmationIssue(l, p);
  if (issue) throw Error(issue);
  for (const ref of p.evidence) {
    const doc = byId.get(ref.revision)?.payload;
    if (
      doc?.kind !== "doc" ||
      !doc.value.confirmationPages ||
      ref.page > doc.value.confirmationPages ||
      (doc.value.request && ref.role === "Direct reply")
    )
      throw Error("Invalid confirmation evidence or reply origin");
  }
  if (p.paper) {
    const paper = byId.get(p.paper)?.payload;
    if (paper?.kind !== "paper" || !paper.ready)
      throw Error("Invalid confirmation workpaper");
  }
}
export function confirmations(
  events: Event[],
  byId: Map<string, Event>,
  heads: Map<string, Event[]>,
  approved: Set<string>,
  invalid: Set<string>,
) {
  return events.flatMap((request) => {
    const letter = request.payload;
    if (letter.kind !== "letter") return [];
    const group = heads.get(request.id) ?? [];
    const versions = group.flatMap((e) => {
      const p = e.payload;
      if (p.kind !== "confirmation") return [];
      const paper = p.paper ? byId.get(p.paper) : undefined;
      const current = paper ? heads.get(paper.target) : undefined;
      const status =
        group.length > 1
          ? "Conflict"
          : p.paper &&
              (!paper ||
                invalid.has(paper.target) ||
                current?.length !== 1 ||
                current[0].id !== paper.id)
            ? "Reassess"
            : !p.ready
              ? p.outcome === "Awaiting reply"
                ? p.sent
                  ? "Awaiting reply"
                  : "Prepared"
                : "Draft"
              : p.paper && !approved.has(p.paper)
                ? "Pending paper review"
                : !approved.has(e.id)
                  ? "Awaiting review"
                  : p.outcome === "Withdrawn"
                    ? "Withdrawn"
                    : "Reviewed";
      return [{ e, p, status, ...difference(letter, p) }];
    });
    const status = versions[0]?.status ?? "Prepared";
    return [
      {
        request,
        letter,
        versions,
        status,
        complete: status === "Reviewed" || status === "Withdrawn",
      },
    ];
  });
}
