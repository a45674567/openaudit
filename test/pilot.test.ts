import assert from "node:assert/strict";
import test from "node:test";
import {
  bridge,
  paper,
  patterns,
  preset,
  rollover,
  splitInvoices,
} from "../src/pilot.ts";
import { event, uuid, type Doc, type Row } from "../src/core.ts";
import { restore, snapshot } from "../src/archive.ts";
const row = {
  supplier: "Alpha Pty Ltd",
  currency: "AUD",
  invoice: "A/1",
  date: "2026-05-01",
  cents: 12000,
} as Row;
test("supplier group candidates, split and credit reconciliation stay exact", () => {
  const docs = [15000, -3000, 800, 11200].map(
    (cents, i) => ({ ...row, cents, hash: String(i) }) as Doc,
  );
  assert.equal(splitInvoices(row, docs).length, 2);
  assert.deepEqual(bridge(row, docs.slice(0, 2)), {
    total: 12000n,
    difference: 0n,
    credit: true,
  });
  assert.equal(bridge(row, docs.slice(0, 1))?.difference, -3000n);
  assert.equal(bridge(row, [docs[0], docs[0]]), null);
  assert.equal(bridge(row, [{ ...docs[0], currency: "USD" }]), null);
  assert.equal(
    patterns([row, { ...row, supplier: "Alpha", cents: -12000 }]).length,
    3,
  );
});
test("presets refuse ambiguous headers and missing values", () => {
  assert.deepEqual(
    preset("Xero", [
      "InvoiceNumber",
      "ContactName",
      "Total",
      "Date",
      "CurrencyCode",
    ]),
    [1, 0, 2, 3, -1, 4],
  );
  assert.equal(preset("QuickBooks", ["Vendor", "Name"])[0], -1);
  assert.equal(preset("MYOB", ["Inc-Tax Total"])[2], 0);
});
test("rollover creates independent drafts with provenance and no prior conclusions", async () => {
  const id = uuid(),
    by = "Tester",
    target = uuid();
  const eng = event(
    id,
    { kind: "eng", name: "Synthetic", period: "2026" },
    id,
    [],
    by,
  );
  const draft = event(
    id,
    {
      ...paper("Stock", "Inspect"),
      result: "old",
      conclusion: "old",
      adjustment: 100,
      owner: "other",
    },
    target,
    [],
    by,
  );
  const next = rollover([eng, draft], "2027", by);
  assert.notEqual(next[0].eng, id);
  assert.deepEqual(next[1].payload, paper("Stock", "Inspect"));
  assert.deepEqual(
    await restore(new File([await snapshot(next, true)], "test.audit")),
    next,
  );
  assert.throws(
    () => rollover([eng, draft, { ...draft, id: uuid() }], "2027", by),
    /conflicts/,
  );
  assert.throws(() => rollover([eng, draft], "2026", by));
});

import { discoverySize } from "../src/sampling.ts";
test("finite population discovery returns the first sufficient sample including equality", () => {
  assert.equal(discoverySize(100, 1, 95), 95);
  assert.equal(discoverySize(1, 1, 99), 1);
  assert.equal(discoverySize(10, 2, 90), 7);
  assert.equal(discoverySize(10000000, 1, 99), 9900000);
  assert.throws(() => discoverySize(10, 11, 95));
});

import { threads, threadKey } from "../src/pilot.ts";
test("thread status never creates a formal approval or crosses targets", () => {
  const eng = uuid(),
    row = uuid();
  const a = event(eng, { kind: "note", text: "check amount" }, row, [], "A");
  const b = event(eng, { kind: "note", text: "escalated" }, row, [], "B");
  b.extensions = { [threadKey]: { parent: a.id, action: "Escalate" } };
  const c = event(eng, { kind: "note", text: "checked" }, row, [], "A");
  c.extensions = { [threadKey]: { parent: a.id, action: "Clear" } };
  assert.equal(threads([a, b], row)[0].status, "Escalated");
  assert.equal(threads([a, b, c], row)[0].status, "Clearance recorded");
  assert.equal(
    threads([a, b, { ...c, target: uuid() }], row)[0].status,
    "Escalated",
  );
});
