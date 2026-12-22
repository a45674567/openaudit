import assert from "node:assert/strict";
import test from "node:test";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { fixture } from "./quality-fixture.ts";
import { event, uuid, type Event } from "../src/core.ts";
import {
  relatedSchema,
  relatedTarget,
  listingEvents,
  validateRelated,
  exposure,
  candidates,
  normal,
  type Related,
} from "../src/related.ts";
import { snapshot, restore } from "../src/archive.ts";
import { readiness } from "../src/audit.ts";
async function scenario() {
  const f = await fixture();
  const { eng, paper, report, review } = f;
  const row = event(
    eng,
    {
      kind: "row",
      value: {
        supplier: "ＮＯＲＴＨ  Line",
        invoice: "A1",
        description: "Services",
        date: "2026-06-15",
        currency: "AUD",
        cents: -3205,
        source: "purchases.csv",
        line: 2,
      },
    },
    uuid(),
    [],
    "Alex",
  );
  const log = [...f.log, row];
  const owner = uuid(),
    vendor = uuid();
  const p: Related = {
    kind: "related",
    ready: true,
    enquiry: "Asked directors",
    controls: "Assessed approvals",
    inspection: "Inspected minutes",
    fraud: "Discussed risks",
    scope: "Checked listings",
    disclosure: "Agreed to note",
    representations: "Received",
    governance: "Advised",
    conclusion: "Evaluated",
    resolution: "",
    paper: paper.id,
    population: [row.id],
    parties: [
      {
        id: owner,
        name: "Sam",
        aliases: [],
        via: null,
        nature: "Key management",
        origin: "Management",
        basis: "Appointment",
        response: "",
      },
      {
        id: vendor,
        name: "Supplier Limited",
        aliases: ["North-Line"],
        via: owner,
        nature: "Controlled by",
        origin: "Previously undisclosed",
        basis: "Ownership register",
        response: "Informed team and extended procedures",
      },
    ],
    tests: [
      {
        id: uuid(),
        party: vendor,
        row: row.id,
        reference: "",
        amount: "",
        date: null,
        result: "Significant outside normal course",
        finding: "Management explanation corroborated",
        paper: paper.id,
        risk: log.find((v) => v.payload.kind === "risk")!.id,
        terms: "Reviewed contract and purpose",
        approval: "Board approved",
        arm: true,
        support: "Compared third party terms",
        omitted: true,
        response: "Extended procedures",
      },
    ],
  };
  const register = event(eng, p, relatedTarget(eng), [], "Alex");
  const linked = event(
    eng,
    { ...f.p, related: register.id },
    report.target,
    [report.id],
    "Alex",
  );
  const work = [
    ...log,
    report,
    review(report),
    register,
    review(register),
    linked,
    review(linked),
  ];
  const check = (v: Related) =>
    validateRelated(
      { ...register, payload: relatedSchema.parse(v) },
      new Map(log.map((e) => [e.id, e])),
    );
  return { ...f, log, row, p, register, linked, work, check };
}
const replay = async (log: Event[]) =>
  restore(new File([await snapshot(log)], "related.audit"));
