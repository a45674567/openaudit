import assert from "node:assert/strict";
import test from "node:test";
import {
  defaults,
  duplicateDefaults,
  journalRules,
  benford,
  similarPayments,
} from "../src/advanced.ts";
import type { Row } from "../src/core.ts";

test("journal profiles accept only defined controls and fixed-point AUD", () => {
  for (const change of [
    { largeAUD: "0.00" },
    { largeAUD: "-1" },
    { largeAUD: "1.234" },
    { largeAUD: "1e2" },
    { largeAUD: "1 OR true" },
    { sql: "SELECT 1" },
    { side: "dr" },
    { userJournals: 1.2 },
    { closingDays: 29 },
    { minSignals: 0 },
    { rarePair: null },
  ]) {
    assert.equal(
      journalRules.safeParse({ ...defaults, ...change }).success,
      false,
    );
  }
  assert.equal(
    journalRules.parse({ ...defaults, largeAUD: "0.01" }).largeAUD,
    "0.01",
  );
});
test("Benford frequencies, signed gaps and MAD use unrounded proportions", () => {
  const empty = benford(Array(9).fill(0));
  assert.equal(empty.mad, null);
  assert.ok(empty.digits.every((d) => d.observed === null && d.delta === null));
  const b = benford([2, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(b.total, 2);
  assert.equal(b.digits[0].observed, 1);
  assert.ok(Math.abs(b.mad! - (2 * (1 - Math.log10(2))) / 9) < 1e-12);
  assert.ok(Math.abs(b.digits.reduce((v, d) => v + d.expected, 0) - 1) < 1e-12);
  assert.throws(() => benford([1]));
});
function row(id: string, changes: Partial<Row> = {}): Row {
  return {
    id,
    invoice: "ZX123",
    supplier: "Apex Works",
    currency: "AUD",
    date: "2026-05-01",
    cents: 401,
    line: 1,
    description: "",
    source: "payments",
    ...changes,
  };
}
test("fuzzy payments respect both edit distances, date, currency and positive amount", () => {
  const a = row("1"),
    b = row("2", {
      invoice: "ZX-124",
      supplier: "Apex Work",
      date: "2026-05-15",
    });
  const scan = (other: Row) => similarPayments([other, a], duplicateDefaults);
  assert.deepEqual(scan(b).pairs, [
    { left: "1", right: "2", days: 14, supplierEdits: 1, invoiceEdits: 1 },
  ]);
  assert.equal(scan(row("2", { invoice: "ZX-123" })).exact, 1);
  for (const change of [
    { date: "2026-05-16" },
    { date: "2026-02-29" },
    { cents: 402 },
    { cents: -401 },
    { currency: "USD" },
    { invoice: "ZX555" },
    { supplier: "Another" },
    { supplier: "A" },
    { supplier: "a".repeat(65) },
  ])
    assert.equal(scan({ ...b, ...change }).pairs.length, 0);
  assert.equal(
    similarPayments([a, b], { days: 14, similarity: 81 }).pairs.length,
    0,
  );
  assert.throws(() => similarPayments([], { days: -1, similarity: 0 }));
});
test("payment comparisons are order stable and disclose both limits", () => {
  const rows = Array.from({ length: 230 }, (_, i) => row(String(i)));
  const exact = similarPayments(rows, duplicateDefaults);
  assert.equal(exact.compared, 25000);
  assert.equal(exact.unexamined, (230 * 229) / 2 - 25000);
  rows.forEach((r, i) => (r.invoice = "Serial0000" + i));
  const capped = similarPayments(rows, duplicateDefaults);
  assert.equal(capped.pairs.length, 2000);
  assert.ok(capped.unexamined > 0);
  assert.deepEqual(similarPayments(rows.reverse(), duplicateDefaults), capped);
});
