import { z } from "zod";
import { toCents } from "./balance.ts";
import { hash } from "./bytes.ts";
import type { Comparison } from "./continuity.ts";
import { decimal } from "./core.ts";

const field = (length: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(length)
    .refine((s) => !/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/.test(s));
const change = z.strictObject({
  reference: field(60),
  type: z.enum(["Restatement", "Reclassification"]),
  reason: field(1500),
  evidence: field(500),
  lines: z
    .array(z.strictObject({ account: field(128), amount: field(64) }))
    .max(10000),
  effects: z.array(z.int().nonnegative()).max(30000),
});
const changes = z.array(change).max(500);
const schedule = z.strictObject({
  format: z.literal("OpenAudit comparative adjustments 1"),
  current: z.uuid(),
  prior: z.uuid(),
  snapshot: z.string().regex(/^[0-9a-f]{64}$/),
  comparison: z.string().regex(/^[0-9a-f]{64}$/),
  changes,
});
export type Change = z.infer<typeof change>;
export type Row = Comparison["rows"][number];
export const needsExplanation = (row: Row) =>
  row.status !== "Agreed" &&
  (row.kind === "Statement" || row.status !== "Amount changed");

type Posted = { restated: bigint; reclassified: bigint; references: string[] };
export function reconcile(data: Comparison, input: Change[]) {
  const parsed = changes.safeParse(input);
  if (!parsed.success)
    throw Error(
      "Supply a reference, reason, evidence and valid lines for each change. Use at most 500 changes.",
    );
  const entries = parsed.data;
  const accountsByCode = new Map<string, Posted>();
  for (const r of data.rows)
    if (r.kind === "Account") {
      if (accountsByCode.has(r.label))
        throw Error("Duplicate account code in the comparison.");
      accountsByCode.set(r.label, {
        restated: 0n,
        reclassified: 0n,
        references: [],
      });
    }
  const links = new Map<number, string[]>(),
    seen = new Set<string>();
  let postings = 0;
  for (const entry of entries) {
    const id = entry.reference.normalize("NFKC").toLowerCase();
    if (seen.has(id)) throw Error("Use a different reference for each change.");
    seen.add(id);
    postings += entry.lines.length + entry.effects.length;
    if (postings > 50000)
      throw Error("Limit the schedule to 50,000 postings and references.");
    if (
      !entry.lines.length &&
      (entry.type !== "Reclassification" || !entry.effects.length)
    )
      throw Error(
        "Supply a balanced journal or identify the presentation change.",
      );
    const codes = new Set<string>();
    let net = 0n;
    for (const line of entry.lines) {
      const p = accountsByCode.get(line.account);
      if (!p || codes.has(line.account))
        throw Error("Use each existing account only once in a change.");
      codes.add(line.account);
      let amount: bigint;
      try {
        amount = BigInt(toCents(line.amount));
      } catch {
        throw Error("Enter signed AUD with at most two decimal places.");
      }
      if (amount === 0n) throw Error("Omit zero postings.");
      net += amount;
      if (entry.type === "Restatement") p.restated += amount;
      else p.reclassified += amount;
      p.references.push(entry.reference);
    }
    if (net !== 0n)
      throw Error(
        "Each journal must balance. Signed difference " +
          decimal(net) +
          " AUD.",
      );
    if (new Set(entry.effects).size !== entry.effects.length)
      throw Error("Duplicate explanation link.");
    for (const i of entry.effects) {
      if (!data.rows[i] || !needsExplanation(data.rows[i]))
        throw Error(
          "Select an outstanding presentation or mapping difference.",
        );
      const refs = links.get(i) ?? [];
      refs.push(entry.reference);
      links.set(i, refs);
    }
  }
  const effects = data.rows.flatMap((row, index) =>
    needsExplanation(row)
      ? [{ row, index, references: links.get(index) ?? [] }]
      : [],
  );
  const accounts = data.rows.flatMap((r, i) => {
    if (r.kind !== "Account") return [];
    const p = accountsByCode.get(r.label)!;
    const previous = r.previous?.amount ?? null,
      comparative = r.comparative?.amount ?? null;
    const explanations = links.get(i) ?? [];
    // Preserve the actual missing value. Assume a zero only in the
    // reconciliation arithmetic after explicit assessment of the absence.
    const missing =
      (previous === null || comparative === null) && !explanations.length;
    const adjusted = missing
      ? null
      : BigInt(toCents(previous ?? "0")) + p.restated + p.reclassified;
    const residual =
      adjusted === null ? null : BigInt(toCents(comparative ?? "0")) - adjusted;
    return [
      {
        account: r.label,
        previous,
        comparative,
        restated: decimal(p.restated),
        reclassified: decimal(p.reclassified),
        adjusted: adjusted === null ? null : decimal(adjusted),
        residual: residual === null ? null : decimal(residual),
        references: p.references,
        explanations,
        open: residual !== 0n || (needsExplanation(r) && !explanations.length),
      },
    ];
  });
  const openAccounts = accounts.filter((a) => a.open).length;
  const openStatements = effects.filter(
    (e) => e.row.kind === "Statement" && !e.references.length,
  ).length;
  return {
    entries,
    accounts,
    effects,
    openAccounts,
    openStatements,
    open: openAccounts + openStatements,
  };
}

// Bind row indexes to their exact comparison and the prior file bytes.
// Renaming a file is harmless. A different source requires a fresh schedule.
async function fingerprint(data: Comparison) {
  const { current, prior, fileHash, link, rows, unit } = data;
  return hash(
    new TextEncoder().encode(
      JSON.stringify({ current, prior, fileHash, link, rows, unit }),
    ),
  );
}
const limit = 10000000;
export async function saveSchedule(data: Comparison, entries: Change[]) {
  const { entries: checked } = reconcile(data, entries);
  const text = JSON.stringify(
    {
      format: schedule.shape.format.value,
      current: data.current.report,
      prior: data.prior.report,
      snapshot: data.fileHash,
      comparison: await fingerprint(data),
      changes: checked,
    },
    null,
    2,
  );
  if (new TextEncoder().encode(text).length > limit)
    throw Error("Schedule exceeds 10 MB.");
  return text;
}
export async function readSchedule(data: Comparison, file: File) {
  if (file.size > limit) throw Error("Schedule exceeds 10 MB.");
  let raw;
  try {
    raw = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(
        await file.arrayBuffer(),
      ),
    );
  } catch {
    throw Error("Choose a UTF-8 comparative adjustments JSON file.");
  }
  const result = schedule.safeParse(raw);
  if (!result.success)
    throw Error("Choose an OpenAudit comparative adjustments file.");
  const s = result.data;
  if (
    s.current !== data.current.report ||
    s.prior !== data.prior.report ||
    s.snapshot !== data.fileHash ||
    s.comparison !== (await fingerprint(data))
  )
    throw Error(
      "This schedule belongs to a different comparison. Check both reporting revisions and the prior file.",
    );
  return reconcile(data, s.changes).entries;
}
