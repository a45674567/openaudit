import test from "node:test";
import assert from "node:assert/strict";
import { event, uuid, type Event } from "../src/core.ts";
import { readiness } from "../src/audit.ts";
import { restore, snapshot } from "../src/archive.ts";
import {
  closingTarget,
  horizonWarning,
  closingSchema,
  forecast,
  parseFlows,
  timing,
} from "../src/closing.ts";
import { assessment } from "./closing-fixture.ts";
import { riskFixture } from "./risk-fixture.ts";
import JSZip from "jszip";

test("cash forecast preserves cents, applies each stress before rounding and includes the opening position", () => {
  const p = assessment(uuid()),
    r = forecast(p);
  assert.equal(r.rows.at(-1)?.base, 4900000n);
  assert.equal(r.stressedLow, -2920000n);
  assert.equal(r.firstStress, "2027-01");
  assert.equal(r.firstBase, null);
  const inputs = {
    opening: "-1",
    drop: 5000,
    rise: 5000,
    flows: parseFlows("2026-12\t0.01\t0.01\r\n2027-01\t1.01\t0"),
  };
  const small = forecast(inputs);
  assert.deepEqual(small.rows[0], {
    month: "2026-12",
    receipts: 1n,
    payments: 1n,
    base: -1n,
    reduced: 1n,
    increased: 2n,
    stress: -2n,
  });
  assert.equal(small.rows[1].stress, 49n);
  assert.equal(small.firstStress, "Opening");
  const n = "9".repeat(38);
  const high = forecast({
    opening: n,
    drop: 10000,
    rise: 10000,
    flows: [{ month: "2026-01", receipts: n, payments: n }],
  });
  assert.equal(high.stressedLow, -BigInt(n));
  assert.equal(high.low, BigInt(n));
});
test("chronology, scenario, forecast coverage and supporting documentation are checked before review", () => {
  const p = assessment(uuid());
  assert.ok(closingSchema.safeParse(p).success);
  for (const bad of [
    "2026-09,100,-1",
    "2026-13,5,0",
    "2026-12,123.567,1",
    "2026-01,50,1,extra",
    "2026-01,,",
    "2026-12,1,2\n".repeat(61),
  ])
    assert.throws(() => parseFlows(bad));
  for (const patch of [
    { approval: "2026-09-11" },
    { report: "2026-06-29" },
    { issue: "2026-09-09" },
    { through: "2026-09-09" },
    { drop: 10001 },
    { rise: -1 },
    { drop: 0, rise: 0 },
    { rise: 1.5 },
    { horizon: "2026-09-10" },
    { horizon: "2027-10-01" },
    { flows: p.flows.slice(1) },
    { flows: [p.flows[0], ...p.flows] },
    { flows: p.flows.slice(0, -1) },
    { forecastPaper: null },
    { procedures: "" },
    { eventConclusion: "" },
    { implications: " " },
    { management: "" },
    { representations: "" },
    { conclusion: "Undecided" },
  ])
    assert.equal(
      closingSchema.safeParse({ ...p, ...patch }).success,
      false,
      JSON.stringify(patch),
    );
  assert.ok(
    closingSchema.safeParse({ ...p, matters: [], issue: null }).success,
  );
  assert.ok(
    closingSchema.safeParse({
      ...p,
      matters: [],
      forecastPaper: null,
      flows: [],
      implications: "",
      ready: false,
    }).success,
  );
});
test("later facts use discovery date, require action and block unresolved matters", () => {
  const p = assessment(uuid()),
    m = p.matters[0];
  assert.equal(timing(p, m), "After issue");
  assert.equal(
    timing(p, { ...m, known: "2026-09-11" }),
    "After report, before issue",
  );
  assert.equal(timing(p, { ...m, known: "2026-09-09" }), "Through report");
  for (const patch of [
    { followUp: "" },
    { resolved: false },
    { known: "2026-06-30" },
    { occurred: "2026-09-21" },
    { treatment: "Pending" },
    { action: "" },
  ])
    assert.equal(
      closingSchema.safeParse({ ...p, matters: [{ ...m, ...patch }] }).success,
      false,
    );
  assert.equal(
    closingSchema.safeParse({ ...p, matters: [m, m] }).success,
    false,
  );
  assert.ok(
    closingSchema.safeParse({
      ...p,
      matters: [
        { ...m, known: "2026-08-07", occurred: "2026-06-15", followUp: "" },
      ],
    }).success,
  );
});
async function copy(log: Event[]) {
  return restore(new File([await snapshot(log)], "test.audit"));
}
test("finalisation stream gates completion, reconciles two drafts and goes stale with linked evidence", async () => {
  const { eng, paper, log, review } = riskFixture(),
    p = assessment(paper.id);
  const target = closingTarget(eng),
    status = (log: Event[]) => readiness(log).closing.status;
  const first = event(eng, p, target, [], "Alex"),
    second = event(eng, { ...p, ready: false }, target, [], "Morgan");
  assert.equal(status(log), "Not started");
  assert.equal(status([...log, second]), "Draft");
  assert.equal(status([...log, first]), "Awaiting review");
  assert.equal(
    status([
      ...log.filter(
        (e) => e.payload.kind !== "review" || e.payload.revision !== paper.id,
      ),
      first,
    ]),
    "Pending paper review",
  );
  const conflict = [...log, first, review(first), second];
  assert.equal(status(conflict), "Conflict");
  const merged = event(eng, p, target, [first.id, second.id], "Alex"),
    pending = [...conflict, merged];
  assert.equal(status(pending), "Awaiting review");
  assert.ok(readiness(pending).issues.length);
  const approved = await copy([...pending, review(merged)]);
  assert.equal(status(approved), "Reviewed");
  assert.deepEqual(readiness(approved).issues, []);
  const changed = event(eng, paper.payload, paper.target, [paper.id], "Alex");
  assert.equal(status([...approved, changed, review(changed)]), "Reassess");
});
test("portable validation rejects foreign links, altered target, invalid review and version downgrade", async () => {
  const { eng, paper, log, review, risk } = riskFixture(),
    p = assessment(paper.id);
  const result = event(eng, p, closingTarget(eng), [], "Alex");
  await assert.rejects(
    copy([...log, { ...result, target: uuid() }]),
    /finalisation target/,
  );
  for (const forecastPaper of [uuid(), risk.id])
    await assert.rejects(
      copy([...log, { ...result, payload: { ...p, forecastPaper } }]),
      /workpaper/,
    );
  await assert.rejects(
    copy([...log, result, review(result, "Alex")]),
    /closing review/,
  );
  await assert.rejects(
    copy([
      ...log,
      { ...result, payload: { ...p, ready: false } },
      review(result),
    ]),
    /closing review/,
  );
  const zip = await JSZip.loadAsync(await snapshot([...log, result]));
  const manifest = JSON.parse(await zip.file("manifest.json")!.async("string"));
  zip.file("manifest.json", JSON.stringify({ ...manifest, version: "1.6" }));
  await assert.rejects(
    restore(
      new File(
        [await zip.generateAsync({ type: "uint8array" })],
        "invalid.audit",
      ),
    ),
    /requires format 1.7/,
  );
});

test("assessment reminder honours leap years and distinguishes same-day facts", () => {
  const p = assessment(uuid()),
    m = p.matters[0];
  assert.equal(horizonWarning(p), "");
  assert.match(
    horizonWarning({ ...p, approval: "2024-02-29", horizon: "2025-02-27" }),
    /12 months/,
  );
  assert.equal(
    horizonWarning({ ...p, approval: "2024-02-29", horizon: "2025-02-28" }),
    "",
  );
  assert.equal(timing(p, { ...m, known: p.report }), "On report date");
  assert.equal(timing(p, { ...m, known: p.issue }), "On issue date");
});
