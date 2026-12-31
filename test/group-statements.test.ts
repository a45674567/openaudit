import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Papa from "papaparse";
import { parseTrial } from "../src/balance.ts";
import { calculateGroup, reviewGroup, groupKey } from "../src/organisation.ts";
import { validateWorkbenchLinks } from "../src/workbench-links.ts";
import { event, uuid } from "../src/core.ts";
import { paper } from "../src/pilot.ts";
import { groupArchive } from "../src/group-transfer.ts";
import JSZip from "jszip";
const file = (name: string) => ({
  source: name + ".csv",
  digest: "a".repeat(64),
  rows: Papa.parse<string[]>(
    readFileSync("examples/group-" + name + ".csv", "utf8"),
    { skipEmptyLines: true },
  ).data,
});
function example() {
  const { rows: inputs, ...listing } = file("report"),
    base = file("comparatives");
  return {
    version: 2 as const,
    ...listing,
    inputs,
    reserve: "3999",
    period: "2026-06-30",
    rates: "Synthetic",
    baseline: { ...base, rows: parseTrial(base.rows) },
    captions: file("captions"),
    flows: file("flows"),
  };
}
test("statement columns reconcile to a separate comparative trial, including CTA once", async () => {
  const d = example(),
    r = reviewGroup(d),
    s = r.statements!;
  assert.equal(r.exceptions, 0);
  assert.deepEqual(
    s.columns.map((c) => c.code),
    ["C001", "C002", "ELIM", "GROUP"],
  );
  const row = (label: string) => s.lines.find((l) => l.label === label)!.values;
  assert.deepEqual(
    row("Profit or loss").map((v) => v.current),
    ["52.50", "18.50", "0.00", "71.00"],
  );
  assert.equal(row("Translation movement")[3].current, "8.00");
  assert.equal(row("Total comprehensive income")[3].current, "79.00");
  assert.deepEqual(
    row("Total assets").map((v) => v.current),
    ["197.50", "209.00", "-47.50", "359.00"],
  );
  for (const line of ["Closing cash", "Total equity", "Closing equity"])
    assert.deepEqual(row(line)[3], { prior: "280.00", current: "359.00" });
  assert.equal(
    s.checks.every((c) => c.current === "0.00" && c.prior === "0.00"),
    true,
  );
  const archive = await JSZip.loadAsync(await groupArchive(d, r));
  assert.match(
    await archive.file("statements.csv")!.async("string"),
    /Total equity/,
  );
  assert.match(
    await archive.file("statement-sources.csv")!.async("string"),
    /Amounts payable/,
  );
});
test("opposite cent errors cannot hide in group totals or enter the archive as usable statements", async () => {
  const d = example();
  d.flows.rows[2][2] = "50.01";
  d.flows.rows[4][2] = "18.99";
  const r = calculateGroup(d);
  assert.equal(r.exceptions, 2);
  assert.deepEqual(
    r
      .statements!.checks.filter((c) => c.current !== "0.00")
      .map((c) => c.current),
    ["0.01", "-0.01"],
  );
  const v = event(uuid(), paper("Group", "Reconcile"), uuid(), [], "Alex");
  v.extensions = { [groupKey]: d };
  assert.throws(() => validateWorkbenchLinks([v]), /unresolved/i);
  const archive = await JSZip.loadAsync(await groupArchive(d, r));
  assert.ok(archive.file("statement-checks.csv"));
  assert.equal(
    JSON.parse(await archive.file("group.json")!.async("string")).statements,
    undefined,
  );
  assert.match(
    await archive.file("statement-movements.csv")!.async("string"),
    /50.01/,
  );
  assert.equal(archive.file("trial.csv"), null);
  assert.equal(archive.file("statements.csv"), null);
});
test("reject incomplete, ambiguous and extraneous classifications and movement schedules", () => {
  for (const mutate of [
    (d: ReturnType<typeof example>) => d.captions.rows.splice(2, 1),
    (d) => d.captions.rows.push(d.captions.rows[1]),
    (d) => (d.captions.rows[4][1] = "Sales"),
    (d) => (d.captions.rows[4][1] = "=1+1"),
    (d) => (d.captions.rows[5][2] = "Revenue"),
    (d) => (d.captions.rows[6][2] = "Unassigned"),
    (d) => d.flows.rows.pop(),
    (d) => (d.flows.rows[1][0] = "Unknown"),
    (d) => (d.flows.rows[4][1] = "prior"),
    (d) => (d.flows.rows[4][4] = ""),
    (d) => (d.flows.rows[5][9] = "1"),
    (d) => d.inputs.forEach((r) => r.pop()),
  ] as ((d: ReturnType<typeof example>) => unknown)[]) {
    const d = example();
    mutate(d);
    assert.throws(() => reviewGroup(d));
  }
  assert.throws(() => reviewGroup({ ...example(), baseline: null }));
});
test("each period opening, translation and owner movement is checked", () => {
  for (const [i, j] of [
    [1, 7],
    [1, 8],
    [2, 7],
    [4, 8],
    [4, 9],
    [4, 6],
    [6, 5],
  ]) {
    const d = example();
    d.flows.rows[i][j] = "0.01";
    assert.throws(() => reviewGroup(d), /unresolved/i);
  }
});
test("a brought-forward reserve stays in equity while the change flows through OCI", () => {
  const d = example();
  d.flows.rows[3][9] = "3";
  d.flows.rows[3][8] = "111";
  const s = reviewGroup(d).statements!;
  const prior = (label: string) =>
    s.lines.find((l) => l.label === label)!.values[3].prior;
  assert.equal(prior("Translation reserve"), "3.00");
  assert.equal(prior("Translation movement"), "-3.00");
  assert.equal(prior("Total comprehensive income"), "69.00");
  assert.equal(prior("Closing equity"), "280.00");
});
test("many accounts may share a caption without losing signed trace rows", () => {
  const d = example();
  d.captions.rows[5][1] = d.captions.rows[4][1];
  d.flows.rows.reverse();
  d.flows.rows.unshift(d.flows.rows.pop()!);
  const s = reviewGroup(d).statements!;
  assert.equal(
    s.lines.filter((l) => l.label === d.captions.rows[4][1]).length,
    1,
  );
  assert.equal(
    s.sources.filter((r) => r.caption === d.captions.rows[4][1]).length,
    3,
  );
  assert.equal(
    s.lines.find((l) => l.label === "Total equity")!.values[3].current,
    "359.00",
  );
});
