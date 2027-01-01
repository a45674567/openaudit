import { spawn } from "node:child_process";
import { readyPort } from "./server-start.ts";
import type { Event } from "../src/core.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { appendEntry, readJournal, type Entry } from "../src/firm.ts";
import { event, uuid } from "../src/core.ts";
import { weeklyPlan, spread } from "../src/capacity.ts";
import { paper } from "../src/pilot.ts";
import {
  details,
  specialistKey,
  loadSchedule,
  inspectSchedule,
} from "../src/specialist-tests.ts";
import { validateWorkbenchLinks } from "../src/workbench-links.ts";
import { readiness } from "../src/audit.ts";
import {
  receipt,
  replaySpecialist,
  replayKey,
  specialistOpen,
} from "../src/specialist-review.ts";
const firm = () =>
  readJournal(JSON.parse(readFileSync("examples/firm.json", "utf8")).entries);
function assign(log: Entry[], overrides = {}) {
  const id = uuid();
  const e = appendEntry(log, {
    id,
    target: id,
    system: log[0].id,
    parents: [],
    date: "2026-07-07",
    by: "Jamie Lee",
    at: new Date().toISOString(),
    change: "",
    data: {
      kind: "Assignment",
      reference: "Workshop",
      person: "Robin Chen",
      start: "2026-07-06",
      end: "2026-07-10",
      budget: "40",
      actual: "41.01",
      rate: "101.50",
      conflictCheck: "Training check",
      competence: "Supervision",
      decision: "Proceed",
      tenure: "2",
      limit: "5",
      ...overrides,
    },
  });
  log.push(e);
  return e;
}
test("weekday budgets reconcile over month boundaries, weekends and leap days", () => {
  const split = spread("2024-02-29", "2024-03-05", 801n, "2024-02-28");
  assert.deepEqual(split, [0n, 201n, 200n, 0n, 0n, 200n, 200n]);
  assert.deepEqual(spread("2026-07-11", "2026-07-12", 501n, "2026-07-06"), [
    0n,
    0n,
    0n,
    0n,
    0n,
    501n,
    0n,
  ]);
  let total = 0n;
  for (const start of ["2026-06-29", "2026-07-06", "2026-07-13"])
    total += spread("2026-07-03", "2026-07-15", 104n, start).reduce(
      (a, b) => a + b,
    );
  assert.equal(total, 104n);
});
test("planning separates provisional hours, ignores declines and compares current jobs in exact cents", () => {
  const log = firm();
  assign(log);
  assign(log, {
    decision: "Pending",
    reference: "Other",
    person: " ROBIN  CHEN ",
    budget: "10",
    actual: "2.50",
    rate: "33.33",
    tenure: "5",
  });
  assign(log, { decision: "Decline", budget: "80" });
  const plan = weeklyPlan(log, "2026-07-10", "2026-07-06", "38");
  assert.equal(plan.people.length, 1);
  const [p] = plan.people;
  assert.deepEqual(
    [p.confirmed, p.pending, p.remaining],
    [4000n, 1000n, -1200n],
  );
  assert.deepEqual(p.days, [1000n, 1000n, 1000n, 1000n, 1000n, 0n, 0n]);
  assert.equal(plan.jobs.length, 2);
  const job = plan.jobs.find((v) => v.reference === "Workshop")!;
  assert.deepEqual(
    [job.budgetFees, job.fees, job.usage],
    [406000n, 416252n, 10253n],
  );
  assert.equal(plan.median, 6377n);
  assert.equal(plan.rows.filter((r) => r.overlap).length, 2);
  assert.match(plan.rows[1].checks.join(" "), /limit/i);
  assert.ok(plan.rows[0].covered);
  assert.throws(() => weeklyPlan(log, "2026-07-10", "2026-07-06", "0"));
  assert.throws(() => weeklyPlan(log, "2026-07-10", "2026-07-06", "168.01"));
});
test("late independence, expired confirmation, changed system and competing assignments stay visible", () => {
  const log = firm();
  const entry = assign(log, { start: "2026-03-22" });
  assign(log, { reference: "Last day", end: "2027-03-23" });
  assert.ok(
    weeklyPlan(log, "2026-07-10", "2026-07-06", "40").rows.every(
      (v) => !v.covered,
    ),
  );
  const revise = (e: Entry) => ({
    ...e,
    id: uuid(),
    parents: [e.id],
    change: "Revisit",
  });
  log.push(revise(entry), revise(entry));
  const next = weeklyPlan(log, "2026-07-10", "2026-07-06", "40");
  assert.equal(next.conflicts, 1);
  assert.equal(next.jobs.length, 1);
  log.push(revise(log[0]));
  assert.ok(
    weeklyPlan(log, "2026-07-10", "2026-07-06", "40").rows[0].checks.includes(
      "System revised",
    ),
  );
});
const raw = readFileSync("examples/specialist.csv", "utf8")
  .trim()
  .split(/\r?\n/)
  .map((r) => r.split(","));
