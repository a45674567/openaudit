import { reviewIssue } from "./standards.ts";
import { identity } from "./quality.ts";
import { disclosureAuthor } from "./disclosure-impact.ts";
import { current } from "./core.ts";
import {
  disclosure,
  disclosureKey,
  wordingHash,
  checkDisclosureLinks,
} from "./disclosures.ts";
import { type Event, decimal } from "./core.ts";
import { readiness } from "./audit.ts";
import {
  mappedFigures,
  presentationSign,
  reportSources,
  statements,
} from "./reporting.ts";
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
export const packInput = z.strictObject({
  template: z.enum(["Company · AASB 1060", "Charity", "Association"]),
  policies: z.array(z.string().trim().min(1).max(2000)).length(3),
  preparer: z.string().trim().min(1).max(160),
});
export function accountBasis(events: Event[]) {
  const root = events.find((e) => e.payload.kind === "eng");
  if (root?.payload.kind !== "eng") throw Error("Select an engagement.");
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
  const accounts = new Map<string, typeof schedule.rows>();
  for (const row of schedule.rows) {
    if (!accounts.has(row.caption)) accounts.set(row.caption, []);
    accounts.get(row.caption)!.push(row);
  }
  // Keep ledger amounts in signed cents. Present each account using the
  // same section convention as its statement, including contra balances.
  const notes = figures.map((f, i) => {
    const sign = presentationSign(f.section);
    let current = 0n,
      prior = 0n,
      adjustments = 0n;
    const rows = (accounts.get(f.caption) ?? []).map((a) => {
      if (
        a.prior === null ||
        BigInt(a.original) + BigInt(a.change) !== BigInt(a.closing)
      )
        throw Error("Check comparative and adjusting entries for " + a.account);
      const closing = sign * BigInt(a.closing),
        before = sign * BigInt(a.prior),
        adjustment = sign * BigInt(a.change);
      current += closing;
      prior += before;
      adjustments += adjustment;
      return {
        ...a,
        presented: {
          original: decimal(sign * BigInt(a.original)),
          adjustment: decimal(adjustment),
          current: decimal(closing),
          prior: decimal(before),
          movement: decimal(closing - before),
        },
      };
    });
    if (
      !rows.length ||
      current !== f.current ||
      prior !== f.prior ||
      adjustments !== f.change
    )
      throw Error("Account amounts do not reconcile to " + f.caption);
    return {
      note: i + 1,
      section: f.section,
      caption: f.caption,
      current: decimal(current),
      prior: decimal(prior),
      movement: decimal(current - prior),
      original: decimal(current - adjustments),
      adjustment: decimal(adjustments),
      accounts: rows,
    };
  });
  const byCaption = new Map(notes.map((n) => [n.caption, n.note]));
  const facts = result.lines.map((line, i) => ({
    line: i + 1,
    statement: line.statement,
    label: line.label,
    current: decimal(line.current),
    prior: decimal(line.prior),
    total: line.total,
    // Calculated lines can share a label with a mapped account.
    note: line.caption ? byCaption.get(line.caption)! : null,
  }));
  return {
    scope: "Synthetic preparation draft only",
    unit: "AUD",
    engagement: root.eng,
    entity: root.payload.name,
    movementSource: p.movementSource,
    checks: result.checks.map((c) => ({
      label: c.label,
      current: decimal(c.current),
      prior: decimal(c.prior),
    })),
    period: p.periodEnd,
    report: v.id,
    source: schedule.basis,
    sourceHash: schedule.hash,
    reviewers: schedule.reviews,
    notes,
    facts,
  };
}
export type AccountBasis = ReturnType<typeof accountBasis>;
const text = z
  .string()
  .max(2000)
  .refine(
    (s) => !/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/.test(s),
    "Remove unsupported control characters.",
  );
const preparation = z.strictObject({
  format: z.literal("OpenAudit Accounts 1"),
  engagement: z.uuid(),
  report: z.uuid(),
  source: z.array(z.uuid()).min(2).max(3),
  sourceHash: z.string().regex(/^[a-f0-9]{64}$/i),
  period: z.iso.date(),
  template: packInput.shape.template,
  preparer: packInput.shape.preparer,
  policies: z.array(text).length(3),
  notes: z
    .array(
      z.strictObject({
        caption: z.string().min(1).max(160),
        policy: z.int().min(1).max(3).nullable(),
        text,
      }),
    )
    .max(10000),
});
export type Preparation = z.infer<typeof preparation>;

