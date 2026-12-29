import { allocationKey, portions } from "../src/settlement.ts";
import { current, type Event } from "../src/core.ts";
import { z } from "zod";

const line = z.strictObject({
  transaction: z.uuid(),
  decision: z.uuid(),
  document: z.uuid(),
  cents: z.string().regex(/^-?[1-9]\d{0,15}$/),
});
const input = z.strictObject({
  sourceSHA256: z.string().regex(/^[a-f0-9]{64}$/),
  lines: z.array(line).min(1),
});
type Entry = z.infer<typeof line>;
const key = (l: Entry) => l.transaction + "/" + l.decision + "/" + l.document;

// Only confirmed matches participate. A changed revision requires a new schedule.
export function schedule(
  events: Event[],
  sourceSHA256: string,
  proposal?: unknown,
) {
  const { rows, docs, state } = current(events);
  const documents = new Map(docs.map((d) => [d.id, d]));
  const uses = new Map<string, number>();
  const matched = rows.filter((r) => {
    const s = state(r.id);
    if (s.status === "Conflict")
      throw Error("Resolve transaction conflicts first");
    return s.decision?.status === "Matched";
  });
  if (!matched.length) throw Error("No matched transactions");
  const lines: Entry[] = [];
  const expected = new Set<string>(),
    explicit = new Set<string>();
  for (const row of matched) {
    const { decision, versions } = state(row.id);
    if (!decision?.links.length || row.currency !== "AUD" || !row.cents)
      throw Error("Require nonzero AUD transactions with linked evidence");
    const amounts = portions(versions[0], documents);
    if (versions[0].extensions?.[allocationKey]) explicit.add(versions[0].id);
    for (const { doc, cents } of amounts) {
      const d = documents.get(doc);
      if (!d || d.currency !== row.currency || !d.cents)
        throw Error("Missing evidence amount or incompatible currency");
      const entry = {
        transaction: row.id,
        decision: versions[0].id,
        document: doc,
        cents: String(cents),
      };
      if (expected.has(key(entry))) throw Error("Duplicate link");
      expected.add(key(entry));
      uses.set(d.hash, 1 + (uses.get(d.hash) ?? 0));
      lines.push(entry);
    }
  }
  // Repeated copies of the same PDF share one capacity. Require explicit splits.
  if (proposal === undefined)
    return {
      sourceSHA256,
      lines: lines.map((l) =>
        explicit.has(l.decision) ||
        uses.get(documents.get(l.document)!.hash) === 1
          ? l
          : { ...l, cents: "" },
      ),
    };
  const supplied = input.parse(proposal);
  if (supplied.sourceSHA256 !== sourceSHA256)
    throw Error("Schedule belongs to another snapshot");
  const applied = new Map<string, bigint>();
  const capacity = new Map<string, { amount: bigint; used: bigint }>();
  for (const entry of supplied.lines) {
    if (!expected.delete(key(entry)))
      throw Error("Duplicate, stale or unknown allocation");
    const doc = documents.get(entry.document)!;
    const cents = BigInt(entry.cents),
      amount = BigInt(doc.cents);
    const account = capacity.get(doc.hash) ?? { amount, used: 0n };
    if (account.amount !== amount)
      throw Error("Conflicting totals for the same PDF");
    if (amount < 0n !== cents < 0n)
      throw Error("Allocation sign must match the document");
    account.used += cents;
    if (amount > 0n ? account.used > amount : account.used < amount)
      throw Error("Document amount exceeded");
    capacity.set(doc.hash, account);
    applied.set(
      entry.transaction,
      (applied.get(entry.transaction) ?? 0n) + cents,
    );
  }
  if (expected.size) throw Error("Missing allocations");
  const transactions = matched.map((row) => {
    const total = applied.get(row.id)!;
    if (total !== BigInt(row.cents))
      throw Error("Unreconciled transaction " + row.id);
    return { transaction: row.id, cents: String(total) };
  });
  return {
    sourceSHA256,
    excludedTransactions: rows.length - matched.length,
    transactions,
    documents: [...capacity].map(([sha256, d]) => ({
      sha256,
      usedCents: String(d.used),
      remainingCents: String(d.amount - d.used),
    })),
    lines: supplied.lines,
  };
}
