import { type Event, decimal } from "./core.ts";
import { readiness } from "./audit.ts";
import { mappedFigures, reportSources, statements } from "./reporting.ts";
import { parseTrial } from "./balance.ts";
import { financialSources } from "./financial.ts";
import { z } from "zod";

export function translate(
  rows: string[][],
  currency: string,
  openRate: string,
  closeRate: string,
) {
  if (!/^[A-Z]{3}$/.test(currency) || currency === "AUD")
    throw Error("Supply a three-letter foreign currency.");
  function rate(v: string) {
    if (!/^\d{1,7}(?:\.\d{1,8})?$/.test(v))
      throw Error("Use AUD per unit with up to eight decimal places.");
    const [whole, part = ""] = v.split("."),
      n = BigInt(whole + part.padEnd(8, "0"));
    if (!n) throw Error("Rates must be positive.");
    return n;
  }
  const data = parseTrial(rows),
    opening = rate(openRate),
    closing = rate(closeRate);
  function convert(value: string, multiple: bigint) {
    const v = BigInt(value) * multiple;
    return (((v < 0n ? -v : v) + 50000000n) / 100000000n) * (v < 0n ? -1n : 1n);
  }
  if (data.some((r) => /^[=@+\-\s]/.test(r.account)))
    throw Error("Unsafe account identifier for CSV export.");
  for (const key of ["opening", "closing"] as const)
    if (data.reduce((s, r) => s + BigInt(r[key]), 0n))
      throw Error("Balance both source periods before translation.");
  const result = data.map((r) => ({
    account: r.account,
    opening: convert(r.opening, opening),
    closing: convert(r.closing, closing),
  }));
  const sum = (k: "opening" | "closing") =>
    result.reduce((s, r) => s + r[k], 0n);
  return {
    currency,
    openRate,
    closeRate,
    opening: decimal(sum("opening")),
    closing: decimal(sum("closing")),
    rows: result.map((r) => ({
      account: r.account,
      opening: decimal(r.opening),
      closing: decimal(r.closing),
    })),
  };
}
export const frameworks = {
  "Company · AASB 1060": [
    "Eligibility and basis of preparation",
    "Significant accounting policies and judgements",
    "Commitments and related parties",
  ],
  Charity: [
    "Reporting basis and governing rules",
    "Restricted funds and grant obligations",
    "Related parties and responsible people",
  ],
  Association: [
    "Applicable state rules and reporting tier",
    "Member contributions and reserves",
    "Commitments and office holders",
  ],
};
export const packKey = "org.openaudit.accounts-pack";
export const packInput = z.strictObject({
  template: z.enum(["Company · AASB 1060", "Charity", "Association"]),
  policies: z.array(z.string().trim().min(1).max(2000)).length(3),
  preparer: z.string().trim().min(1).max(160),
});
export function draftAccounts(
  events: Event[],
  input: z.infer<typeof packInput>,
) {
  const settings = packInput.parse(input);
  const { reporting } = readiness(events);
  const v = reporting.group[0],
    p = v?.payload;
  if (reporting.status !== "Reviewed" || p?.kind !== "report")
    throw Error(
      "Complete independent review of the current reporting revision first.",
    );
  const src = reportSources(p, new Map(events.map((e) => [e.id, e])));
  const schedule = financialSources(events).find((s) => s.id === p.lead);
  if (!src || !schedule || schedule.net || schedule.exceptions)
    throw Error("Reconcile all sources before preparing the draft.");
  const figures = mappedFigures(p, src),
    result = statements(p, figures);
  if (!result.complete || result.checks.some((c) => c.current || c.prior))
    throw Error("Resolve all statement checks first.");
  const unit = "AUD",
    policies = settings.policies.map((text, i) => ({
      title: frameworks[settings.template][i],
      text,
    }));
  const notes = figures.map((f, i) => ({
    note: i + 1,
    section: f.section,
    caption: f.caption,
    current: decimal(f.current),
    prior: decimal(f.prior),
    accounts: schedule.rows.filter((a) => a.caption === f.caption),
  }));
  const facts = result.lines.map((v, i) => ({
    line: i + 1,
    statement: v.statement,
    label: v.label,
    current: decimal(v.current),
    prior: decimal(v.prior),
    total: v.total,
  }));
  return {
    scope: "Synthetic preparation draft only",
    unit,
    period: p.periodEnd,
    report: v.id,
    source: schedule.basis,
    sourceHash: schedule.hash,
    reviewers: schedule.reviews,
    template: settings.template,
    preparer: settings.preparer,
    policies,
    notes,
    facts,
  };
}
