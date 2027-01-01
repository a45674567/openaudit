import { z } from "zod";
import { firmState, select, groupHeads, type Entry } from "./firm.ts";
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
  // In start order, only the allocation ending furthest in the future
  // is needed to detect an overlap. Mark both records on first contact.
  const latest = new Map<string, (typeof schedule)[number]>(),
    overlaps = new Set<string>();
  for (const e of schedule) {
    if (e.data.decision === "Decline") continue;
    const key = identity(e.data.person),
      previous = latest.get(key);
    if (previous && previous.data.end >= e.data.start) {
      overlaps.add(previous.id);
      overlaps.add(e.id);
    }
    if (!previous || previous.data.end < e.data.end) latest.set(key, e);
  }
  const rows = schedule.map((e) => {
    const d = e.data,
      active = d.decision !== "Decline",
      overlap = overlaps.has(e.id);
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

const day = 86400000;
function weekdays(start: number, length: number) {
  let result = Math.floor(length / 7) * 5;
  for (let n = 0; n < length % 7; n++) {
    const d = new Date(start + n * day).getUTCDay();
    if (d !== 0 && d !== 6) result++;
  }
  return result;
}
// Hundredths of an hour. Earlier weekdays receive the indivisible remainder.
// A weekend-only job keeps its entire budget on the first booked day.
export function spread(
  start: string,
  end: string,
  budget: bigint,
  first: string,
) {
  const from = Date.parse(start),
    to = Date.parse(end),
    base = Date.parse(first);
  const count = weekdays(from, 1 + (to - from) / day);
  return Array.from({ length: 7 }, (_, i) => {
    const d = base + i * day;
    if (d < from || d > to) return 0n;
    if (!count) return d === from ? budget : 0n;
    if (!weekdays(d, 1)) return 0n;
    const index = weekdays(from, (d - from) / day);
    return (
      budget / BigInt(count) + BigInt(index < Number(budget % BigInt(count)))
    );
  });
}
export function weeklyPlan(
  entries: Entry[],
  today: string,
  first: string,
  hours: string,
) {
  if (
    !z.iso.date().safeParse(first).success ||
    first < "1900-01-01" ||
    first >= "9900-01-01"
  )
    throw Error("Choose the start of a seven-day window.");
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(hours))
    throw Error("Enter capacity in hours with up to two decimal places.");
  const limit = BigInt(toCents(hours));
  if (limit < 1n || limit > 16800n)
    throw Error("Use a weekly capacity above zero and at most 168 hours.");
  const state = firmState(entries, today),
    schedule = capacity(entries);
  const dates = Array.from({ length: 7 }, (_, i) =>
    new Date(Date.parse(first) + day * i).toISOString().slice(0, 10),
  );
  const roster = new Map(
    state.independence.map((item) => [identity(item.person), item]),
  );
  const staff = new Map<
    string,
    {
      person: string;
      days: bigint[];
      pending: bigint;
      confirmed: bigint;
      remaining: bigint;
    }
  >();
  const costs = new Map<string, bigint>();
  const rows = schedule.rows.map((r) => {
    const { e, overlap, rotation } = r,
      d = e.data;
    const key = identity(d.person),
      who = roster.get(key);
    const active = d.decision !== "Decline";
    const covered =
      !!who?.record &&
      !who.needed &&
      who.record.system === state.system?.id &&
      who.record.date <= d.start &&
      who.due! > d.end;
    const checks: string[] = [];
    const budget = BigInt(toCents(d.budget));
    const days = spread(d.start, d.end, active ? budget : 0n, first);
    if (active) {
      if (e.system !== state.system?.id) checks.push("System revised");
      if (!who) checks.push("Check roster");
      if (!covered) checks.push("Check independence");
      if (rotation !== "Within limit") checks.push(rotation);
      if (overlap) checks.push("Schedule overlap");
      if (
        !weekdays(
          Date.parse(d.start),
          1 + (Date.parse(d.end) - Date.parse(d.start)) / day,
        )
      )
        checks.push("Weekend only");
      if (BigInt(toCents(d.actual)) > budget) checks.push("Over budget");
      if (d.decision === "Pending") checks.push("Decision pending");
      costs.set(
        d.reference,
        (costs.get(d.reference) ?? 0n) +
          (budget * BigInt(toCents(d.rate)) + 50n) / 100n,
      );
      if (d.start <= dates[6] && d.end >= first) {
        const person = staff.get(key) ?? {
          person: who?.person ?? d.person,
          confirmed: 0n,
          pending: 0n,
          remaining: limit,
          days: dates.map(() => 0n),
        };
        days.forEach((value, i) => {
          person.days[i] += value;
          if (d.decision === "Proceed") person.confirmed += value;
          else person.pending += value;
          person.remaining -= value;
        });
        staff.set(key, person);
      }
    }
    return {
      ...r,
      days,
      covered,
      confirmation: who?.record?.id,
      expires: who?.due,
      checks,
    };
  });
  const jobs = Array.from(schedule.jobs, ([reference, t]) => ({
    reference,
    ...t,
    budgetFees: costs.get(reference)!,
    usage: (t.hours * 10000n + t.budget / 2n) / t.budget,
  }));
  const ranked = jobs
    .map((j) => j.usage)
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const middle = Math.floor(ranked.length / 2);
  const median = !ranked.length
    ? null
    : ranked.length % 2
      ? ranked[middle]
      : (ranked[middle - 1] + ranked[middle] + 1n) / 2n;
  const conflicts = state.conflicts.filter((g) =>
    g.some((e) => e.data.kind === "Assignment"),
  ).length;
  return {
    dates,
    limit,
    people: [...staff.values()],
    jobs,
    rows,
    median,
    conflicts,
  };
}
