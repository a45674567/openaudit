import Excel from "exceljs";
import {
  groupListing,
  groupArchive,
  groupFiles,
} from "../src/group-transfer.ts";
import JSZip from "jszip";
import { hash } from "../src/bytes.ts";

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Papa from "papaparse";
import { combineEntities, groupKey, reviewGroup } from "../src/organisation.ts";
import { parseTrial } from "../src/balance.ts";
import { parseAdjustments, compareConsolidation } from "../src/group.ts";
import { validateWorkbenchLinks } from "../src/workbench-links.ts";
import { paper } from "../src/pilot.ts";
import { event, uuid } from "../src/core.ts";

const csv = (name = "intercompany") =>
  Papa.parse<string[]>(readFileSync("examples/" + name + ".csv", "utf8"), {
    skipEmptyLines: true,
  }).data;
const baseline = () => parseTrial(csv("group-trial"));
test("explicit reciprocal accounts, the reserve bridge and component handoff agree to the external group trial", () => {
  const result = combineEntities(csv(), "3999", baseline());
  assert.equal(result.exceptions, 0);
  assert.equal(result.matches.length, 2);
  assert.equal(result.matches[1].sourceClosing, "-47.50");
  assert.equal(result.matches[1].residualClosing, "0.00");
  const r = result.translation.find((r) => r.entity === "Subsidiary")!;
  assert.deepEqual(
    [r.opening, r.activity, r.exchange, r.rounding, r.closing],
    ["0.00", "1.00", "7.50", "0.00", "-8.50"],
  );
  const components = result.trials.map((t) => ({
    data: { trial: parseTrial(csvRows(t.rows)) },
  }));
  const adjustments = { lines: parseAdjustments(csvRows(result.adjustments)) };
  assert.equal(
    compareConsolidation(
      components.map((c) => c.data.trial),
      adjustments.lines,
      baseline(),
    ).exceptions,
    0,
  );
  assert.deepEqual(
    result.rows.map((r) => r.closing),
    ["359.00", "0.00", "-350.50", "0.00", "-8.50"],
  );
});
function csvRows(rows: object[]) {
  return Papa.parse<string[]>(Papa.unparse(rows)).data;
}
test("a balanced partial, omitted or duplicated elimination stays visible in each affected account", () => {
  const input = csv();
  input[7][5] = "-47.49";
  input[8][5] = "47.49";
  const r = combineEntities(input, "3999");
  assert.equal(r.exceptions, 2);
  assert.deepEqual(
    r.matches.map((x) => x.residualClosing),
    ["0.01", "-0.01"],
  );
  assert.equal(combineEntities(csv().slice(0, -2), "3999").exceptions, 2);
  assert.equal(
    combineEntities(
      [
        ...csv(),
        ...csv()
          .slice(-2)
          .map((row) => {
            row[9] = "E2";
            return row;
          }),
      ],
      "3999",
    ).exceptions,
    2,
  );
});
test("invalid counterparty, account, group, repeated or one-sided journal lines are rejected", () => {
  for (const [i, col, v] of [
    [7, 10, "Parent"],
    [7, 10, "Missing"],
    [2, 10, "Parent"],
    [7, 1, "Due"],
    [7, 2, "1000"],
    [5, 10, ""],
    [8, 0, "Parent"],
  ] as const) {
    const rows = csv();
    rows[i][col] = v;
    assert.throws(() => combineEntities(rows, "3999"));
  }
  assert.throws(
    () => combineEntities([...csv(), ...csv().slice(-2)], "3999"),
    /duplicate/i,
  );
  assert.equal(combineEntities(csv("components"), "3999").declared, false);
});
test("independent trial comparison preserves missing zero accounts and differences in either period", () => {
  const rows = baseline().filter((r) => r.account !== "1200");
  rows[0].opening = "28001";
  rows[1].opening = "-28001";
  const r = combineEntities(csv(), "3999", rows);
  assert.equal(r.exceptions, 3);
  assert.equal(
    r.comparison.find((v) => v.account === "1200")?.status,
    "Missing group account",
  );
  assert.throws(
    () => combineEntities(csv(), "3999", rows.slice(1)),
    /balance/i,
  );
});
test("a saved review replays its inputs and rejects unresolved or malformed replacements", () => {
  const v = event(uuid(), paper("Group", "Reconcile"), uuid(), [], "Alex");
  const record = {
    version: 1,
    source: "source.csv",
    digest: "a".repeat(64),
    reserve: "3999",
    period: "2026-06-30",
    rates: "Synthetic rate sheet",
    inputs: csv(),
    baseline: { source: "trial.csv", digest: "b".repeat(64), rows: baseline() },
  };
  v.extensions = { [groupKey]: record };
  assert.equal(reviewGroup(record).exceptions, 0);
  validateWorkbenchLinks([v]);
  record.inputs[7][5] = "-47";
  record.inputs[8][5] = "47";
  assert.throws(() => validateWorkbenchLinks([v]), /unresolved/i);
  record.inputs = csv();
  record.baseline.rows.shift();
  assert.throws(() => validateWorkbenchLinks([v]));
});

