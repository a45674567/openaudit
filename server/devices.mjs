import { randomUUID, createHash } from "node:crypto";
import { z } from "zod";
import { permanent } from "../src/rollover.ts";

const change = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("list") }),
  z.strictObject({
    action: z.literal("revoke"),
    id: z.uuid(),
    reason: z.enum([
      "Lost device",
      "Replacement",
      "Access withdrawn",
      "Exercise",
    ]),
  }),
]);
const booking = z.strictObject({
  eng: z.uuid(),
  target: z.uuid(),
  action: z.enum(["check", "reserve", "release"]),
});
const denialKey = (token) =>
  "device-denial/" + createHash("sha256").update(token).digest("hex");

// A public handle is random for this process. Never return a credential or
// credential digest. The durable denial follows the token even if renamed.
export function collaboration(db, protection, users, now = Date.now) {
  const devices = users.flatMap((u) =>
    u.role === "client"
      ? []
      : (u.devices ?? []).map((d) => ({
          name: u.name,
          label: d.label,
          id: randomUUID(),
          key: denialKey(d.token),
          revoked: d.revoked,
        })),
  );
  const find = db.prepare("SELECT value FROM settings WHERE name=?");
  const denials = db.prepare(
    "SELECT name,value FROM settings WHERE name LIKE 'device-denial/%'",
  );
  const deny = db.prepare(
    "INSERT INTO settings(name,value) VALUES(?,?) ON CONFLICT(name) DO NOTHING",
  );
  const reservations = new Map();
  function owner(user) {
    return JSON.stringify([user.name, user.device ?? null]);
  }
  function sweep() {
    for (const [id, entry] of reservations)
      if (entry.until <= now()) reservations.delete(id);
  }
  async function blocked(user) {
    // Also enforce earlier withdrawals when an administrator has accidentally
    // reassigned a credential to a different label or static account.
    if (!user.devices)
      return !!user.token && !!(await find.get(denialKey(user.token)));
    const d = user.devices.find((item) => item.label === user.device);
    return !d || d.revoked || !!(await find.get(denialKey(d.token)));
  }
  async function administer(user, raw, reply) {
    if (user.role !== "manager" || user.deviceAdmin !== true) return reply(403);
    const request = change.parse(raw);
    return db.transaction("device-administration", user, async () => {
      if (await blocked(user)) return reply(403, { denied: true });
      if (request.action === "revoke") {
        const target = devices.find((d) => d.id === request.id);
        if (!target) return reply(409, { refresh: true });
        if (
          target.revoked ||
          (target.name === user.name && target.label === user.device)
        )
          return reply(403);
        const audit = {
          by: user.name,
          at: new Date(now()).toISOString(),
          reason: request.reason,
        };
        await deny.run(
          target.key,
          protection.encrypt(JSON.stringify(audit), target.key),
        );
        for (const [id, v] of reservations)
          if (v.owner === owner({ name: target.name, device: target.label }))
            reservations.delete(id);
      }
      const rows = [];
      const records = new Map(
        (await denials.all()).map((record) => [record.name, record]),
      );
      for (const item of devices) {
        const saved = records.get(item.key);
        const audit = saved
          ? JSON.parse(protection.decrypt(saved.value, item.key))
          : undefined;
        rows.push({
          id: item.id,
          name: item.name,
          label: item.label,
          current: item.name === user.name && item.label === user.device,
          revoked: item.revoked || !!saved,
          audit,
        });
      }
      return reply(200, { devices: rows });
    });
  }
  const refs = db.prepare("SELECT id FROM drafts WHERE eng=? AND target=?");
  async function reserve(user, raw, reply, get, frozen) {
    if (!["manager", "preparer"].includes(user.role)) return reply(403);
    const { eng, target, action } = booking.parse(raw);
    if (frozen) return reply(409, { frozen: true });
    const revisions = await refs.all(eng, target);
    if (!revisions.length) return reply(404);
    for (const row of revisions) {
      const v = JSON.parse((await get(row.id, eng)).event);
      if (v.payload.kind !== "paper") return reply(404);
      if (user.role !== "manager" && permanent(v)) return reply(403);
    }
    sweep();
    const key = JSON.stringify([eng, target]);
    const prior = reservations.get(key);
    const mine = prior?.owner === owner(user);
    if (action === "reserve" && (!prior || mine)) {
      reservations.set(key, {
        by: user.name,
        owner: owner(user),
        until: now() + 15 * 60 * 1000,
      });
    }
    if (action === "release" && prior) {
      if (!mine && user.role !== "manager") return reply(403);
      reservations.delete(key);
    }
    const current = reservations.get(key);
    return reply(200, {
      booking: current
        ? {
            by: current.by,
            mine: current.owner === owner(user),
            until: current.until,
          }
        : null,
    });
  }
  return { blocked, administer, reserve };
}