function example() {
  const data = details.parse({
    practice: "SMSF",
    criteria: "Pension schedule",
    units: "AUD",
    owner: "Jamie",
    due: "2026-06-30",
    response: "Inspect the shortfall",
    hash: "1".repeat(64),
    rows: loadSchedule("SMSF", raw).raw,
    followUp: {
      by: "Alex",
      previous: null,
      context: "Full year pension. Verify trustee evidence.",
      answers: [
        {
          reference: "FUND02",
          outcome: "Escalated",
          evidence: "Bank extract 2",
          reason: "Payment below minimum",
        },
      ],
    },
  });
  const draft = event(
    uuid(),
    {
      ...paper("Pensions", "Check pension"),
      owner: "Alex",
      risk: "Shortfall",
      assertion: "Accuracy",
      result: "1 issue",
      conclusion: "Escalate",
    },
    uuid(),
    [],
    "Alex",
  );
  draft.extensions = { [specialistKey]: data };
  const submit = {
    ...draft,
    by: "Pat",
    parents: [draft.id],
    id: uuid(),
    payload: { ...draft.payload, ready: true },
  };
  const approval = event(
    draft.eng,
    { kind: "review", revision: submit.id, text: "Rechecked evidence" },
    draft.target,
    [],
    "Manager",
  );
  approval.extensions = { [replayKey]: receipt(data) };
  return { data, draft, submit, approval, all: [draft, submit, approval] };
}
test("each specialist procedure is replayed against the exact source and reference", () => {
  for (const practice of [
    "SMSF",
    "Internal audit",
    "Agreed-upon procedures",
    "Review engagement",
    "Sustainability",
  ] as const) {
    const { data } = example();
    const d = {
      ...data,
      practice,
      rows: [
        { reference: "FUND02", quantity: "5", rate: "0.81", observed: "4" },
      ],
    };
    assert.ok(inspectSchedule(practice, d.rows)[0].flagged);
    assert.deepEqual(
      replaySpecialist(d, [raw[0], ["FUND02", "5", "0.81", "4"]], d.hash),
      receipt(d),
    );
    assert.throws(() => replaySpecialist(d, raw, d.hash));
    assert.throws(() => replaySpecialist(d, raw, "0".repeat(64)));
  }
});
test("a protected schedule keeps exception decisions and requires independent review after submission", () => {
  const { all, submit, draft, approval, data } = example();
  validateWorkbenchLinks(all);
  assert.equal(specialistOpen(data), false);
  for (const broken of [
    { ...approval, extensions: undefined },
    { ...approval, by: "Ａlex " },
    { ...approval, by: "Pat" },
    {
      ...approval,
      extensions: { [replayKey]: { ...receipt(data), flagged: 0 } },
    },
  ])
    assert.throws(() => validateWorkbenchLinks([draft, submit, broken]));
  const pending = { ...data, followUp: { ...data.followUp!, answers: [] } };
  const open = { ...draft, extensions: { [specialistKey]: pending } };
  assert.ok(readiness([open]).invalid.has(open.target));
  assert.throws(() =>
    validateWorkbenchLinks([open, { ...submit, extensions: open.extensions }]),
  );
  assert.throws(() =>
    validateWorkbenchLinks([draft, { ...submit, extensions: undefined }]),
  );
  const bad = { ...data.followUp!.answers[0], reference: "FUND01" };
  for (const answers of [
    [bad],
    [...data.followUp!.answers, ...data.followUp!.answers],
  ])
    assert.throws(() =>
      validateWorkbenchLinks([
        {
          ...draft,
          extensions: {
            [specialistKey]: {
              ...data,
              followUp: { ...data.followUp!, answers },
            },
          },
        },
      ]),
    );
});
test("retests supersede approval, preserve history and cannot jump to a different schedule", () => {
  const { all, submit, data, draft } = example();
  const next = {
    ...draft,
    id: uuid(),
    parents: [submit.id],
    extensions: {
      [specialistKey]: {
        ...data,
        followUp: { ...data.followUp!, previous: submit.id, answers: [] },
      },
    },
  };
  validateWorkbenchLinks([...all, next]);
  assert.ok(readiness([...all, next]).invalid.has(next.target));
  for (const patch of [
    { practice: "Sustainability" },
    { followUp: { ...data.followUp!, previous: draft.id } },
    { followUp: undefined },
  ])
    assert.throws(() =>
      validateWorkbenchLinks([
        ...all,
        {
          ...next,
          extensions: {
            [specialistKey]: { ...next.extensions[specialistKey], ...patch },
          },
        },
      ]),
    );
  const { followUp, ...legacy } = data;
  validateWorkbenchLinks([
    { ...draft, extensions: { [specialistKey]: legacy } },
  ]);
});

