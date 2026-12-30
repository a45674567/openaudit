import { current, decimal, type Event } from "./core.ts";
import { readiness } from "./audit.ts";
import { adjusted, type Register } from "./misstatements.ts";
import { openingKey, binderKey, folder } from "./accounts.ts";
import { rollover } from "./pilot.ts";
import { compare } from "./balance.ts";

const empty: Register = {
  kind: "register",
  threshold: null,
  items: [],
  communication: "",
  qualitative: "",
  conclusion: "",
  ready: false,
};
// Resolve the exact reviewed versions. Never silently fall back to an unadjusted balance.
export function financialSources(events: Event[]) {
  const { leads, misstatements: m } = readiness(events);
  if (m.register.length && m.status !== "Reviewed") return [];
  const byId = new Map(events.map((e) => [e.id, e]));
  return leads.flatMap((l) => {
    const lead = l.group[0],
      p = lead.payload;
    if (l.status !== "Reviewed" || p.kind !== "lead") return [];
    return [
      financialAt(
        events,
        [p.balance, lead.id, ...m.register.map((e) => e.id)],
        byId,
      ),
    ];
  });
}

// Replay exact source revisions, even if later edits superseded them. Current
// work must still use financialSources to enforce the review gates.
export function financialAt(
  events: Event[],
  basis: string[],
  byId = new Map(events.map((e) => [e.id, e])),
) {
  const [b, lead, reg] = basis.map((id) => byId.get(id));
  if (
    b?.payload.kind !== "balance" ||
    lead?.payload.kind !== "lead" ||
    lead.payload.balance !== b.id ||
    lead.eng !== b.eng ||
    basis.length > 3 ||
    (basis.length === 3 &&
      (reg?.payload.kind !== "register" || reg.eng !== b.eng))
  )
    throw Error("Invalid financial revisions.");
  const p = lead.payload,
    register = reg?.payload.kind === "register" ? reg.payload : empty;
  const result = adjusted(register, b.id, b.payload.trial, p);
  const map = new Map(p.lines.map((line) => [line.account, line]));
  const rows = result.rows.map((r) => {
    const line = map.get(r.account)!;
    return {
      account: r.account,
      caption: line.caption,
      prior: line.prior,
      original: String(r.original),
      change: String(r.change),
      closing: String(r.adjusted),
      entries: register.items
        .filter(
          (d) =>
            d.balance === b.id &&
            d.treatment === "Corrected" &&
            d.posting === "Journal" &&
            d.lines.some((v) => v.account === r.account),
        )
        .map((d) => d.id),
    };
  });
  return {
    comparative: p.source,
    id: lead.id,
    name: b.payload.source,
    hash: b.payload.sourceHash,
    basis,
    rows,
    net: result.net,
    exceptions: compare(b.payload).exceptions,
    figures: result.captions.map((c) => ({
      caption: c.caption,
      current: String(c.adjusted),
      prior: String(c.prior),
    })),
    reviews: events
      .filter(
        (e) =>
          e.payload.kind === "review" && basis.includes(e.payload.revision),
      )
      .map((e) => ({
        by: e.by,
        at: e.at,
        source: e.payload.kind === "review" ? e.payload.revision : "",
      })),
  };
}
export type Financial = ReturnType<typeof financialSources>[number];
export function carry(
  events: Event[],
  period: string,
  actor: string,
  templates: string[],
  source: string,
) {
  const { approved } = current(events),
    { invalid } = readiness(events);
  const requested = new Set(templates);
  const next = rollover(events, period, actor);
  const selected = [next[0]];
  for (const e of next.slice(1)) {
    const link = e.extensions!["org.openaudit.rollover"] as {
      revision: string;
    };
    if (!requested.delete(link.revision)) continue;
    const old = events.find((v) => v.id === link.revision)!;
    if (
      !approved.has(old.id) ||
      invalid.has(old.target) ||
      old.payload.kind !== "paper" ||
      !old.payload.ready
    )
      throw Error("Choose only current reviewed templates.");
    e.extensions![binderKey] = folder(old);
    selected.push(e);
  }
  if (requested.size) throw Error("A selected template changed.");
  if (source) {
    const s = financialSources(events).find((v) => v.id === source);
    if (!s || s.net !== 0n || s.exceptions)
      throw Error("Select a reviewed, balanced and reconciled schedule.");
    next[0].extensions![openingKey] = s.rows.map((r) => ({
      account: r.account,
      prior: r.closing,
      caption: r.caption,
    }));
    next[0].extensions!["org.openaudit.prior-source"] = s.basis;
  }
  return selected;
}
export function linkRows(events: Event[]) {
  return financialSources(events).flatMap((s) => sourceRows(events[0].eng, s));
}
export function sourceRows(eng: string, s: Financial) {
  return s.rows.map((r) => [
    eng,
    s.id,
    s.hash,
    r.account,
    r.caption,
    decimal(BigInt(r.original)),
    decimal(BigInt(r.change)),
    decimal(BigInt(r.closing)),
    r.prior === null ? "" : decimal(BigInt(r.prior)),
    r.entries.join(", "),
    s.basis.join(", "),
    s.reviews.map((r) => r.by).join(", "),
  ]);
}