export function newPreparation(
  basis: AccountBasis,
  template: Preparation["template"],
  preparer: string,
): Preparation {
  const { engagement, report, source, sourceHash, period, notes } = basis;
  if (!period) throw Error("Choose a reporting period first.");
  return {
    format: "OpenAudit Accounts 1",
    engagement,
    report,
    source: [...source],
    sourceHash,
    period,
    template,
    preparer,
    policies: ["", "", ""],
    notes: notes.map((n) => ({ caption: n.caption, policy: null, text: "" })),
  };
}
function checked(basis: AccountBasis, input: unknown) {
  const parsed = preparation.safeParse(input);
  if (!parsed.success)
    throw Error(
      "Invalid accounts draft. Check the format, text and policy links.",
    );
  const d = parsed.data;
  if (
    d.engagement !== basis.engagement ||
    d.period !== basis.period ||
    d.report !== basis.report ||
    d.sourceHash !== basis.sourceHash ||
    JSON.stringify(d.source) !== JSON.stringify(basis.source) ||
    d.notes.length !== basis.notes.length ||
    d.notes.some((n, i) => n.caption !== basis.notes[i].caption)
  )
    throw Error(
      "This draft belongs to another engagement, period or reviewed revision. Start again from the current figures.",
    );
  return d;
}
// A local draft carries only text and source references. Rebuild every amount
// from the reviewed reporting revision, including after an offline restore.
const limit = 12000000;
export function savePreparation(basis: AccountBasis, input: Preparation) {
  const bytes = new TextEncoder().encode(
    JSON.stringify(checked(basis, input), null, 2),
  );
  if (bytes.length > limit)
    throw Error("Reduce note text to keep the draft within 12 MB.");
  return bytes;
}
export async function readPreparation(basis: AccountBasis, file: File) {
  if (!file.name.toLowerCase().endsWith(".json") || file.size > limit)
    throw Error("Choose an accounts JSON file up to 12 MB.");
  let value: unknown;
  try {
    value = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(
        await file.arrayBuffer(),
      ),
    );
  } catch {
    throw Error("Cannot read this accounts JSON file.");
  }
  return checked(basis, value);
}
export function draftAccounts(
  events: Event[],
  input: z.infer<typeof packInput> | Preparation,
) {
  const basis = accountBasis(events);
  const settings =
    "format" in input
      ? checked(basis, input)
      : {
          ...newPreparation(basis, input.template, input.preparer),
          ...packInput.parse(input),
        };
  const { template, preparer, policies } = packInput.parse({
    template: settings.template,
    preparer: settings.preparer,
    policies: settings.policies,
  });
  return {
    ...basis,
    template,
    preparer,
    policies: policies.map((text, i) => ({
      title: frameworks[template][i],
      text,
    })),
    notes: basis.notes.map((n, i) => ({
      ...n,
      text: settings.notes[i].text.trim(),
      policy: settings.notes[i].policy,
    })),
  };
}
export type AccountsDraft = ReturnType<typeof draftAccounts>;

// A preliminary pack can be prepared before any checklist exists.
// Once started, a review is specific to this template and wording.
export async function reviewedDisclosures(events: Event[], input: Preparation) {
  const { heads, approved } = current(events);
  const candidates = [...heads.values()]
    .flat()
    .filter(
      (e) =>
        e.extensions?.[disclosureKey] !== undefined &&
        disclosure.parse(e.extensions[disclosureKey]).template ===
          input.template,
    );
  if (!candidates.length) return;
  const entry = candidates[0],
    record = disclosure.parse(entry.extensions![disclosureKey]);
  if (!record.assessment)
    throw Error("Reassess the earlier checklist under AU-1 before exporting.");
  if (record.assessment.decision === "Outside template")
    throw Error(
      "This template was excluded. Reassess its applicability before export.",
    );
  const report = events.find((e) => e.id === record.report)?.payload;
  if (
    candidates.length !== 1 ||
    heads.get(entry.target)?.length !== 1 ||
    !approved.has(entry.id) ||
    readiness(events).invalid.has(entry.target) ||
    entry.payload.kind !== "paper" ||
    !entry.payload.ready ||
    record.report !== input.report ||
    report?.kind !== "report"
  )
    throw Error(
      "Resolve and independently review the disclosure record for this reporting revision.",
    );
  checkDisclosureLinks(record, report);
  if (record.assessment.wording !== (await wordingHash(input)))
    throw Error(
      "Policy wording, explanations or note links changed. Reassess and review the disclosure draft before exporting.",
    );
  const approval = events
    .filter(
      (e) =>
        e.payload.kind === "review" &&
        e.payload.revision === entry.id &&
        !reviewIssue(e, entry) &&
        !disclosureAuthor(entry, e.by) &&
        identity(e.by) !== identity(input.preparer) &&
        identity(e.by) !== identity(record.preparer),
    )
    .sort((a, b) => a.id.localeCompare(b.id))[0];
  if (!approval || approval.payload.kind !== "review")
    throw Error(
      "Obtain independent disclosure review from someone other than the accounts and disclosure preparers.",
    );
  if (
    record.assessment.evidence &&
    identity(record.assessment.evidence.accountsBy) !== identity(input.preparer)
  )
    throw Error(
      "Accounts preparer changed. Reassess and review the disclosure draft before export.",
    );
  return {
    ...record,
    revision: entry.id,
    approval: {
      id: approval.id,
      by: approval.by,
      at: approval.at,
      scope: approval.payload.text,
    },
  };
}
