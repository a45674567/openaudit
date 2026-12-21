import { z } from "zod";
import { toCents, type Inputs } from "./balance.ts";
import type { Event } from "./core.ts";

const label = z.string().trim().max(160);
const amount = z.string().regex(/^(0|-?[1-9]\d{0,37})$/);
const text = z.string().trim().max(10000);
const line = z.object({
  account: z.string().min(1).max(128),
  caption: label,
  prior: amount.nullable(),
});
export const leadSchema = z
  .object({
    kind: z.literal("lead"),
    ledger: z.uuid(),
    balance: z.uuid(),
    threshold: z
      .string()
      .regex(/^[1-9]\d{0,37}$/)
      .nullable(),
    source: z.string().trim().max(512),
    lines: z.array(line).min(1).max(10000),
    notes: z
      .array(
        z.object({
          caption: label.min(1),
          explanation: text,
          papers: z.array(z.uuid()).max(100),
        }),
      )
      .max(10000),
    conclusion: text,
    ready: z.boolean(),
    retirement: text,
  })
  .refine((p) => {
    const names = new Set(p.lines.map((l) => l.caption));
    return (
      new Set(p.lines.map((l) => l.account)).size === p.lines.length &&
      new Set(p.notes.map((n) => n.caption)).size === p.notes.length &&
      p.notes.every(
        (n) =>
          names.has(n.caption) && new Set(n.papers).size === n.papers.length,
      ) &&
      p.notes.reduce((s, n) => s + n.papers.length, 0) <= 2000 &&
      p.notes.reduce((s, n) => s + n.explanation.length, 0) <= 500000 &&
      (!p.retirement || p.ready)
    );
  }, "Use unique accounts, captions and supporting papers within each caption. Limit schedules to 2,000 links and 500,000 characters of notes.");
export type Lead = z.infer<typeof leadSchema>;
export type Mapping = Lead["lines"][number];

export function parseMapping(
  rows: string[][],
  trial: Inputs["trial"],
): Mapping[] {
  const headers = (rows[0] ?? []).map((s) => s.trim().toLowerCase());
  const keys = ["account", "caption", "prior"];
  if (headers.length !== 3 || keys.some((k) => !headers.includes(k)))
    throw Error("Expected columns account, caption and prior.");
  const accounts = new Set(trial.map((r) => r.account));
  const lines = rows.slice(1).map((row, i) => {
    const [account, caption, prior] = keys.map(
      (k) => row[headers.indexOf(k)]?.trim() || "",
    );
    if (
      row.length !== 3 ||
      !accounts.delete(account) ||
      !caption ||
      caption.length > 160 ||
      row.includes("[formula]")
    )
      throw Error(
        "Check mapping row " +
          (i + 2) +
          ". Use each trial balance account once, a caption and values only.",
      );
    try {
      return { account, caption, prior: toCents(prior) };
    } catch {
      throw Error(
        "Check prior AUD on row " +
          (i + 2) +
          ". Enter 0 for a zero comparative.",
      );
    }
  });
  if (accounts.size)
    throw Error(
      "Missing comparative for account " + accounts.values().next().value,
    );
  return lines;
}
const abs = (v: bigint) => (v < 0n ? -v : v);
function movement(
  current: bigint,
  prior: bigint | null,
  threshold: bigint | null,
) {
  const delta = prior === null ? null : current - prior;
  // Signed change over the magnitude of the prior amount, rounded half away from zero.
  const bp =
    prior && delta !== null
      ? ((abs(delta) * 10000n + abs(prior) / 2n) / abs(prior)) *
        (delta < 0n ? -1n : 1n)
      : null;
  const flagged =
    delta !== null && threshold !== null && abs(delta) >= threshold;
  return { current, prior, delta, bp, flagged };
}
export function summarise(p: Lead, trial: Inputs["trial"]) {
  const mapping = new Map(p.lines.map((l) => [l.account, l]));
  const threshold = p.threshold === null ? null : BigInt(p.threshold);
  const rows = trial.map(({ account, closing }) => {
    const l = mapping.get(account);
    if (!l) throw Error("Missing trial balance account " + account);
    return {
      account,
      caption: l.caption,
      ...movement(
        BigInt(closing),
        l.prior === null ? null : BigInt(l.prior),
        threshold,
      ),
    };
  });
  if (mapping.size !== rows.length || p.lines.length !== rows.length)
    throw Error("Unexpected trial balance account");
  const groups = new Map<string, typeof rows>();
  for (const row of rows) {
    if (!groups.has(row.caption)) groups.set(row.caption, []);
    groups.get(row.caption)!.push(row);
  }
  function total(items: typeof rows) {
    const current = items.reduce((s, l) => s + l.current, 0n);
    const prior = items.some((l) => l.prior === null)
      ? null
      : items.reduce((s, l) => s + l.prior!, 0n);
    return movement(current, prior, threshold);
  }
  const notes = new Map(p.notes.map((n) => [n.caption, n]));
  const captions = Array.from(groups, ([caption, lines]) => {
    const sum = total(lines);
    const note = notes.get(caption);
    return {
      ...sum,
      caption,
      lines,
      explanation: note?.explanation ?? "",
      papers: note?.papers ?? [],
      investigate: sum.flagged || lines.some((l) => l.flagged),
    };
  });
  const controls = total(rows);
  const gaps = rows.filter((r) => !r.caption || r.prior === null).length;
  const missing = captions.filter((c) => c.investigate && !c.explanation);
  const issue = gaps
    ? "Complete the caption and prior amount for every account."
    : controls.current !== 0n || controls.prior !== 0n
      ? "Current and comparative trial balances must each net to zero."
      : !threshold
        ? "Set a positive movement threshold."
        : !p.source
          ? "Record the source of the comparative amounts."
          : missing.length
            ? "Explain movements for " +
              missing[0].caption +
              " including flagged accounts."
            : !p.conclusion
              ? "Document the schedule conclusion."
              : "";
  return { captions, rows, controls, gaps, issue };
}

