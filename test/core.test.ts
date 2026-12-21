import test from "node:test";
import assert from "node:assert/strict";
import {
  amount,
  date,
  decimal,
  match,
  analyse,
  current,
  event,
  uuid,
  type Decision,
} from "../src/core.ts";
const eng = uuid(),
  id = uuid(),
  who = "Tester";
const tx = {
  supplier: "Example",
  invoice: "A-124",
  date: "2026-06-07",
  cents: 100000,
  currency: "AUD",
  description: "Example",
  source: "export.csv",
  line: 2,
  id,
};
test("fixed point imports and strict dates", () => {
  assert.equal(amount("($1,342.07)"), -134207);
  assert.equal(decimal(100000000000000001n), "1000000000000000.01");
  for (const s of ["2.007", "2,03", "123e5", "0x7", ""])
    assert.throws(() => amount(s));
  assert.equal(date("29/02/2024"), "2024-02-29");
  assert.equal(date("30/02/2024"), "");
});
test("matching and duplicate testing", () => {
  const d = {
    ...tx,
    hash: "",
    abn: "",
    gst: "",
    name: "",
    engine: "",
    data: "",
  };
  assert.equal(match(tx, d).score, 100);
  assert.equal(match(tx, { ...d, currency: "USD" }).score, 70);
  assert.deepEqual(analyse([tx, tx])[0].flags, [
    "Duplicate",
    "Weekend",
    "Round amount",
  ]);
});
test("concurrent changes retained, review bound to single version, order independent", () => {
  const decision: Decision = {
    status: "Exception",
    reason: "Verify amount",
    links: [],
  };
  const a = event(eng, { kind: "decision", value: decision }, id, [], who);
  const b = event(eng, { kind: "decision", value: decision }, id, [], who);
  const review = event(
    eng,
    { kind: "review", revision: a.id, text: "Checked" },
    id,
    [],
    "Reviewer",
  );
  assert.equal(current([a, review]).state(id).status, "Reviewed");
  assert.equal(current([a, b, review]).state(id).status, "Conflict");
  const merge = event(
    eng,
    { kind: "decision", value: decision },
    id,
    [a.id, b.id],
    who,
  );
  assert.equal(current([merge, b, review, a]).state(id).status, "Exception");
});
