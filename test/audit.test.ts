import test from "node:test";
import assert from "node:assert/strict";
import { levels, readiness, draw } from "../src/audit.ts";
import { event, uuid } from "../src/core.ts";
import { restore, snapshot } from "../src/archive.ts";

test("rounds half up and computes performance materiality from the saved overall", () => {
  assert.deepEqual(levels(10050, 100, 7500), { overall: 101, performance: 76 });
});
test("reproducible selections with positive monetary unit boundaries", async () => {
  const rows = [10, 1, 300000, 0].map((cents) => ({
    id: uuid(),
    cents,
    currency: "AUD",
    line: 1,
    source: "f",
    date: "",
    supplier: "",
    description: "",
    invoice: "",
  }));
  const seed = uuid();
  for (const method of ["Random", "Systematic", "Stratified"] as const) {
    const a = await draw(rows, method, 3, seed);
    assert.equal(new Set(a.selected).size, 3);
    assert.deepEqual(await draw([...rows].reverse(), method, 3, seed), a);
    if (method === "Stratified") assert(a.selected.includes(rows[2].id));
  }
  await assert.rejects(draw(rows, "Monetary unit", 2, seed), /positive/);
  const x = await draw(rows.slice(0, 3), "Monetary unit", 3, seed);
  assert(x.selected.filter((i) => i === rows[2].id).length >= 2);
});
test("a change to evidence triggers workpaper reassessment after package restore", async () => {
  const eng = uuid(),
    row = uuid(),
    target = uuid();
  const d = event(
    eng,
    {
      kind: "decision",
      value: { status: "Exception", links: [], reason: "missing" },
    },
    row,
    [],
    "A",
  );
  const p = event(
    eng,
    {
      kind: "paper",
      title: "Expenses",
      standard: "ASA 500",
      owner: "A",
      risk: "overstatement",
      assertion: "Occurrence",
      assessment: "High",
      procedure: "inspect",
      result: "missing",
      conclusion: "exception",
      adjustment: -100,
      corrected: false,
      ready: true,
      evidence: [{ row, revision: d.id }],
    },
    target,
    [],
    "A",
  );
  const events = [
    event(eng, { kind: "eng", name: "client", period: "26" }, eng, [], "A"),
    event(
      eng,
      {
        kind: "row",
        value: {
          source: "csv",
          line: 1,
          currency: "AUD",
          supplier: "Example",
          date: "",
          invoice: "",
          cents: 100,
          description: "",
        },
      },
      row,
      [],
      "A",
    ),
    d,
    p,
    event(
      eng,
      { kind: "review", revision: p.id, text: "checked" },
      target,
      [],
      "B",
    ),
  ];
  const restored = await restore(new File([await snapshot(events)], "x.audit"));
  assert.equal(readiness(restored).reviewed, 1);
  const changed = readiness([
    ...restored,
    event(eng, d.payload, row, [d.id], "A"),
  ]);
  assert(changed.invalid.has(target));
  assert.equal(changed.reviewed, 0);
  assert.equal(changed.net, -100n);
});
