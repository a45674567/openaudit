import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readyPort } from "./server-start.ts";
import { fixture } from "./quality-fixture.ts";
import { accountBasis } from "../src/accounts-pack.ts";
import { digitalAccounts } from "../src/digital.ts";
import { checkDigitalFacts } from "../src/digital-check.ts";
import {
  digitalKey,
  digitalRecord,
  followUp,
  previousDifferences,
  digitalPaper,
} from "../src/digital-review.ts";
import { sourcesKey } from "../src/verification.ts";
import { event, uuid, type Event } from "../src/core.ts";
import { hash } from "../src/bytes.ts";
import { validateWorkbenchLinks } from "../src/workbench-links.ts";
import { snapshot, restore } from "../src/archive.ts";
import { readiness } from "../src/audit.ts";

async function setup() {
  const { eng, report, log, review } = await fixture();
  log.push(report, review(report));
  const basis = accountBasis(log);
  const { taxonomy, dictionary } = digitalAccounts(basis, eng);
  const digest = async (s: string) => hash(new TextEncoder().encode(s));
  const taxonomyHash = await digest(taxonomy);
  async function run(value?: string, prior?: Event) {
    const facts = dictionary.flatMap(({ concept, periodType }, i) => [
      {
        concept,
        context: "Current" + periodType,
        value: i === 0 && value ? value : basis.facts[i].current,
      },
      { concept, context: "Prior" + periodType, value: basis.facts[i].prior },
    ]);
    return followUp(
      {
        report: report.id,
        taxonomyHash,
        instanceHash: await digest(JSON.stringify(facts)),
        ...checkDigitalFacts(basis, facts),
      },
      "return.xbrl",
      "Alex",
      prior,
    );
  }
  function save(r: Awaited<ReturnType<typeof run>>, prior?: Event) {
    const e = event(
      eng,
      digitalPaper(r),
      prior?.target,
      prior ? [prior.id] : [],
      "Alex",
    );
    e.extensions = { [sourcesKey]: basis.source, [digitalKey]: r };
    return e;
  }
  const r = await run("123.45");
  const open = save(structuredClone(r));
  r.rows[0].explanation = "Reperformed presentation adjustment";
  const explained = save(r);
  const submit = event(
    eng,
    { ...digitalPaper(r), conclusion: "Checked against source", ready: true },
    explained.target,
    [explained.id],
    "Pat",
  );
  submit.extensions = explained.extensions;
  return { eng, log, report, review, run, save, open, explained, submit };
}
test("digital retests keep only unchanged explanations and require a new review", async () => {
  const { log, eng, report, review, run, save, open, explained, submit } =
    await setup();
  assert.ok(readiness([...log, open]).invalid.has(open.target));
  assert.ok(!readiness([...log, explained]).invalid.has(explained.target));
  const work = [...log, explained, submit, review(submit)];
  validateWorkbenchLinks(work);
  const before = readiness(work).reviewed;
  const same = await run("123.45", submit);
  assert.equal(same.rows[0].explanation, "Reperformed presentation adjustment");
  const different = await run("123.46", submit);
  assert.equal(different.rows[0].explanation, "");
  const clean = await run(undefined, submit);
  assert.equal(previousDifferences(clean, submit).length, 1);
  assert.equal(
    previousDifferences({ ...clean, report: uuid() }, submit).length,
    0,
  );
  const retest = save(clean, submit);
  const after = [...work, retest];
  assert.equal(readiness(after).reviewed, before - 1);
  const copy = await restore(
    new File([await snapshot(after, true)], "check.audit"),
  );
  assert.deepEqual(digitalRecord(copy.find((e) => e.id === retest.id)), clean);
  const missingApproval = readiness(
    work.filter(
      (e) => e.payload.kind !== "review" || e.payload.revision !== report.id,
    ),
  );
  assert.equal(missingApproval.reporting.status, "Awaiting review");
  assert.ok(missingApproval.invalid.has(submit.target));
  assert.equal(missingApproval.reviewed, before - 1);
  const next = event(eng, report.payload, report.target, [report.id], "Alex");
  assert.ok(readiness([...work, next]).invalid.has(submit.target));
  validateWorkbenchLinks([...work, next]);
});
test("replay rejects altered figures, invalid sources, omitted checks and self-review after handoff", async () => {
  const { log, open, explained, submit, review, run, save } = await setup();
  for (const change of [
    (r) => r.rows.pop(),
    (r) => (r.rows[0].difference = "0.00"),
    (r) => (r.rows[0].expected = "987654.00"),
    (r) => (r.rows[1].context = r.rows[0].context),
    (r) => (r.rows[0].label = "Other"),
    (r) => (r.report = uuid()),
    (r) => (r.previous = uuid()),
    (r) => (r.checkedBy = "Other"),
  ]) {
    const record = await run("123.45");
    change(record);
    const edited = structuredClone(open);
    edited.extensions![digitalKey] = record;
    assert.throws(
      () => validateWorkbenchLinks([...log, edited]),
      String(change),
    );
  }
  const forged = save(await run("123.45", explained), explained);
  forged.payload = submit.payload;
  assert.throws(() => validateWorkbenchLinks([...log, explained, forged]));
  const events = [...log, explained, submit];
  for (const name of [" ALEX ", "Pat"])
    assert.throws(
      () => validateWorkbenchLinks([...events, review(submit, name)]),
      /review/i,
    );
  assert.throws(() =>
    validateWorkbenchLinks([
      ...events,
      { ...submit, id: uuid(), parents: [submit.id], extensions: undefined },
    ]),
  );
  const wrong = structuredClone(explained);
  wrong.extensions![digitalKey] = {
    ...digitalRecord(wrong)!,
    taxonomyHash: "0".repeat(64),
  };
  await assert.rejects(
    async () =>
      restore(
        new File([await snapshot([...log, wrong], true)], "altered.audit"),
      ),
    /taxonomy/i,
  );
});
test(
  "firm sync validates the digital record and separates the checker from the reviewer",
  { timeout: 30000 },
  async () => {
    const { eng, log, review, explained, submit } = await setup();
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
        digitalReviews = true,
      ) {
        const response = await fetch("http://127.0.0.1:" + port + "/api/sync", {
          method: "POST",
          headers: { Authorization: "Bearer " + accounts[i].token },
          body: JSON.stringify({
            eng,
            cursor: 0,
            events: [e],
            digitalReviews,
          }),
        });
        await response.text();
        return response.status;
      }
      for (const e of log) assert.equal(await send(e), 200, e.payload.kind);
      const altered = structuredClone(explained);
      altered.extensions![digitalKey] = {
        ...digitalRecord(altered)!,
        taxonomyHash: "0".repeat(64),
      };
      assert.equal(await send(altered), 400);
      assert.equal(await send(explained, 0, false), 426);
      assert.equal(await send(explained), 200);
      assert.equal(await send({ ...submit, extensions: undefined }, 2), 400);
      assert.equal(await send(submit, 2), 200);
      assert.equal(await send(review(submit, "Alex"), 0), 403);
      assert.equal(await send(review(submit)), 200);
    } finally {
      proc.kill();
    }
  },
);
