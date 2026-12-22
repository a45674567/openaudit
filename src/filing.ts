import { readiness } from "./audit.ts";
import { hash } from "./bytes.ts";
import { event, eventSchema, type Event } from "./core.ts";
import {
  filingId,
  kinds,
  type Filing,
  type RecordData,
} from "./filing-schema.ts";
import { identity } from "./quality.ts";
type Entry = Event & { payload: Filing };
function ensure(ok: unknown, msg: string): asserts ok {
  if (!ok) throw Error(msg);
}
export function deadline(report: string, days: number) {
  const d = new Date(report + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
function years(date: string, count: number) {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCFullYear(d.getUTCFullYear() + count);
  return d.toISOString().slice(0, 10);
}
export function minimumRetention(
  report: string,
  corporations: boolean,
  group: string | null,
) {
  // Apply the general and statutory periods independently. Roll leap days forward.
  const general = years(group && group > report ? group : report, 5);
  return corporations ? [general, years(report, 7)].sort()[1] : general;
}
export function permitted(
  role: string | undefined,
  stage: RecordData["stage"],
) {
  if (!role) return true;
  if (stage === "Addendum") return role === "manager" || role === "preparer";
  if (stage === "Review") return role === "manager" || role === "reviewer";
  return role === "manager";
}
export function filingState(events: Event[]) {
  const log = events.filter((e): e is Entry => e.payload.kind === "filing");
  const next = new Map<string | null, Entry>();
  for (const e of log) {
    ensure(!next.has(e.payload.previous), "Competing file records.");
    next.set(e.payload.previous, e);
  }
  const chain: Entry[] = [];
  let cursor: string | null = null;
  while (next.has(cursor)) {
    const e: Entry = next.get(cursor)!;
    next.delete(cursor);
    chain.push(e);
    cursor = e.id;
  }
  ensure(!next.size, "Missing or cyclic file record.");
  const first = chain[0],
    opening = first?.payload.record;
  const plan = opening?.stage === "Report" ? opening : undefined;
  const due = plan ? deadline(first.payload.date, plan.days) : undefined;
  let until = plan?.retainUntil,
    hold = false,
    lock: Entry | undefined,
    pending: Entry | undefined,
    returned: Entry | undefined;
  for (const e of chain) {
    const p = e.payload.record;
    if (p.stage === "Assembly") lock = e;
    if (p.stage === "Retention") {
      until = p.retainUntil;
      if (p.action !== "Extend") hold = p.action === "Place hold";
    }
    if (p.stage === "Addendum") {
      pending = e;
      returned = undefined;
    }
    if (p.stage === "Review") {
      pending = undefined;
      returned = p.outcome === "Changes required" ? e : undefined;
    }
  }
  return {
    chain,
    first,
    plan,
    due,
    until,
    hold,
    lock,
    pending,
    returned,
    last: chain.at(-1),
    status: lock ? "Locked" : first ? "Assembling" : "Not started",
  };
}
// Stable across ZIP reordering and Python JSON round trips. Blobs are already
// verified against their stored SHA-256 when received and on archive import.
function canonical(value: unknown): string {
  return JSON.stringify(value, (_, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, v[k]]),
        )
      : v,
  );
}
const digest = (v: unknown) => hash(new TextEncoder().encode(canonical(v)));
export async function workDigest(work: Event[]) {
  return digest(
    work
      .map((raw) => {
        const e = eventSchema.parse(raw);
        if (e.payload.kind === "doc") e.payload.value.data = "";
        if (e.payload.kind === "ledger") e.payload.data = "";
        return e;
      })
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)),
  );
}
export async function makeFiling(
  events: Event[],
  by: string,
  date: string,
  record: RecordData,
) {
  const eng = events[0].eng,
    last = filingState(events).last;
  const entry = event(
    eng,
    {
      kind: "filing",
      date,
      record,
      previous: last?.id ?? null,
      digest: last ? await digest(last) : await workDigest(events),
    },
    eng,
    [],
    by,
  );
  if (!last) entry.id = filingId(eng);
  await verifyFiling([...events, entry]);
  return entry;
}
export async function verifyFiling(events: Event[]) {
  const state = filingState(events),
    { chain, first, plan } = state;
  if (!chain.length) return;
  const work = events.filter((e) => e.payload.kind !== "filing"),
    eng = first.eng;
  ensure(
    plan &&
      first.id === filingId(eng) &&
      events.every((e) => e.eng === eng) &&
      new Set(events.map((e) => e.id)).size === events.length,
    "Invalid file opening.",
  );
  const a = readiness(work),
    report = a.quality.report;
  ensure(
    !a.issues.length && a.signed.some((e) => e.id === plan.checkpoint),
    "Record a current Completion assessment before assembly.",
  );
  ensure(
    a.quality.status === "Cleared" &&
      a.quality.head?.id === plan.clearance &&
      a.quality.planEvent?.by === first.by,
    "The cleared engagement partner must open the file.",
  );
  ensure(
    report?.id === plan.report &&
      report.payload.kind === "report" &&
      report.payload.reportDate === first.payload.date,
    "Match the reviewed report and its date.",
  );
  const start = first.payload.date;
  ensure(
    start < "9900-01-01" && (!plan.groupDate || plan.groupDate < "9900-01-01"),
    "Unsupported report year.",
  );
  ensure(
    plan.retainUntil >=
      minimumRetention(start, plan.corporations, plan.groupDate),
    "Retention ends before the applicable minimum.",
  );
  const sources = new Set(work.map((e) => e.id));
  let pending: Entry | undefined,
    returned: Entry | undefined,
    assembled = false,
    hold = false,
    until = plan.retainUntil;
  let previous: Entry | undefined,
    expected = await workDigest(work);
  for (const e of chain) {
    const p = e.payload,
      r = p.record;
    ensure(
      !e.parents.length &&
        e.target === eng &&
        identity(e.by) &&
        p.date >= (previous?.payload.date ?? start),
      "Invalid file actor, target or chronology.",
    );
    ensure(
      p.digest === expected,
      "File fingerprint mismatch. Check for changes to the original work or its filing history.",
    );
    if (["Report", "Assembly", "Retention"].includes(r.stage))
      ensure(
        e.by === first.by,
        "Only the original engagement partner can perform this action.",
      );
    switch (r.stage) {
      case "Report":
        ensure(e === first, "The report date is already recorded.");
        break;
      case "Assembly":
        ensure(
          !assembled && !pending && !returned,
          "Complete addendum reviews before locking once.",
        );
        ensure(
          p.date <= state.due! || r.late,
          "Document the delay and escalation for late assembly.",
        );
        assembled = true;
        break;
      case "Addendum":
        ensure(
          !pending && r.respondsTo === (returned?.id ?? null),
          "Review the pending addendum or address the returned review.",
        );
        ensure(sources.has(r.source), "Select a retained source revision.");
        ensure(
          (r.type === kinds[1]) === !!r.exceptional,
          "Document all exceptional procedures, evidence, conclusions and report effects.",
        );
        if (returned) {
          const original = chain.find(
            (x) =>
              x.id ===
              (
                returned!.payload.record as Extract<
                  RecordData,
                  { stage: "Review" }
                >
              ).addition,
          )?.payload.record;
          ensure(
            original?.stage === "Addendum" &&
              original.type === r.type &&
              original.source === r.source,
            "Keep the returned source and type.",
          );
        }
        pending = e;
        returned = undefined;
        break;
      case "Review":
        ensure(
          pending && r.addition === pending.id,
          "Review the exact pending addendum.",
        );
        ensure(
          identity(e.by) !== identity(pending.by),
          "A different person must review the addendum.",
        );
        returned = r.outcome === "Changes required" ? e : undefined;
        pending = undefined;
        break;
      case "Retention":
        ensure(r.retainUntil >= until, "Retention cannot be shortened.");
        if (r.action === "Extend")
          ensure(r.retainUntil > until, "Choose a later retention date.");
        else {
          ensure(
            (r.action === "Place hold") !== hold && r.retainUntil === until,
            "Invalid hold transition.",
          );
          hold = !hold;
        }
        until = r.retainUntil;
        break;
    }
    if (r.stage === "Addendum") sources.add(e.id);
    previous = e;
    expected = await digest(e);
  }
  return expected;
}
