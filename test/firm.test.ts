import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  readJournal,
  appendEntry,
  firmState,
  anniversary,
  results,
  impacts,
  type Entry,
} from "../src/firm.ts";
const sample = () =>
  JSON.parse(
    readFileSync(new URL("../examples/firm.json", import.meta.url), "utf8"),
  ).entries;
const journal = readJournal(sample());
const [system, risk, confirmation, finding, evaluation, remedy] = journal;
const base = journal.slice(0, 4);
const revise = (e: Entry, parents = [e.id]) => ({
  ...e,
  id: randomUUID(),
  parents,
  change: "Compared the revisions and rechecked evidence.",
});
test("annual deadlines, written confirmation register and cyclical partner inspection", () => {
  assert.equal(anniversary("2024-02-29"), "2025-02-28");
  const state = firmState(journal, "2027-03-23");
  assert.equal(state.due, "2027-06-18");
  assert.equal(state.independence[0].needed, true);
  assert.equal(state.inspections[0].due, "2028-06-10");
  assert.equal(state.inspections[0].needed, false);
  assert.equal(firmState(journal, "2028-06-10").inspections[0].needed, true);
  assert.equal(firmState([system], "2026-01-01").independence[0].needed, true);
});
test("an inspector cannot belong to the team or be its quality reviewer", () => {
  for (const inspector of ["SAM  Tran", " Taylor Reeves ", "Dana Shah"]) {
    const rows = sample();
    rows[3].data.inspector = inspector;
    assert.throws(() => readJournal(rows), /inspector/);
  }
  const rows = sample();
  rows[3].data.inspection.completed = "2026-06-11";
  assert.throws(() => readJournal(rows), /completed by/);
});
test("severe effects, timing, scope and accountability constrain system evaluations", () => {
  const e = sample()[4];
  assert.throws(() => appendEntry(base, { ...e, by: "Other" }), /accountable/);
  assert.throws(() => appendEntry(base, e, "officer"), /director/);
  assert.throws(
    () => appendEntry(base, { ...e, date: "2026-03-01" }),
    /predate/,
  );
  e.data.basis.pop();
  assert.throws(() => appendEntry(base, e), /basis/);
  const rows = sample();
  rows[3].data.impact = impacts[3];
  assert.throws(() => readJournal(rows), /except-for/);
  rows[4].data.conclusion = results[0];
  assert.throws(() => readJournal(rows), /severe/);
  rows[4].data.conclusion = results[2];
  readJournal(rows);
  assert.throws(() => readJournal([...base, system]), /Duplicate/);
  assert.throws(() => readJournal([system, confirmation, finding]), /Missing/);
});
test("ineffective actions stay open and assessment belongs to the monitoring lead", () => {
  const entries = journal.slice(0, 5);
  assert.equal(firmState(entries, "2026-07-02").pending.length, 1);
  assert.throws(
    () => appendEntry(entries, { ...remedy, by: "Someone else" }),
    /monitoring lead/,
  );
  const ineffective = sample()[5];
  ineffective.data.outcome = "Ineffective";
  assert.equal(
    firmState([...entries, appendEntry(entries, ineffective)], "2026-07-02")
      .open.length,
    1,
  );
  const latest = firmState(journal, "2026-07-02");
  assert.equal(latest.open.length, 0);
  assert.equal(latest.stale, true);
  const newEval = revise(evaluation);
  assert.equal(
    appendEntry(journal, {
      ...newEval,
      date: "2026-07-03",
      data: { ...newEval.data, conclusion: results[0], basis: latest.basis },
    }).by,
    system.by,
  );
});
test("concurrent risk edits require explicit reconciliation without erasing the evaluation", () => {
  const a = appendEntry(journal, revise(risk)),
    b = appendEntry(journal, revise(risk));
  const merged = readJournal([...journal, a, b]);
  assert.equal(firmState(merged, "2026-08-01").conflicts.length, 1);
  assert.throws(() => appendEntry(merged, revise(a)), /compare/);
  assert.throws(() => appendEntry(merged, revise(evaluation)), /Reconcile/);
  merged.push(appendEntry(merged, revise(a, [a.id, b.id])));
  const s = firmState(merged, "2026-08-01");
  assert.equal(s.conflicts.length, 0);
  assert.equal(s.stale, true);
  assert.equal(s.evaluation.id, evaluation.id);
});
test(
  "firm grants are separate from engagement access, validate authors and preserve concurrent branches",
  { timeout: 20000 },
  async () => {
    const firm = randomUUID(),
      port = String(40000 + Math.floor(Math.random() * 9000));
    const users = ["director", "officer", undefined].map(
      (qualityRole, index) => ({
        name: [system.by, "Oliver", "Morgan"][index],
        token: randomUUID(),
        role: "manager",
        engagements: [firm],
        qualityRole,
        qualityFirm: qualityRole ? firm : undefined,
      }),
    );
    const proc = spawn(process.execPath, ["server.mjs"], {
      env: {
        ...process.env,
        PORT: port,
        HOST: "127.0.0.1",
        AUDIT_DB: ":memory:",
        AUDIT_USERS: JSON.stringify(users),
      },
    });
    try {
      await once(proc.stdout, "data");
      const post = (
        user: number,
        pending: Entry[] = [],
        prefix: Entry[] = [],
        room = firm,
      ) =>
        fetch("http://127.0.0.1:" + port + "/api/firm", {
          method: "POST",
          headers: { Authorization: "Bearer " + users[user].token },
          body: JSON.stringify({
            firm: room,
            cursor: prefix.length,
            last: prefix.at(-1)?.id ?? null,
            pending,
          }),
        });
      assert.equal((await post(2)).status, 403);
      assert.equal((await post(0, [], [], "other")).status, 403);
      assert.equal((await post(1, [system])).status, 403);
      assert.equal((await post(1, [{ ...system, by: "Oliver" }])).status, 400);
      assert.equal(
        (await post(0, [system, { ...risk, system: randomUUID() }])).status,
        400,
      );
      assert.deepEqual((await (await post(0)).json()).entries, []);
      assert.equal((await post(0, journal)).status, 200);
      assert.deepEqual(
        (await (await post(0, journal)).json()).entries,
        journal,
      );
      const a = revise(risk),
        b = { ...revise(risk), by: "Oliver" };
      assert.equal((await post(0, [a], journal)).status, 200);
      const merged = (await (await post(1, [b], journal)).json()).entries;
      assert.equal(firmState(merged, "2026-08-01").conflicts.length, 1);
      const final = (
        await (await post(0, [revise(a, [a.id, b.id])], merged)).json()
      ).entries;
      assert.equal(
        firmState(readJournal(final), "2026-08-01").conflicts.length,
        0,
      );
    } finally {
      proc.kill();
    }
  },
);
