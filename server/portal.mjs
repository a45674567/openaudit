import { randomUUID, createHash } from "node:crypto";
import { z } from "zod";
import {
  requestTitle as title,
  requestTitles,
  declaration,
} from "../src/intake.ts";
const assignment = {
  recipient: title,
  due: z.iso.date(),
  requireAcknowledgement: z.boolean().default(false),
};
const engagement = z.uuid(),
  id = z.uuid();
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("list"), eng: engagement }),
  z.object({
    action: z.literal("request"),
    eng: engagement,
    title,
    ...assignment,
  }),
  z.object({
    action: z.literal("batch"),
    eng: engagement,
    ...assignment,
    titles: requestTitles,
    batch: id,
  }),
  z.object({
    action: z.literal("message"),
    eng: engagement,
    id,
    text: z.string().trim().min(1).max(1000),
    submission: id.optional(),
  }),
  z.object({
    action: z.literal("submit"),
    eng: engagement,
    id,
    signedBy: title.optional(),
    confirm: z.boolean().optional(),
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
    documents: z
      .array(
        z.object({
          value: z.record(z.string(), z.unknown()),
          info: z.unknown(),
        }),
      )
      .min(1)
      .max(10)
      .optional(),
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
// Recompute the manifest from bytes on submission, intake and SQLite recovery.
function manifest(files) {
  let total = 0;
  const seen = new Set();
  if (!Array.isArray(files) || !files.length || files.length > 10)
    throw Error("Invalid file count");
  return files.map(({ name, data }) => {
    const pdf = Buffer.from(data, "base64");
    total += pdf.length;
    const hash = createHash("sha256").update(pdf).digest("hex");
    if (
      total > 20000000 ||
      pdf.toString("latin1", 0, 5) !== "%PDF-" ||
      pdf.toString("base64") !== data ||
      seen.has(hash)
    )
      throw Error("Invalid or repeated PDF");
    seen.add(hash);
    return { name: title.parse(name), hash };
  });
}
export function readSubmission(detail, raw, recipient) {
  const files = detail.files
    ? JSON.parse(raw)
    : [{ name: detail.name, data: raw }];
  const info = manifest(files);
  if (
    detail.files &&
    (info.length !== detail.files.length ||
      info.some(
        (v, i) =>
          v.name !== detail.files[i].name || v.hash !== detail.files[i].hash,
      ))
  )
    throw Error("Request attachment mismatch");
  if (
    detail.requireAcknowledgement &&
    (detail.acknowledgement?.by !== recipient ||
      detail.acknowledgement.declaration !== declaration)
  )
    throw Error("Missing client acknowledgement");
  return { files, info };
}
export function clientService(
  db,
  { encrypt, decrypt },
  { users, intake } = {},
) {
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
    if (p.action === "request" || p.action === "batch") {
      if (!["manager", "preparer"].includes(user.role)) return reply(403);
      if (
        users &&
        !users.some(
          (u) =>
            u.name === p.recipient &&
            u.role === "client" &&
            u.engagements.includes(eng),
        )
      )
        return reply(400, { recipient: true });
      const created = new Date().toISOString();
      const titles = p.action === "batch" ? p.titles : [p.title];
      if (
        p.batch &&
        (await list.all(eng)).some(
          (r) => JSON.parse(decrypt(r.detail, eng + r.id)).batch === p.batch,
        )
      )
        return reply(409);
      const ids = [];
      for (const item of titles) {
        const id = randomUUID();
        const detail = {
          title: item,
          due: p.due,
          by: user.name,
          status: "Requested",
          created,
          batch: p.batch,
          requireAcknowledgement: p.requireAcknowledgement,
        };
        await db
          .prepare(
            "INSERT INTO requests(id,eng,recipient,detail,body) VALUES(?,?,?,?,NULL)",
          )
          .run(id, eng, p.recipient, encrypt(JSON.stringify(detail), eng + id));
        ids.push(id);
      }
      return reply(200, p.batch ? { ids } : { id: ids[0] });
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
      const { files } = readSubmission(detail, raw, r.recipient);
      return reply(
        200,
        files.length === 1
          ? { ...files[0], submission: detail.submission }
          : { files, submission: detail.submission },
      );
    }
    if (detail.locked) return reply(409);
    if (p.action === "message") {
      if ((!client && !staff) || detail.status === "Received")
        return reply(403);
      const messages = detail.messages || [];
      if (messages.length >= 100 || p.submission !== detail.submission)
        return reply(409);
      const message = {
        by: user.name,
        role: user.role,
        at: now,
        text: p.text,
        submission: detail.submission,
      };
      return update({ ...detail, messages: [...messages, message] }, r.body);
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
      let info;
      try {
        info = manifest(files);
      } catch {
        return reply(400);
      }
      if (
        detail.requireAcknowledgement &&
        (p.confirm !== true || p.signedBy !== user.name)
      )
        return reply(400, { acknowledgement: true });
      return update(
        {
          ...detail,
          name: info.map((v) => v.name).join(", "),
          files: info,
          acknowledgement: detail.requireAcknowledgement
            ? { by: user.name, declaration }
            : undefined,
          submission: randomUUID(),
          status: "Submitted",
          submitted: now,
        },
        encrypt(JSON.stringify(files), context + "pdf"),
      );
    }
    if (!staff || detail.status !== "Submitted") return reply(403);
    if (detail.submission !== p.submission) return reply(409);
    if (p.action === "reject") {
      const { files, name, submitted, submission, acknowledgement, ...rest } =
        detail;
      if ((rest.rejections?.length || 0) >= 20) return reply(409);
      const entry = {
        acknowledgement,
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
    const { files, info } = readSubmission(
      detail,
      decrypt(r.body, context + "pdf"),
      r.recipient,
    );
    const receipt = {
      request: p.id,
      title: detail.title,
      recipient: r.recipient,
      submission: detail.submission ?? randomUUID(),
      submitted: detail.submitted,
      ...(detail.acknowledgement
        ? { acknowledgement: detail.acknowledgement }
        : {}),
      files: info,
      receivedBy: user.name,
      received: now,
    };
    if (intake) {
      if (p.documents?.length !== files.length) return reply(400);
      const conflict = await intake(eng, receipt, files, p.documents);
      if (conflict) return reply(409, { duplicate: true });
    }
    return update(
      { ...detail, ...receipt, status: "Received" },
      detail.files ? r.body : encrypt(JSON.stringify(files), context + "pdf"),
    );
  };
}