test("related party matching preserves ambiguity and requires separate dispositions", async () => {
  const { log, p, check } = await scenario();
  assert.equal(normal("ＮＯＲＴＨ  Line"), "north line");
  assert.equal(candidates(p.parties, listingEvents(log)).length, 1);
  check(p);
  assert.throws(() => check({ ...p, tests: [] }), /Resolve every/);
  assert.throws(
    () => check({ ...p, tests: [...p.tests, { ...p.tests[0], id: uuid() }] }),
    /once/,
  );
  const parties = [{ ...p.parties[0], aliases: ["North line"] }, p.parties[1]];
  assert.throws(() => check({ ...p, parties }), /Resolve every/);
  const tests = [
    ...p.tests,
    { ...p.tests[0], id: uuid(), party: parties[0].id },
  ];
  check({ ...p, parties, tests });
  const rows = new Map(listingEvents(log).map((e) => [e.id, e]));
  assert.deepEqual(exposure({ ...p, parties, tests }, rows), {
    gross: 3205n,
    net: -3205n,
  });
  const manual = {
    ...p.tests[0],
    id: uuid(),
    row: null,
    reference: "Deed",
    date: "2026-04-12",
    amount: "9007199254740993.50",
  };
  const full = { ...p, tests: [...p.tests, manual] };
  check(full);
  assert.deepEqual(exposure(full, rows), {
    gross: 900719925474102555n,
    net: 900719925474096145n,
  });
  assert.throws(
    () => check({ ...p, tests: [...p.tests, { ...manual, amount: "1.235" }] }),
    /amount/,
  );
});
test("related party conditions, cycles, significant risk and evidence references are enforced", async () => {
  const { p, check } = await scenario();
  const patch = (v: object) =>
    check({ ...p, tests: [{ ...p.tests[0], ...v }] });
  assert.throws(() => patch({ finding: "" }), /exclusion/);
  assert.throws(() => patch({ risk: null }), /significant risk/);
  assert.throws(() => patch({ risk: p.paper }), /active significant risk/);
  assert.throws(() => patch({ approval: "" }), /authorisation/);
  assert.throws(() => patch({ support: "" }), /assertion/);
  assert.throws(() => patch({ response: "" }), /omitted/);
  assert.throws(() => patch({ reference: "Substitution" }), /original/);
  assert.throws(
    () =>
      check({
        ...p,
        parties: [{ ...p.parties[0], via: p.parties[1].id }, p.parties[1]],
      }),
    /circular/,
  );
  assert.throws(
    () =>
      check({
        ...p,
        parties: [p.parties[0], { ...p.parties[1], response: "" }],
      }),
    /investigation/,
  );
  assert.throws(() => check({ ...p, paper: uuid() }), /Missing/);
  check({ ...p, parties: [], tests: [] });
});
test("new listing rows, source changes and concurrent edits reopen reporting and related party review", async () => {
  const { eng, p, register, linked, log, work, row, paper, review } =
    await scenario();
  const a = readiness(await replay(work));
  assert.equal(a.related.status, "Reviewed");
  assert.equal(a.reporting.status, "Reviewed");
  assert.equal(readiness(work.slice(0, -2)).reporting.status, "Reassess");
  const risk = log.find((v) => v.payload.kind === "risk")!;
  for (const next of [
    event(eng, row.payload, uuid(), [], "Alex"),
    event(eng, paper.payload, paper.target, [paper.id], "Alex"),
    event(eng, risk.payload, risk.target, [risk.id], "Alex"),
  ]) {
    const updated = readiness([...work, next]);
    assert.equal(updated.related.status, "Reassess");
    assert.equal(updated.reporting.status, "Reassess");
  }
  const other = event(eng, p, register.target, [], "Casey");
  assert.equal(readiness([...work, other]).related.status, "Conflict");
  const merge = event(
    eng,
    p,
    register.target,
    [register.id, other.id],
    "Morgan",
  );
  await assert.rejects(replay([...work, other, merge]), /reconciled/);
  const merged = {
    ...merge,
    payload: { ...p, resolution: "Included both findings" },
  };
  assert.equal(
    readiness(await replay([...work, other, merged])).related.status,
    "Awaiting review",
  );
  await assert.rejects(
    replay([...log, register, review(register, " Ａlex ")]),
    /related review/,
  );
  await assert.rejects(
    replay([
      ...work.slice(0, -2),
      { ...linked, payload: { ...linked.payload, related: paper.id } } as Event,
    ]),
    /reference/,
  );
});
test(
  "firm server checks related party matches and enforces review roles",
  { timeout: 30000 },
  async () => {
    const { eng, log, register, p, review, linked } = await scenario();
    const users = ["preparer", "reviewer"].map((role, i) => ({
      name: i ? "Manager" : "Alex",
      role,
      token: uuid(),
      engagements: [eng],
    }));
    const port = String(49000 + Math.floor(Math.random() * 7000));
    const proc = spawn(process.execPath, ["server.mjs"], {
      env: {
        ...process.env,
        HOST: "127.0.0.1",
        PORT: port,
        AUDIT_DB: ":memory:",
        AUDIT_USERS: JSON.stringify(users),
      },
    });
    try {
      await once(proc.stdout, "data");
      const send = async (e: Event, i = e.payload.kind === "review" ? 1 : 0) =>
        (
          await fetch("http://127.0.0.1:" + port + "/api/sync", {
            method: "POST",
            headers: { Authorization: "Bearer " + users[i].token },
            body: JSON.stringify({ eng, cursor: 0, events: [e] }),
          })
        ).status;
      for (const e of log) assert.equal(await send(e), 200, e.payload.kind);
      assert.equal(
        await send({ ...register, payload: { ...p, tests: [] } }),
        400,
      );
      assert.equal(await send(register, 1), 403);
      assert.equal(await send(register), 200);
      assert.equal(await send(review(register), 0), 403);
      assert.equal(await send(review(register)), 200);
      assert.equal(await send(linked), 200);
    } finally {
      proc.kill();
    }
  },
);
