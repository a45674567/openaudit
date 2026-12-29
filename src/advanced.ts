import { z } from "zod";
import { date, norm, type Row } from "./core.ts";

export const journalRules = z.strictObject({
  largeAUD: z
    .string()
    .regex(/^(0|[1-9]\d{0,14})(\.\d{1,2})?$/)
    .refine((s) => Number(s) > 0),
  userJournals: z.int().min(1).max(10000),
  closingDays: z.int().min(1).max(28),
  minSignals: z.int().min(1).max(3),
  rarePair: z.int().min(1).max(10000),
  side: z.enum(["debit", "credit", "both"]),
});
export type JournalRules = z.infer<typeof journalRules>;
export const defaults: JournalRules = {
  largeAUD: "10000",
  userJournals: 1,
  closingDays: 3,
  minSignals: 2,
  rarePair: 1,
  side: "debit",
};
export const method = "journal-indicators-1";

export function benford(counts: number[]) {
  if (
    counts.length !== 9 ||
    counts.some((n) => !Number.isSafeInteger(n) || n < 0)
  )
    throw Error("Expected counts for digits 1–9.");
  const total = counts.reduce((a, b) => a + b, 0);
  const digits = counts.map((count, i) => {
    const expected = Math.log10(1 + 1 / (i + 1));
    const observed = total ? count / total : null;
    return {
      digit: i + 1,
      count,
      observed,
      expected,
      delta: observed === null ? null : observed - expected,
    };
  });
  return {
    total,
    digits,
    mad: total ? digits.reduce((v, d) => v + Math.abs(d.delta!), 0) / 9 : null,
  };
}

const duplicateRules = z.strictObject({
  days: z.int().min(0).max(366),
  similarity: z.int().min(60).max(100),
});
export type DuplicateRules = z.infer<typeof duplicateRules>;
export const duplicateDefaults: DuplicateRules = { days: 14, similarity: 80 };

// Banded Levenshtein. Compare integer products so a rounded display can never admit a pair.
function distance(a: string, b: string, threshold: number) {
  const length = Math.max(a.length, b.length),
    limit = Math.floor((length * (100 - threshold)) / 100);
  if (a === b) return 0;
  if (!limit || Math.abs(a.length - b.length) > limit) return null;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i),
    next = new Array<number>(b.length + 1);
  for (let i = 1; i <= a.length; i++) {
    const start = Math.max(1, i - limit),
      stop = Math.min(b.length, i + limit);
    next[start - 1] = start === 1 ? i : limit + 1;
    let best = limit + 1;
    for (let j = start; j <= stop; j++) {
      next[j] = Math.min(
        prev[j] + 1,
        next[j - 1] + 1,
        prev[j - 1] + Number(a[i - 1] !== b[j - 1]),
      );
      best = Math.min(best, next[j]);
    }
    if (best > limit) return null;
    if (stop < b.length) next[stop + 1] = limit + 1;
    [prev, next] = [next, prev];
  }
  return prev[b.length] <= limit ? prev[b.length] : null;
}

export function similarPayments(rows: Row[], input: DuplicateRules) {
  const rules = duplicateRules.parse(input);
  const excluded = {
    nonPositive: 0,
    missingDateOrCurrency: 0,
    identifierLength: 0,
  };
  const eligible = rows
    .flatMap((r) => {
      if (r.cents <= 0) {
        excluded.nonPositive++;
        return [];
      }
      const day = date(r.date);
      if (!day || !r.currency.trim()) {
        excluded.missingDateOrCurrency++;
        return [];
      }
      const supplier = norm(r.supplier),
        invoice = norm(r.invoice);
      if ([supplier, invoice].some((v) => v.length < 3 || v.length > 64)) {
        excluded.identifierLength++;
        return [];
      }
      return [{ r, day: Date.parse(day) / 86400000, supplier, invoice }];
    })
    .sort(
      (a, b) =>
        a.r.cents - b.r.cents ||
        compare(a.r.currency, b.r.currency) ||
        a.day - b.day ||
        compare(a.r.id, b.r.id),
    );
  function compare(a: string, b: string) {
    return a < b ? -1 : a > b ? 1 : 0;
  }
  let candidates = 0,
    compared = 0,
    exact = 0,
    start = 0;
  const pairs: {
    left: string;
    right: string;
    days: number;
    supplierEdits: number;
    invoiceEdits: number;
  }[] = [];
  for (const [i, a] of eligible.entries()) {
    while (
      start < i &&
      (eligible[start].r.cents !== a.r.cents ||
        eligible[start].r.currency !== a.r.currency ||
        a.day - eligible[start].day > rules.days)
    )
      start++;
    candidates += i - start;
    for (let j = start; j < i && compared < 25000 && pairs.length < 2000; j++) {
      compared++;
      const b = eligible[j];
      if (a.supplier === b.supplier && a.invoice === b.invoice) {
        exact++;
        continue;
      }
      const supplierEdits = distance(a.supplier, b.supplier, rules.similarity);
      if (supplierEdits === null) continue;
      const invoiceEdits = distance(a.invoice, b.invoice, rules.similarity);
      if (invoiceEdits !== null)
        pairs.push({
          left: b.r.id,
          right: a.r.id,
          days: a.day - b.day,
          supplierEdits,
          invoiceEdits,
        });
    }
  }
  return {
    method: "payment-similarity-1",
    rules,
    population: rows.length,
    eligible: eligible.length,
    excluded,
    candidates,
    compared,
    exact,
    unexamined: candidates - compared,
    pairs,
  };
}
