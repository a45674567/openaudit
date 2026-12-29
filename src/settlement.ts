import {
  current,
  event,
  amount,
  decimal,
  isFrozen,
  type Event,
  type Doc,
  type Row,
} from "./core.ts";
import { paper } from "./pilot.ts";
import { z } from "zod";
export const allocationKey = "org.openaudit.allocations";
export const bankKey = "org.openaudit.bank";
const part = z.strictObject({
  doc: z.uuid(),
  cents: z
    .number()
    .int()
    .safe()
    .refine((n) => n !== 0),
});
type Part = z.infer<typeof part>;
export function portions(e: Event, byId: Map<string, Doc>): Part[] {
  if (e.payload.kind !== "decision" || e.payload.value.status !== "Matched")
    return [];
  const { links } = e.payload.value;
  const items = e.extensions?.[allocationKey];
  if (items === undefined)
    return links.map((l) => ({
      doc: l.doc,
      cents: byId.get(l.doc)?.cents ?? 0,
    }));
  const data = z.array(part).min(1).max(100).parse(items);
  if (
    data.length !== links.length ||
    data.some((v, i) => links[i].doc !== v.doc) ||
    new Set(data.map((v) => v.doc)).size !== data.length
  )
    throw Error("Allocation links have changed.");
  return data;
}
export function validateAllocation(
  e: Event,
  r: Row | undefined,
  byId: Map<string, Doc>,
) {
  if (e.extensions?.[allocationKey] === undefined) return;
  const a = portions(e, byId);
  if (
    !r ||
    !a.length ||
    r.currency !== "AUD" ||
    a.reduce((n, x) => n + BigInt(x.cents), 0n) !== BigInt(r.cents)
  )
    throw Error("Allocations must equal the AUD transaction.");
  for (const x of a) {
    const d = byId.get(x.doc);
    if (
      !d ||
      d.currency !== r.currency ||
      Math.sign(x.cents) !== Math.sign(d.cents) ||
      Math.abs(x.cents) > Math.abs(d.cents)
    )
      throw Error("Check each document currency, sign and amount.");
  }
}
export function usage(events: Event[]) {
  const { docs, rows, state } = current(events);
  const byId = new Map(docs.map((d) => [d.id, d]));
  const used = new Map<string, bigint>(),
    owners = new Map<string, Set<string>>(),
    problems = new Set<string>(),
    totals = new Map<string, number>();
  for (const r of rows) {
    const v = state(r.id);
    if (v.versions.length > 1)
      for (const alt of v.versions) {
        if (alt.payload.kind === "decision")
          for (const l of alt.payload.value.links) {
            const d = byId.get(l.doc);
            if (d) {
              const set = owners.get(d.hash) ?? new Set<string>();
              set.add(r.id);
              owners.set(d.hash, set);
              problems.add(r.id);
            }
          }
      }
    if (v.decision?.status !== "Matched") continue;
    const e = v.versions[0];
    try {
      validateAllocation(e, r, byId);
      for (const x of portions(e, byId)) {
        const d = byId.get(x.doc);
        if (!d) throw Error("Missing document");
        const set = owners.get(d.hash) ?? new Set<string>();
        set.add(r.id);
        owners.set(d.hash, set);
        if (totals.has(d.hash) && totals.get(d.hash) !== d.cents)
          problems.add(r.id);
        totals.set(d.hash, d.cents);
        used.set(d.hash, (used.get(d.hash) ?? 0n) + BigInt(x.cents));
      }
    } catch {
      problems.add(r.id);
    }
  }
  for (const [hash, set] of owners) {
    const sum = used.get(hash) ?? 0n,
      total = BigInt(totals.get(hash) ?? 0);
    if (
      (total < 0n ? sum < total : sum > total) ||
      [...set].some((id) => problems.has(id))
    )
      for (const id of set) problems.add(id);
  }
  return { used, owners, problems, byId };
}
export type Proposal = { row: string; doc: string; value: string };
export function allocate(
  events: Event[],
  lines: Proposal[],
  reason: string,
  by: string,
  regions: Map<string, Doc["region"]> = new Map(),
) {
  if (isFrozen(events) || !reason.trim() || !lines.length || lines.length > 100)
    throw Error("Explain 1–100 allocations on an open engagement.");
  const { rows, state, docs } = current(events),
    byId = new Map(docs.map((d) => [d.id, d]));
  const batch = new Map<string, Part[]>();
  for (const line of lines) {
    const items = batch.get(line.row) ?? [];
    items.push({ doc: line.doc, cents: amount(line.value) });
    batch.set(line.row, items);
  }
  const next: Event[] = [];
  for (const [id, parts] of batch) {
    const row = rows.find((r) => r.id === id),
      info = state(id);
    if (!row || info.versions.length > 1)
      throw Error("Choose a transaction without a conflict.");
    const links = parts.map(({ doc }) => ({
      doc,
      region: regions.has(id + doc)
        ? regions.get(id + doc)
        : (info.decision?.links.find((l) => l.doc === doc)?.region ??
          byId.get(doc)?.region),
    }));
    const e = event(
      events[0].eng,
      {
        kind: "decision",
        value: { status: "Matched", reason: reason.trim(), links },
      },
      id,
      info.versions.map((v) => v.id),
      by,
    );
    e.extensions = { [allocationKey]: parts };
    validateAllocation(e, row, byId);
    next.push(e);
  }
  const { problems } = usage([...events, ...next]);
  if (next.some((e) => problems.has(e.target)))
    throw Error(
      "Invoice already allocated or in conflict. Review the other payments.",
    );
  return next;
}

