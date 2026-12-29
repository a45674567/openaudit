import {
  current,
  event,
  norm,
  uuid,
  type Event,
  type Row,
  type Doc,
} from "./core.ts";
import type { Item } from "./audit.ts";
export const mappings = {
  Xero: [
    ["ContactName", "Contact"],
    ["InvoiceNumber", "Invoice Number"],
    ["Total", "InvoiceTotal"],
    ["InvoiceDate", "Date"],
    ["Description", "Reference"],
    ["CurrencyCode", "Currency"],
  ],
  MYOB: [
    ["Supplier Name", "Co./Last Name"],
    ["Supplier Inv No", "Supplier Invoice No", "Purchase No"],
    ["Inc-Tax Total", "Total Amount"],
    ["Date", "Purchase Date"],
    ["Memo", "Description"],
    ["Currency Code", "Currency"],
  ],
  QuickBooks: [
    ["Vendor", "Supplier", "Name"],
    ["Num", "No.", "Bill no."],
    ["Amount", "Total"],
    ["Date", "Bill Date"],
    ["Memo/Description", "Memo"],
    ["Currency"],
  ],
};
export function preset(vendor: keyof typeof mappings, headers: string[]) {
  const keys = headers.map(norm);
  return mappings[vendor].map((aliases) => {
    const matches = keys.flatMap((k, i) =>
      aliases.map(norm).includes(k) ? [i] : [],
    );
    return matches.length === 1 ? matches[0] : -1;
  });
}
export function bridge(row: Row, docs: Doc[]) {
  if (
    !docs.length ||
    new Set(docs.map((d) => d.hash)).size !== docs.length ||
    docs.some((d) => d.currency !== row.currency || !d.currency)
  )
    return null;
  const total = docs.reduce((s, d) => s + BigInt(d.cents), 0n);
  return {
    total,
    difference: BigInt(row.cents) - total,
    credit: docs.some((d) => d.cents < 0),
  };
}
// Bound the number of displayed alternatives. Never accept a suggestion on behalf of an auditor.
export function splitInvoices(row: Row, docs: Doc[]) {
  if (!norm(row.supplier) || !row.cents) return [];
  const seen = new Map<bigint, Doc[]>(),
    pairs: Doc[][] = [];
  for (const d of docs) {
    if (
      !d.cents ||
      !d.currency ||
      d.currency !== row.currency ||
      norm(d.supplier) !== norm(row.supplier)
    )
      continue;
    const value = BigInt(d.cents);
    for (const other of seen.get(BigInt(row.cents) - value) ?? []) {
      if (d.hash !== other.hash) pairs.push([other, d]);
      if (pairs.length >= 5) return pairs;
    }
    const group = seen.get(value) ?? [];
    if (group.length < 6) seen.set(value, [...group, d]);
  }
  return pairs;
}
function party(name: string) {
  return norm(name.replace(/\b(?:pty|limited|ltd|inc|proprietary)\b\.?/gi, ""));
}
export function patterns(rows: Row[]) {
  const groups = new Map<string, Row[]>();
  for (const row of rows) {
    const supplier = party(row.supplier);
    if (!supplier || !row.cents) continue;
    const inv = norm(row.invoice);
    for (const key of [
      inv ? ["Repeated reference", supplier, inv, row.currency] : null,
      ["Same-day supplier", supplier, row.date, row.currency],
      ["Opposite signs", supplier, row.currency, Math.abs(row.cents)],
    ]) {
      if (!key) continue;
      const k = JSON.stringify(key);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k)!.push(row);
    }
  }
  return Array.from(groups).flatMap(([k, items]) => {
    const [reason] = JSON.parse(k) as string[];
    if (
      items.length < 2 ||
      (reason === "Opposite signs" &&
        (!items.some((r) => r.cents > 0) || !items.some((r) => r.cents < 0)))
    )
      return [];
    return [
      { reason, items, total: items.reduce((s, r) => s + BigInt(r.cents), 0n) },
    ];
  });
}
export function paper(
  title: string,
  procedure: string,
  standard = "",
): Item<"paper"> {
  return {
    kind: "paper",
    title,
    procedure,
    standard,
    owner: "",
    risk: "",
    assertion: "",
    assessment: "Moderate",
    result: "",
    conclusion: "",
    adjustment: 0,
    corrected: false,
    ready: false,
    evidence: [],
  };
}
export function rollover(events: Event[], period: string, actor: string) {
  const src = events.find((e) => e.payload.kind === "eng");
  if (
    !src ||
    src.payload.kind !== "eng" ||
    events.some((e) => e.eng !== src.eng) ||
    !period.trim() ||
    period.trim() === src.payload.period.trim()
  )
    throw Error("Choose a different reporting period for one engagement.");
  const id = uuid(),
    make = (payload: Event["payload"], target = uuid()) =>
      event(id, payload, target, [], actor);
  const engagement = make({ ...src.payload, period: period.trim() }, id);
  engagement.extensions = {
    "org.openaudit.rollover": {
      engagement: src.eng,
      period: src.payload.period,
    },
  };
  const next = [engagement];
  for (const versions of current(events).heads.values()) {
    if (versions.length !== 1)
      throw Error("Resolve outstanding conflicts before rolling forward.");
    const [v] = versions,
      p = v.payload;
    if (p.kind !== "paper") continue;
    // Keep rendered balances, document hashes and prior-period edits out of the new file.
    const ext = v.extensions;
    if (
      ext?.["org.openaudit.specialist"] ||
      ext?.["org.openaudit.cycle"] ||
      ext?.["org.openaudit.statement-checks"] ||
      ext?.["org.openaudit.bank"]
    )
      continue;
    const design = ext?.["org.openaudit.design"] as
      { body?: unknown } | undefined;
    if (ext?.["org.openaudit.financial-source"] && !design) continue;
    const procedure =
      typeof design?.body === "string" ? design.body : p.procedure;
    const draft = make(paper(p.title, procedure, p.standard));
    draft.extensions = {
      "org.openaudit.rollover": { engagement: src.eng, revision: v.id },
    };
    next.push(draft);
  }
  return next;
}
export const sectors = {
  SME: [
    "Inspect loan covenants and reassess financing terms.",
    "Trace post-year-end disbursements for unrecorded liabilities.",
  ],
  Charity: [
    "Reconcile restricted funding against grant terms.",
    "Trace donation receipts to bank statements and test cut-off.",
  ],
  Association: [
    "Reconcile the membership register to recorded fees.",
    "Inspect committee minutes for related-party approvals.",
  ],
};
export function contextLabel(e: Event) {
  const p = e.payload;
  switch (p.kind) {
    case "doc":
      return p.value.name;
    case "row":
      return [p.value.supplier, p.value.invoice, p.value.description].join(" ");
    case "paper":
      return p.title;
    case "risk":
      return p.description;
    case "note":
    case "review":
      return p.text;
    case "decision":
      return p.value.reason;
    default:
      return "";
  }
}

