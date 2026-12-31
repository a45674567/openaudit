import { test } from "node:test";
import assert from "node:assert/strict";
import { uuid } from "../src/core.ts";
import {
  reconcile,
  saveSchedule,
  readSchedule,
  type Change,
} from "../src/restatement.ts";
import type { Comparison } from "../src/continuity.ts";

function sample(): Comparison {
  const source = (period: string) => ({
    period,
    entity: "Training",
    report: uuid(),
    engagement: uuid(),
    source: [uuid(), uuid()],
    sourceHash: "a".repeat(64),
  });
  const point = (amount: string) => ({
    amount,
    note: 1,
    line: null,
    mapping: { caption: "Assets", section: "Cash" },
  });
  const account = (
    label: string,
    previous: string,
    comparative: string,
    difference: string,
  ) => ({
    kind: "Account" as const,
    group: "Signed balance",
    label,
    status: "Amount changed",
    previous: point(previous),
    comparative: point(comparative),
    difference,
  });
  return {
    scope: "Synthetic annual comparison only",
    unit: "AUD",
    link: "Entity name only",
    current: source("2026-06-30"),
    prior: source("2025-06-30"),
    file: "prior.audit",
    fileHash: "c".repeat(64),
    exceptions: 3,
    rows: [
      account("001", "90071992547409.92", "90071992547409.95", "0.03"),
      account("002", "-90071992547409.92", "-90071992547409.95", "-0.03"),
      {
        ...account(
          "Total assets",
          "90071992547409.92",
          "90071992547409.95",
          "0.03",
        ),
        kind: "Statement",
        group: "Financial position · Total",
      },
    ],
  };
}
function change(amount = "0.03"): Change {
  return {
    reference: "J1",
    type: "Restatement",
    reason: "Correct prior recognition",
    evidence: "Working paper 8",
    lines: [
      { account: "001", amount },
      { account: "002", amount: "-" + amount },
    ],
    effects: [2],
  };
}
test("restatements and reclassifications reconcile each account in cents without summing repeated statement effects", () => {
  const data = sample(),
    original = structuredClone(data);
  const first = change("0.01"),
    second = {
      ...change("0.02"),
      reference: "J2",
      type: "Reclassification" as const,
    };
  assert.equal(reconcile(data, []).open, 3);
  const partial = reconcile(data, [first]);
  assert.equal(partial.open, 2);
  assert.deepEqual(
    partial.accounts.map((v) => v.residual),
    ["0.02", "-0.02"],
  );
  const done = reconcile(data, [first, second]);
  assert.equal(done.open, 0);
  assert.equal(done.accounts[0].adjusted, "90071992547409.95");
  assert.equal(done.accounts[1].reclassified, "-0.02");
  assert.deepEqual(done.effects[0].references, ["J1", "J2"]);
  assert.deepEqual(data, original);
  assert.equal(reconcile(data, [{ ...change(), effects: [] }]).open, 1);
  assert.equal(reconcile(data, [change("0.04")]).open, 2);
});
test("unbalanced or ambiguous changes cannot offset one another or be counted twice", () => {
  const data = sample();
  const bad = change();
  bad.lines[1].amount = "-0.02";
  assert.throws(
    () =>
      reconcile(data, [
        bad,
        {
          ...bad,
          reference: "J2",
          lines: bad.lines.map((l) => ({
            ...l,
            amount: l.amount.startsWith("-")
              ? l.amount.slice(1)
              : "-" + l.amount,
          })),
        },
      ]),
    /balance/i,
  );
  for (const value of ["0", "0.001", "1e-2", "Infinity", ""]) {
    const entry = change(value);
    assert.throws(() => reconcile(data, [entry]));
  }
  for (const patch of [
    { reason: " " },
    { evidence: "" },
    { effects: [2, 2] },
    { effects: [0] },
    { effects: [3] },
    { lines: [] },
    {
      lines: [
        { account: "001", amount: "1" },
        { account: "001", amount: "-1" },
      ],
    },
    {
      lines: [
        { account: "1", amount: "1" },
        { account: "002", amount: "-1" },
      ],
    },
  ]) {
    assert.throws(() => reconcile(data, [{ ...change(), ...patch }]));
  }
  assert.throws(
    () => reconcile(data, [change(), { ...change(), reference: " j1 " }]),
    /reference/i,
  );
});
test("missing accounts and mapping changes need explicit assessment even if the net amount is zero", () => {
  const data = sample(),
    a = data.rows[0],
    b = data.rows[1];
  a.previous = null;
  a.comparative!.amount = "0.03";
  a.difference = null;
  a.status = "Current only";
  b.previous!.mapping!.caption = "Other";
  b.status = "Amount and mapping changed";
  const pending = reconcile(data, [change()]);
  assert.equal(pending.open, 2);
  assert.equal(pending.accounts[0].previous, null);
  assert.equal(pending.accounts[0].residual, null);
  assert.equal(reconcile(data, [{ ...change(), effects: [0, 1, 2] }]).open, 0);
  assert.equal(
    reconcile(data, [
      { ...change(), type: "Reclassification", effects: [0, 1, 2], lines: [] },
    ]).open,
    2,
  );
});
test("resume binds a local draft to the exact two reports, rows and prior file, and recomputes the residuals", async () => {
  const data = sample();
  const save = await saveSchedule(data, [change()]);
  const file = (text: string) => new File([text], "schedule.json");
  assert.deepEqual(await readSchedule(data, file(save)), [change()]);
  assert.deepEqual(
    await readSchedule({ ...data, file: "renamed.audit" }, file(save)),
    [change()],
  );
  for (const alter of [
    (d: Comparison) => (d.current.report = uuid()),
    (d: Comparison) => (d.prior.report = uuid()),
    (d: Comparison) => (d.fileHash = "b".repeat(64)),
    (d: Comparison) => d.rows.reverse(),
    (d: Comparison) => (d.current.source[0] = uuid()),
  ]) {
    const changed = structuredClone(data);
    alter(changed);
    await assert.rejects(readSchedule(changed, file(save)), /comparison/i);
  }
  const parsed = JSON.parse(save);
  await assert.rejects(
    readSchedule(data, file(JSON.stringify({ ...parsed, open: 0 }))),
  );
  parsed.changes[0].lines[0].amount = "100.00";
  await assert.rejects(
    readSchedule(data, file(JSON.stringify(parsed))),
    /balance/i,
  );
  await assert.rejects(readSchedule(data, file("not JSON")));
});

test("the workbook preserves exact decimal text, codes and literal references, with separate presentation and posting rows", async () => {
  const { scheduleWorkbook } = await import("../src/restatement-export.ts");
  const { default: Excel } = await import("exceljs");
  const entry = change();
  entry.evidence = "=2+2";
  const book = new Excel.Workbook();
  await book.xlsx.load(await scheduleWorkbook(sample(), [entry]));
  const accounts = book.getWorksheet("Account reconciliation")!;
  assert.deepEqual(accounts.getRow(2).values.slice(1, 9), [
    "001",
    "90071992547409.92",
    "0.03",
    "0.00",
    "90071992547409.95",
    "90071992547409.95",
    "0.00",
    "Reconciled",
  ]);
  assert.equal(book.getWorksheet("Adjustments")!.getCell("D2").value, "=2+2");
  assert.equal(book.getWorksheet("Postings")!.rowCount, 3);
  assert.equal(book.getWorksheet("Presentation")!.getCell("H2").value, "J1");
});
