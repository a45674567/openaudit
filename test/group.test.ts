import { reopenGroup, returnLabel, recheckKey } from "../src/group.ts";
import { readyPort } from "./server-start.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { event, uuid, type Event } from "../src/core.ts";
import {
  groupTarget,
  groupSchema,
  consolidate,
  parseAdjustments,
  validateGroup,
  type Group,
} from "../src/group.ts";
import { snapshot, restore } from "../src/archive.ts";
import { fixture } from "./quality-fixture.ts";
import { readiness } from "../src/audit.ts";

async function scenario() {
  const f = await fixture();
  const { eng, paper, log, review, report } = f;
  const input = (n: string) => [
    { account: "A", opening: "0", closing: n },
    { account: "B", opening: "0", closing: "-" + n },
  ];
  const g: Group = {
    kind: "group",
    ready: true,
    threshold: log.find((e) => e.payload.kind === "threshold")!.id,
    balance: f.p.balance,
    trivial: "30",
    scope: "Both companies",
    risks: "Common controls",
    testing: "Tested adjustments",
    communication: "Board updated",
    conclusion: "Sufficient",
    resolution: "",
    components: ["HQ", "SUB"].map((code, i) => ({
      code,
      name: code,
      team: i ? "Component auditor" : "Group team",
      auditor: "Sam",
      performance: "799",
      reporting: "30",
      sent: "2026-01-01",
      due: "2026-02-12",
      acknowledged: "2026-01-02",
      received: "2026-02-13",
      competence: "Team assessment",
      instructions: "Test sales",
      findings: "No issues",
      review: "Reviewed component file",
      paper: paper.id,
      data: {
        source: code + ".csv",
        hash: String(i).repeat(64),
        trial: input(i ? "40" : "80"),
      },
    })),
    adjustments: {
      source: "adjustments.csv",
      hash: "3".repeat(64),
      lines: parseAdjustments([
        ["journal", "component", "account", "opening", "closing", "reason"],
        ["E1", "HQ", "A", "0", "-0.20", "Intercompany"],
        ["E1", "SUB", "B", "0", "0.20", "Intercompany"],
      ]),
    },
  };
  const group = event(eng, g, groupTarget(eng), [], "Alex");
  const linked = event(
    eng,
    { ...f.p, group: group.id },
    report.target,
    [report.id],
    "Alex",
  );
  const work = [
    ...log,
    report,
    review(report),
    group,
    review(group),
    linked,
    review(linked),
  ];
  const check = (p: Group) =>
    validateGroup(
      { ...group, payload: groupSchema.parse(p) },
      new Map(log.map((e) => [e.id, e])),
    );
  return { ...f, g, group, linked, work, check };
}
const roundTrip = async (log: Event[]) =>
  restore(new File([await snapshot(log)], "group.audit"));

