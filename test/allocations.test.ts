import { test } from "node:test";
import assert from "node:assert/strict";
import { schedule } from "../analytics/allocations.ts";
import { event, uuid, type Event } from "../src/core.ts";
const eng = uuid(),
  source = "b".repeat(64);
function example() {
  const rows = [uuid(), uuid()],
    docs = [uuid(), uuid(), uuid()];
  const ev: Event[] = [];
  const fields = {
    supplier: "Example",
    date: "2026-02-20",
    currency: "AUD",
    invoice: "22",
  };
  for (const [i, id] of docs.entries()) {
    ev.push(
      event(
        eng,
        {
          kind: "doc",
          value: {
            ...fields,
            cents: i === 2 ? -200 : 1000,
            name: id + ".pdf",
            hash: (i === 2 ? "c" : "a").repeat(64),
            abn: "",
            gst: "",
            engine: "fixture",
            data: "",
          },
        },
        id,
        [],
        "Test",
      ),
    );
  }
  for (const [i, id] of rows.entries()) {
    ev.push(
      event(
        eng,
        {
          kind: "row",
          value: {
            ...fields,
            cents: i ? 400 : 300,
            description: "",
            source: "Example.csv",
            line: i + 2,
          },
        },
        id,
        [],
        "Test",
      ),
    );
    ev.push(
      event(
        eng,
        {
          kind: "decision",
          value: {
            status: "Matched",
            reason: "synthetic",
            links: (i ? [docs[1]] : [docs[0], docs[2]]).map((doc) => ({ doc })),
          },
        },
        id,
        [],
        "Test",
      ),
    );
  }
  return ev;
}
test("partial allocations share a limit across duplicate PDF copies, with separate credits", () => {
  const ev = example(),
    proposal = schedule(ev, source);
  assert.deepEqual(
    proposal.lines.map((l) => l.cents),
    ["", "-200", ""],
  );
  assert.throws(() => schedule(ev, source, proposal));
  proposal.lines[0].cents = "500";
  proposal.lines[2].cents = "400";
  const result = schedule(ev, source, proposal);
  assert.ok(result.documents && result.transactions);
  assert.deepEqual(
    result.documents.map((d) => d.remainingCents),
    ["100", "0"],
  );
  assert.deepEqual(
    result.transactions.map((d) => d.cents),
    ["300", "400"],
  );
  assert.throws(
    () => schedule(ev, "c".repeat(64), proposal),
    /another snapshot/,
  );
  assert.throws(
    () => schedule(ev, source, { ...proposal, lines: proposal.lines.slice(1) }),
    /Missing/,
  );
  assert.throws(
    () =>
      schedule(ev, source, {
        ...proposal,
        lines: [...proposal.lines, proposal.lines[0]],
      }),
    /Duplicate/,
  );
  for (const [i, n, expected] of [
    [2, "600", /exceeded/],
    [0, "499", /Unreconciled/],
    [1, "200", /sign/],
    [2, "400.0", /Invalid/],
  ] as const) {
    const changed = structuredClone(proposal);
    changed.lines[i].cents = n;
    assert.throws(() => schedule(ev, source, changed), expected);
  }
});
test("allocations require unambiguous current matches and consistent evidence", () => {
  const ev = example();
  const last = ev[ev.length - 1];
  const proposal = schedule(ev, source);
  proposal.lines[0].cents = "500";
  proposal.lines[2].cents = "400";
  const revised = event(eng, last.payload, last.target, [], "Test");
  assert.throws(() => schedule([...ev, revised], source), /conflicts/);
  revised.parents = [last.id];
  assert.throws(() => schedule([...ev, revised], source, proposal), /stale/);
  const doc = ev[1].payload;
  assert.ok(doc.kind === "doc");
  doc.value.cents = 1100;
  assert.throws(() => schedule(ev, source, proposal), /Conflicting totals/);
  doc.value.currency = "USD";
  assert.throws(() => schedule(ev, source), /currency/);
});
