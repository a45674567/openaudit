import { z } from "zod";
import { identity } from "./quality.ts";
import type { Event } from "./core.ts";
import {
  details,
  inspectSchedule,
  loadSchedule,
  specialistKey,
} from "./specialist-tests.ts";

export type ScheduleData = z.infer<typeof details>;
export const replayKey = "org.openaudit.specialist-replay";
const replay = z.strictObject({
  hash: details.shape.hash,
  practice: details.shape.practice,
  count: z.int().min(1).max(5000),
  flagged: z.int().min(0).max(5000),
  escalated: z.int().min(0).max(5000),
});
export function specialistEvent(e: Event) {
  const v = e.extensions?.[specialistKey];
  return (
    e.extensions?.[replayKey] !== undefined ||
    (!!v && typeof v === "object" && "followUp" in v)
  );
}
export function specialistRecord(e?: Event) {
  const raw = e?.extensions?.[specialistKey];
  if (raw !== undefined) return details.parse(raw);
}
export function receipt(d: ScheduleData) {
  return {
    hash: d.hash,
    practice: d.practice,
    count: d.rows.length,
    flagged: inspectSchedule(d.practice, d.rows).filter((v) => v.flagged)
      .length,
    escalated:
      d.followUp?.answers.filter((v) => v.outcome === "Escalated").length ?? 0,
  };
}
export function replaySpecialist(
  d: ScheduleData,
  rows: string[][],
  hash: string,
) {
  if (
    hash !== d.hash ||
    JSON.stringify(loadSchedule(d.practice, rows).raw) !==
      JSON.stringify(d.rows)
  )
    throw Error(
      "The original listing or its observations differ. Recheck the schedule in Planning.",
    );
  return receipt(d);
}
export function specialistOpen(d: ScheduleData) {
  if (!d.followUp) return false;
  const flags = new Set(
    inspectSchedule(d.practice, d.rows)
      .filter((v) => v.flagged)
      .map((v) => v.reference),
  );
  for (const a of d.followUp.answers)
    if (!flags.delete(a.reference))
      throw Error("Unknown or repeated specialist exception.");
  return !!flags.size || !d.followUp.context;
}
export function replayMatches(e: Event, source: Event) {
  const d = specialistRecord(source),
    v = replay.safeParse(e.extensions?.[replayKey]);
  return (
    !!d?.followUp &&
    v.success &&
    e.payload.kind === "review" &&
    identity(e.by) !== identity(d.followUp.by) &&
    JSON.stringify(v.data) === JSON.stringify(receipt(d))
  );
}
export function checkSpecialist(e: Event, lookup: Map<string, Event>) {
  const d = specialistRecord(e),
    p = e.payload;
  if (e.extensions?.[replayKey] !== undefined) {
    const source = p.kind === "review" ? lookup.get(p.revision) : undefined;
    if (!source || !replayMatches(e, source))
      throw Error("Check the specialist replay receipt.");
  }
  if (d && p.kind !== "paper") throw Error("Expected a specialist workpaper.");
  if (p.kind !== "paper") return;
  const parents = e.parents
    .map((id) => lookup.get(id))
    .filter((v): v is Event => !!v && v.target === e.target && v.eng === e.eng);
  if (!d?.followUp) {
    if (parents.some(specialistEvent))
      throw Error("Keep the specialist review attached.");
    if (d) inspectSchedule(d.practice, d.rows);
    return;
  }
  if (specialistOpen(d) && p.ready)
    throw Error("Finish the specialist assessment before submission.");
  if (parents.some((v) => specialistRecord(v)?.practice !== d.practice))
    throw Error("Keep the practice area of this schedule.");
  if (
    parents.some(
      (v) => JSON.stringify(specialistRecord(v)) === JSON.stringify(d),
    )
  )
    return;
  const { by, previous } = d.followUp;
  if (
    p.ready ||
    identity(by) !== identity(e.by) ||
    !identity(by) ||
    (previous === null
      ? e.parents.length !== 0
      : parents.length !== 1 ||
        e.parents.length !== 1 ||
        parents[0].id !== previous ||
        previous === e.id)
  )
    throw Error(
      "Save the specialist draft under its preparer against the exact previous revision.",
    );
}
