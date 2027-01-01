// Run with Node 24. No files, network calls or engagement records.
import assert from "node:assert/strict";
import { bytes, encode } from "../src/bytes.ts";
import { match, type Row, type Doc } from "../src/core.ts";
import { rankInvoices, transactionIndex } from "../src/speed.ts";
function median(fn: () => unknown) {
  fn();
  const times = Array.from({ length: 7 }, () => {
    const start = performance.now();
    fn();
    return performance.now() - start;
  }).sort((a, b) => a - b);
  return Number(times[3].toFixed(2));
}
const measure = (
  operation: string,
  size: number,
  before: () => unknown,
  after: () => unknown,
) => {
  assert.deepEqual(before(), after());
  const baseline = median(before),
    current = median(after);
  console.log(
    JSON.stringify({
      operation,
      size,
      baseline,
      current,
      units: "ms",
      rssMiB: Math.round(process.memoryUsage.rss() / 1048576),
    }),
  );
};
for (const n of [1000, 10000, 100000]) {
  const rows = Array.from(
    { length: n },
    (_, i) =>
      ({
        id: String(i),
        invoice: "AUD-" + i,
        supplier: "Supplier Pty Ltd " + (i % 100),
        description: "Fabricated exercise materials " + (i % 70),
        currency: "AUD",
        cents: 1000 + i,
        line: i + 2,
        date: "2026-06-30",
        source: "synthetic.csv",
      }) as Row,
  );
  const index = transactionIndex(rows);
  measure(
    "repeat search",
    n,
    () =>
      rows.filter((r) =>
        (r.invoice + " " + r.supplier + " " + r.description)
          .toLowerCase()
          .includes("materials 23"),
      ),
    () => index("materials 23"),
  );
  const docs = rows
    .slice(0, n / 10)
    .map((row) => ({ ...row }) as unknown as Doc);
  const rank = rankInvoices(docs);
  measure(
    "revisit invoice",
    docs.length,
    () =>
      docs
        .map((d) => ({ d, ...match(rows[0], d) }))
        .sort((a, b) => b.score - a.score),
    () => rank(rows[0]),
  );
}
const raw = Uint8Array.from({ length: 1048576 }, (_, i) => i % 251);
const encoded = encode(raw);
measure(
  "decode",
  raw.length,
  () => Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0)),
  () => bytes(encoded),
);