test(
  "firm sync binds specialist assessment, submission and approval to the authenticated actors",
  { timeout: 45000 },
  async () => {
    const { draft, submit, approval } = example(),
      eng = draft.eng;
    const users = ["Alex", "Pat", "Manager"].map((name, i) => ({
      name,
      token: uuid(),
      role: i === 2 ? "reviewer" : "manager",
      engagements: [eng],
    }));
    const proc = spawn(process.execPath, ["server.mjs"], {
      env: {
        ...process.env,
        HOST: "127.0.0.1",
        PORT: "0",
        AUDIT_DB: ":memory:",
        AUDIT_USERS: JSON.stringify(users),
      },
    });
    try {
      const port = await readyPort(proc);
      async function send(e?: Event, i = 0, specialistReviews = true) {
        const res = await fetch("http://127.0.0.1:" + port + "/api/sync", {
          method: "POST",
          headers: { Authorization: "Bearer " + users[i].token },
          body: JSON.stringify({
            eng,
            cursor: 0,
            events: e ? [e] : [],
            specialistReviews,
          }),
        });
        await res.text();
        return res.status;
      }
      assert.equal(
        await send(
          event(
            eng,
            { kind: "eng", name: "Fictional fund", period: "June 2026" },
            eng,
            [],
            "Alex",
          ),
        ),
        200,
      );
      assert.equal(await send(draft, 0, false), 426);
      assert.equal(await send(draft, 1), 403);
      assert.equal(await send(draft), 200);
      assert.equal(await send(undefined, 1, false), 426);
      assert.equal(await send({ ...submit, extensions: undefined }, 1), 400);
      assert.equal(await send(submit, 1), 200);
      assert.equal(await send({ ...approval, extensions: undefined }, 2), 403);
      assert.equal(await send({ ...approval, by: "Alex" }, 0), 403);
      assert.equal(await send(approval, 1), 403);
      assert.equal(await send(approval, 2), 200);
    } finally {
      proc.kill();
    }
  },
);

test("specialist follow-up includes the last of 5,000 rows and rejects excess observations", () => {
  const { data } = example();
  const rows = Array.from({ length: 5000 }, (_, i) => ({
    ...data.rows[1],
    reference: "Fund " + (i + 1),
  }));
  const answers = rows.map((r) => ({
    ...data.followUp!.answers[0],
    reference: r.reference,
  }));
  const record = details.parse({
    ...data,
    rows,
    followUp: { ...data.followUp, answers },
  });
  assert.equal(specialistOpen(record), false);
  assert.equal(receipt(record).flagged, 5000);
  assert.equal(receipt(record).escalated, 5000);
  record.followUp!.answers.pop();
  assert.ok(specialistOpen(record));
  assert.throws(
    () => inspectSchedule(data.practice, [...rows, rows[0]]),
    /5,000/,
  );
});
test("the weekly plan handles overlapping short jobs within a longer booking, withdrawn and superseded entries", () => {
  const log = firm();
  const original = assign(log);
  const replacement = {
    ...original,
    id: uuid(),
    parents: [original.id],
    change: "Revised booking",
    data: { ...original.data, budget: "20.00" },
  };
  log.push(appendEntry(log, replacement));
  assign(log, {
    start: "2026-07-06",
    end: "2026-07-06",
    reference: "Morning",
    budget: "4",
  });
  assign(log, {
    start: "2026-07-09",
    end: "2026-07-10",
    reference: "Closing",
    budget: "8",
  });
  assign(log, { decision: "Decline", reference: "Unused" });
  const plan = weeklyPlan(log, "2026-07-10", "2026-07-06", "32");
  assert.equal(plan.people[0].remaining, 0n);
  assert.equal(plan.rows.filter((r) => r.overlap).length, 3);
  assert.equal(plan.jobs.length, 3);
  assert.ok(!plan.rows.some((r) => r.e.id === original.id));
  assert.ok(
    !weeklyPlan(log, "2027-04-01", "2026-07-06", "32").rows.some(
      (r) => r.covered,
    ),
  );
});
test("all five workshop examples reproduce their published differences", () => {
  for (const [name, filename, expected, difference] of [
    ["SMSF", "specialist", "6000.00", "-500.00"],
    ["Review engagement", "specialist-review", "1000.00", "-70.00"],
    ["Agreed-upon procedures", "specialist-agreed", "33.00", "0.50"],
    ["Internal audit", "specialist-controls", "23.00", "-1.00"],
    ["Sustainability", "specialist-emissions", "336.08", "-1.08"],
  ] as const) {
    const rows = readFileSync("examples/" + filename + ".csv", "utf8")
      .trim()
      .split(/\r?\n/)
      .map((v) => v.split(","));
    const tests = loadSchedule(name, rows).tests;
    assert.deepEqual(
      tests.map((t) => t.flagged),
      [false, true],
    );
    assert.deepEqual(
      [tests[1].expected, tests[1].difference],
      [expected, difference],
    );
  }
});
