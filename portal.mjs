import { randomUUID } from "node:crypto";
import { z } from "zod";
const engagement = z.uuid(),
  title = z.string().trim().min(1).max(200),
  id = z.uuid();
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("list"), eng: engagement }),
  z.object({
    action: z.literal("request"),
    eng: engagement,
    title,
    recipient: title,
    due: z.iso.date(),
  }),
  z.object({
    action: z.literal("submit"),
    eng: engagement,
    id,
    name: title,
    data: z.string().max(26666668),
  }),
  z.object({ action: z.literal("download"), eng: engagement, id }),
  z.object({ action: z.literal("accept"), eng: engagement, id }),
]);
export function clientService(db, { encrypt, decrypt }) {
  db.exec(
    "CREATE TABLE IF NOT EXISTS requests(id TEXT PRIMARY KEY,eng TEXT,recipient TEXT,detail TEXT,body TEXT)",
  );
  const list = db.prepare(
    "SELECT id,recipient,detail FROM requests WHERE eng=? ORDER BY rowid DESC",
  );
  return async (user, body, reply) => {
    const p = schema.parse(body),
      client = user.role === "client",
      eng = p.eng;
    if (!user.engagements.includes(eng)) return reply(403);
    if (p.action === "list")
      return reply(
        200,
        (await list.all(eng))
          .filter((r) => !client || r.recipient === user.name)
          .map((r) => ({
            id: r.id,
            recipient: r.recipient,
            ...JSON.parse(decrypt(r.detail, eng + r.id)),
          })),
      );
    if (p.action === "request") {
      if (!["manager", "preparer"].includes(user.role)) return reply(403);
      const id = randomUUID();
      await db
        .prepare(
          "INSERT INTO requests(id,eng,recipient,detail,body) VALUES(?,?,?,?,NULL)",
        )
        .run(
          id,
          eng,
          p.recipient,
          encrypt(
            JSON.stringify({
              title: p.title,
              due: p.due,
              by: user.name,
              status: "Requested",
            }),
            eng + id,
          ),
        );
      return reply(200, { id });
    }
    const r = await db
      .prepare("SELECT * FROM requests WHERE eng=? AND id=?")
      .get(eng, p.id);
    if (!r || (client && r.recipient !== user.name)) return reply(403);
    const context = eng + r.id,
      detail = JSON.parse(decrypt(r.detail, context));
    if (p.action === "download") {
      if (client || !r.body) return reply(403);
      return reply(200, {
        name: detail.name,
        data: decrypt(r.body, context + "pdf"),
      });
    }
    if (p.action === "submit") {
      if (!client || r.body) return reply(403);
      const pdf = Buffer.from(p.data, "base64");
      if (
        pdf.length > 20000000 ||
        pdf.toString("ascii", 0, 5) !== "%PDF-" ||
        pdf.toString("base64") !== p.data
      )
        return reply(400);
      await db.prepare("UPDATE requests SET detail=?,body=? WHERE id=?").run(
        encrypt(
          JSON.stringify({
            ...detail,
            status: "Submitted",
            name: p.name,
            submitted: new Date().toISOString(),
          }),
          context,
        ),
        encrypt(p.data, context + "pdf"),
        p.id,
      );
    } else {
      if (
        !["manager", "preparer"].includes(user.role) ||
        detail.status !== "Submitted"
      )
        return reply(403);
      await db.prepare("UPDATE requests SET detail=? WHERE id=?").run(
        encrypt(
          JSON.stringify({
            ...detail,
            status: "Received",
            receivedBy: user.name,
            received: new Date().toISOString(),
          }),
          context,
        ),
        p.id,
      );
    }
    return reply(200, { ok: true });
  };
}
