import test from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { event, uuid, type Event } from "../src/core.ts";
import { readiness, checkQuality } from "../src/audit.ts";
import {
  qualitySchema,
  canRecordQuality,
  type Quality,
  workIds,
} from "../src/quality.ts";
import { restore, snapshot } from "../src/archive.ts";
import { plan, qualityFixture } from "./quality-fixture.ts";

const check = (e: Event, prior: Event[]) =>
  checkQuality(e, new Map(prior.map((v) => [v.id, v])));
const copy = async (events: Event[]) =>
  restore(new File([await snapshot(events)], "quality.audit"));
const status = (events: Event[]) => readiness(events).quality.status;

test("appointment eligibility, cooling off, leap years and roles", () => {
  const parses = (patch: object) =>
    qualitySchema.safeParse({ kind: "quality", record: { ...plan, ...patch } })
      .success;
  const prior = { formerPartner: true, servedUntil: "2024-02-29" };
  assert.equal(parses(prior), false);
  assert.ok(parses({ ...prior, date: "2026-03-01" }));
  assert.equal(parses({ ...prior, years: 3, date: "2026-03-01" }), false);
  for (const patch of [
    { years: 1 },
    { ethics: "  " },
    { appointment: "" },
    { reviewer: "" },
    { formerPartner: true },
    { required: false },
  ])
    assert.equal(parses(patch), false);
  assert.equal(canRecordQuality("preparer", plan), false);
  assert.equal(canRecordQuality("reviewer", plan), false);
  assert.ok(canRecordQuality("manager", plan));
});
test("review is limited to the eligible appointee and approved judgement revisions", async () => {
  const {
    eng,
    work,
    start,
    eqr,
    reviewData: d,
    release,
    clearance,
    target,
    report,
  } = await qualityFixture();
  const before = [...work, start];
  const attempt = (record: Quality, by = "Quinn") =>
    event(eng, { kind: "quality", record }, target, [start.id], by);
  assert.throws(() => check({ ...start, by: "  QUINN " }, work), /partner/);
  assert.throws(() => check({ ...eqr, by: "Other" }, before), /independent/);
  const participant = event(
    eng,
    { kind: "quality", record: { ...plan, reviewer: "Manager" } },
    target,
    [],
    "Pat",
  );
  assert.throws(
    () =>
      check(
        {
          ...attempt({ ...d, plan: participant.id }, "Manager"),
          parents: [participant.id],
        },
        [...work, participant],
      ),
    /independent/,
  );
  for (const patch of [
    { report: null },
    { judgements: [] },
    { judgements: [...d.judgements, ...d.judgements] },
    { basis: [...d.basis, ...d.basis] },
    { assistance: "" },
    { notification: " " },
    { concerns: "Still open" },
    { conclusion: "" },
  ])
    assert.equal(
      qualitySchema.safeParse({ kind: "quality", record: { ...d, ...patch } })
        .success,
      false,
    );
  for (const patch of [
    { report: uuid() },
    { date: "2026-09-11" },
    { date: "2025-05-09" },
    { judgements: [{ source: report.id, assessment: "Wrong kind" }] },
  ])
    assert.throws(() => check(attempt({ ...d, ...patch }), before));
  assert.throws(
    () => check({ ...release, parents: [start.id] }, before),
    /completed/,
  );
  assert.throws(
    () => check({ ...release, by: "Quinn" }, [...before, eqr]),
    /partner/,
  );
  assert.throws(
    () =>
      check(
        {
          ...release,
          payload: {
            kind: "quality",
            record: { ...clearance, date: "2026-09-11" },
          },
        },
        [...before, eqr],
      ),
    /date/,
  );
  assert.throws(
    () => check(attempt({ ...d, basis: workIds(work.slice(0, -1)) }), before),
    /reviewed/,
  );
});
test("the partner must respond and the reviewer must evaluate the resolution before clearance", async () => {
  const {
    eng,
    work,
    start,
    eqr,
    reviewData: d,
    release,
    target,
  } = await qualityFixture();
  const issue = event(
    eng,
    {
      kind: "quality",
      record: {
        ...d,
        outcome: "Concerns raised",
        concerns: "Missing cut-off assessment",
      },
    },
    target,
    [start.id],
    "Quinn",
  );
  const first = [...work, start, issue];
  assert.equal(status(first), "Concerns raised");
  await assert.rejects(
    copy([...first, { ...eqr, parents: [issue.id] }]),
    /response/,
  );
  const response = event(
    eng,
    {
      kind: "quality",
      record: {
        stage: "Response",
        date: d.date,
        plan: start.id,
        response: "Verified shipping documents",
      },
    },
    target,
    [issue.id],
    "Pat",
  );
  const second = [...first, response];
  assert.equal(status(second), "Response pending review");
  await assert.rejects(
    copy([...second, { ...eqr, parents: [response.id] }]),
    /response/,
  );
  const resolved = {
    ...eqr,
    parents: [response.id],
    payload: {
      kind: "quality" as const,
      record: { ...d, resolution: "Satisfactory" },
    },
  };
  const signed = await copy([...second, resolved, release]);
  assert.equal(status(signed), "Cleared");
  assert.deepEqual(readiness(signed).issues, []);
  const extra = event(
    eng,
    {
      kind: "plan",
      risk: "Updated",
      assertion: "",
      procedure: "",
      materiality: "",
      conclusion: "",
    },
    eng,
    [],
    "Pat",
  );
  assert.equal(status(await copy([...signed, extra])), "Reassess");
  assert.equal(
    status([...signed, { ...extra, by: "Quinn" }]),
    "Eligibility conflict",
  );
});
test("withdrawals, competing offline plans and reconciliation preserve both branches", async () => {
  const { eng, work, start, reviewData: d, target } = await qualityFixture();
  const withdrawn = event(
    eng,
    {
      kind: "quality",
      record: {
        ...d,
        outcome: "Withdrawn",
        concerns: "New financial relationship",
      },
    },
    target,
    [start.id],
    "Quinn",
  );
  const history = [...work, start, withdrawn];
  assert.equal(status(history), "Replacement needed");
  const revised = event(
    eng,
    {
      kind: "quality",
      record: { ...plan, date: d.date, change: "Replaced reviewer" },
    },
    target,
    [withdrawn.id],
    "Pat",
  );
  await assert.rejects(copy([...history, revised]), /replacement/);
  const branch = event(
    eng,
    { kind: "quality", record: plan },
    target,
    [],
    "Pat",
  );
  assert.equal(status([...history, branch]), "Conflict");
  const merged = event(
    eng,
    {
      kind: "quality",
      record: {
        ...plan,
        date: d.date,
        change: "Considered both plans",
        reviewer: "Charlie",
      },
    },
    target,
    [withdrawn.id, branch.id],
    "Pat",
  );
  const result = await copy([...history, branch, merged]);
  assert.equal(status(result), "Review pending");
  assert.equal(readiness(result).quality.history.length, 4);
});
test("a documented no-review decision still needs partner clearance and version 1.10", async () => {
  const { eng, work, target, clearance } = await qualityFixture();
  const decision = event(
    eng,
    {
      kind: "quality",
      record: {
        ...plan,
        required: false,
        appointment: "",
        reviewer: "",
        eligibility: "",
      },
    },
    target,
    [],
    "Pat",
  );
  const clear = event(
    eng,
    { kind: "quality", record: { ...clearance, plan: decision.id } },
    target,
    [decision.id],
    "Pat",
  );
  const log = [...work, decision, clear];
  assert.equal(status(log.slice(0, -1)), "Partner assessment");
  assert.equal(status(await copy(log)), "Cleared");
  await assert.rejects(copy([...work, { ...decision, target: eng }]), /target/);
  const zip = await JSZip.loadAsync(await snapshot(log));
  const m = JSON.parse(await zip.file("manifest.json")!.async("string"));
  assert.equal(m.version, "1.10");
  zip.file("manifest.json", JSON.stringify({ ...m, version: "1.9" }));
  await assert.rejects(
    restore(
      new File([await zip.generateAsync({ type: "uint8array" })], "bad.audit"),
    ),
    /1.10/,
  );
});

