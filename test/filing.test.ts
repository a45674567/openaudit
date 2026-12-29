import { readyPort } from "./server-start.ts";
import assert from "node:assert/strict";
import test from "node:test";
import { spawn } from "node:child_process";
import { assembly, filingFixture } from "./filing-fixture.ts";
import { event, uuid, type Event } from "../src/core.ts";
import { readiness } from "../src/audit.ts";
import {
  makeFiling,
  filingState,
  minimumRetention,
  deadline,
  verifyFiling,
} from "../src/filing.ts";
import { restore, snapshot } from "../src/archive.ts";
import { kinds, type RecordData } from "../src/filing-schema.ts";
test("calendar days, group report and Corporations Act retention floors", () => {
  assert.equal(deadline("2024-01-01", 60), "2024-03-01");
  assert.equal(deadline("2026-09-10", 60), "2026-11-09");
  assert.equal(minimumRetention("2024-02-29", false, null), "2029-03-01");
  assert.equal(
    minimumRetention("2026-09-10", true, "2026-11-02"),
    "2033-09-10",
  );
  assert.equal(
    minimumRetention("2026-09-10", false, "2026-11-02"),
    "2031-11-02",
  );
  assert.equal(
    minimumRetention("2026-09-10", true, "2029-11-02"),
    "2034-11-02",
  );
});
test("report date pins the cleared partner, report and current completion assessment", async () => {
  const { base, work, plan, open, locked } = await filingFixture();
  const start = (patch: object) =>
    makeFiling(base, "Pat", "2026-09-10", { ...plan, ...patch });
  await assert.rejects(
    makeFiling(work, "Pat", "2026-09-10", plan),
    /Completion/,
  );
  await assert.rejects(makeFiling(base, "Pat", "2026-09-11", plan), /report/);
  await assert.rejects(
    makeFiling(base, "Taylor", "2026-09-10", plan),
    /partner/,
  );
  await assert.rejects(start({ days: 61 }));
  await assert.rejects(start({ retainUntil: "2033-09-09" }), /minimum/);
  await assert.rejects(start({ report: uuid() }), /report/);
  await assert.rejects(start({ clearance: uuid() }), /partner/);
  await assert.rejects(
    makeFiling(open, "Pat", "2026-11-10", assembly),
    /delay/,
  );
  await makeFiling(open, "Pat", "2026-11-10", {
    ...assembly,
    late: "Notified leadership.",
  });
  await assert.rejects(
    makeFiling(locked, "Pat", "2026-11-09", assembly),
    /locking/,
  );
  assert.equal(readiness(locked).signed.length, 1);
  assert.equal(readiness(locked).quality.status, "Cleared");
});
test("the archival chain preserves source revisions and detects modified or missing work", async () => {
  const { locked, seal, open } = await filingFixture();
  const digest = await verifyFiling(locked);
  assert.equal(digest, await verifyFiling(locked.slice().reverse()));
  const restored = await restore(
    new File([await snapshot(locked)], "retained.audit"),
  );
  assert.equal(await verifyFiling(restored), digest);
  const replaced = structuredClone(locked);
  replaced[0].by = "Different preparer";
  await assert.rejects(snapshot(replaced), /fingerprint/);
  await assert.rejects(
    verifyFiling([...locked, { ...seal, id: uuid() }]),
    /Competing/,
  );
  await assert.rejects(
    verifyFiling(locked.filter((e) => !open.includes(e))),
    /Missing/,
  );
  await assert.rejects(
    verifyFiling([
      ...locked,
      event(seal.eng, { kind: "note", text: "late" }, uuid(), [], "Other"),
    ]),
    /Completion/,
  );
});
test("separate addendum review, returns and exceptional work before and after locking", async () => {
  const { open, locked, f } = await filingFixture();
  const day = "2026-10-01";
  const note: RecordData = {
    stage: "Addendum",
    source: f.paper.id,
    reason: "Inspection",
    change: "Cross-reference",
    type: kinds[0],
    respondsTo: null,
    exceptional: null,
  };
  await assert.rejects(
    makeFiling(locked, "Alex", day, { ...note, source: uuid() }),
    /source/,
  );
  await assert.rejects(
    makeFiling(locked, "Alex", day, { ...note, type: kinds[1] }),
    /exceptional/,
  );
  const add = await makeFiling(open, "Alex", day, note);
  const review = {
    stage: "Review",
    addition: add.id,
    outcome: "Changes required",
    extent: "Recheck reference",
  } as const;
  const waiting = [...open, add];
  await assert.rejects(makeFiling(waiting, "Pat", day, assembly), /reviews/);
  await assert.rejects(
    makeFiling(waiting, "  ALEX ", day, review),
    /different/,
  );
  const back = await makeFiling(waiting, "Pat", day, review);
  const redo = [...waiting, back];
  await assert.rejects(makeFiling(redo, "Alex", day, note), /returned/);
  await assert.rejects(makeFiling(redo, "Pat", day, assembly), /reviews/);
  const revised = await makeFiling(redo, "Alex", day, {
    ...note,
    respondsTo: back.id,
    change: "Corrected reference",
  });
  const ok = await makeFiling([...redo, revised], "Pat", day, {
    ...review,
    addition: revised.id,
    outcome: "Accepted",
  });
  await makeFiling([...redo, revised, ok], "Pat", day, assembly);
  const exceptional = await makeFiling(locked, "Alex", day, {
    ...note,
    type: kinds[1],
    exceptional: {
      procedures: "Test",
      evidence: "Documents",
      conclusion: "Confirmed",
      impact: "No change",
    },
  });
  assert.equal(filingState([...locked, exceptional]).status, "Locked");
});
test("a hold does not suspend retention requirements or allow an earlier expiry", async () => {
  const { locked } = await filingFixture();
  const change = {
    stage: "Retention",
    action: "Place hold",
    reason: "External inquiry",
    retainUntil: "2033-09-10",
  } as const;
  const held = [
    ...locked,
    await makeFiling(locked, "Pat", "2027-01-01", change),
  ];
  assert.equal(filingState(held).hold, true);
  await assert.rejects(makeFiling(held, "Pat", "2027-01-01", change), /hold/);
  await assert.rejects(
    makeFiling(held, "Pat", "2027-01-01", {
      ...change,
      action: "Extend",
      retainUntil: "2033-09-09",
    }),
    /shortened/,
  );
  const extended = [
    ...held,
    await makeFiling(held, "Pat", "2027-01-01", {
      ...change,
      action: "Extend",
      retainUntil: "2035-01-01",
    }),
  ];
  assert.equal(filingState(extended).hold, true);
  const release = await makeFiling(extended, "Pat", "2027-01-02", {
    ...change,
    action: "Release hold",
    retainUntil: "2035-01-01",
  });
  assert.equal(filingState([...extended, release]).hold, false);
  await assert.rejects(
    makeFiling(extended, "Pat", "2026-12-31", {
      ...change,
      action: "Release hold",
      retainUntil: "2035-01-01",
    }),
    /chronology/,
  );
});
test(
  "server freezes writes atomically and checks filing roles, stale commands and idempotent retries",
  { timeout: 30000 },
  async () => {
    const { f, base, start, seal, open } = await filingFixture(),
      eng = f.eng;
    const users = [
      ["Alex", "preparer"],
      ["Supervisor", "reviewer"],
      ["Pat", "manager"],
      ["Quinn", "reviewer"],
      ["Portal", "client"],
    ].map(([name, role]) => ({
      name,
      role,
      token: uuid(),
      engagements: [eng],
    }));
    const proc = spawn(process.execPath, ["server.mjs"], {
      env: {
        ...process.env,
        HOST: "127.0.0.1",
        PORT: "0",
        AUDIT_USERS: JSON.stringify(users),
        AUDIT_DB: ":memory:",
      },
    });
    try {
      const port = await readyPort(proc);
      const request = (i: number, data: object) =>
        fetch("http://127.0.0.1:" + port + "/api/requests", {
          method: "POST",
          headers: { Authorization: "Bearer " + users[i].token },
          body: JSON.stringify({ eng, ...data }),
        });
      const create = {
        action: "request",
        recipient: "Portal",
        title: "Count sheet",
        due: "2027-01-01",
      };
      const { id } = await (await request(0, create)).json();
      assert.ok(id);
      const send = (i: number, ...events: Event[]) =>
        fetch("http://127.0.0.1:" + port + "/api/sync", {
          method: "POST",
          headers: { Authorization: "Bearer " + users[i].token },
          body: JSON.stringify({ eng, cursor: 0, events }),
        });
      for (const e of base) {
        const i =
          e.payload.kind === "review"
            ? 1
            : e.payload.kind === "quality" || e.payload.kind === "checkpoint"
              ? e.by === "Quinn"
                ? 3
                : 2
              : 0;
        assert.equal((await send(i, e)).status, 200, e.payload.kind);
      }
      const edit = event(
        eng,
        { kind: "note", text: "late" },
        uuid(),
        [],
        "Alex",
      );
      assert.equal((await send(0, { ...start, by: "Alex" })).status, 403);
      assert.equal((await send(2, start, edit)).status, 400);
      assert.equal((await send(2, start)).status, 200);
      assert.equal((await send(2, start)).status, 200);
      assert.equal((await request(0, create)).status, 409);
      assert.equal(
        (await request(4, { action: "message", id, text: "After filing" }))
          .status,
        409,
      );
      assert.equal(
        (await (await request(4, { action: "list" })).json())[0].locked,
        true,
      );
      assert.equal((await send(0, edit)).status, 409);
      assert.equal((await send(2, edit)).status, 409);
      const other = await makeFiling(open, "Pat", "2026-09-15", assembly);
      assert.deepEqual(
        (await Promise.all([send(2, seal), send(2, other)]))
          .map((r) => r.status)
          .sort(),
        [200, 409],
      );
      const records = (await (await send(0)).json()).events;
      assert.equal(records.length, open.length + 1);
      assert.equal(filingState(records).status, "Locked");
    } finally {
      proc.kill();
    }
  },
);
