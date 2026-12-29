import { randomUUID, createHash } from "node:crypto";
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
    name: title.optional(),
    data: z.string().max(26666668).optional(),
    files: z
      .array(z.object({ name: title, data: z.string().max(26666668) }))
      .min(1)
      .max(10)
      .optional(),
  }),
  z.object({ action: z.literal("download"), eng: engagement, id }),
  z.object({
    action: z.literal("accept"),
    eng: engagement,
    id,
    submission: z.uuid().optional(),
  }),
  z.object({
    action: z.literal("reject"),
    eng: engagement,
    id,
    submission: z.uuid().optional(),
    reason: z.string().trim().min(1).max(500),
  }),
  z.object({ action: z.literal("remind"), eng: engagement, id }),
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
    const staff = ["manager", "preparer"].includes(user.role);
    const now = new Date().toISOString();
    async function update(next, content) {
      await db
        .prepare("UPDATE requests SET detail=?,body=? WHERE id=?")
        .run(encrypt(JSON.stringify(next), context), content, p.id);
      return reply(200, { ok: true });
    }
    if (p.action === "download") {
      if (client || !r.body) return reply(403);
      const raw = decrypt(r.body, context + "pdf");
      if (!detail.files) return reply(200, { name: detail.name, data: raw });
      const files = JSON.parse(raw);
      return reply(
        200,
        files.length === 1
          ? { ...files[0], submission: detail.submission }
          : { files, submission: detail.submission },
      );
    }
    if (p.action === "remind") {
      if (!staff || detail.status !== "Requested") return reply(403);
      const reminders = detail.reminders || [];
      if (reminders.some((v) => v.at.slice(0, 10) === now.slice(0, 10)))
        return reply(409);
      return update(
        { ...detail, reminders: [...reminders, { at: now, by: user.name }] },
        r.body,
      );
    }
    if (p.action === "submit") {
      if (!client || r.body || detail.status !== "Requested") return reply(403);
      if (p.files ? p.name || p.data : !p.name || !p.data) return reply(400);
      const files = p.files || [{ name: p.name, data: p.data }];
      let total = 0;
      const info = [];
      for (const file of files) {
        const pdf = Buffer.from(file.data, "base64");
        total += pdf.length;
        const hash = createHash("sha256").update(pdf).digest("hex");
        if (
          total > 20000000 ||
          pdf.toString("latin1", 0, 5) !== "%PDF-" ||
          pdf.toString("base64") !== file.data ||
          info.some((v) => v.hash === hash)
        )
          return reply(400);
        info.push({ name: file.name, hash });
      }
      return update(
        {
          ...detail,
          name: info.map((v) => v.name).join(", "),
          files: info,
          submission: randomUUID(),
          status: "Submitted",
          submitted: now,
        },
        encrypt(JSON.stringify(files), context + "pdf"),
      );
    }
    if (!staff || detail.status !== "Submitted") return reply(403);
    if (
      (p.action === "reject" ||
        p.submission ||
        detail.rejections?.length ||
        detail.files?.length > 1) &&
      detail.submission !== p.submission
    )
      return reply(409);
    if (p.action === "reject") {
      const { files, name, submitted, submission, ...rest } = detail;
      if ((rest.rejections?.length || 0) >= 20) return reply(409);
      const entry = {
        files,
        name,
        submitted,
        submission,
        reason: p.reason,
        by: user.name,
        at: now,
      };
      return update(
        {
          ...rest,
          status: "Requested",
          rejections: [...(rest.rejections || []), entry],
        },
        null,
      );
    }
    return update(
      { ...detail, status: "Received", receivedBy: user.name, received: now },
      r.body,
    );
  };
}
