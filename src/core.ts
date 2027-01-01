import { filingSchema } from "./filing-schema.ts";
import { qualitySchema } from "./quality.ts";
import { servicesSchema, proceduresSchema } from "./procedures.ts";
import { governanceSchema } from "./governance.ts";
import { claimsSchema } from "./claims.ts";
import { lawsSchema } from "./laws.ts";
import { representationSchema } from "./representations.ts";
import { relatedSchema } from "./related.ts";
import { groupSchema } from "./group.ts";
import { estimateSchema } from "./estimates.ts";
import { reportSchema } from "./reporting.ts";
import { closingSchema } from "./closing.ts";
import { letterSchema, confirmationSchema } from "./confirmations.ts";
import { registerSchema } from "./misstatements.ts";
import { leadSchema } from "./leads.ts";
import { riskSchema, responseSchema, ratings } from "./risk.ts";
import { balance } from "./balance.ts";
import { z } from "zod";
const id = z.uuid(),
  str = z.string().max(10000),
  num = z.number().int().safe();
import { regionSchema as box } from "./contracts.ts";
export type Box = z.infer<typeof box>;
const fields = {
  supplier: str,
  invoice: str,
  date: str,
  cents: num,
  currency: str,
};
const row = z.object({ ...fields, description: str, source: str, line: num });
const doc = z
  .object({
    ...fields,
    name: str,
    abn: str,
    gst: str,
    hash: z.string().regex(/^[a-f0-9]{64}$/),
    data: z.string().max(28000000),
    region: box.optional(),
    engine: str,
    request: id.optional(),
    contractPages: z.number().int().min(1).max(100000).optional(),
    servicePages: z.number().int().min(1).max(100000).optional(),
    annualPages: z.number().int().min(1).max(100000).optional(),
    communicationPages: z.number().int().min(1).max(100000).optional(),
    claimPages: z.number().int().min(1).max(100000).optional(),
    representationPages: z.number().int().min(1).max(100000).optional(),
    confirmationPages: z.number().int().min(1).max(100000).optional(),
  })
  .refine(
    (d) =>
      !d.contractPages ||
      !(
        d.request ||
        d.claimPages ||
        d.representationPages ||
        d.servicePages ||
        d.annualPages ||
        d.communicationPages ||
        d.confirmationPages
      ),
    "Keep contracts separate from other evidence.",
  )
  .refine(
    (d) =>
      !d.servicePages ||
      (!d.annualPages &&
        !d.communicationPages &&
        !d.claimPages &&
        !d.representationPages &&
        !d.confirmationPages &&
        !d.request),
    "Keep service reports separate from other evidence.",
  )
  .refine(
    (d) =>
      !d.annualPages ||
      (!d.communicationPages &&
        !d.claimPages &&
        !d.representationPages &&
        !d.confirmationPages &&
        !d.request),
    "Keep annual reports separate from other evidence.",
  )
  .refine(
    (d) =>
      !d.communicationPages ||
      (!d.claimPages &&
        !d.representationPages &&
        !d.confirmationPages &&
        !d.request),
    "Separate communication records from other evidence.",
  )
  .refine(
    (d) =>
      !d.claimPages ||
      (!d.representationPages && !d.confirmationPages && !d.request),
    "Separate legal responses from other evidence.",
  )
  .refine(
    (d) => !d.representationPages || (!d.confirmationPages && !d.request),
    "Separate written representations from confirmation and portal documents.",
  );
