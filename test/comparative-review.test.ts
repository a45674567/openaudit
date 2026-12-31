import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { fixture } from "./quality-fixture.ts";
import { readyPort } from "./server-start.ts";
import { restore, snapshot } from "../src/archive.ts";
import { event, uuid, type Event } from "../src/core.ts";
import { readiness } from "../src/audit.ts";
import { priorComparison } from "../src/continuity.ts";
import { saveSchedule } from "../src/restatement.ts";
import {
  comparativeKey,
  replayKey,
  comparativePaper,
  replayReceipt,
} from "../src/comparative-review.ts";
import { recordCheck, replayCheck } from "../src/comparative-replay.ts";
import { sourcesKey } from "../src/verification.ts";
import { validateWorkbenchLinks } from "../src/workbench-links.ts";

async function setup() {
  const old = await fixture(),
    now = await fixture();
  if (old.report.payload.kind !== "report" || old.root.payload.kind !== "eng")
    throw Error();
  old.root.payload.period = "2025";
  old.report.payload.periodEnd = "2025-06-30";
  old.report.payload.reportDate = "2025-09-10";
  const prior = new File(
    [await snapshot([...old.log, old.report, old.review(old.report)], true)],
    "Previous.audit",
  );
  const { eng, report, review } = now;
  const log = [...now.log, report, review(report)];
  const data = await priorComparison(log, prior);
  const file = new File([await saveSchedule(data, [])], "Adjustments.json");
  const record = await recordCheck(data, [], "Alex");
  const draft = event(eng, comparativePaper(record), uuid(), [], "Alex");
  draft.extensions = {
    [sourcesKey]: data.current.source,
    [comparativeKey]: record,
  };
  const submit = event(
    eng,
    {
      ...comparativePaper(record),
      conclusion: "Checked prior balances",
      ready: true,
    },
    draft.target,
    [draft.id],
    "Pat",
  );
  submit.extensions = draft.extensions;
  const approval = review(submit);
  approval.extensions = { [replayKey]: replayReceipt(record) };
  return {
    log,
    eng,
    report,
    review,
    data,
    draft,
    submit,
    approval,
    record,
    prior,
    file,
  };
}
test("reviewer repeats the same file checks independently, revisions and source changes reopen the check", async () => {
  const {
    log,
    eng,
    report,
    data,
    draft,
    submit,
    approval,
    record,
    prior,
    file,
  } = await setup();
  const events = [...log, draft, submit, approval];
  assert.deepEqual(
    (await replayCheck([...log, draft, submit], prior, file, record)).receipt,
    replayReceipt(record),
  );
  const base = readiness(events).reviewed;
  const restored = await restore(
    new File([await snapshot(events, true)], "checked.audit"),
  );
  assert.equal(readiness(restored).reviewed, base);
  const changed = event(
    eng,
    report.payload,
    report.target,
    [report.id],
    "Alex",
  );
  assert.ok(readiness([...events, changed]).invalid.has(draft.target));
  await assert.rejects(replayCheck([...events, changed], prior, file, record));
  const retest = event(eng, draft.payload, draft.target, [submit.id], "Alex");
  retest.extensions = {
    ...draft.extensions,
    [comparativeKey]: await recordCheck(data, [], "Alex", submit.id),
  };
  validateWorkbenchLinks([...events, retest]);
  assert.equal(readiness([...events, retest]).reviewed, base - 1);
  assert.ok(!JSON.stringify(record).includes(data.current.entity));
  assert.ok(!JSON.stringify(record).includes("rows"));
});
test("open statements, different explanations, stripped or detached receipts and self-review are refused", async () => {
  const { log, data, draft, submit, approval, record, prior, file } =
    await setup();
  const shifted = structuredClone(data);
  shifted.rows[0].status = "Amount changed";
  await assert.rejects(recordCheck(shifted, [], "Alex"), /open/i);
  await assert.rejects(
    replayCheck(log, prior, file, { ...record, schedule: "0".repeat(64) }),
    /match/i,
  );
  const group = [...log, draft, submit];
  for (const v of [
    { ...approval, by: " alex " },
    { ...approval, by: "Pat" },
    { ...approval, extensions: undefined },
    {
      ...approval,
      extensions: {
        [replayKey]: { ...replayReceipt(record), snapshot: "0".repeat(64) },
      },
    },
  ])
    assert.throws(() => validateWorkbenchLinks([...group, v]));
  for (const v of [
    { ...submit, extensions: undefined },
    {
      ...submit,
      extensions: {
        ...submit.extensions,
        [comparativeKey]: { ...record, checkedBy: "Pat" },
      },
    },
    { ...submit, extensions: { [comparativeKey]: record } },
  ])
    assert.throws(() => validateWorkbenchLinks([...log, draft, v]));
});
test(
  "firm sync requires named comparative reviewers, intact paper links and a matching replay record",
  { timeout: 30000 },
  async () => {
    const { log, eng, draft, submit, approval } = await setup();
    const accounts = ["Alex", "Manager", "Pat"].map((name, i) => ({
      name,
      token: uuid(),
      role: i === 1 ? "reviewer" : "manager",
      engagements: [eng],
    }));
    const proc = spawn(process.execPath, ["server.mjs"], {
      env: {
        ...process.env,
        HOST: "127.0.0.1",
        PORT: "0",
        AUDIT_DB: ":memory:",
        AUDIT_USERS: JSON.stringify(accounts),
      },
    });
    try {
      const port = await readyPort(proc);
      async function send(
        e: Event,
        i = e.payload.kind === "review" ? 1 : 0,
        comparativeReviews = true,
      ) {
        const res = await fetch("http://127.0.0.1:" + port + "/api/sync", {
          method: "POST",
          headers: { Authorization: "Bearer " + accounts[i].token },
          body: JSON.stringify({
            eng,
            cursor: 0,
            events: [e],
            comparativeReviews,
          }),
        });
        await res.text();
        return res.status;
      }
      for (const e of log) assert.equal(await send(e), 200);
      assert.equal(await send(draft, 0, false), 426);
      assert.equal(await send(draft, 2), 403);
      assert.equal(await send(draft), 200);
      assert.equal(await send({ ...submit, extensions: undefined }, 2), 400);
      assert.equal(await send(submit, 2), 200);
      assert.equal(await send({ ...approval, by: "Alex" }, 0), 403);
      assert.equal(await send({ ...approval, extensions: undefined }), 403);
      assert.equal(await send(approval), 200);
    } finally {
      proc.kill();
    }
  },
);
