import test from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { event, uuid, type Event } from "../src/core.ts";
import { readiness } from "../src/audit.ts";
import { snapshot, restore } from "../src/archive.ts";
import {
  estimateResults,
  estimateSchema,
  presentValue,
} from "../src/estimates.ts";
import { estimateData } from "./estimate-fixture.ts";
import { riskFixture } from "./risk-fixture.ts";

test("year-end DCF retains precision through the final rounding, including negative ties", () => {
  assert.equal(presentValue(["1"], 10000), 1n);
  assert.equal(presentValue(["-1"], 10000), -1n);
  assert.equal(presentValue(["1", "-1"], 10000), 0n);
  assert.equal(presentValue(["11000", "12100", "-13310"], 1000), 10000n);
  assert.equal(
    presentValue(Array(50).fill("9".repeat(38)), 0),
    50n * BigInt("9".repeat(38)),
  );
  assert.throws(() => presentValue(Array(51).fill("0"), 50));
  assert.throws(() => presentValue([], 50));
  const r = estimateResults(estimateData(uuid()));
  assert.deepEqual(
    r.scenarios.map((v) => v.value),
    [10233n, 10000n, 9778n],
  );
  assert.equal(r.delta, 500n);
  assert.equal(r.repeated, true);
});

test("supported range uses the nearest boundary and a missing retrospective is distinct from zero", () => {
  const p = {
    ...estimateData(uuid()),
    approach: "Range" as const,
    lower: "-1000",
    upper: "0",
    flows: [],
    rate: null,
    shift: null,
  };
  for (const [recorded, expected] of [
    ["-1001", -1n],
    ["-1000", 0n],
    ["-100", 0n],
    ["0", 0n],
    ["1", 1n],
  ] as const) {
    const r = estimateResults({ ...p, recorded });
    assert.equal(r.delta, expected);
    assert.equal(r.repeated, expected > 0n);
    assert.equal(
      estimateSchema.safeParse({ ...p, recorded, conclusion: "Reasonable" })
        .success,
      expected === 0n,
    );
  }
  assert.equal(
    estimateResults({ ...p, prior: null, outcome: null }).retrospective,
    null,
  );
  assert.equal(
    estimateResults({ ...p, prior: "0", outcome: "0" }).retrospective,
    0n,
  );
  const point = {
    ...p,
    approach: "Point" as const,
    lower: null,
    upper: null,
    point: "10600",
  };
  assert.ok(estimateSchema.safeParse(point).success);
  assert.equal(estimateResults(point).delta, -100n);
  assert.ok(!estimateResults(point).repeated);
});

test("incomplete submissions, unsupported rates and contradictory method inputs fail closed", () => {
  const p = estimateData(uuid());
  for (const patch of [
    { prior: null },
    { retrospective: "" },
    { support: " " },
    { risk: "" },
    { paper: null },
    { bias: "Unassessed" },
    { recorded: "-0" },
    { shift: 0 },
    { shift: 1001 },
    { rate: 9950 },
    { flows: ["1e-3"] },
    { rate: 2.5 },
    { point: "1" },
    { flows: [] },
    { retirement: "Gone" },
    {
      approach: "Range",
      lower: "1",
      upper: "0",
      flows: [],
      rate: null,
      shift: null,
    },
  ])
    assert.equal(
      estimateSchema.safeParse({ ...p, ...patch }).success,
      false,
      JSON.stringify(patch),
    );
});

async function copy(log: Event[]) {
  return restore(new File([await snapshot(log)], "estimate.audit"));
}
test("estimate approvals follow evidence and reconcile conflicts, retirements and reopened cases", async () => {
  const { eng, paper, review, log } = riskFixture();
  const p = estimateData(paper.id);
  const e = event(eng, p, uuid(), [], "Alex");
  const status = (events: Event[]) =>
    readiness(events).estimates.cases[0].status;
  assert.equal(status([...log.slice(0, -1), e]), "Pending paper review");
  assert.equal(status([...log, e]), "Awaiting review");
  const signed = [...log, e, review(e)];
  assert.equal(status(await copy(signed)), "Reviewed");
  const revised = event(eng, paper.payload, paper.target, [paper.id], "Alex");
  assert.equal(status([...signed, revised, review(revised)]), "Reassess");
  const branch = (recorded: string) =>
    event(eng, { ...p, recorded }, e.target, [e.id], "Alex");
  const a = branch("10300"),
    b = branch("10500");
  const conflict = [...signed, a, b, review(a)];
  assert.equal(status(await copy(conflict)), "Conflict");
  assert.equal(readiness(conflict).estimates.active.length, 0);
  const merged = event(eng, p, e.target, [a.id, b.id], "Alex");
  const retired = event(
    eng,
    { ...p, paper: null, retirement: "Duplicate" },
    e.target,
    [merged.id],
    "Alex",
  );
  const events = [...conflict, merged, review(merged), retired];
  assert.equal(status(events), "Awaiting review");
  const closed = await copy([...events, review(retired)]);
  assert.equal(status(closed), "Retired");
  assert.deepEqual(readiness(closed).estimates.ids, [retired.id]);
  const reopened = event(
    eng,
    { ...p, ready: false },
    e.target,
    [retired.id],
    "Alex",
  );
  assert.equal(status([...closed, reopened]), "Draft");
});

test("archives reject forged estimate links, self-approval, draft approval and downgraded versions", async () => {
  const { eng, paper, risk, review, log } = riskFixture();
  const p = estimateData(paper.id);
  const e = event(eng, p, uuid(), [], "Alex");
  for (const id of [risk.id, uuid()])
    await assert.rejects(
      copy([...log, { ...e, payload: { ...p, paper: id } }]),
    );
  await assert.rejects(copy([...log, e, review(e, "Alex")]));
  await assert.rejects(
    copy([...log, { ...e, payload: { ...p, ready: false } }, review(e)]),
  );
  const zip = await JSZip.loadAsync(await snapshot([...log, e]));
  const manifest = JSON.parse(await zip.file("manifest.json")!.async("string"));
  zip.file("manifest.json", JSON.stringify({ ...manifest, version: "1.8" }));
  await assert.rejects(
    restore(
      new File(
        [await zip.generateAsync({ type: "uint8array" })],
        "invalid.audit",
      ),
    ),
    /1.9/,
  );
});