export type Movement = {
  line: number;
  date: string;
  reference: string;
  cents: number;
};
export function statement(matrix: string[][]) {
  const [head, ...body] = matrix;
  const names = head?.map((h) => h.trim().toLowerCase()) ?? [];
  if (
    !body.length ||
    body.length > 2000 ||
    new Set(names).size !== names.length ||
    !["date", "reference", "amount"].every((k) => names.includes(k))
  )
    throw Error("Use Date, Reference, Amount and 1–2,000 lines.");
  return body.map((values, i) => {
    const get = (k: string) => values[names.indexOf(k)]?.trim() ?? "";
    const iso = get("date"),
      ref = get("reference");
    if (
      !/^\d{4}-\d\d-\d\d$/.test(iso) ||
      !Number.isFinite(Date.parse(iso)) ||
      !new Date(iso).toISOString().startsWith(iso) ||
      !ref ||
      ref.length > 160 ||
      (names.includes("currency") && get("currency") !== "AUD")
    )
      throw Error("Check date, AUD and reference at line " + (i + 2));
    return {
      line: i + 2,
      date: iso,
      reference: ref,
      cents: amount(get("amount")),
    };
  });
}
export function proposeBank(lines: Movement[], rows: Row[], direction: number) {
  const key = (d: string, n: number, ref: string) =>
    JSON.stringify([d, n, ref.trim().toUpperCase()]);
  const keys = lines.map((l) => key(l.date, l.cents, l.reference));
  const candidates = new Map<string, string[]>();
  for (const r of rows)
    if (r.currency === "AUD" && r.invoice) {
      const k = key(r.date, direction * r.cents, r.invoice);
      const list = candidates.get(k) ?? [];
      list.push(r.id);
      candidates.set(k, list);
    }
  return keys.map((k) =>
    keys.indexOf(k) === keys.lastIndexOf(k) && candidates.get(k)?.length === 1
      ? [candidates.get(k)![0]]
      : [],
  );
}
export function reconcile(
  lines: Movement[],
  rows: Row[],
  choices: string[][],
  direction: number,
  opening: string,
  closing: string,
) {
  if (
    !lines.length ||
    lines.length !== choices.length ||
    ![1, -1].includes(direction)
  )
    throw Error("Check statement settings.");
  const ids = new Map(rows.map((r) => [r.id, r]));
  const chosen = new Set<string>();
  let bank = 0n,
    matched = 0n;
  const result = lines.map((l, i) => {
    bank += BigInt(l.cents);
    let sum = 0n;
    for (const id of choices[i]) {
      const r = ids.get(id);
      if (!r || r.currency !== "AUD" || chosen.has(id))
        throw Error("Each AUD transaction can be assigned only once.");
      chosen.add(id);
      sum += BigInt(r.cents) * BigInt(direction);
    }
    if (choices[i].length && sum !== BigInt(l.cents))
      throw Error("Amounts differ at bank line " + l.line);
    matched += sum;
    return { ...l, rows: choices[i] };
  });
  return {
    result,
    bank,
    matched,
    outstanding: lines.filter((_, i) => !choices[i].length).length,
    unassigned: rows.filter((r) => !chosen.has(r.id)).length,
    difference: BigInt(amount(opening)) + bank - BigInt(amount(closing)),
  };
}
export function bankDraft(
  events: Event[],
  source: string,
  hash: string,
  lines: Movement[],
  choices: string[][],
  direction: number,
  opening: string,
  closing: string,
  by: string,
) {
  if (isFrozen(events)) throw Error("File closed.");
  const { rows, state } = current(events);
  const rec = reconcile(lines, rows, choices, direction, opening, closing);
  const payload = paper(
    "Bank reconciliation · " + source,
    "Agree the opening and closing balances to the original statement. Check selected transactions and explain all outstanding items.",
    "ASA 500",
  );
  payload.result = [
    "Source SHA-256 " + hash,
    "Opening " + opening,
    "Movement " + decimal(rec.bank),
    "Closing " + closing,
    "Difference " + decimal(rec.difference),
    "Matched " + decimal(rec.matched),
    "Outstanding statement lines " + rec.outstanding,
    "Unassigned listing rows " + rec.unassigned,
    "Listing sign × " + direction,
  ].join("\n");
  payload.evidence = choices.flat().flatMap((row) => {
    const s = state(row);
    return s.decision ? [{ row, revision: s.versions[0].id }] : [];
  });
  const e = event(events[0].eng, payload, undefined, [], by);
  e.extensions = {
    [bankKey]: { source, hash, opening, closing, direction, lines: rec.result },
  };
  validateSettlements(events, [e]);
  if (new TextEncoder().encode(JSON.stringify(e)).length > 500000)
    throw Error("Use a smaller statement.");
  return e;
}

