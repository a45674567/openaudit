import { z } from "zod";
import type { Event } from "./core.ts";
import { summarise, type Lead } from "./leads.ts";
import type { Inputs } from "./balance.ts";

export const treatments = ["Proposed", "Corrected", "Uncorrected"] as const;
export const categories = [
  "Factual",
  "Judgemental",
  "Projected",
  "Disclosure",
] as const;
export const postings = ["No entry", "Journal", "Already reflected"] as const;
const cents = z.string().regex(/^(0|-?[1-9]\d{0,37})$/);
const text = z.string().trim().max(5000);
const entry = z.object({
  id: z.uuid(),
  paper: z.uuid().nullable(),
  description: z.string().trim().min(1).max(500),
  category: z.enum(categories),
  treatment: z.enum(treatments),
  amount: cents,
  basis: text,
  response: text,
  posting: z.enum(postings),
  balance: z.uuid().nullable(),
  lines: z
    .array(z.object({ account: z.string().min(1).max(128), cents }))
    .max(100),
});
export type Difference = z.infer<typeof entry>;
const abs = (n: bigint) => (n < 0n ? -n : n);
export function journalTotals(lines: Difference["lines"]) {
  let debit = 0n,
    credit = 0n;
  for (const l of lines) {
    const v = BigInt(l.cents);
    if (v > 0n) debit += v;
    else credit -= v;
  }
  return { debit, credit };
}
export function entryIssue(d: Difference) {
  if (!d.description.trim()) return "Describe the misstatement.";
  if (d.category !== "Disclosure" && d.amount === "0")
    return "Enter a non-zero amount for a financial difference.";
  if (d.category === "Disclosure" && d.posting !== "No entry")
    return "Use no entry for a disclosure.";
  if (d.posting === "Journal") {
    if (!d.balance) return "Choose a trial balance.";
    if (
      d.lines.length < 2 ||
      d.lines.some((l) => !l.account || l.cents === "0")
    )
      return "Complete at least two non-zero journal lines.";
    if (new Set(d.lines.map((l) => l.account)).size !== d.lines.length)
      return "Use each account only once per journal.";
    const { debit, credit } = journalTotals(d.lines);
    if (debit !== credit) return "Journal debits and credits must balance.";
    if (debit !== abs(BigInt(d.amount)))
      return "Journal debits must equal the absolute misstatement.";
  } else if (d.lines.length)
    return "Remove journal lines from non-journal entries.";
  if ((d.posting === "No entry") !== !d.balance)
    return "Select the matching trial balance for this entry.";
  if (d.posting === "Already reflected" && d.treatment !== "Corrected")
    return "Only corrections can already be reflected.";
  if (
    d.treatment === "Corrected" &&
    d.category !== "Disclosure" &&
    d.posting === "No entry"
  )
    return "Record a correcting journal or confirm the correction is already reflected.";
  return "";
}
export const registerSchema = z
  .object({
    kind: z.literal("register"),
    threshold: z.uuid().nullable(),
    items: z.array(entry).max(500),
    communication: text,
    qualitative: text,
    conclusion: text,
    ready: z.boolean(),
  })
  .superRefine((p, ctx) => {
    const fail = (message: string) => ctx.addIssue({ code: "custom", message });
    const papers = p.items.flatMap((i) => (i.paper ? [i.paper] : []));
    if (
      new Set(papers).size !== papers.length ||
      new Set(p.items.map((i) => i.id)).size !== p.items.length
    )
      fail("Use each workpaper and item ID once.");
    if (p.items.reduce((s, d) => s + d.lines.length, 0) > 5000)
      fail("Limit the register to 5,000 journal lines.");
    for (const d of p.items) {
      if (
        !cents.safeParse(d.amount).success ||
        d.lines.some((l) => !cents.safeParse(l.cents).success)
      )
        continue;
      const issue = entryIssue(d);
      if (issue) fail(d.description + " · " + issue);
      if (p.ready && (!d.basis || !d.response))
        fail(
          "Record the basis and management response for " + d.description + ".",
        );
      if (p.ready && d.treatment === "Proposed")
        fail("Resolve proposed differences before submission.");
    }
    if (
      p.ready &&
      (!p.threshold || !p.communication || !p.qualitative || !p.conclusion)
    )
      fail(
        "Complete materiality, communication, qualitative factors and the overall evaluation.",
      );
  });