// Advisory comments only. Even a forged extension cannot approve a decision.
export const threadKey = "org.openaudit.thread";
export const actions = ["Reply", "Escalate", "Clear", "Reopen"] as const;
export type Action = (typeof actions)[number];
export function threads(events: Event[], target: string) {
  const notes = events.filter(
    (e) => e.target === target && e.payload.kind === "note",
  );
  const lookup = new Map(notes.map((e) => [e.id, e]));
  const roots = new Map<
    string,
    { root: Event; updates: { event: Event; action: Action }[] }
  >();
  const pending: { event: Event; action: Action; parent: string }[] = [];
  for (const note of notes) {
    const data = note.extensions?.[threadKey];
    if (
      data &&
      typeof data === "object" &&
      !Array.isArray(data) &&
      typeof data.parent === "string" &&
      data.parent !== note.id &&
      lookup.has(data.parent) &&
      actions.includes(data.action as Action)
    )
      pending.push({
        event: note,
        action: data.action as Action,
        parent: data.parent,
      });
    else roots.set(note.id, { root: note, updates: [] });
  }
  for (const update of pending) {
    const root = roots.get(update.parent);
    if (root) root.updates.push(update);
    else roots.set(update.event.id, { root: update.event, updates: [] });
  }
  return Array.from(roots.values()).map((thread) => {
    const latest = thread.updates
      .filter((u) => u.action !== "Reply")
      .at(-1)?.action;
    return {
      ...thread,
      status:
        latest === "Clear"
          ? "Clearance recorded"
          : latest === "Escalate"
            ? "Escalated"
            : "Open",
    };
  });
}
