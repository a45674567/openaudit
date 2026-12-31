import test from "node:test";
import assert from "node:assert/strict";
import { event, uuid, type Event } from "../src/core.ts";
import { riskSchema } from "../src/risk.ts";
import { readiness } from "../src/audit.ts";
import { snapshot, restore } from "../src/archive.ts";
import { combine } from "../server/merge.mjs";
import { riskFixture } from "./risk-fixture.ts";

async function copy(log: Event[]) {
  return restore(new File([await snapshot(log)], "test.audit"));
}
test("Require a response to every assertion with stable, distinct IDs and assigned timing", () => {
  const { assessment, step } = riskFixture();
  const missing = { ...assessment, assertions: ["Occurrence", "Completeness"] };
  assert(!riskSchema.safeParse(missing).success);
  assert(riskSchema.safeParse({ ...missing, ready: false }).success);
  assert(!riskSchema.safeParse({ ...assessment, steps: [step, step] }).success);
  assert(
    !riskSchema.safeParse({ ...assessment, steps: [{ ...step, timing: "  " }] })
      .success,
  );
  assert(
    !riskSchema.safeParse({
      ...assessment,
      assertions: ["Occurrence", "Overall response"],
    }).success,
  );
  assert(
    riskSchema.safeParse({
      ...assessment,
      assertions: ["Overall response"],
      steps: [
        { ...step, assertion: "Overall response", method: "Overall response" },
      ],
    }).success,
  );
  assert(
    riskSchema.safeParse({
      ...missing,
      steps: [step, { ...step, id: uuid(), assertion: "Completeness" }],
    }).success,
  );
});
test("A paper alone cannot close other procedures or an unreviewed risk", () => {
  const { eng, risk, assessment, step, data, review, root } = riskFixture();
  const response = { ...step, id: uuid(), method: "Test of controls" as const };
  const multi = event(
    eng,
    { ...assessment, steps: [step, response] },
    risk.target,
    [],
    "A",
  );
  const first = event(
    eng,
    {
      ...data,
      response: { risk: risk.target, revision: multi.id, step: step.id },
    },
    uuid(),
    [],
    "A",
  );
  const other = event(
    eng,
    {
      ...data,
      response: { risk: risk.target, revision: multi.id, step: response.id },
    },
    uuid(),
    [],
    "A",
  );
  const log = [root, multi, first, review(first)];
  assert.deepEqual(
    readiness(log).risks[0].steps.map((s) => s.stage),
    ["Reviewed", "Not started"],
  );
  log.push(other, review(other));
  assert.equal(readiness(log).risks[0].complete, false);
  assert.equal(readiness([...log, review(multi)]).risks[0].complete, true);
});
test("A risk revision or conflict invalidates dependent work and the completion checkpoint", async () => {
  const { eng, log, risk, paper, assessment, data, review } = riskFixture();
  const a = readiness(log);
  assert.deepEqual(a.issues, []);
  const checkpoint = event(
    eng,
    {
      kind: "checkpoint",
      basis: a.basis,
      summary: "Done",
      quality: "Internal",
      report: "Test",
    },
    uuid(),
    [],
    "Alex",
  );
  log.push(checkpoint);
  assert.equal(readiness(await copy(log)).signed.length, 1);
  const revision = event(
    eng,
    { ...assessment, controls: "No reliance" },
    risk.target,
    [risk.id],
    "Alex",
  );
  log.push(revision, review(revision));
  const after = readiness(await copy(log));
  assert(after.invalid.has(paper.target));
  assert.equal(after.signed.length, 0);
  assert.equal(after.risks[0].steps[0].stage, "Reassess");
  const update = event(
    eng,
    { ...data, response: { ...data.response!, revision: revision.id } },
    paper.target,
    [paper.id],
    "Alex",
  );
  log.push(update, review(update));
  assert.deepEqual(readiness(log).issues, []);
  const conflict = event(eng, assessment, risk.target, [risk.id], "J");
  const both = readiness([...log, conflict]);
  assert(both.risks.every((r) => r.status === "Conflict" && !r.complete));
  assert(both.invalid.has(update.target));
  const resolved = event(
    eng,
    assessment,
    risk.target,
    [revision.id, conflict.id],
    "Alex",
  );
  assert.equal(
    readiness([...log, conflict, resolved]).risks[0].status,
    "Awaiting review",
  );
  const retired = event(
    eng,
    { ...assessment, retirement: "Outside the revised scope" },
    risk.target,
    [revision.id],
    "Alex",
  );
  const final = readiness([...log, retired, review(retired)]);
  assert.equal(final.risks[0].status, "Retired");
  assert(final.invalid.has(update.target));
});
test("Review, exact risk links and manual conflict resolution survive the archive boundary", async () => {
  const { eng, root, risk, data, paper, review, assessment } = riskFixture();
  await assert.rejects(
    copy([root, risk, review(risk, "Alex")]),
    /Invalid risk/,
  );
  const draft = event(
    eng,
    { ...assessment, ready: false },
    risk.target,
    [],
    "Alex",
  );
  await assert.rejects(copy([root, draft, review(draft)]), /Invalid risk/);
  for (const change of [
    { assertion: "Accuracy" },
    { procedure: "Other" },
    { risk: "unrelated" },
    { response: { ...data.response!, step: uuid() } },
    { response: { ...data.response!, risk: uuid() } },
  ]) {
    await assert.rejects(
      copy([root, risk, { ...paper, payload: { ...data, ...change } }]),
      /programme link/,
    );
  }
  await assert.rejects(copy([root, paper]), /programme link/);
  const base = event(eng, { ...data, ready: false }, paper.target, [], "Alex");
  const left = event(
    eng,
    { ...data, ready: false, owner: "New owner" },
    paper.target,
    [base.id],
    "Alex",
  );
  const right = event(
    eng,
    { ...data, ready: false, title: "Alternate title" },
    paper.target,
    [base.id],
    "J",
  );
  assert.equal(combine(base, left, right), undefined);
});
