import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { event, uuid, type Event } from "../src/core.ts";
test(
  "sync isolates engagements, enforces roles and replays idempotently",
  { timeout: 12000 },
  async () => {
    const eng = uuid(),
      other = uuid(),
      port = String(20000 + Math.floor(Math.random() * 20000));
    const users = ["reviewer", "preparer"].map((role) => ({
      role,
      name: role,
      token: uuid(),
      engagements: [eng],
    }));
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
      const send = (i: number, events: Event[] = [], cursor = 0, room = eng) =>
        fetch("http://127.0.0.1:" + port + "/api/sync", {
          method: "POST",
          headers: { Authorization: "Bearer " + users[i].token },
          body: JSON.stringify({ eng: room, events, cursor }),
        });
      const ev = event(
        eng,
        { kind: "eng", name: "Demo", period: "2026" },
        eng,
        [],
        "Alice",
      );
      assert.equal((await send(0, [ev])).status, 403);
      assert.equal((await send(1, [], 0, other)).status, 403);
      assert.equal((await send(1, [ev])).status, 200);
      const replay = await (await send(1, [ev])).json();
      assert.deepEqual(replay.events, [ev]);
      assert.deepEqual(
        (await (await send(0, [], replay.cursor)).json()).events,
        [],
      );
      const d = event(
        eng,
        {
          kind: "decision",
          value: { status: "Exception", reason: "Missing", links: [] },
        },
        uuid(),
        [],
        "Alice",
      );
      const r = event(
        eng,
        { kind: "review", text: "Seen", revision: d.id },
        d.target,
        [],
        "Bob",
      );
      assert.equal((await send(1, [d])).status, 200);
      assert.equal((await send(1, [r])).status, 403);
      assert.equal((await send(0, [r])).status, 200);
      assert.equal(
        (await (await send(1, [], replay.cursor)).json()).events.length,
        2,
      );
    } finally {
      proc.kill();
    }
  },
);