test("component materiality limits, response chronology, references and journal controls", async () => {
  const { g, check } = await scenario();
  check(g);
  const change = (patch: object) =>
    check({
      ...g,
      components: [g.components[0], { ...g.components[1], ...patch }],
    });
  assert.throws(() => change({ performance: "800" }), /lower/);
  assert.throws(() => change({ reporting: "31" }), /threshold/);
  assert.throws(() => change({ acknowledged: null }), /acknowledgement/);
  assert.throws(() => change({ sent: "2026-03-01" }), /instructions/);
  assert.throws(() => change({ code: "HQ" }), /unique/);
  assert.throws(() => change({ paper: uuid() }), /workpaper/);
  assert.throws(() => check({ ...g, balance: g.threshold }), /balance/);
  assert.throws(
    () => check({ ...g, components: g.components.slice(1) }),
    /at least two/,
  );
  const lines = g.adjustments!.lines;
  assert.throws(
    () =>
      check({
        ...g,
        adjustments: {
          ...g.adjustments!,
          lines: [lines[0], { ...lines[1], journal: "E2" }],
        },
      }),
    /Balance both/,
  );
  assert.throws(
    () =>
      check({
        ...g,
        adjustments: {
          ...g.adjustments!,
          lines: [lines[0], { ...lines[1], component: "OTHER" }],
        },
      }),
    /Unknown/,
  );
  assert.throws(() => check({ ...g, adjustments: null }), /Reconcile/);
  assert.throws(
    () =>
      parseAdjustments([
        ["journal", "component", "account", "opening", "closing", "reason"],
        ["E", "HQ", "A", "0", "0.001", "transfer"],
      ]),
    /row 2/,
  );
});
test("opening mismatches and absent zero accounts survive netting and unsafe integer sizes", async () => {
  const { g, src } = await scenario();
  assert.equal(consolidate(g, src.trial).exceptions, 0);
  const rows = g.components[0].data!.trial;
  rows[0].opening = "90071992547409931234";
  rows[1].opening = "-90071992547409931234";
  rows.push({ account: "NIL", opening: "0", closing: "0" });
  const r = consolidate(g, src.trial);
  assert.equal(r.exceptions, 3);
  assert.equal(r.rows[0].opening, 90071992547409931234n);
  assert.equal(r.rows[2].status, "Missing group account");
});
test("group approval and matching report survive restore, edits and conflicts reopen review", async () => {
  const { work, log, review, group, g, eng, linked, check } = await scenario();
  const a = readiness(await roundTrip(work));
  assert.equal(a.groupAudit.status, "Reviewed");
  assert.equal(a.reporting.status, "Reviewed");
  assert.equal(readiness(work.slice(0, -2)).reporting.status, "Reassess");
  assert.equal(readiness([...log, group]).groupAudit.status, "Awaiting review");
  for (const kind of ["balance", "paper", "threshold"]) {
    const e = log.find((e) => e.payload.kind === kind)!;
    const next = event(eng, e.payload, e.target, [e.id], "Alex");
    const r = readiness([...work, next, review(next)]);
    assert.equal(r.groupAudit.status, "Reassess");
    assert.equal(r.reporting.status, "Reassess");
  }
  const early = event(
    eng,
    {
      ...linked.payload,
      reportDate: "2026-02-11",
      periodEnd: "2025-12-31",
    } as typeof linked.payload,
    linked.target,
    linked.parents,
    "Alex",
  );
  await assert.rejects(
    roundTrip([...work.slice(0, -2), early]),
    /precede component/,
  );
  const concurrent = event(eng, g, group.target, [], "Sam");
  assert.equal(readiness([...work, concurrent]).groupAudit.status, "Conflict");
  const merge = event(eng, g, group.target, [group.id, concurrent.id], "Sam");
  await assert.rejects(roundTrip([...work, concurrent, merge]), /reconciled/);
  const fixed = {
    ...merge,
    payload: { ...g, resolution: "Reviewed both files" },
  };
  assert.equal(
    readiness(await roundTrip([...work, concurrent, fixed])).groupAudit.status,
    "Awaiting review",
  );
  await assert.rejects(
    roundTrip([...log, group, review(group, " ALEX ")]),
    /group review/,
  );
  await assert.rejects(
    roundTrip([
      ...log,
      group,
      {
        ...linked,
        parents: [],
        payload: { ...linked.payload, group: uuid() },
      } as Event,
    ]),
    /group reference/,
  );
  assert.throws(() => check({ ...g, threshold: uuid() }), /materiality/);
});
test(
  "firm server recomputes consolidation and enforces group review roles",
  { timeout: 30000 },
  async () => {
    const { eng, log, group, g, review, linked } = await scenario();
    const users = ["preparer", "reviewer"].map((role, i) => ({
      name: i ? "Manager" : "Alex",
      role,
      token: uuid(),
      engagements: [eng],
    }));
    const proc = spawn(process.execPath, ["server.mjs"], {
      env: {
        ...process.env,
        HOST: "127.0.0.1",
        PORT: "0",
        AUDIT_DB: ":memory:",
        AUDIT_USERS: JSON.stringify(users),
      },
    });
    try {
      const port = await readyPort(proc);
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
        await send({ ...group, payload: { ...g, adjustments: null } }),
        400,
      );
      assert.equal(await send(group, 1), 403);
      assert.equal(await send(group), 200);
      assert.equal(await send(review(group), 0), 403);
      assert.equal(await send(review(group)), 200);
      assert.equal(await send(linked), 200);
    } finally {
      proc.kill();
    }
  },
);

test("superseded returns reopen group and report review, preserving the earlier evidence and history", async () => {
  const { work, group, eng, g, review } = await scenario();
  const snapshot = {
    workspace: uuid(),
    period: "June 2026",
    revision: uuid(),
    review: uuid(),
  };
  const sub = g.components[1];
  sub.data = { ...sub.data!, source: returnLabel("SUB", snapshot), snapshot };
  group.payload = g;
  assert.equal(readiness(work).groupAudit.status, "Reviewed");
  const replacement = event(
    eng,
    reopenGroup(g, ["SUB"]),
    group.target,
    [group.id],
    "Component return check",
  );
  replacement.extensions = { [recheckKey]: { version: 1, codes: ["SUB"] } };
  const restored = await roundTrip([...work, replacement]);
  const state = readiness(restored);
  assert.equal(state.groupAudit.status, "Reassess");
  assert.equal(state.reporting.status, "Reassess");
  assert.ok(state.groupAudit.blocked);
  assert.equal(g.components[1].data!.snapshot!.revision, snapshot.revision);
  assert.equal(g.components[1].review, "Reviewed component file");
  const next = event(eng, g, group.target, [replacement.id], "Alex");
  assert.equal(
    readiness([...restored, next]).groupAudit.status,
    "Awaiting review",
  );
  assert.equal(
    readiness([...restored, next, review(next)]).reporting.status,
    "Reassess",
  );
  const altered = structuredClone(replacement);
  altered.payload.scope = "Unrelated replacement";
  await assert.rejects(roundTrip([...work, altered]), /recheck/i);
});
