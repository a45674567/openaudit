import { select, groupHeads, type Entry } from "./firm.ts";
import { identity } from "./quality.ts";
import { toCents } from "./balance.ts";
export function capacity(entries: Entry[]) {
  const schedule = select(
    [...groupHeads(entries).values()].filter((v) => v.length === 1).flat(),
    "Assignment",
  ).sort((a, b) => a.data.start.localeCompare(b.data.start));
  const jobs = new Map<
    string,
    { hours: bigint; budget: bigint; fees: bigint }
  >();
  const rows = schedule.map((e) => {
    const d = e.data;
    const active = d.decision !== "Decline";
    const overlap =
      active &&
      schedule.some(
        (o) =>
          o.id !== e.id &&
          o.data.decision !== "Decline" &&
          identity(o.data.person) === identity(d.person) &&
          d.start <= o.data.end &&
          d.end >= o.data.start,
      );
    if (active) {
      const t = jobs.get(d.reference) ?? { hours: 0n, budget: 0n, fees: 0n };
      const hours = BigInt(toCents(d.actual));
      t.hours += hours;
      t.budget += BigInt(toCents(d.budget));
      t.fees += (hours * BigInt(toCents(d.rate)) + 50n) / 100n;
      jobs.set(d.reference, t);
    }
    const rotation = !d.limit
      ? "Assess policy"
      : Number(d.tenure) > Number(d.limit)
        ? "Beyond limit"
        : Number(d.tenure) === Number(d.limit)
          ? "At limit"
          : "Within limit";
    return { e, overlap, rotation };
  });
  return { rows, jobs };
}
