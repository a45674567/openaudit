import { test } from "node:test";
import assert from "node:assert/strict";
import { event, uuid, type Event } from "../src/core.ts";
import { snapshot, restore } from "../src/archive.ts";
import { readiness } from "../src/audit.ts";
import {
  difference,
  confirmationIssue,
  letterSchema,
  confirmationSchema,
  type Confirmation,
} from "../src/confirmations.ts";
import { caseFixture } from "./confirmation-fixture.ts";
import { riskFixture } from "./risk-fixture.ts";

async function copy(events: Event[]) {
  return restore(new File([await snapshot(events)], "test.audit"));
}
const status = (log: Event[]) => readiness(log).requests[0].status;

test("confirmation terms, dates and exact signed reconciliation", async () => {
  const { request, data } = await caseFixture();
  assert.equal(confirmationIssue(request, data), "");
  for (const patch of [
    { mode: "Negative" },
    { mode: "Negative", negativeBasis: "Reason", essential: true },
    { due: "2026-06-29" },
    { book: "-0" },
    { book: "012" },
    { book: "9".repeat(39) },
  ])
    assert.equal(
      letterSchema.safeParse({ ...request, ...patch }).success,
      false,
    );
  for (const patch of [
    { confirmed: "120001" },
    { confirmed: "119999" },
    { sent: "2026-06-29" },
    { dispatch: "" },
    { received: "2026-06-30" },
    { received: null },
    { reliability: "" },
    { conclusion: "" },
    { evidence: [] },
  ])
    assert.ok(confirmationIssue(request, { ...data, ...patch }));
  assert.equal(
    confirmationSchema.safeParse({
      ...data,
      evidence: [...data.evidence, ...data.evidence],
    }).success,
    false,
  );
  const value = "9".repeat(38);
  const reversed = letterSchema.parse({ ...request, book: "-" + value });
  const reported = confirmationSchema.parse({
    ...data,
    confirmed: value,
    reconciliation: [
      { amount: value, reason: "Correction" },
      { amount: value, reason: "Reversal" },
    ],
  });
  assert.deepEqual(difference(reversed, reported), {
    delta: 2n * BigInt(value),
    explained: 2n * BigInt(value),
    residual: 0n,
  });
});
test("negative requests, unreliable replies and refusals need follow-up and alternative evidence", async () => {
  const { request, data } = await caseFixture();
  const negative = letterSchema.parse({
    ...request,
    mode: "Negative",
    negativeBasis: "Documented evaluation",
  });
  const alt: Confirmation = {
    ...data,
    outcome: "No response",
    received: null,
    confirmed: null,
    reconciliation: [],
    followUp: "Reminder",
    alternatives: "Checked receipts",
    evidence: [{ ...data.evidence[0], role: "Alternative" }],
  };
  assert.equal(confirmationIssue(negative, alt), "");
  assert.equal(difference(negative, alt).delta, null);
  for (const patch of [
    { followUp: "" },
    { alternatives: "" },
    { evidence: data.evidence },
    { confirmed: "0" },
    { outcome: "Awaiting reply" as const },
    { outcome: "Management refusal" as const },
    { outcome: "Unreliable reply" as const },
  ])
    assert.ok(confirmationIssue(negative, { ...alt, ...patch }));
  for (const p of [
    alt,
    {
      ...alt,
      outcome: "Management refusal" as const,
      sent: null,
      dispatch: "",
    },
    { ...alt, outcome: "Unreliable reply" as const, received: data.received },
  ]) {
    assert.equal(confirmationIssue(request, p), "");
    assert.match(
      confirmationIssue({ ...request, essential: true }, p),
      /essential/,
    );
  }
});
test("portable confirmations reject dangling links, client responses, draft and self approvals", async () => {
  const { eng, letter, doc, result, data } = await caseFixture();
  const { log, review } = riskFixture(eng);
  const base = [...log, letter, doc];
  assert.equal(
    status(await copy([...base, result, review(result)])),
    "Reviewed",
  );
  assert.ok(doc.payload.kind === "doc");
  const portal = {
    ...doc,
    payload: {
      ...doc.payload,
      value: { ...doc.payload.value, request: uuid() },
    },
  };
  await assert.rejects(copy([...log, letter, portal, result]), /origin/);
  await assert.rejects(copy([...log, doc, result]), /Unknown confirmation/);
  await assert.rejects(copy([...log, letter, result]), /evidence/);
  for (const patch of [
    { paper: doc.id },
    { confirmed: "1" },
    { evidence: [{ ...data.evidence[0], page: 3 }] },
  ])
    await assert.rejects(
      copy([...base, { ...result, payload: { ...data, ...patch } }]),
    );
  await assert.rejects(
    copy([...base, result, review(result, "Alex")]),
    /review/,
  );
  await assert.rejects(
    copy([
      ...base,
      { ...result, payload: { ...data, ready: false } },
      review(result),
    ]),
    /review/,
  );
});
test("completion follows current outcome, workpaper and independent review after conflict or withdrawal", async () => {
  const { eng, letter, doc, result, data } = await caseFixture();
  const { log, paper, review } = riskFixture(eng);
  const base = [...log, letter, doc];
  assert.equal(status(base), "Prepared");
  assert.ok(
    readiness(base).issues.some((s) => s.includes("external confirmation")),
  );
  const linked = event(
    eng,
    { ...data, paper: paper.id },
    letter.id,
    [],
    "Alex",
  );
  const reviewed = [...base, linked, review(linked)];
  assert.deepEqual(readiness(reviewed).issues, []);
  assert.equal(
    status(
      reviewed.filter(
        (e) => e.payload.kind !== "review" || e.payload.revision !== paper.id,
      ),
    ),
    "Pending paper review",
  );
  const changed = event(eng, paper.payload, paper.target, [paper.id], "Alex");
  assert.equal(status([...reviewed, changed, review(changed)]), "Reassess");
  assert.equal(status([...reviewed, result]), "Conflict");
  const merged = event(eng, data, letter.id, [linked.id, result.id], "Alex");
  const resolved = [...reviewed, result, merged];
  assert.equal(status(resolved), "Awaiting review");
  assert.equal(status(await copy([...resolved, review(merged)])), "Reviewed");
  const cancel = event(
    eng,
    {
      ...data,
      outcome: "Withdrawn",
      conclusion: "Duplicate",
      received: null,
      confirmed: null,
      reconciliation: [],
      evidence: [],
    },
    letter.id,
    [merged.id],
    "Alex",
  );
  assert.equal(status([...resolved, cancel]), "Awaiting review");
  assert.equal(
    status(await copy([...resolved, cancel, review(cancel)])),
    "Withdrawn",
  );
});