const bankRecord = z.strictObject({
  source: z.string().max(512),
  hash: z.string().regex(/^[0-9a-f]{64}$/),
  opening: z.string().max(40),
  closing: z.string().max(40),
  direction: z.union([z.literal(1), z.literal(-1)]),
  lines: z
    .array(
      z.strictObject({
        line: z.number().int().positive(),
        date: z.iso.date(),
        reference: z.string().min(1).max(160),
        cents: z.number().int().safe(),
        rows: z.array(z.uuid()).max(800),
      }),
    )
    .min(1)
    .max(2000),
});
export function hasSettlement(e: Event) {
  return (
    e.extensions?.[allocationKey] !== undefined ||
    e.extensions?.[bankKey] !== undefined
  );
}
// Validate original amounts independently of current decisions. Concurrent
// allocations may race offline, so retain both and block clearance via usage.
export function validateSettlements(events: Event[], batch = events) {
  if (!batch.some(hasSettlement)) return;
  const { rows, docs } = current(events);
  const byDoc = new Map(docs.map((d) => [d.id, d])),
    byRow = new Map(rows.map((r) => [r.id, r]));
  for (const e of batch) {
    validateAllocation(e, byRow.get(e.target), byDoc);
    if (e.extensions?.[bankKey] !== undefined) {
      if (e.payload.kind !== "paper") throw Error("Expected a bank workpaper.");
      const record = bankRecord.parse(e.extensions[bankKey]);
      if (record.lines.some((l, i) => l.line !== i + 2))
        throw Error("Bank line sequence changed.");
      reconcile(
        record.lines,
        rows,
        record.lines.map((l) => l.rows),
        record.direction,
        record.opening,
        record.closing,
      );
    }
  }
}