export type Register = z.infer<typeof registerSchema>;
export function references(p: Register) {
  return [
    ...new Set(
      [p.threshold, ...p.items.flatMap((i) => [i.paper, i.balance])].filter(
        (id): id is string => !!id,
      ),
    ),
  ];
}
export function validateRegister(e: Event, byId: Map<string, Event>) {
  const p = e.payload;
  if (
    p.kind !== "register" ||
    byId.get(e.target)?.payload.kind !== "eng" ||
    byId.get(e.target)?.target !== e.eng
  )
    throw Error("Invalid register target");
  if (p.threshold && byId.get(p.threshold)?.payload.kind !== "threshold")
    throw Error("Invalid register materiality");
  const sources = new Map<string, Set<string>>(),
    paperTargets = new Set<string>();
  for (const d of p.items) {
    if (d.paper) {
      const ref = byId.get(d.paper),
        work = ref?.payload;
      if (
        !ref ||
        work?.kind !== "paper" ||
        !work.ready ||
        paperTargets.has(ref.target) ||
        (work.adjustment !== 0 && String(work.adjustment) !== d.amount)
      )
        throw Error("Invalid register workpaper or amount");
      paperTargets.add(ref.target);
    }
    if (d.balance) {
      const b = byId.get(d.balance)?.payload;
      if (b?.kind !== "balance") throw Error("Invalid journal balance");
      if (!sources.has(d.balance))
        sources.set(d.balance, new Set(b.trial.map((l) => l.account)));
      if (d.lines.some((l) => !sources.get(d.balance!)!.has(l.account)))
        throw Error("Journal account missing from trial balance");
    }
  }
}
export function exposureOf(p: Register) {
  let net = 0n,
    gross = 0n,
    corrected = 0n,
    proposed = 0n;
  for (const d of p.items) {
    const amount = BigInt(d.amount);
    if (d.treatment === "Corrected") {
      corrected += abs(amount);
      continue;
    }
    if (d.treatment === "Proposed") proposed += abs(amount);
    net += amount;
    gross += abs(amount);
  }
  return { net, gross, corrected, proposed };
}
export function registerStatus(
  group: Event[],
  byId: Map<string, Event>,
  heads: Map<string, Event[]>,
  approved: Set<string>,
  invalid: Set<string>,
  thresholds: Event[],
  papers: Event[][],
) {
  if (group.length !== 1) return "Conflict";
  const e = group[0],
    p = e.payload;
  if (p.kind !== "register") throw Error("Expected register");
  const linked = new Set(p.items.map((d) => d.paper));
  if (
    p.threshold &&
    (thresholds.length !== 1 || thresholds[0].id !== p.threshold)
  )
    return "Reassess";
  let pending = false;
  for (const id of references(p)) {
    const ref = byId.get(id);
    if (!ref || invalid.has(ref.target)) return "Reassess";
    const versions = heads.get(ref.target);
    if (versions?.length !== 1 || versions[0].id !== id) return "Reassess";
    if (!approved.has(id)) pending = true;
  }
  if (!p.ready) return "Draft";
  if (
    papers
      .flat()
      .some(
        (v) =>
          v.payload.kind === "paper" &&
          v.payload.adjustment !== 0 &&
          !linked.has(v.id),
      )
  )
    return "Reassess";
  return pending
    ? "Pending source review"
    : approved.has(e.id)
      ? "Reviewed"
      : "Awaiting review";
}

// Adjust only the selected immutable trial balance. Never mutate the imported ledger.
export function adjusted(
  p: Register,
  balanceId: string,
  trial: Inputs["trial"],
  lead?: Lead,
) {
  const journals = new Map<string, bigint>();
  for (const d of p.items) {
    if (
      d.balance !== balanceId ||
      d.treatment !== "Corrected" ||
      d.posting !== "Journal"
    )
      continue;
    for (const l of d.lines)
      journals.set(
        l.account,
        (journals.get(l.account) ?? 0n) + BigInt(l.cents),
      );
  }
  const rows = trial.map((r) => {
    const original = BigInt(r.closing),
      change = journals.get(r.account) ?? 0n;
    return {
      account: r.account,
      original,
      change,
      adjusted: original + change,
    };
  });
  const net = rows.reduce((s, r) => s + r.adjusted, 0n);
  const captions =
    lead && lead.balance === balanceId
      ? summarise(
          lead,
          trial.map((r, i) => ({ ...r, closing: String(rows[i].adjusted) })),
        ).captions.map((c) => {
          const change = c.lines.reduce(
            (s, l) => s + (journals.get(l.account) ?? 0n),
            0n,
          );
          return {
            caption: c.caption,
            original: c.current - change,
            change,
            adjusted: c.current,
            prior: c.prior,
            delta: c.delta,
            investigate: c.investigate,
          };
        })
      : [];
  return { rows, net, captions };
}