test("impaired reviewers can withdraw while a concern is open but cannot complete the review", async () => {
  const { eng, target, start, work, reviewData: d } = await qualityFixture();
  const concern = event(
    eng,
    {
      kind: "quality",
      record: {
        ...d,
        outcome: "Concerns raised",
        concerns: "Evidence not yet available",
      },
    },
    target,
    [start.id],
    "Quinn",
  );
  const extra = event(
    eng,
    {
      kind: "plan",
      risk: "Change",
      assertion: "",
      procedure: "",
      materiality: "",
      conclusion: "",
    },
    eng,
    [],
    "Quinn",
  );
  const log = [...work, start, concern, extra];
  assert.equal(status(log), "Eligibility conflict");
  const record = { ...d, basis: workIds(log) };
  const action = event(
    eng,
    { kind: "quality", record },
    target,
    [concern.id],
    "Quinn",
  );
  await assert.rejects(copy([...log, action]), /independent/);
  const withdrawal = event(
    eng,
    {
      kind: "quality",
      record: {
        ...record,
        outcome: "Withdrawn",
        concerns: "Participated in planning",
        notification: "Advised the appointing officer and partner.",
      },
    },
    target,
    [concern.id],
    "Quinn",
  );
  assert.equal(status(await copy([...log, withdrawal])), "Replacement needed");
  assert.equal(
    qualitySchema.safeParse({
      kind: "quality",
      record: { ...d, outcome: "In progress", concerns: "Unaddressed" },
    }).success,
    false,
  );
});
