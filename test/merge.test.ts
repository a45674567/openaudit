import test from "node:test";
import assert from "node:assert/strict";
import { event, uuid } from "../src/core.ts";
import { combine } from "../server/merge.mjs";

test("independent strategy fields merge and preserve both parents", () => {
  const eng = uuid();
  const strategy = {
    kind: "plan" as const,
    materiality: "",
    risk: "",
    assertion: "",
    procedure: "",
    conclusion: "",
  };
  const base = event(eng, strategy, eng, [], "A");
  const a = event(eng, { ...strategy, risk: "Cutoff" }, eng, [base.id], "A");
  const b = event(
    eng,
    { ...strategy, procedure: "Trace to receipts" },
    eng,
    [base.id],
    "B",
  );
  const merged = combine(base, a, b);
  assert.deepEqual(merged.parents, [a.id, b.id]);
  assert.equal(merged.payload.risk, "Cutoff");
  assert.equal(merged.payload.procedure, "Trace to receipts");
  const changed = event(
    eng,
    { ...strategy, risk: "Valuation" },
    eng,
    [base.id],
    "B",
  );
  assert.equal(combine(base, a, changed), undefined);
  const judgement = event(
    eng,
    { ...strategy, conclusion: "Supported" },
    eng,
    [base.id],
    "B",
  );
  assert.equal(combine(base, a, judgement), undefined);
});