const decision = z.object({
  status: z.enum(["Matched", "Exception", "Rejected"]),
  links: z.array(z.object({ doc: id, region: box.optional() })),
  reason: str,
});
export const eventSchema = z.object({
  id,
  eng: id,
  at: z.iso.datetime(),
  by: str,
  target: id,
  parents: z.array(id),
  extensions: z
    .record(z.string().regex(/^[a-z][a-z0-9.-]*[.][a-z0-9-]+$/), z.json())
    .optional(),
  payload: z.discriminatedUnion("kind", [
    balance,
    leadSchema,
    registerSchema,
    closingSchema,
    reportSchema,
    qualitySchema,
    filingSchema,
    estimateSchema,
    servicesSchema,
    proceduresSchema,
    governanceSchema,
    claimsSchema,
    lawsSchema,
    representationSchema,
    relatedSchema,
    groupSchema,
    letterSchema,
    confirmationSchema,
    riskSchema,
    z
      .object({
        kind: z.literal("evaluation"),
        members: z.array(id).min(1).max(100000),
        tests: z
          .array(
            z.object({
              row: id,
              revision: id.optional(),
              audited: num.nullable(),
              finding: z.string().trim().max(1000),
            }),
          )
          .max(2000),
        tolerance: num.positive().nullable(),
        assessment: str.trim(),
        conclusion: str.trim(),
        scope: z.boolean(),
        ready: z.boolean(),
        retired: z.boolean(),
      })
      .refine((p) =>
        p.retired
          ? p.ready && !p.scope && !p.tests.length && !!p.conclusion
          : !p.ready ||
            (!!p.tolerance &&
              !!p.assessment &&
              !!p.conclusion &&
              p.tests.every((t) => t.audited !== null && !!t.revision)),
      ),
    z.object({ kind: z.literal("eng"), name: str, period: str }),
    z.object({ kind: z.literal("row"), value: row }),
    z.object({ kind: z.literal("doc"), value: doc }),
    z
      .object({
        kind: z.literal("paper"),
        response: responseSchema.optional(),
        title: str.trim().min(1),
        standard: str,
        owner: str,
        risk: str,
        assertion: str,
        procedure: str,
        result: str,
        conclusion: str,
        assessment: z.enum(ratings),
        evidence: z.array(z.object({ row: id, revision: id })),
        adjustment: num,
        corrected: z.boolean(),
        ready: z.boolean(),
      })
      .refine(
        (p) =>
          !p.ready ||
          [
            p.owner,
            p.risk,
            p.assertion,
            p.procedure,
            p.result,
            p.conclusion,
          ].every((v) => v.trim()),
      ),
    z.object({
      kind: z.literal("threshold"),
      basis: str.trim().min(1),
      benchmark: num.positive(),
      rate: num.positive().max(10000),
      performance: num.positive().max(10000),
      rationale: str.trim().min(1),
    }),
    z.object({
      kind: z.literal("sample"),
      method: z.enum(["Random", "Systematic", "Monetary unit", "Stratified"]),
      seed: id,
      population: z.string().regex(/^[0-9a-f]{64}$/),
      size: num.positive(),
      selected: z.array(id),
      count: num.positive(),
      rationale: str.trim().min(1),
    }),
    z.object({
      kind: z.literal("resolution"),
      source: id,
      reason: str.trim().min(1),
    }),
    z.object({
      kind: z.literal("ledger"),
      source: str,
      sourceHash: z.string().regex(/^[0-9a-f]{64}$/),
      hash: z.string().regex(/^[0-9a-f]{64}$/),
      data: z.string().max(28000000),
      accepted: num,
      rejected: num,
      flagged: num,
      imbalances: num,
      debit: str,
      credit: str,
      engine: str,
    }),
    z.object({
      kind: z.literal("checkpoint"),
      basis: z.array(id),
      summary: str.trim().min(1),
      report: str.trim().min(1),
      quality: str.trim().min(1),
    }),
    z.object({ kind: z.literal("decision"), value: decision }),
    z.object({ kind: z.literal("note"), text: str }),
    z.object({ kind: z.literal("review"), revision: id, text: str }),
    z.object({
      kind: z.literal("batch"),
      source: str,
      count: num,
      total: str.regex(/^-?\d+$/),
      rejected: z.array(str),
    }),
    z.object({
      kind: z.literal("plan"),
      risk: str,
      assertion: str,
      procedure: str,
      materiality: str,
      conclusion: str,
    }),
  ]),
});
export type Event = z.infer<typeof eventSchema>;
export type Row = z.infer<typeof row> & { id: string };
export type Doc = z.infer<typeof doc> & { id: string };
export type Decision = z.infer<typeof decision>;
export const uuid = () => crypto.randomUUID();
export function event(
  eng: string,
  payload: Event["payload"],
  target: string = uuid(),
  parents: string[] = [],
  by = JSON.parse(sessionStorage.getItem("sync" + eng) || "null")?.name ||
    localStorage.getItem("profile") ||
    "Local auditor",
): Event {
  return eventSchema.parse({
    eng,
    payload,
    target,
    parents,
    by,
    id: uuid(),
    at: new Date().toISOString(),
  });
}
export const isFrozen = (events: Event[]) =>
  events.some((e) => e.payload.kind === "filing");