export function validateLead(e: Event, byId: Map<string, Event>) {
  const p = e.payload;
  if (p.kind !== "lead") throw Error("Expected lead schedule");
  const balance = byId.get(p.balance),
    ledger = byId.get(p.ledger);
  if (
    balance?.payload.kind !== "balance" ||
    balance.target !== p.ledger ||
    ledger?.payload.kind !== "ledger" ||
    ledger.target !== e.target ||
    e.target === p.ledger
  )
    throw Error("Invalid lead schedule source");
  const report = summarise(p, balance.payload.trial);
  if (p.ready && !p.retirement && report.issue) throw Error(report.issue);
  for (const n of p.notes)
    for (const id of n.papers) {
      const paper = byId.get(id)?.payload;
      if (paper?.kind !== "paper" || !paper.ready)
        throw Error("Invalid schedule workpaper");
    }
}
export function leadStatus(
  group: Event[],
  byId: Map<string, Event>,
  heads: Map<string, Event[]>,
  approved: Set<string>,
  invalid: Set<string>,
) {
  if (group.length !== 1) return "Conflict";
  const e = group[0],
    p = e.payload;
  if (p.kind !== "lead") throw Error("Expected lead schedule");
  const reviewed = approved.has(e.id);
  if (p.retirement) return reviewed ? "Retired" : "Awaiting review";
  const refs = new Set([p.balance, ...p.notes.flatMap((n) => n.papers)]);
  let waiting = false;
  for (const id of refs) {
    const item = byId.get(id);
    if (!item || invalid.has(item.target)) return "Reassess";
    const revisions = heads.get(item.target);
    if (revisions?.length !== 1 || revisions[0].id !== id) return "Reassess";
    if (!approved.has(id)) waiting = true;
    if (
      item.payload.kind === "paper" &&
      item.payload.response &&
      !approved.has(item.payload.response.revision)
    )
      waiting = true;
  }
  return !p.ready
    ? "Draft"
    : waiting
      ? "Pending source review"
      : reviewed
        ? "Reviewed"
        : "Awaiting review";
}
