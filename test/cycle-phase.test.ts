import { test } from "node:test";
import assert from "node:assert/strict";
import {
  readFileSync,
  mkdtempSync,
  rmSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { runCycle, standard, jobSchema } from "../src/cycle-map.ts";
import {
  runFiles,
  dueSlot,
  followUp,
  restoreFollowUp,
  reviewDigest,
} from "../src/cycle-run.ts";

const base = JSON.parse(readFileSync("examples/purchases.json", "utf8"));
const job = {
  ...base,
  version: 2,
  second: {
    columns: ["Ref", "Name", "Step", "Day", "AUD", "No"],
    date: "DMY",
    caseFold: false,
  },
  sample: { size: 1, seed: "Inventory 2026" },
  interval: 7,
};
const first = readFileSync("examples/purchases.csv");
const second = readFileSync("examples/purchase-settlements.csv");
const parse = (s: Buffer) =>
  s
    .toString()
    .trim()
    .split("\n")
    .map((v) => v.split(","));
const listings = () => runFiles(job, first, second);

test("two mapped listings trace each stage to the original record with exact totals", async () => {
  const result = await listings(),
    a = result.analysis;
  assert.equal(a.totals.open, "10.00");
  assert.equal(a.rows.length, 2);
  assert.deepEqual(a.rows[1].flags, ["Outstanding difference", "Overdue"]);
  assert.deepEqual(
    a.rows[1].lines.map((n) => a.records[n - 2].location),
    ["A7", "A8", "B2", "B3"],
  );
  assert.equal(a.records.at(-1)?.date, "2026-06-01");
  assert.deepEqual(a.sequence, ["Invoice missing 2–2"]);
  assert.deepEqual(a.sequenceLinks, [[4, 8]]);
  assert.equal(a.ageing.find((v) => v.label === "31–60")?.open, "10.00");
  assert.equal(a.totals.net, "240.00");
  assert.deepEqual(result.selected, [0]);
  assert.deepEqual(
    result.queue.map((i) => i.id),
    ["group-1", "sequence-0", "group-0"],
  );
  assert.deepEqual(await listings(), result);
});
test("mapping rejects missing, unexpected, duplicate and malformed inputs and ambiguous joins", async () => {
  await assert.rejects(runFiles(job, first), /second/i);
  await assert.rejects(runFiles(base, first, second), /second/i);
  await assert.rejects(
    runFiles({ ...job, second: standard }, first, first),
    /same/i,
  );
  await assert.rejects(runFiles({ ...job, second: null }, Buffer.from([0xff])));
  assert.throws(() =>
    jobSchema.parse({ ...job, second: { ...job.second, caseFold: true } }),
  );
  assert.throws(() =>
    jobSchema.parse({
      ...job,
      interval: 7,
      rules: { ...base.rules, next: "" },
    }),
  );
  assert.throws(() => runCycle([...parse(first), ["short"]], base));
  assert.throws(() =>
    runCycle(
      [standard.columns, ["1", "a", "Order", "2026-01-01", "10", "1", "extra"]],
      base,
    ),
  );
  assert.throws(() => runCycle(parse(first), job, [job.second.columns]));
});
test("resume binds each decision to exact bytes, rules, sample and sequence", async () => {
  const r = await listings();
  const answer = {
    id: r.queue[0].id,
    status: "Escalated",
    evidence: "Invoice 2",
    reason: "Short payment",
  };
  const record = followUp(r, [answer]);
  assert.deepEqual(restoreFollowUp(r, record), [answer]);
  assert.throws(() =>
    restoreFollowUp(r, { ...record, entries: [answer, answer] }),
  );
  for (const change of [
    { id: "group-77" },
    { reason: "  " },
    { evidence: " " },
    { status: "Approved" },
  ])
    assert.throws(() =>
      restoreFollowUp(r, { ...record, entries: [{ ...answer, ...change }] }),
    );
  for (const other of [
    await runFiles(
      job,
      Buffer.concat([first, Buffer.from(first.includes(13) ? "\r\n" : "\n")]),
      second,
    ),
    await runFiles(
      { ...job, rules: { ...base.rules, days: 60 } },
      first,
      second,
    ),
    await runFiles({ ...job, sample: { size: 1, seed: "new" } }, first, second),
    await runFiles(
      job,
      first,
      Buffer.from(second.toString().replace("80.00", "90.00")),
    ),
  ])
    assert.throws(() => restoreFollowUp(other, record), /different/);
  assert.notEqual(
    await reviewDigest(record),
    await reviewDigest(followUp(r, [])),
  );
  await assert.rejects(
    runFiles({ ...job, sample: { size: 2, seed: "test" } }, first, second),
    /unflagged/,
  );
});
test("sales and payroll flag repeated sequences, overpayment and unsupported payroll", () => {
  const lines = [
    standard.columns,
    ...["Order", "Dispatch", "Invoice", "Receipt", "Receipt"].map((k, i) => [
      "S",
      "Buyer",
      k,
      "2026-06-01",
      i < 3 ? "120.00" : "60.01",
      "1",
    ]),
  ];
  const sale = runCycle(lines, {
    ...base,
    rules: { ...base.rules, cycle: "Sales" },
  });
  assert.deepEqual(sale.sequenceLinks, [[5, 6]]);
  assert.equal(sale.totals.open, "-0.02");
  assert.ok(sale.rows[0].flags.includes("Outstanding difference"));
  const pay = runCycle(
    [
      standard.columns,
      ...["Approved", "Gross", "Deduction", "Net", "Payment"].map((k, i) => [
        "RUN",
        "Pat",
        k,
        "2026-06-30",
        ["100", "101", "102", "1", "1"][i],
        "1",
      ]),
    ],
    { ...base, rules: { ...base.rules, cycle: "Payroll" } },
  );
  assert.ok(pay.rows[0].flags.includes("Deductions exceed gross"));
  assert.ok(pay.rows[0].flags.includes("Unauthorised variance"));
  assert.equal(pay.rows[0].net, "-1.00");
});
test("the last party and last exception remain addressable beyond preview limits", async () => {
  const source = Buffer.from(
    [
      standard.columns.join(","),
      ...Array.from({ length: 501 }, (_, i) =>
        [i, "Party " + i, "Order", "2026-06-30", "100.05", i + 1].join(","),
      ),
    ].join("\n"),
  );
  const r = await runFiles(base, source);
  assert.equal(r.analysis.parties.length, 501);
  assert.equal(r.queue.length, 501);
  assert.equal(r.analysis.ageing.at(-1)?.count, 501);
  const decision = {
    id: "group-500",
    status: "Explained" as const,
    evidence: "A502",
    reason: "Incomplete export",
  };
  assert.deepEqual(restoreFollowUp(r, followUp(r, [decision])), [decision]);
});
test("scheduled replay is opt-in, UTC, idempotent and never overwrites different bytes", async () => {
  const parsed = jobSchema.parse(job);
  assert.equal(dueSlot(parsed, "2026-06-30"), null);
  assert.equal(dueSlot(parsed, "2026-07-14"), "2026-07-08");
  assert.equal(dueSlot(parsed, "2026-07-15"), "2026-07-15");
  assert.equal(dueSlot(jobSchema.parse(base), "2026-07-15"), "2026-07-01");
  const dir = mkdtempSync(join(tmpdir(), "cycle-"));
  try {
    const j = join(dir, "job.json"),
      b = join(dir, "supplement.csv");
    writeFileSync(
      j,
      JSON.stringify({
        ...job,
        rules: { ...job.rules, asOf: "2026-06-30", next: "2026-07-01" },
      }),
    );
    writeFileSync(b, second);
    const invoke = () =>
      spawnSync(
        process.execPath,
        [
          "analytics/cycle.mjs",
          "-i",
          "examples/purchases.csv",
          "-j",
          j,
          "--second",
          b,
          "--scheduled-dir",
          dir,
        ],
        { encoding: "utf8" },
      );
    const one = invoke();
    assert.equal(one.status, 0, one.stderr);
    const path = join(
      dir,
      readdirSync(dir).find((s) => s.startsWith("cycle-"))!,
    );
    const bytes = readFileSync(path);
    assert.equal(
      JSON.parse(bytes.toString()).digest,
      (await listings()).digest,
    );
    assert.equal(invoke().status, 0);
    writeFileSync(b, second.toString().replace("80.00", "85.00"));
    assert.equal(invoke().status, 1);
    assert.deepEqual(readFileSync(path), bytes);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a reviewer replays all findings and checks the retained response digest", async () => {
  const dir = mkdtempSync(join(tmpdir(), "oa-follow-"));
  try {
    const run = await listings();
    const file = join(dir, "responses.json");
    const check = (digest: string) =>
      spawnSync(
        process.execPath,
        [
          "analytics/cycle.mjs",
          "--job",
          "examples/purchase-join.json",
          "--input",
          "examples/purchases.csv",
          "--second",
          "examples/purchase-settlements.csv",
          "--check-follow-up",
          file,
          "--expected",
          digest,
        ],
        { encoding: "utf8" },
      );
    const record = followUp(
      run,
      run.queue.map(({ id }, i) => ({
        id,
        status: i ? "Explained" : "Escalated",
        evidence: "Example",
        reason: "Synthetic reason",
      })),
    );
    const expected = await reviewDigest(record);
    writeFileSync(file, JSON.stringify(record));
    const ok = check(expected);
    assert.equal(ok.status, 0, ok.stderr);
    assert.match(ok.stdout, /3 responses, 1 escalated/);
    record.entries[0].status = "Explained";
    writeFileSync(file, JSON.stringify(record));
    assert.equal(check(expected).status, 1);
    record.entries.pop();
    writeFileSync(file, JSON.stringify(record));
    assert.equal(check(await reviewDigest(record)).status, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
test("illustrative payroll and sales files retain all flags without masking a zero open total", async () => {
  for (const [cycle, reason, open] of [
    ["Sales", "Out of order", "0.00"],
    ["Payroll", "Net pay variance", "10.00"],
  ]) {
    const r = await runFiles(
      { ...base, rules: { ...base.rules, cycle } },
      readFileSync("examples/" + cycle.toLowerCase() + ".csv"),
    );
    assert.equal(r.analysis.totals.open, open);
    assert.equal(r.analysis.flagged, 1);
    assert.ok(r.analysis.rows[1].flags.includes(reason));
  }
});
test("ageing boundaries, duplicate sequence links and very large cents are exact", () => {
  const rows = [
    "2026-06-30",
    "2026-05-31",
    "2026-05-30",
    "2026-05-01",
    "2026-04-30",
    "2026-04-01",
    "2026-03-31",
  ].map((day, i) => [
    String(i),
    "Buyer",
    "Invoice",
    day,
    "9007199254740993.91",
    String(i + 1),
  ]);
  const a = runCycle([standard.columns, ...rows], base);
  assert.deepEqual(
    a.ageing.map((v) => v.count),
    [2, 2, 2, 1, 0],
  );
  assert.equal(a.ageing[0].open, "18014398509481987.82");
  assert.equal(a.totals.open, "63050394783186957.37");
  assert.equal(a.totals.overdue, 5);
});
