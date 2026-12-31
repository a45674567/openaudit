import { z } from "zod";
import { createHash } from "node:crypto";
import { event, current, uuid } from "./src/core.ts";
import { paper } from "./src/pilot.ts";
import { reviewIssue } from "./src/standards.ts";
import { compare } from "./src/balance.ts";

const workspaceKey = "org.openaudit.component-workspace";
const text = z
  .string()
  .trim()
  .min(1)
  .max(160)
  .regex(/^[^\p{Cc}\p{Cf}]+$/u);
const id = z.uuid().refine((s) => s === s.toLowerCase());
const spec = z.strictObject({
  group: id,
  workspace: id,
  code: z.string().regex(/^[A-Z0-9][A-Z0-9_-]{0,31}$/),
  name: text,
  period: text,
});
const request = z.strictObject({ eng: id, group: id, code: spec.shape.code });
const command = z.discriminatedUnion("action", [
  request.extend({
    action: z.literal("create"),
    instructions: z.string().trim().min(1).max(4000),
  }),
  request.extend({ action: z.literal("trial") }),
]);

export function componentAssignments(raw, users) {
  try {
    const links = z
      .array(spec)
      .max(1000)
      .parse(JSON.parse(raw ?? "[]"));
    const workspaces = new Map(links.map((l) => [l.workspace, l]));
    const codes = new Set();
    for (const l of links) {
      const key = l.group + "/" + l.code;
      if (codes.has(key) || workspaces.has(l.group)) throw Error();
      codes.add(key);
    }
    if (links.length !== workspaces.size) throw Error();
    for (const u of users) {
      if (u.engagements.some((e) => workspaces.has(e))) throw Error();
      if (u.componentWorkspaces === undefined) continue;
      const ids = z.array(id).min(1).max(100).parse(u.componentWorkspaces);
      if (new Set(ids).size !== ids.length || u.role === "client")
        throw Error();
      const assigned = ids.map((key) => workspaces.get(key));
      if (assigned.some((l) => !l)) throw Error();
      if (u.role === "manager") {
        if (assigned.some((l) => !u.engagements.includes(l.group)))
          throw Error();
      } else if (u.engagements.length || u.qualityRole) throw Error();
      // Derive all component authority here. Never accept client-provided scopes.
      u.engagements = [...u.engagements, ...ids];
    }
    return workspaces;
  } catch {
    throw Error(
      "Invalid component configuration. Check distinct workspaces, group codes and explicit staff assignments.",
    );
  }
}
const binding = (link) =>
  createHash("sha256").update(JSON.stringify(link)).digest("hex");
export function componentService(
  links,
  { firstChange, get, put, merge, encrypt, historyFor },
) {
  async function root(eng) {
    const row = await firstChange.get(eng);
    return row && JSON.parse((await get(row.id, eng)).event);
  }
  async function permitted(eng) {
    const link = links.get(eng),
      first = await root(eng);
    const stored = first?.extensions?.[workspaceKey];
    // A removed or reassigned binding must never expose old data as a plain file.
    return link ? stored === binding(link) : stored === undefined;
  }
  async function act(user, body, reply) {
    const l = links.get(body.eng);
    if (
      !l ||
      user.role !== "manager" ||
      !user.engagements.includes(l.group) ||
      body.group !== l.group ||
      body.code !== l.code
    )
      return reply(403);
    const c = command.parse(body);
    if (c.action === "create") {
      if (await firstChange.get(c.eng)) return reply(409, { occupied: true });
      const origin = event(
        c.eng,
        { kind: "eng", name: l.name, period: l.period },
        c.eng,
        [],
        user.name,
      );
      origin.extensions = { [workspaceKey]: binding(l) };
      const task = event(
        c.eng,
        paper("Component instructions · " + l.code, c.instructions, "ASA 600"),
        uuid(),
        [],
        user.name,
      );
      for (const e of [origin, task])
        await put.run(
          e.eng,
          e.id,
          user.name,
          encrypt(JSON.stringify(e), e.eng + e.id + user.name),
        );
      await merge(c.eng, [task]);
      return reply(201, { workspace: l.workspace, code: l.code });
    }
    if (!(await permitted(c.eng))) return reply(409, { unavailable: true });
    const history = await historyFor(c.eng);
    const { heads } = current(history);
    const balances = [...heads.values()].filter((g) =>
      g.some((e) => e.payload.kind === "balance"),
    );
    if (balances.length !== 1 || balances[0].length !== 1)
      return reply(409, { pending: true });
    const balance = balances[0][0];
    const review = history.find(
      (e) =>
        e.payload.kind === "review" &&
        e.payload.revision === balance.id &&
        !reviewIssue(e, balance),
    );
    const ledger = history.find((e) => e.id === balance.target)?.payload;
    if (
      !review ||
      ledger?.kind !== "ledger" ||
      ledger.rejected ||
      ledger.imbalances ||
      compare(balance.payload).exceptions
    )
      return reply(409, { pending: true });
    const { trial, sourceHash } = balance.payload;
    return reply(200, {
      code: l.code,
      workspace: c.eng,
      revision: balance.id,
      review: review.id,
      sourceHash,
      trial,
    });
  }
  return { permitted, act };
}
export const reservedOrigin = (e) => e.extensions?.[workspaceKey] !== undefined;
