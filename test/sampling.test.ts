import test from "node:test";
import assert from "node:assert/strict";
import {
  draw,
  project,
  verifySample,
  validateEvaluation,
} from "../src/sampling.ts";
import { event, uuid, type Row, type Event } from "../src/core.ts";
import { readiness, type Item } from "../src/audit.ts";
import { snapshot, restore } from "../src/archive.ts";
const population = (amounts: number[]) =>
  amounts.map((cents, i) => ({
    id: uuid(),
    supplier: "Company",
    invoice: String(i),
    date: "2026-06-01",
    description: "",
    source: "ledger",
    line: i + 2,
    currency: "AUD",
    cents,
  }));
function estimate(
  rows: Row[],
  method: Item<"sample">["method"],
  indices: number[],
  audited: number[],
  tolerance: number,
) {
  const selected = indices.map((i) => rows[i].id);
  return project(
    rows,
    {
      kind: "sample",
      size: indices.length,
      count: rows.length,
      method,
      selected,
      seed: uuid(),
      rationale: "test",
      population: "0".repeat(64),
    },
    [...new Set(selected)].map((row, i) => ({
      row,
      audited: audited[i],
      finding: "test",
    })),
    tolerance,
  );
}
test("Equal-probability expansion retains both signs and compares before rounding", () => {
  for (const method of ["Random", "Systematic"] as const) {
    const r = estimate(population([10, -5, 0]), method, [0, 1], [9, -4], 3);
    assert.deepEqual(
      [
        r.observed,
        r.observedAbsolute,
        r.over,
        r.under,
        r.gross,
        r.net,
        r.atLimit,
      ],
      [0n, 2n, 2n, 2n, 3n, 0n, true],
    );
    const small = estimate(
      population([10, -5, 0]),
      method,
      [0, 1],
      [10, -4],
      2,
    );
    assert.equal(small.net, -2n);
    assert.equal(small.atLimit, false);
  }
});
test("Strata use separate expansion factors including negative AUD 1,000 boundary", () => {
  const r = estimate(
    population([10, 12, 14, -100000, 150000]),
    "Stratified",
    [1, 3],
    [10, -99999],
    9,
  );
  assert.deepEqual(
    [r.net, r.gross, r.over, r.under, r.atLimit],
    [4n, 8n, 6n, 2n, false],
  );
  assert.throws(
    () =>
      estimate(population([10, 12, 150000]), "Stratified", [0, 1], [10, 12], 1),
    /stratum/,
  );
});
test("Monetary unit sampling counts repeated hits only in the estimate", () => {
  const r = estimate(
    population([800, 100, 100]),
    "Monetary unit",
    [0, 0, 1],
    [720, 104],
    80,
  );
  // Two hits at 10% overstatement, one at 4% understatement, times 1000/3.
  assert.deepEqual(
    [
      r.observed,
      r.observedAbsolute,
      r.net,
      r.gross,
      r.over,
      r.under,
      r.atLimit,
    ],
    [76n, 84n, 53n, 80n, 67n, 13n, true],
  );
  assert.equal(r.lines[0].count, 2);
  assert.throws(
    () => estimate(population([0, 200]), "Monetary unit", [1], [150], 8),
    /population/,
  );
  const big = Number.MAX_SAFE_INTEGER;
  assert.equal(
    estimate(population([big, big]), "Monetary unit", [0], [-big], 1).net,
    4n * BigInt(big),
  );
});
async function fixture() {
  const eng = uuid(),
    rows = population([100, 200, 300]);
  const root = event(
    eng,
    { kind: "eng", name: "Client", period: "2026" },
    eng,
    [],
    "A",
  );
  const members = rows.map(({ id, ...value }) =>
    event(eng, { kind: "row", value }, id, [], "A"),
  );
  const sample: Item<"sample"> = {
    kind: "sample",
    ...(await draw(rows, "Random", 1, uuid())),
    rationale: "Random selection",
  };
  const source = event(eng, sample, uuid(), [], "A");
  const row = rows.find((r) => r.id === sample.selected[0])!;
  const evidence = event(
    eng,
    {
      kind: "decision",
      value: { status: "Matched", reason: "Agreed", links: [] },
    },
    row.id,
    [],
    "A",
  );
  const approval = (e: Event, by = "B") =>
    event(
      eng,
      { kind: "review", revision: e.id, text: "Checked" },
      e.target,
      [],
      by,
    );
  const data: Item<"evaluation"> = {
    kind: "evaluation",
    tests: [
      {
        row: row.id,
        revision: evidence.id,
        audited: row.cents - 1,
        finding: "Difference",
      },
    ],
    members: members.map((e) => e.id),
    tolerance: 4,
    assessment: "Expanded work",
    conclusion: "Done",
    scope: true,
    ready: true,
    retired: false,
  };
  const evaluation = event(eng, data, source.id, [], "A");
  const log = [
    root,
    ...members,
    source,
    evidence,
    approval(evidence),
    evaluation,
  ];
  return {
    eng,
    rows,
    sample,
    source,
    evidence,
    approval,
    data,
    evaluation,
    log,
  };
}
test("Only current, independently reviewed evaluations can narrow transaction coverage", async () => {
  const { eng, log, approval, evaluation, evidence, data } = await fixture();
  assert.equal(readiness(log).samplingScope, false);
  log.push(approval(evaluation));
  const copy = await restore(new File([await snapshot(log)], "x.audit"));
  assert.equal(readiness(copy).samplingScope, true);
  const secondSample = {
    ...copy.find((e) => e.id === evaluation.target)!,
    id: uuid(),
  };
  const full = event(eng, { ...data, scope: false }, secondSample.id, [], "A");
  assert.equal(
    readiness([...copy, secondSample, full, approval(full)]).samplingScope,
    false,
  );
  assert(!readiness(copy).issues.some((s) => s.includes("transaction(s)")));
  const competing = event(eng, data, evaluation.target, [], "C");
  const concurrent = readiness([...copy, competing]);
  assert.equal(concurrent.evaluations[0].status, "Conflict");
  assert.equal(concurrent.samplingScope, false);
  const change = event(
    eng,
    evidence.payload,
    evidence.target,
    [evidence.id],
    "C",
  );
  assert.equal(
    readiness([...copy, change]).evaluations[0].status,
    "Evidence changed",
  );
  const extra = event(eng, log[1].payload, uuid(), [], "A");
  const enlarged = await restore(
    new File([await snapshot([...copy, extra])], "x.audit"),
  );
  assert.equal(readiness(enlarged).evaluations[0].status, "Population changed");
  const retired = event(
    eng,
    {
      ...data,
      tests: [],
      scope: false,
      retired: true,
      conclusion: "New population",
    },
    evaluation.target,
    [evaluation.id],
    "A",
  );
  const final = readiness([...enlarged, retired, approval(retired)]);
  assert.equal(final.evaluations[0].status, "Retired");
  assert.equal(final.samplingScope, false);
});
test("Replay rejects changed selections, population, unsupported scope, bad evidence and self-review", async () => {
  const { log, rows, sample, data, evaluation, approval } = await fixture();
  const other = rows.find((r) => r.id !== sample.selected[0])!;
  await assert.rejects(
    verifySample(rows, { ...sample, selected: [other.id] }),
    /selections/,
  );
  const byId = new Map(log.map((e) => [e.id, e]));
  const invalid = (changes: Partial<Item<"evaluation">>) =>
    validateEvaluation(
      { ...evaluation, payload: { ...data, ...changes } },
      byId,
    );
  await assert.rejects(invalid({ tolerance: 3 }), /tolerance/);
  await assert.rejects(
    invalid({ tests: [{ ...data.tests[0], revision: uuid() }] }),
    /revision/,
  );
  await assert.rejects(
    invalid({ tests: [{ ...data.tests[0], finding: "" }] }),
    /difference/,
  );
  await assert.rejects(
    invalid({ members: [...data.members, data.members[0]] }),
    /Population/,
  );
  await assert.rejects(
    restore(
      new File(
        [await snapshot([...log, approval(evaluation, "A")])],
        "x.audit",
      ),
    ),
    /Invalid sample evaluation review/,
  );
});

test("draw rejects duplicate population identifiers, invalid weights and sizes", async () => {
  const [r] = population([1]);
  await assert.rejects(draw([r, { ...r }], "Random", 2, "demo"), /duplicate/i);
  for (const n of [0, -1, 1.5, 3])
    await assert.rejects(draw(population([1, 2]), "Random", n, "demo"));
  for (const n of [-1, 0])
    await assert.rejects(draw(population([n, 1]), "Monetary unit", 1, "demo"));
});
test("all designs replay a fixed draw across input order at exact boundaries", async () => {
  const rows = population([1, 99999, 100000, 100001, Number.MAX_SAFE_INTEGER]);
  for (const method of [
    "Random",
    "Systematic",
    "Stratified",
    "Monetary unit",
  ] as const) {
    const first = await draw(rows, method, 4, "boundary");
    assert.deepEqual(
      await draw([...rows].reverse(), method, 4, "boundary"),
      first,
    );
    assert.equal(first.selected.length, 4);
    if (method !== "Monetary unit")
      assert.equal(new Set(first.selected).size, 4);
  }
});
