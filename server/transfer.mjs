import { z } from "zod";
const transfer = z.object({
  eng: z.uuid(),
  id: z.uuid(),
  hash: z.string().regex(/^[0-9a-f]{64}$/),
  length: z.number().int().positive().max(28_000_000),
});
const action = z.discriminatedUnion("action", [
  transfer.extend({ action: z.literal("status") }),
  transfer.extend({
    action: z.literal("write"),
    part: z.number().int().min(0),
    data: z
      .string()
      .min(1)
      .max(1048576)
      .regex(/^[A-Za-z0-9+/]+={0,2}$/),
  }),
  transfer.extend({ action: z.literal("read"), part: z.number().int().min(0) }),
]);
const width = 1048576;
const collection = (eng, id, actor, hash) =>
  JSON.stringify([eng, id, actor, hash]);
const dataOf = (p) =>
  p.kind === "doc" ? p.value : p.kind === "ledger" ? p : null;
export function transfers(db, { encrypt, decrypt }, get) {
  db.exec(
    "CREATE TABLE IF NOT EXISTS transfer_parts(bucket TEXT,part INTEGER,payload TEXT,updated INTEGER,PRIMARY KEY(bucket,part))",
  );
  const upsert = db.prepare(
    "INSERT INTO transfer_parts VALUES(?,?,?,unixepoch()) ON CONFLICT(bucket,part) DO UPDATE SET payload=excluded.payload,updated=excluded.updated",
  );
  const list = db.prepare(
    "SELECT part FROM transfer_parts WHERE bucket=? ORDER BY part",
  );
  const parts = db.prepare(
    "SELECT part,payload FROM transfer_parts WHERE bucket=? ORDER BY part",
  );
  const discard = db.prepare("DELETE FROM transfer_parts WHERE bucket=?");
  const clean = db.prepare(
    "DELETE FROM transfer_parts WHERE updated < unixepoch()-86400",
  );
  async function handle(user, body, reply) {
    const p = action.parse(body);
    if (!user.engagements.includes(p.eng)) return reply(403);
    const bucket = collection(p.eng, p.id, user.name, p.hash);
    if (p.action === "status") {
      if (user.role === "reviewer") return reply(403);
      await clean.run();
      return reply(200, { parts: (await list.all(bucket)).map((r) => r.part) });
    }
    const start = p.part * width;
    if (start >= p.length) return reply(400);
    if (p.action === "write") {
      if (user.role === "reviewer") return reply(403);
      if (p.data.length !== Math.min(width, p.length - start))
        return reply(400);
      await upsert.run(bucket, p.part, encrypt(p.data, bucket + ":" + p.part));
      return reply(200, { ok: true });
    }
    const row = await get(p.id, p.eng);
    if (!row) return reply(404);
    const field = dataOf(JSON.parse(row.event).payload);
    if (!field || field.hash !== p.hash || field.data.length !== p.length)
      return reply(409);
    return reply(200, { data: field.data.slice(start, start + width) });
  }
  async function hydrate(e, user) {
    const field = dataOf(e.payload);
    if (!field || field.data) return null;
    const bucket = collection(e.eng, e.id, user.name, field.hash);
    const segments = await parts.all(bucket);
    if (!segments.length || segments.some((s, i) => s.part !== i))
      throw Error("Incomplete transfer");
    field.data = segments
      .map((s) => decrypt(s.payload, bucket + ":" + s.part))
      .join("");
    if (field.data.length > 28000000) throw Error("Invalid transfer size");
    return bucket;
  }
  function split(e, blobs) {
    const field = dataOf(e.payload);
    if (!field || field.data.length <= width) return;
    blobs[e.id] = field.data.length;
    field.data = "";
  }
  return { handle, hydrate, split, discard: (bucket) => discard.run(bucket) };
}
