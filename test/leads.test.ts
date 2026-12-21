import test from "node:test";
import assert from "node:assert/strict";
import { event, uuid, type Event } from "../src/core.ts";
import { snapshot, restore } from "../src/archive.ts";
import { hash, encode } from "../src/bytes.ts";
import { readiness } from "../src/audit.ts";
import {
  leadSchema,
  parseMapping,
  summarise,
  type Lead,
} from "../src/leads.ts";
import { riskFixture } from "./risk-fixture.ts";

const trial = [
  { account: "0001", opening: "0", closing: "12000" },
  { account: "0002", opening: "0", closing: "-12000" },
];
const input = [
  ["prior", "account", "caption"],
  ["100", "0001", "Bank"],
  ["-100", "0002", "Bank"],
];
const lines = parseMapping(input, trial);

async function setup() {
  const { eng, log, review, paper, risk, assessment } = riskFixture();
  const data = new TextEncoder().encode("ledger");
  const ledger = event(
    eng,
    {
      kind: "ledger",
      source: "book.csv",
      sourceHash: "1".repeat(64),
      hash: await hash(data),
      engine: "test",
      data: encode(data),
      accepted: 2,
      rejected: 0,
      imbalances: 0,
      flagged: 0,
      debit: "120",
      credit: "120",
    },
    uuid(),
    [],
    "Alex",
  );
  const balance = event(
    eng,
    {
      kind: "balance",
      source: "trial.csv",
      sourceHash: "2".repeat(64),
      ledgerHash: await hash(data),
      trial,
      movements: [
        { account: "0001", debit: "12000", credit: "0" },
        { account: "0002", debit: "0", credit: "12000" },
      ],
      investigation: "",
      conclusion: "Tied",
    },
    ledger.id,
    [],
    "Alex",
  );
  const dataLead: Lead = {
    kind: "lead",
    ledger: ledger.id,
    balance: balance.id,
    threshold: "2000",
    source: "Prior",
    ready: true,
    retirement: "",
    lines,
    notes: [
      {
        caption: "Bank",
        explanation: "Compared both accounts",
        papers: [paper.id],
      },
    ],
    conclusion: "Agreed",
  };
  const lead = event(eng, dataLead, ledger.target, [], "Alex");
  log.push(ledger, balance, review(balance), lead, review(lead));
  return {
    eng,
    ledger,
    balance,
    log,
    lead,
    dataLead,
    paper,
    risk,
    review,
    assessment,
  };
}
test("Caption import preserves account codes and rejects missing, duplicate, foreign and formula cells", () => {
  assert.equal(lines[0].account, "0001");
  for (const rows of [
    input.slice(0, 2),
    [...input, input[1]],
    ...["1", "0003", "[formula]"].map((code) => [
      input[0],
      ["100", code, "Bank"],
      input[2],
    ]),
    [input[0], ["1.011", "0001", "Bank"], input[2]],
  ])
    assert.throws(() => parseMapping(rows, trial));
});
test("Offsetting movements, signed percentages, zero denominators and exact amounts above the safe integer range", async () => {
  const { dataLead: p } = await setup();
  const report = summarise(p, trial);
  assert.equal(report.captions[0].delta, 0n);
  assert.equal(report.captions[0].investigate, true);
  assert.equal(report.captions[0].bp, null);
  assert.equal(report.rows[1].bp, -2000n);
  assert.equal(report.issue, "");
  assert.match(summarise({ ...p, notes: [] }, trial).issue, /Explain/);
  assert.equal(
    summarise({ ...p, threshold: "2001" }, trial).captions[0].investigate,
    false,
  );
  const big = 900719925474099311n;
  const large = summarise(
    {
      ...p,
      lines: lines.map((l, i) => ({ ...l, prior: String(i ? -big : big) })),
    },
    trial.map((r, i) => ({ ...r, closing: String(i ? -big - 1n : big + 1n) })),
  );
  assert.equal(large.rows[0].delta, 1n);
  const rounded = summarise(
    { ...p, lines: lines.map((l, i) => ({ ...l, prior: i ? "-32" : "32" })) },
    trial.map((r, i) => ({ ...r, closing: i ? "-33" : "33" })),
  );
  assert.deepEqual(
    rounded.rows.map((r) => r.bp),
    [313n, -313n],
  );
  const partial = summarise(
    { ...p, lines: lines.map((l) => ({ ...l, prior: null })) },
    trial,
  );
  assert.equal(partial.captions[0].delta, null);
  assert.equal(partial.gaps, 2);
});
async function copy(events: Event[]) {
  return restore(new File([await snapshot(events)], "test.audit"));
}
test("Lead schedule restores only with exact revisions, complete balanced figures and independent review", async () => {
  const { log, lead, dataLead: p, review, ledger } = await setup();
  assert.deepEqual(readiness(await copy(log)).issues, []);
  const before = log.slice(0, -2);
  for (const change of [
    { lines: lines.slice(1) },
    { balance: uuid() },
    { ledger: uuid() },
    { notes: [] },
    { notes: [{ ...p.notes[0], papers: [ledger.id] }] },
    { lines: [lines[0], { ...lines[1], prior: "-9999" }] },
  ])
    await assert.rejects(
      copy([...before, { ...lead, payload: { ...p, ...change } }]),
    );
  assert(!leadSchema.safeParse({ ...p, threshold: "abc" }).success);
  assert(!leadSchema.safeParse({ ...p, lines: [lines[0], lines[0]] }).success);
  await assert.rejects(
    copy([...before, lead, review(lead, "Alex")]),
    /Invalid lead review/,
  );
  await assert.rejects(
    copy([
      ...before,
      { ...lead, payload: { ...p, ready: false } },
      review(lead),
    ]),
    /Invalid lead review/,
  );
});
test("Schedule approval depends on the current comparison, risk and paper, with explicit reconciliation and retirement", async () => {
  const { eng, log, lead, dataLead, balance, risk, assessment, review, paper } =
    await setup();
  const status = (events: Event[]) => readiness(events).leads[0].status;
  for (const item of [balance, risk, paper]) {
    assert.equal(
      status(
        log.filter(
          (e) => e.payload.kind !== "review" || e.payload.revision !== item.id,
        ),
      ),
      "Pending source review",
    );
    const replacement = event(
      eng,
      item === risk ? assessment : item.payload,
      item.target,
      [item.id],
      "Alex",
    );
    assert.equal(
      status([...log, replacement, review(replacement)]),
      "Reassess",
    );
  }
  const branch = event(
    eng,
    { ...dataLead, source: "Other" },
    lead.target,
    [],
    "Jane",
  );
  assert.equal(status([...log, branch]), "Conflict");
  const merge = event(eng, dataLead, lead.target, [branch.id, lead.id], "Alex");
  const resolved = [...log, branch, merge];
  assert.equal(status(resolved), "Awaiting review");
  assert.equal(status([...resolved, review(merge)]), "Reviewed");
  const withdrawal = event(
    eng,
    { ...dataLead, retirement: "Replaced source" },
    lead.target,
    [merge.id],
    "Alex",
  );
  assert.equal(status([...resolved, withdrawal]), "Awaiting review");
  assert.equal(
    status(await copy([...resolved, withdrawal, review(withdrawal)])),
    "Retired",
  );
});
