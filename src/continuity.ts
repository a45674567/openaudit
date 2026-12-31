import { z } from "zod";
import { accountBasis, type AccountBasis } from "./accounts-pack.ts";
import { inspectArchive } from "./archive.ts";
import { toCents } from "./balance.ts";
import { hash } from "./bytes.ts";
import { decimal, type Event } from "./core.ts";
import { yearBefore } from "./digital.ts";

type Point = {
  amount: bigint;
  mapping: { section: string; caption: string } | null;
  line: number | null;
  note: number | null;
};
type Attribute = {
  kind: "Account" | "Statement";
  group: string;
  label: string;
};
function points(basis: AccountBasis, previous: boolean) {
  const result = new Map<string, Attribute & Point>();
  function add(item: Attribute & Point) {
    const key = JSON.stringify([item.kind, item.group, item.label]);
    if (result.has(key))
      throw Error("Ambiguous comparison for " + item.label + ".");
    result.set(key, item);
  }
  // Line and note numbers may move. Preserve both as references only.
  for (const f of basis.facts)
    add({
      kind: "Statement",
      group: f.statement + (f.total ? " · Total" : ""),
      label: f.label,
      line: f.line,
      note: f.note,
      mapping: null,
      amount: BigInt(toCents(previous ? f.current : f.prior)),
    });
  for (const n of basis.notes)
    for (const a of n.accounts) {
      const cents = previous ? a.closing : a.prior;
      if (cents === null)
        throw Error("Supply a comparative balance for " + a.account);
      add({
        kind: "Account",
        group: "Signed balance",
        label: a.account,
        line: null,
        note: n.note,
        mapping: { section: n.section, caption: n.caption },
        amount: BigInt(cents),
      });
    }
  return result;
}
function reference(p?: Point) {
  return p
    ? {
        line: p.line,
        note: p.note,
        mapping: p.mapping,
        amount: decimal(p.amount),
      }
    : null;
}
export function continuityRows(current: AccountBasis, prior: AccountBasis) {
  const now = points(current, false),
    before = points(prior, true);
  return [...new Set([...now.keys(), ...before.keys()])].map((key) => {
    const a = now.get(key),
      b = before.get(key);
    const { kind, group, label } = (a ?? b)!;
    const delta = a && b ? a.amount - b.amount : null;
    const mapped =
      a &&
      b &&
      (a.mapping?.section !== b.mapping?.section ||
        a.mapping?.caption !== b.mapping?.caption);
    const status = !a
      ? "Prior only"
      : !b
        ? "Current only"
        : mapped && delta
          ? "Amount and mapping changed"
          : mapped
            ? "Mapping changed"
            : delta
              ? "Amount changed"
              : "Agreed";
    return {
      kind,
      group,
      label,
      status,
      comparative: reference(a),
      previous: reference(b),
      difference: delta === null ? null : decimal(delta),
    };
  });
}
function source(b: AccountBasis) {
  return {
    engagement: b.engagement,
    entity: b.entity,
    period: b.period,
    report: b.report,
    source: b.source,
    sourceHash: b.sourceHash,
  };
}
const origin = z.object({ engagement: z.uuid(), period: z.string() });
export async function priorComparison(events: Event[], file: File) {
  const current = accountBasis(events);
  const priorArchive = await inspectArchive(file, true);
  if (priorArchive.version !== "2.0")
    throw Error("Use a verified portable 2.0 copy of the prior engagement.");
  const previous = priorArchive.events,
    prior = accountBasis(previous);
  if (prior.engagement === current.engagement)
    throw Error("Choose a different engagement for the preceding year.");
  if (prior.entity !== current.entity)
    throw Error("Check the entity name against the current engagement.");
  if (
    !current.period ||
    !z.iso.date().safeParse(current.period).success ||
    current.period < "1902-01-01" ||
    yearBefore(current.period) !== prior.period
  )
    throw Error("Choose the preceding annual reporting period.");
  const meta = events.find((e) => e.payload.kind === "eng")?.extensions;
  const oldRoot = previous.find((e) => e.payload.kind === "eng")!;
  const carried = meta?.["org.openaudit.rollover"],
    revisions = meta?.["org.openaudit.prior-source"];
  let link = "Entity name only";
  if (carried !== undefined || revisions !== undefined) {
    const match = origin.safeParse(carried);
    if (
      !match.success ||
      match.data.engagement !== prior.engagement ||
      oldRoot.payload.kind !== "eng" ||
      match.data.period !== oldRoot.payload.period
    )
      throw Error("This file is not the source of the engagement rollover.");
    link = "Rollover";
    if (revisions !== undefined) {
      if (JSON.stringify(revisions) !== JSON.stringify(prior.source))
        throw Error("Prior financial revisions differ from the rollover.");
      link = "Rollover and financial revisions";
    }
  }
  const rows = continuityRows(current, prior);
  return {
    scope: "Synthetic annual comparison only",
    unit: "AUD",
    link,
    current: source(current),
    prior: source(prior),
    file: file.name,
    fileHash: await hash(new Uint8Array(await file.arrayBuffer())),
    exceptions: rows.filter((r) => r.status !== "Agreed").length,
    rows,
  };
}

export type Comparison = Awaited<ReturnType<typeof priorComparison>>;
