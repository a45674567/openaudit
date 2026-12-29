import { z } from "zod";
import { hash } from "./bytes.ts";
import { type Event, eventSchema } from "./core.ts";
import { carry } from "./financial.ts";
import { folder, opening } from "./accounts.ts";
import { validateWorkbenchLinks } from "./workbench-links.ts";

export const authorityKey = "org.openaudit.managed-period";
export const instruction = z
  .strictObject({
    eng: z.uuid(),
    destination: z.uuid(),
    period: z.string().trim().min(1).max(120),
    templates: z.array(z.uuid()).max(500),
    source: z.union([z.uuid(), z.literal("")]),
    reason: z.string().trim().min(1).max(500),
    snapshot: z.string().regex(/^[a-f0-9]{64}$/),
  })
  .refine(
    (c) =>
      c.eng !== c.destination &&
      (c.templates.length > 0 || !!c.source) &&
      new Set(c.templates).size === c.templates.length,
    "Select a different destination and at least one reviewed item.",
  );
export type Instruction = z.infer<typeof instruction>;
export const permanent = (e: Event) =>
  e.payload.kind === "paper" && /^permanent(?:\s*\/|$)/i.test(folder(e).trim());
export const inventoryHash = (events: Event[]) =>
  hash(
    new TextEncoder().encode(JSON.stringify(events.map((e) => e.id).sort())),
  );

export function preparePeriod(
  events: Event[],
  actor: string,
  request: Instruction,
) {
  const c = instruction.parse(request);
  if (
    events.filter((e) => e.payload.kind === "eng").length !== 1 ||
    events.some((e) => e.eng !== c.eng)
  )
    throw Error("Choose one existing engagement.");
  const next = carry(events, c.period, actor, c.templates, c.source);
  for (const e of next) {
    e.eng = c.destination;
    if (e.payload.kind === "eng") e.target = c.destination;
  }
  // Moving a standing instruction to another folder does not declassify it.
  const protectedTargets = new Set(
    events.filter(permanent).map((e) => e.target),
  );
  const byId = new Map(events.map((e) => [e.id, e]));
  for (const revision of c.templates) {
    const original = byId.get(revision)!;
    if (protectedTargets.has(original.target) && !permanent(original))
      throw Error(
        "Return the standing instruction to Permanent before carrying it forward.",
      );
  }
  const root = next[0];
  root.extensions![authorityKey] = {
    snapshot: c.snapshot,
    reason: c.reason,
    templates: c.templates,
    source: c.source,
    balances: opening(next).length,
  };
  const result = next.map((e) => eventSchema.parse(e));
  validateWorkbenchLinks(result);
  return result;
}
