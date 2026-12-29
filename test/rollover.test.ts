import assert from "node:assert/strict";
import test from "node:test";
import { spawn } from "node:child_process";
import { fixture } from "./quality-fixture.ts";
import { readyPort } from "./server-start.ts";
import { event, uuid, current, type Event } from "../src/core.ts";
import { binderKey, opening } from "../src/accounts.ts";
import { snapshot, restore } from "../src/archive.ts";
import {
  authorityKey,
  inventoryHash,
  preparePeriod,
  permanent,
} from "../src/rollover.ts";
import { paper as blank } from "../src/pilot.ts";

async function caseFile() {
  const { log, eng, lead, paper } = await fixture();
  paper.extensions = { [binderKey]: "Permanent / Sales" };
  const destination = uuid();
  const choice = {
    eng,
    destination,
    period: "2027",
    source: lead.id,
    templates: [paper.id],
    reason: "Renew standing procedures",
    snapshot: await inventoryHash(log),
  };
  return { eng, log, paper, choice, destination };
}

test("reviewed selections create independent drafts with exact source IDs and adjusted balances", async () => {
  const { log, choice, paper, destination } = await caseFile();
  const initial = structuredClone(log);
  const next = preparePeriod(log, "Partner", choice);
  assert.deepEqual(log, initial);
  const moved = event(
    choice.eng,
    paper.payload,
    paper.target,
    [paper.id],
    "Partner",
  );
  const review = event(
    choice.eng,
    { kind: "review", revision: moved.id, text: "Reviewed change" },
    paper.target,
    [],
    "Reviewer",
  );
  assert.throws(
    () =>
      preparePeriod([...log, moved, review], "Partner", {
        ...choice,
        templates: [moved.id],
      }),
    /standing instruction/,
  );
  assert.equal(await inventoryHash(log.toReversed()), choice.snapshot);
  assert.equal(next.length, 2);
  assert.ok(
    next.every(
      (e) => e.by === "Partner" && e.eng === destination && !e.parents.length,
    ),
  );
  assert.equal(next[0].target, destination);
  assert.deepEqual(
    next[1].payload,
    blank("Sales", "Inspect dispatch notes", "ASA 330"),
  );
  assert.deepEqual(next[1].extensions?.["org.openaudit.rollover"], {
    engagement: choice.eng,
    revision: paper.id,
  });
  assert.ok(permanent(next[1]));
  assert.equal(current(next).approved.size, 0);
  assert.deepEqual(
    opening(next).map((r) => r.prior),
    ["100", "-100"],
  );
  const copy = await restore(
    new File([await snapshot(next, true)], "period.audit"),
  );
  assert.deepEqual(
    copy.find((e) => e.id === next[0].id)?.extensions,
    next[0].extensions,
  );
  for (const change of [
    { period: " 2026 " },
    { destination: choice.eng },
    { templates: [paper.id, paper.id] },
    { templates: [], source: "" },
    { source: uuid() },
    { templates: [uuid()] },
    { reason: " " },
  ]) {
    assert.throws(() =>
      preparePeriod(log, "Partner", { ...choice, ...change }),
    );
  }
  const changed = event(
    choice.eng,
    paper.payload,
    paper.target,
    [paper.id],
    "Partner",
  );
  assert.throws(() => preparePeriod([...log, changed], "Partner", choice));
  assert.throws(() =>
    preparePeriod(
      log.filter((e) => e.payload.kind !== "review"),
      "Partner",
      choice,
    ),
  );
});

test("manager-only rollover checks both grants, serialises competing requests and protects standing instructions", async () => {
  const { log, eng, paper, choice, destination } = await caseFile();
  const unassigned = uuid();
  const users = ["manager", "preparer", "reviewer", "manager"].map(
    (role, i) => ({
      role,
      name: ["Partner", "Preparer", "Reviewer", "Restricted"][i],
      token: uuid(),
      engagements: i === 3 ? [eng] : [eng, destination],
    }),
  );
  const child = spawn(process.execPath, ["server.mjs"], {
    env: {
      ...process.env,
      AUDIT_DB: ":memory:",
      HOST: "127.0.0.1",
      PORT: "0",
      AUDIT_USERS: JSON.stringify(users),
    },
  });
  try {
    const port = await readyPort(child);
    function post(path: string, body: object, i = 0) {
      return fetch("http://127.0.0.1:" + port + "/api/" + path, {
        method: "POST",
        headers: {
          Authorization: "Bearer " + users[i].token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });
    }
    const sync = (id: string, events: Event[] = [], i = 0) =>
      post("sync", { eng: id, cursor: 0, events }, i);
    const read = async (id: string) =>
      (await (await sync(id)).json()).events as Event[];
    for (const e of log)
      assert.equal(
        (await sync(eng, [e], e.payload.kind === "review" ? 2 : 0)).status,
        200,
        e.payload.kind,
      );
    for (const i of [1, 2, 3])
      assert.equal((await post("rollover", choice, i)).status, 403);
    assert.equal(
      (await post("rollover", { ...choice, destination: unassigned })).status,
      403,
    );
    assert.equal(
      (await post("rollover", { ...choice, snapshot: "0".repeat(64) })).status,
      409,
    );
    assert.equal(
      (await post("rollover", { ...choice, templates: [uuid()] })).status,
      400,
    );
    assert.equal(
      (await post("rollover", { ...choice, events: log })).status,
      400,
    );
    const forged = preparePeriod(log, "Partner", choice);
    assert.ok(forged[0].extensions?.[authorityKey]);
    assert.equal((await sync(destination, forged)).status, 403);
    assert.deepEqual(await read(destination), []);
    const race = await Promise.all([
      post("rollover", choice),
      post("rollover", choice),
    ]);
    assert.deepEqual(race.map((r) => r.status).sort(), [201, 409]);
    assert.deepEqual(await read(eng), log);
    const next = await read(destination);
    assert.equal(next.length, 2);
    assert.equal(next[1].by, "Partner");
    const edit = event(
      destination,
      blank("Change", "Test"),
      next[1].target,
      [next[1].id],
      "Preparer",
    );
    assert.equal((await sync(destination, [edit], 1)).status, 403);
    assert.equal(
      (await sync(destination, [{ ...edit, parents: [] }], 1)).status,
      403,
    );
    const other = event(destination, edit.payload, uuid(), [], "Preparer");
    assert.equal(
      (
        await sync(
          destination,
          [{ ...other, extensions: { [binderKey]: " permanent / policy" } }],
          1,
        )
      ).status,
      403,
    );
    assert.equal((await sync(destination, [other], 1)).status, 200);
    const revised = event(
      eng,
      paper.payload,
      paper.target,
      [paper.id],
      "Partner",
    );
    assert.equal((await sync(eng, [revised])).status, 200);
    const stale = await post("rollover", choice);
    assert.equal((await stale.json()).stale, true);
    assert.equal(
      (await sync(destination, [{ ...edit, by: "Partner" }])).status,
      200,
    );
    assert.equal((await read(destination)).length, 4);
  } finally {
    child.kill();
  }
});
