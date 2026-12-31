import assert from "node:assert/strict";
import { openDatabase } from "../server/database.mjs";
import postgres from "postgres";
if (process.env.OPENAUDIT_EPHEMERAL_DATABASE !== "1")
  throw Error("Use bash test/postgres.sh for this fixture");
const sql = postgres(process.env.AUDIT_POSTGRES);
const rows = await sql`select * from changes`;
assert.equal(rows.length, 0);
const db = await openDatabase();
const user = { role: "preparer", name: "Test" };
const put = db.prepare(
  "insert into changes(eng,id,actor,event) values(?,?,?,?)",
);
const read = db.prepare("select id from changes");
await db.transaction("one", user, () =>
  put.run("one", "only-one", "Test", "fixture"),
);
await db.transaction("two", user, () =>
  put.run("two", "only-two", "Test", "fixture"),
);
await db.transaction("one", user, async () =>
  assert.deepEqual(
    (await read.all()).map((r) => r.id),
    ["only-one"],
  ),
);
await db.transaction("one", { ...user, role: "client" }, async () =>
  assert.equal((await read.all()).length, 0),
);
await assert.rejects(
  db.transaction("two", user, () =>
    put.run("one", "invalid", "Test", "fixture"),
  ),
  /row-level security/,
);
// The two stages of rollover never share an RLS scope. A failed second
// insertion must roll back the first one as well.
const manager = { ...user, role: "manager" };
const visible = async () => (await read.all()).map((r) => r.id);
await assert.rejects(
  db.rollover("one", "two", manager, visible, async (source) => {
    assert.deepEqual(source, ["only-one"]);
    assert.deepEqual(await visible(), ["only-two"]);
    await put.run("two", "uncommitted", "Test", "fixture");
    await put.run("one", "wrong-period", "Test", "fixture");
  }),
  /row-level security/,
);
await db.transaction("two", manager, async () =>
  assert.deepEqual(await visible(), ["only-two"]),
);
const firmPut = db.prepare(
  "insert into firm_records(firm,id,actor,entry) values(?,?,?,?)",
);
const firmRead = db.prepare("select id from firm_records");
const director = { name: "Test", role: "director" };
await db.transaction("one", director, () =>
  firmPut.run("one", "first", "Test", "fixture"),
);
for (const [room, role, count] of [
  ["one", "manager", 0],
  ["one", "preparer", 0],
  ["one", "officer", 1],
  ["two", "director", 0],
]) {
  await db.transaction(room, { name: "Test", role }, async () =>
    assert.equal((await firmRead.all()).length, count),
  );
}
await assert.rejects(
  db.transaction("one", director, () =>
    firmPut.run("two", "second", "Test", "fixture"),
  ),
  /row-level security/,
);
await assert.rejects(
  db.transaction("one", director, () =>
    firmPut.run("one", "third", "Other", "fixture"),
  ),
  /row-level security/,
);
await sql.end();
console.log("PostgreSQL read and write isolation passed");
process.exit(0);
