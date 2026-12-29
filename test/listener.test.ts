import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { journal, listener } from "../deployment/exercise/listener.mjs";

test("exercise listener ignores unknown routes and discards submitted data", async (t) => {
  let now = 60000;
  const db = journal(":memory:", () => now),
    server = listener(db, () => now);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    server.close();
    db.close();
  });
  const url = "http://127.0.0.1:" + (server.address() as { port: number }).port;
  const post = (path: string) =>
    fetch(url + path + "?q=discard-this", {
      method: "POST",
      body: "discard-this",
      headers: {
        authorization: "discard-this",
        "X-OpenAudit-Exercise": "synthetic",
      },
    });
  assert.equal((await post("/api/sync")).status, 404);
  const marker = "/exercise/events/request-" + crypto.randomUUID();
  assert.equal((await fetch(url + marker)).status, 404);
  assert.equal(db.list().length, 0);
  for (let i = 0; i < 2; i++) assert.equal((await post(marker)).status, 204);
  assert.equal(db.list()[0].hits, 1);
  for (const path of ["/admin", "/admin/login"])
    assert.equal((await post(path)).status, 403);
  assert.equal(db.list().find((r) => r.category === "admin")?.hits, 2);
  assert.ok(!JSON.stringify(db.list()).includes("discard-this"));
  assert.equal(db.ack(db.list()[0].id), 1);
  assert.equal(db.list()[0].ack, 1);
  for (let i = 0; i < 114; i++) await post("/unknown");
  assert.equal((await post("/admin")).status, 429);
  now += 31 * 86400000;
  assert.deepEqual(db.list(), []);
});
test("exercise log has a fixed maximum retention count", () => {
  const db = journal(":memory:");
  for (let n = 0; n < 1005; n++) db.record("exercise", String(n));
  assert.equal(db.list().length, 1000);
  db.close();
});

test("synthetic configuration routes correlate by minute without collecting identities", async (t) => {
  let now = 60000;
  const db = journal(":memory:", () => now),
    server = listener(db, () => now);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    server.close();
    db.close();
  });
  const url = "http://127.0.0.1:" + (server.address() as { port: number }).port;
  assert.equal(
    (await fetch(url + "/exercise/config/unrecognised")).status,
    404,
  );
  assert.equal(db.list().length, 0);
  const res = await fetch(url + "/.env?ignore-me");
  assert.equal(res.status, 200);
  assert.match(await res.text(), /OPENAUDIT_DEMO_KEY=synthetic-drill-only/);
  assert.equal(db.ack(db.list()[0].id), 1);
  assert.equal(
    (await fetch(url + "/exercise/config/synthetic-drill-only")).status,
    403,
  );
  assert.equal((await fetch(url + "/admin")).status, 403);
  const rows = db.list();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].hits, 3);
  assert.equal(rows[0].ack, 0);
  assert.ok(!JSON.stringify(rows).includes("ignore-me"));
  now += 60000;
  await fetch(url + "/.env");
  assert.equal(db.list().length, 2);
});
