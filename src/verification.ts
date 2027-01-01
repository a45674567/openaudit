import { specialistRecord, specialistOpen } from "./specialist-review.ts";
import { currentReturns, needsReassessment } from "./disclosure-impact.ts";
import { comparativeRecord } from "./comparative-review.ts";
import { digitalKey, digitalRecord, openFacts } from "./digital-review.ts";
import { returnedKey, returnRecord } from "./returned.ts";
import { disclosure, disclosureKey, disclosureOpen } from "./disclosures.ts";
import { z } from "zod";
import { decimal, type Event } from "./core.ts";
import { toCents } from "./balance.ts";

export const checksKey = "org.openaudit.statement-checks";
export const sourcesKey = "org.openaudit.financial-source";
export const basisSchema = z.array(z.uuid()).min(2).max(3);
const finding = z.object({
  key: z.string(),
  label: z.string(),
  issue: z.string(),
  observed: z.string(),
  expected: z.string(),
  page: z.int().positive(),
  resolution: z.string().max(500),
});
export type Finding = z.infer<typeof finding>;
export const record = z.object({
  doc: z.uuid(),
  hash: z.string().regex(/^[a-f0-9]{64}$/),
  count: z.int().positive().max(250),
  transcription: z.string().max(128000).optional(),
  omitted: z.array(z.string().max(160)).max(10000).optional(),
  tolerance: z.int().min(0).max(100),
  findings: z.array(finding).max(1000),
  cleared: z.array(finding).max(1000),
  skipped: z.array(finding).max(1000).default([]),
});
export function checkRecord(e?: Event) {
  const r = record.safeParse(e?.extensions?.[checksKey]);
  return r.success ? r.data : undefined;
}
export function changedBasis(
  e: Event,
  heads: Map<string, Event[]>,
  byId: Map<string, Event>,
) {
  const schedule = specialistRecord(e);
  if (schedule && specialistOpen(schedule)) return true;
  const comparative = comparativeRecord(e);
  if (comparative) {
    const source = byId.get(comparative.report),
      group = source && heads.get(source.target);
    if (
      source?.payload.kind !== "report" ||
      group?.length !== 1 ||
      group[0].id !== source.id
    )
      return true;
  }
  if (e.extensions?.[digitalKey] !== undefined) {
    const r = digitalRecord(e)!;
    const report = byId.get(r.report);
    const group = report && heads.get(report.target);
    if (
      openFacts(r).length ||
      report?.payload.kind !== "report" ||
      group?.length !== 1 ||
      group[0].id !== r.report
    )
      return true;
  }
  if (e.extensions?.[returnedKey] !== undefined) {
    const r = returnRecord(e);
    if (!r || r.findings.some((f) => !f.explanation)) return true;
    const source = byId.get(r.report),
      group = source && heads.get(source.target);
    if (
      source?.payload.kind !== "report" ||
      group?.length !== 1 ||
      group[0].id !== r.report
    )
      return true;
  }
  if (e.extensions?.[disclosureKey] !== undefined) {
    const d = disclosure.safeParse(e.extensions[disclosureKey]);
    if (!d.success || disclosureOpen(d.data)) return true;
    if (
      needsReassessment(
        d.data,
        currentReturns(heads, byId, d.data.report, d.data.template),
        byId,
      )
    )
      return true;
    const report = byId.get(d.data.report),
      group = report && heads.get(report.target);
    if (
      !report ||
      report.payload.kind !== "report" ||
      group?.length !== 1 ||
      group[0].id !== report.id
    )
      return true;
  }
  const raw = e.extensions?.[sourcesKey];
  if (raw === undefined) return false;
  const ids = basisSchema.safeParse(raw);
  if (!ids.success) return true;
  const register = [...heads.values()].find(
    (g) => g[0].payload.kind === "register",
  );
  if (Boolean(register) !== (ids.data.length === 3)) return true;
  return ids.data.some((id, i) => {
    const ref = byId.get(id),
      g = ref && heads.get(ref.target);
    return (
      !ref ||
      ref.payload.kind !== ["balance", "lead", "register"][i] ||
      g?.length !== 1 ||
      g[0].id !== id
    );
  });
}
type Figure = { caption: string; current: string; prior: string };
export function verifyLines(
  pages: string[],
  figures: Figure[],
  previous: Finding[] = [],
  tolerance = 0,
) {
  if (!Number.isSafeInteger(tolerance) || tolerance < 0 || tolerance > 100)
    throw Error("Tolerance must be 0–100 cents.");
  const rows = pages.flatMap((text, i) =>
    text.split(/\r?\n/).flatMap((line) => {
      const parts = line.split("|").map((s) => s.trim()),
        [kind, label, current, prior, refs = ""] = parts;
      if (!line.includes("|")) return [];
      if (
        !["Item", "Note", "Total"].includes(kind) ||
        !label ||
        label.length > 160 ||
        parts.length < 4 ||
        parts.length > 5
      )
        throw Error("Check structured rows on page " + (i + 1));
      return [
        {
          page: i + 1,
          kind,
          label,
          current: BigInt(toCents(current)),
          prior: BigInt(toCents(prior)),
          refs,
        },
      ];
    }),
  );
  if (!rows.some((r) => r.kind === "Item") || rows.length > 250)
    throw Error(
      "Provide a structured statement with at least one Item and up to 250 rows.",
    );
  const index = new Map(rows.map((r) => [r.kind + "|" + r.label, r]));
  if (index.size !== rows.length)
    throw Error("Use a unique label within each row type.");
  const findings: Finding[] = [];
  const tested = new Set<string>();
  const omitted = figures
    .filter((v) => !index.has("Item|" + v.caption))
    .map((v) => v.caption);
  const calculated = new Map<
    string,
    { current: bigint; prior: bigint; items: Set<string> }
  >();
  const visiting = new Set<string>();
  function cast(label: string) {
    const cached = calculated.get(label);
    if (cached) return cached;
    if (visiting.has(label)) throw Error("Circular subtotal " + label);
    const row = index.get("Total|" + label);
    if (!row?.refs) throw Error("Check subtotal " + label);
    visiting.add(label);
    const result = { current: 0n, prior: 0n, items: new Set<string>() };
    for (const term of row.refs.split("+").map((v) => v.trim())) {
      const nested = term.startsWith("@") ? cast(term.slice(1)) : undefined;
      const value = nested ?? index.get("Item|" + term);
      if (!value) throw Error("Unknown total component " + term);
      for (const component of nested?.items ?? [term]) {
        if (result.items.has(component))
          throw Error("Repeated component " + component);
        result.items.add(component);
      }
      result.current += value.current;
      result.prior += value.prior;
    }
    visiting.delete(label);
    calculated.set(label, result);
    return result;
  }
  for (const row of rows) {
    const { kind, label, page, refs } = row;
    function flag(
      issue: string,
      observed: string,
      expected: string,
      location = page,
    ) {
      const key = JSON.stringify([kind, label, issue]);
      const earlier = previous.find(
        (f) =>
          f.key === key && f.observed === observed && f.expected === expected,
      );
      findings.push({
        key,
        label,
        issue,
        page: location,
        observed,
        expected,
        resolution: earlier?.resolution || "",
      });
    }
    function check(
      name: string,
      expected: { current: bigint; prior: bigint },
      other = row,
    ) {
      for (const k of ["current", "prior"] as const) {
        tested.add(JSON.stringify([kind, label, name + " · " + k]));
        const delta = other[k] - expected[k];
        if ((delta < 0n ? -delta : delta) > BigInt(tolerance))
          flag(
            name + " · " + k,
            decimal(other[k]),
            decimal(expected[k]),
            other.page,
          );
      }
    }
    if (kind === "Item") {
      const source = figures.find((f) => f.caption === label);
      if (figures.length)
        tested.add(JSON.stringify([kind, label, "Missing caption"]));
      if (figures.length && !source)
        flag("Missing caption", label, "Mapped lead");
      if (source)
        check("Lead", {
          current: BigInt(source.current),
          prior: BigInt(source.prior),
        });
      if (refs) {
        tested.add(JSON.stringify([kind, label, "Missing note"]));
        const note = index.get("Note|" + refs);
        if (!note) flag("Missing note", refs, "Note");
        else check("Note " + refs, row, note);
      }
    } else if (kind === "Total") {
      check("Casting", cast(label));
    } else {
      tested.add(JSON.stringify([kind, label, "Unreferenced note"]));
      if (!rows.some((r) => r.kind === "Item" && r.refs === label))
        flag("Unreferenced note", label, "Item reference");
    }
  }
  const cleared = previous.filter(
    (f) => !findings.some((n) => n.key === f.key) && tested.has(f.key),
  );
  const skipped = previous.filter(
    (f) => !tested.has(f.key) && !findings.some((n) => n.key === f.key),
  );
  return { findings, count: rows.length, cleared, skipped, omitted };
}

export function transcribeStatement(text: string, pageCount: number) {
  if (
    text.length > 128000 ||
    !Number.isInteger(pageCount) ||
    pageCount < 1 ||
    pageCount > 100
  )
    throw Error("Check transcription length and page count.");
  const pages = Array.from({ length: pageCount }, () => "");
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const m = /^\s*([1-9]\d{0,2})\s*\|\s*(.+)$/.exec(line);
    if (!m || Number(m[1]) > pageCount || !m[2].includes("|"))
      throw Error(
        "Start each transcribed row with its PDF page number and a bar.",
      );
    pages[Number(m[1]) - 1] += m[2] + "\n";
  }
  return pages;
}
