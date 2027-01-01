import { test } from "node:test";
import assert from "node:assert/strict";
import { bytes, encode } from "../src/bytes.ts";
import { transactionIndex, rankInvoices } from "../src/speed.ts";
import { match, type Row, type Doc } from "../src/core.ts";

test("binary conversion round trips across base64 groups and large attachments", () => {
  for (const n of [0, 1, 2, 3, 8191, 32768, 65537, 1048577]) {
    const raw = Uint8Array.from({ length: n }, (_, i) => i % 251);
    const s = Buffer.from(raw).toString("base64");
    assert.equal(encode(raw), s);
    assert.deepEqual(bytes(s), raw);
  }
  assert.throws(() => bytes("!!!"));
});

test("transaction search retains field order and exact ranking including ties", () => {
  const rows = Array.from(
    { length: 250 },
    (_, i) =>
      ({
        id: String(i),
        invoice: "A-" + i,
        supplier: "Arden & Co",
        description: "Stock",
        currency: "AUD",
        cents: 300,
        date: "2025-01-01",
      }) as Row,
  );
  const index = transactionIndex(rows);
  for (const q of ["", "Stock", "-1 arden", "& co s", "OTHER"])
    assert.deepEqual(
      index(q),
      rows.filter((r) =>
        [r.invoice, r.supplier, r.description]
          .join(" ")
          .toLowerCase()
          .includes(q.toLowerCase()),
      ),
    );
  const docs = rows.map(
    (r, i) =>
      ({ ...r, supplier: i % 2 ? "Other" : "Arden & Co" }) as unknown as Doc,
  );
  const rank = rankInvoices(docs);
  for (const row of rows.slice(0, 12))
    assert.deepEqual(
      rank(row),
      docs
        .map((d) => ({ d, ...match(row, d) }))
        .sort((a, b) => b.score - a.score),
    );
  const changed = { ...rows[0], invoice: "new" };
  assert.deepEqual(
    rank(changed),
    docs
      .map((d) => ({ d, ...match(changed, d) }))
      .sort((a, b) => b.score - a.score),
  );
});