export function versioned(kind: string) {
  return [
    "plan",
    "decision",
    "paper",
    "risk",
    "threshold",
    "balance",
    "lead",
    "register",
    "closing",
    "report",
    "quality",
    "estimate",
    "group",
    "related",
    "representations",
    "laws",
    "claims",
    "services",
    "procedures",
    "governance",
    "confirmation",
    "evaluation",
  ].includes(kind);
}
export function current(events: Event[]) {
  const rows: Row[] = [],
    docs: Doc[] = [],
    heads = new Map<string, Event[]>(),
    approved = new Set<string>(),
    superseded = new Set(
      events.flatMap((e) =>
        versioned(e.payload.kind) ? e.parents.map((id) => e.target + id) : [],
      ),
    );
  for (const e of events) {
    const p = e.payload;
    if (p.kind === "row") rows.push({ ...p.value, id: e.target });
    if (p.kind === "doc") docs.push({ ...p.value, id: e.target });
    if (p.kind === "review") approved.add(p.revision);
    if (versioned(p.kind) && !superseded.has(e.target + e.id))
      heads.set(e.target, [...(heads.get(e.target) || []), e]);
  }
  function state(id: string) {
    const versions = heads.get(id) || [],
      one = versions.length === 1 ? versions[0] : undefined;
    const decision =
      one?.payload.kind === "decision" ? one.payload.value : undefined;
    return {
      versions,
      decision,
      status:
        versions.length > 1
          ? "Conflict"
          : one && approved.has(one.id)
            ? "Reviewed"
            : decision?.status || "Pending",
    };
  }
  rows.sort((a, b) => a.source.localeCompare(b.source) || a.line - b.line);
  return { rows, docs, state, heads, approved };
}
export function amount(v: unknown) {
  let s = String(v ?? "")
    .trim()
    .replace(/^\((.*)\)$/, "-$1")
    .replace(/^(-?)\$\s*/, "$1");
  if (!/^-?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(s))
    throw Error("Invalid amount");
  const [whole, frac = ""] = s.replaceAll(",", "").replace("-", "").split(".");
  const n = Number(whole + frac.padEnd(2, "0")) * (s.startsWith("-") ? -1 : 1);
  if (!Number.isSafeInteger(n)) throw Error("Amount too large");
  return n;
}
export function decimal(n: number | bigint) {
  const v = BigInt(n),
    s = (v < 0n ? -v : v).toString().padStart(3, "0");
  return (v < 0n ? "-" : "") + s.slice(0, -2) + "." + s.slice(-2);
}
export const money = (n: number | bigint) =>
  decimal(n)
    .replace(/\B(?=(\d{3})+\.)/g, ",")
    .replace(/^(\-?)/, "$1$");
export const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
export function match(
  r: Row,
  d: Doc,
  row = {
    invoice: norm(r.invoice),
    supplier: norm(r.supplier),
    description: norm(r.description),
  },
  doc = { invoice: norm(d.invoice), supplier: norm(d.supplier) },
) {
  const same = (a: string, b: string) => !!a && a === b;
  const checks: [string, boolean, number][] = [
    ["Invoice number", same(row.invoice, doc.invoice), 35],
    [
      "Amount",
      r.cents === d.cents && r.currency === d.currency && !!d.currency,
      30,
    ],
    ["Supplier", same(row.supplier, doc.supplier), 20],
    ["Date", !!r.date && r.date === d.date, 10],
    [
      "Description",
      !!doc.supplier && row.description.includes(doc.supplier),
      5,
    ],
  ];
  const score = checks.reduce((s, [, ok, w]) => s + (ok ? w : 0), 0);
  return {
    score,
    checks,
    warning:
      r.currency !== d.currency
        ? "Check currency or missing total"
        : r.cents !== d.cents
          ? "Amount differs"
          : r.invoice && d.invoice && !checks[0][1]
            ? "Invoice differs"
            : "",
  };
}
export function analyse(rows: Row[]) {
  const seen = new Map<string, number>();
  const key = (r: Row) =>
    JSON.stringify([norm(r.supplier), norm(r.invoice), r.currency, r.cents]);
  for (const r of rows) seen.set(key(r), (seen.get(key(r)) || 0) + 1);
  return rows.map((r) => ({
    r,
    flags: [
      norm(r.invoice) && seen.get(key(r))! > 1 ? "Duplicate" : "",
      r.date && [0, 6].includes(new Date(r.date).getUTCDay()) ? "Weekend" : "",
      r.cents && r.cents % 100000 === 0 ? "Round amount" : "",
      r.cents < 0 ? "Credit" : "",
    ].filter(Boolean),
  }));
}
export function date(s: string) {
  const m = s.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})$/);
  const v = m
    ? [m[3], m[2].padStart(2, "0"), m[1].padStart(2, "0")].join("-")
    : s;
  return /^\d{4}-\d\d-\d\d$/.test(v) &&
    !isNaN(Date.parse(v)) &&
    new Date(v).toISOString().startsWith(v)
    ? v
    : "";
}
