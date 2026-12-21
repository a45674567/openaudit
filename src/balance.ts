import { z } from "zod";

// Keep cents as strings on disk. Ledger aggregates can exceed JS safe integers.
const cents = z.string().regex(/^(0|-?[1-9]\d{0,37})$/);
const unsigned = cents.refine((v) => !v.startsWith("-"));
const account = z
  .string()
  .min(1)
  .max(128)
  .refine((s) => s === s.trim());
const unique = (rows: { account: string }[]) =>
  new Set(rows.map((r) => r.account)).size === rows.length;
export const trial = z
  .array(z.object({ account, opening: cents, closing: cents }))
  .min(1)
  .max(10000)
  .refine(unique, "Duplicate account");
export const movements = z
  .array(z.object({ account, debit: unsigned, credit: unsigned }))
  .min(1)
  .max(10000)
  .refine(unique, "Duplicate account");
export type Inputs = {
  trial: z.infer<typeof trial>;
  movements: z.infer<typeof movements>;
};
export const balance = z
  .object({
    kind: z.literal("balance"),
    source: z.string().trim().min(1).max(512),
    sourceHash: z.string().regex(/^[0-9a-f]{64}$/),
    ledgerHash: z.string().regex(/^[0-9a-f]{64}$/),
    trial,
    movements,
    investigation: z.string().trim().max(10000),
    conclusion: z.string().trim().min(1).max(10000),
  })
  .refine(
    (p) => !!p.investigation || !compare(p).exceptions,
    "Explain all exceptions before submitting.",
  );

export function toCents(value: string) {
  if (value.length > 64) throw Error("Amount too long.");
  const match = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!match)
    throw Error("Use signed decimal amounts with at most two decimal places.");
  return cents.parse(
    BigInt(match[1] + match[2] + (match[3] || "").padEnd(2, "0")).toString(),
  );
}

export function parseTrial(rows: string[][]) {
  const headers = (rows[0] || []).map((v) => v.trim().toLowerCase());
  const names = ["account", "opening", "closing"];
  if (headers.length !== 3 || names.some((n) => !headers.includes(n)))
    throw Error(
      "Expected exactly three columns — account, opening and closing.",
    );
  const seen = new Set<string>();
  const data = rows.slice(1).map((row, i) => {
    const [account, opening, closing] = names.map(
      (n) => row[headers.indexOf(n)]?.trim() || "",
    );
    const line = "Trial balance row " + (i + 2) + " · ";
    if (
      row.length !== 3 ||
      !account ||
      account.length > 128 ||
      account === "[formula]"
    )
      throw Error(line + "Check account code and column count.");
    if (seen.has(account)) throw Error(line + "Duplicate account " + account);
    seen.add(account);
    try {
      return { account, opening: toCents(opening), closing: toCents(closing) };
    } catch {
      throw Error(
        line +
          "Use signed amounts up to two decimal places. Enter 0 for a zero balance.",
      );
    }
  });
  if (!data.length || data.length > 10000)
    throw Error("Provide 1 to 10,000 unique trial balance accounts.");
  return trial.parse(data);
}

export function ledgerMovements(rows: Record<string, string>[]) {
  if (!rows.length || rows.length > 10000)
    throw Error(
      "Reconciliation requires 1 to 10,000 accepted ledger accounts.",
    );
  return movements.parse(
    rows.map((r) => {
      if (
        !r.account ||
        r.account !== r.account.trim() ||
        r.account.length > 128
      )
        throw Error(
          "Use ledger account codes up to 128 characters with no surrounding spaces.",
        );
      return {
        account: r.account,
        debit: toCents(r.debit),
        credit: toCents(r.credit),
      };
    }),
  );
}

export function compare(input: Inputs) {
  const source = new Map(input.trial.map((r) => [r.account, r]));
  const ledger = new Map(input.movements.map((r) => [r.account, r]));
  let opening = 0n,
    closing = 0n,
    debit = 0n,
    credit = 0n,
    absolute = 0n,
    exceptions = 0,
    missing = 0;
  const rows = Array.from(new Set([...source.keys(), ...ledger.keys()]))
    .sort()
    .map((account) => {
      const tb = source.get(account),
        gl = ledger.get(account);
      const dr = BigInt(gl?.debit ?? 0),
        cr = BigInt(gl?.credit ?? 0);
      debit += dr;
      credit += cr;
      const start = tb ? BigInt(tb.opening) : null,
        end = tb ? BigInt(tb.closing) : null;
      opening += start ?? 0n;
      closing += end ?? 0n;
      const expected = start === null ? null : start + dr - cr;
      const difference =
        end === null || expected === null ? null : end - expected;
      if (difference !== null)
        absolute += difference < 0n ? -difference : difference;
      const exception = difference !== 0n;
      if (exception) exceptions++;
      if (!tb) missing++;
      const status = !tb
        ? "Missing from trial balance"
        : !gl
          ? exception
            ? "Movement without ledger"
            : "No activity"
          : exception
            ? "Difference"
            : "Agrees";
      return {
        account,
        opening: start,
        debit: dr,
        credit: cr,
        expected,
        closing: end,
        difference,
        status,
        exception,
      };
    });
  const controls =
    Number(opening !== 0n) + Number(closing !== 0n) + Number(debit !== credit);
  return {
    rows,
    opening,
    closing,
    debit,
    credit,
    absolute,
    missing,
    exceptions: exceptions + controls,
    controls,
  };
}

export function matchesLedger(
  p: z.infer<typeof balance>,
  ledger: { hash: string; debit: string; credit: string },
) {
  if (ledger.hash !== p.ledgerHash) return false;
  const totals = compare(p);
  return (
    String(totals.debit) === toCents(ledger.debit) &&
    String(totals.credit) === toCents(ledger.credit)
  );
}
