import test from "node:test";
import assert from "node:assert/strict";
import {
  balance,
  compare,
  parseTrial,
  ledgerMovements,
  toCents,
} from "../src/balance.ts";
import { event, uuid } from "../src/core.ts";
import { hash, encode } from "../src/bytes.ts";
import { snapshot, restore } from "../src/archive.ts";
import { readiness } from "../src/audit.ts";

const header = ["closing", "account", "opening"];
const trial = parseTrial([
  header,
  ["1.02", "0001", "0"],
  ["-1.02", "200", "0"],
]);
const movements = ledgerMovements([
  { account: "0001", debit: "1.01", credit: "0" },
  { account: "200", debit: "0", credit: "1.01" },
]);
const input = {
  trial,
  movements,
  kind: "balance" as const,
  source: "client.csv",
  sourceHash: "1".repeat(64),
  ledgerHash: "2".repeat(64),
  conclusion: "Pending adjustment",
  investigation: "Compared to register",
};
test("Exact cents, signed credits, zero-padded accounts and offsetting exceptions", () => {
  assert.equal(toCents("9007199254740993.11"), "900719925474099311");
  assert.equal(toCents("-0.0"), "0");
  const r = compare(input);
  assert.equal(r.exceptions, 2);
  assert.equal(r.controls, 0);
  assert.equal(r.absolute, 2n);
  assert.deepEqual(
    r.rows.map((a) => [a.account, a.difference]),
    [
      ["0001", 1n],
      ["200", -1n],
    ],
  );
  assert.throws(() => balance.parse({ ...input, investigation: "   " }));
  const clean = {
    ...input,
    trial: parseTrial([header, ["1.01", "0001", "0"], ["-1.01", "200", "0"]]),
    investigation: "",
  };
  assert.equal(compare(balance.parse(clean)).exceptions, 0);
});
test("Invalid columns, duplicate accounts, rounding and truncation are refused", () => {
  for (const rows of [
    [header, ["0", "1", "0"], ["0", " 1", "1"]],
    [header, ["1.005", "001", "0"]],
    [header, ["[formula]", "001", "0"]],
    [header, ["0", "1", ""]],
    [
      ["account", "closing", "debit"],
      ["a", "0", "1"],
    ],
  ])
    assert.throws(() => parseTrial(rows));
  assert.throws(() => ledgerMovements(Array(10001).fill({})), /10,000/);
  assert.throws(() =>
    balance.parse({ ...input, movements: movements.concat(movements) }),
  );
});
test("Distinguish missing codes from zero activity and separate control failures", () => {
  const r = compare({
    trial: parseTrial([
      header,
      ["1", "0001", "0"],
      ["1", "300", "1"],
      ["2", "400", "1"],
    ]),
    movements,
  });
  assert.equal(r.controls, 2);
  assert.equal(r.missing, 1);
  assert.deepEqual(
    r.rows.map((a) => a.status),
    [
      "Difference",
      "Missing from trial balance",
      "No activity",
      "Movement without ledger",
    ],
  );
  assert.equal(r.rows[1].difference, null);
  assert.equal(r.absolute, 101n);
  assert.equal(r.exceptions, 5);
});
test("Approvals bind to a single balance revision and conflict resolution requires fresh approval", async () => {
  const eng = uuid(),
    data = new TextEncoder().encode("ledger fixture");
  const root = event(
    eng,
    { kind: "eng", name: "client", period: "26" },
    eng,
    [],
    "A",
  );
  const ledger = event(
    eng,
    {
      kind: "ledger",
      source: "ledger.csv",
      sourceHash: "0".repeat(64),
      hash: await hash(data),
      data: encode(data),
      accepted: 2,
      rejected: 0,
      imbalances: 0,
      flagged: 0,
      credit: "1.01",
      debit: "1.01",
      engine: "test",
    },
    uuid(),
    [],
    "A",
  );
  const payload = { ...input, ledgerHash: await hash(data) };
  const first = event(eng, payload, ledger.id, [], "A");
  const review = (revision: string, by = "B") =>
    event(
      eng,
      { kind: "review", revision, text: "Checked" },
      ledger.id,
      [],
      by,
    );
  const log = [root, ledger, first, review(first.id)];
  const copy = async (events: typeof log) =>
    restore(new File([await snapshot(events)], "x.audit"));
  const pending = (events: typeof log) =>
    readiness(events).issues.some((s) => s.includes("trial balance"));
  assert.equal(pending(await copy(log)), false);
  const conflict = event(eng, payload, ledger.id, [], "C");
  log.push(conflict);
  assert.equal(pending(await copy(log)), true);
  const resolved = event(eng, payload, ledger.id, [first.id, conflict.id], "A");
  log.push(resolved);
  assert.equal(pending(await copy(log)), true);
  await assert.rejects(
    copy([...log, review(resolved.id, "A")]),
    /Invalid trial balance review/,
  );
  log.push(review(resolved.id));
  assert.equal(pending(await copy(log)), false);
  await assert.rejects(
    copy([...log, { ...first, id: uuid(), target: uuid() }]),
    /Invalid trial balance/,
  );
  await assert.rejects(
    copy([
      ...log,
      {
        ...first,
        id: uuid(),
        payload: { ...payload, movements: [movements[0]] },
      },
    ]),
    /control totals/,
  );
});