test("the rate reconciliation exposes residual cents with signed half-cent rounding", () => {
  const input = csv("components").slice(0, 4);
  input.push(
    [
      "Other",
      "First",
      "1000",
      "NZD",
      "0.01",
      "0.02",
      "0.5",
      "0.5",
      "Closing",
      "",
    ],
    [
      "Other",
      "Second",
      "3000",
      "NZD",
      "-0.01",
      "-0.01",
      "0.5",
      "0.5",
      "Closing",
      "",
    ],
    [
      "Other",
      "Third",
      "3100",
      "NZD",
      "0",
      "-0.01",
      "0.5",
      "0.5",
      "Closing",
      "",
    ],
  );
  const r = combineEntities(input, "3999");
  assert.equal(r.detail[4].closing, "-0.01");
  assert.equal(r.translation[1].rounding, "-0.01");
  assert.equal(r.translation[1].closing, "0.01");
  assert.equal(r.translation[1].exchange, "0.00");
});
test("group transfer bytes agree with the component files and adjustments in the ZIP", async () => {
  const record = {
    version: 1 as const,
    source: "ic.csv",
    digest: "c".repeat(64),
    reserve: "3999",
    period: "2026-06-30",
    rates: "Synthetic",
    inputs: csv(),
    baseline: null,
  };
  const r = reviewGroup(record);
  const files = await groupFiles(r);
  const zip = await JSZip.loadAsync(await groupArchive(record, r));
  for (const c of files.components) {
    const bytes = await zip
      .file("components/" + c.data.source)!
      .async("uint8array");
    assert.equal(await hash(bytes), c.data.hash);
    assert.deepEqual(
      parseTrial((await groupListing(new File([bytes], "component.csv"))).rows),
      c.data.trial,
    );
  }
  assert.equal(
    await hash(await zip.file("adjustments.csv")!.async("uint8array")),
    files.adjustments!.hash,
  );
  const partial = combineEntities(csv().slice(0, -2), "3999");
  await assert.rejects(groupFiles(partial));
});
test("reject hidden and formula cells instead of treating their values as source figures", async () => {
  const book = new Excel.Workbook(),
    ws = book.addWorksheet("Balances");
  ws.addRows(csv());
  const read = async () =>
    groupListing(new File([await book.xlsx.writeBuffer()], "balances.xlsx"));
  const loaded = await read();
  assert.equal(combineEntities(loaded.rows, "3999").exceptions, 0);
  ws.getRow(2).hidden = true;
  await assert.rejects(read, /Unhide/);
  ws.getRow(2).hidden = false;
  ws.getColumn(2).hidden = true;
  await assert.rejects(read, /visible/);
  ws.getColumn(2).hidden = false;
  ws.getCell("E2").value = { formula: "100", result: 100 };
  await assert.rejects(read, /plain values/);
});
