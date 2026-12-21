import test from "node:test";
import assert from "node:assert/strict";
import { event, uuid, type Event } from "../src/core.ts";
import { snapshot, restore } from "../src/archive.ts";
import { readiness } from "../src/audit.ts";
import { riskFixture } from "./risk-fixture.ts";
import {
  adjusted,
  registerSchema,
  exposureOf,
  entryIssue,
  type Register,
  type Difference,
} from "../src/misstatements.ts";

function difference(change: Partial<Difference> = {}): Difference {
  return {
    id: uuid(),
    description: "Fee",
    category: "Factual",
    treatment: "Uncorrected",
    amount: "1000",
    basis: "Invoice",
    response: "Declined",
    posting: "No entry",
    balance: null,
    lines: [],
    paper: null,
    ...change,
  };
}
function fixture() {
  const { log, root, eng, paper, data, review } = riskFixture();
  const materiality = log.find((v) => v.payload.kind === "threshold")!;
  const revised = event(
    eng,
    { ...data, adjustment: 1000 },
    paper.target,
    [paper.id],
    "Alex",
  );
  const item = difference({ paper: revised.id });
  const payload: Register = {
    kind: "register",
    threshold: materiality.id,
    items: [item],
    ready: true,
    communication: "Discussed",
    qualitative: "Assessed",
    conclusion: "Evaluated",
  };
  const register = event(eng, payload, root.id, [], "Alex");
  const base = [...log, revised, review(revised)];
  return {
    base,
    eng,
    revised,
    payload,
    materiality,
    item,
    register,
    review,
    log: [...base, register, review(register)],
  };
}
function copy(events: Event[]) {
  return snapshot(events).then((raw) => restore(new File([raw], "test.audit")));
}
test("Register distinguishes net, absolute, proposed and corrected exposure without adding workpaper amounts twice", async () => {
  const { log, payload, item } = fixture();
  const result = readiness(await copy(log));
  assert.deepEqual(result.issues, []);
  assert.equal(result.net, 1000n);
  assert.equal(result.exposure, 1000n);
  const big = 900719925474099311n;
  const totals = exposureOf({
    ...payload,
    items: [
      item,
      difference({ amount: "-1000" }),
      difference({ treatment: "Proposed", amount: String(-big) }),
      difference({ treatment: "Corrected", amount: "-400" }),
    ],
  });
  assert.deepEqual(totals, {
    net: -big,
    gross: big + 2000n,
    proposed: big,
    corrected: 400n,
  });
});
test("Require decisions, documentation, unique links and balanced journals equal to the finding", () => {
  const { payload, item } = fixture();
  const journal = difference({
    treatment: "Corrected",
    posting: "Journal",
    balance: uuid(),
    lines: [
      { account: "A", cents: "1000" },
      { account: "B", cents: "-750" },
      { account: "C", cents: "-250" },
    ],
  });
  assert.equal(entryIssue(journal), "");
  for (const lines of [
    journal.lines.slice(0, 2),
    [...journal.lines, { account: "D", cents: "0" }],
    [journal.lines[0], { account: "A", cents: "-1000" }],
    [
      { account: "A", cents: "999" },
      { account: "B", cents: "-999" },
    ],
  ])
    assert(entryIssue({ ...journal, lines }));
  const proposed = difference({ treatment: "Proposed" });
  assert(
    registerSchema.safeParse({ ...payload, ready: false, items: [proposed] })
      .success,
  );
  for (const patch of [
    { items: [item, { ...item, id: uuid() }] },
    { items: [proposed] },
    { items: [{ ...item, response: " " }] },
    { items: [{ ...item, treatment: "Corrected" }] },
    { threshold: null },
    { qualitative: "" },
    { conclusion: "" },
  ])
    assert(!registerSchema.safeParse({ ...payload, ...patch }).success);
  assert.equal(
    entryIssue(
      difference({
        amount: "0",
        category: "Disclosure",
        treatment: "Corrected",
      }),
    ),
    "",
  );
});
test("Adjusted schedules only include corrected journals for the exact comparison, never already posted or proposed entries", () => {
  const { payload } = fixture(),
    balance = uuid();
  const trial = [
    { account: "001", opening: "0", closing: "2000" },
    { account: "002", opening: "0", closing: "-2000" },
  ];
  const journal = difference({
    amount: "-1000",
    treatment: "Corrected",
    posting: "Journal",
    balance,
    lines: [
      { account: "001", cents: "-1000" },
      { account: "002", cents: "1000" },
    ],
  });
  const items = [
    journal,
    difference({ ...journal, id: uuid(), treatment: "Proposed" }),
    difference({ ...journal, id: uuid(), treatment: "Uncorrected" }),
    difference({ ...journal, id: uuid(), balance: uuid() }),
    difference({
      treatment: "Corrected",
      posting: "Already reflected",
      balance,
    }),
  ];
  const result = adjusted({ ...payload, ready: false, items }, balance, trial, {
    kind: "lead",
    ledger: uuid(),
    balance,
    threshold: "500",
    lines: trial.map((r) => ({
      account: r.account,
      caption: r.account,
      prior: r.closing,
    })),
    source: "Prior",
    notes: [],
    conclusion: "Checked",
    ready: true,
    retirement: "",
  });
  assert.deepEqual(
    result.rows.map((r) => r.adjusted),
    [1000n, -1000n],
  );
  assert.equal(result.net, 0n);
  assert.equal(result.captions[0].delta, -1000n);
  assert(result.captions.every((c) => c.investigate));
  assert.equal(trial[0].closing, "2000");
});
test("Changed sources, new workpaper errors and concurrent registers revoke completion until reassessed", async () => {
  const { eng, log, payload, register, revised, materiality, review } =
    fixture();
  const status = (events: Event[]) => readiness(events).misstatements.status;
  for (const ref of [revised, materiality]) {
    assert.equal(
      status(
        log.filter(
          (e) => e.payload.kind !== "review" || e.payload.revision !== ref.id,
        ),
      ),
      "Pending source review",
    );
    const next = event(eng, ref.payload, ref.target, [ref.id], "Alex");
    assert.equal(status([...log, next, review(next)]), "Reassess");
  }
  const other = event(eng, revised.payload, uuid(), [], "Alex");
  assert.equal(status([...log, other, review(other)]), "Reassess");
  const branch = event(eng, payload, register.target, [], "Lee");
  assert.equal(status(await copy([...log, branch])), "Conflict");
  const merge = event(
    eng,
    payload,
    register.target,
    [register.id, branch.id],
    "Lee",
  );
  assert.equal(status([...log, branch, merge]), "Awaiting review");
  assert.equal(status([...log, branch, merge, review(merge)]), "Reviewed");
});
test("Archives reject altered signed amounts, foreign sources and self-review", async () => {
  const { base, payload, register, item, review } = fixture();
  for (const patch of [
    { threshold: uuid() },
    { items: [{ ...item, amount: "-1000" }] },
    { items: [{ ...item, paper: uuid() }] },
  ])
    await assert.rejects(
      copy([...base, { ...register, payload: { ...payload, ...patch } }]),
      /Invalid/,
    );
  await assert.rejects(
    copy([...base, register, review(register, "Alex")]),
    /register review/,
  );
});
