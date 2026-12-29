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
      const names = refs.split("+").map((s) => s.trim());
      if (!refs || new Set(names).size !== names.length)
        throw Error("List distinct items for each total.");
      const total = { current: 0n, prior: 0n };
      for (const n of names) {
        const item = index.get("Item|" + n);
        if (!item) throw Error("Unknown total component " + n);
        total.current += item.current;
        total.prior += item.prior;
      }
      check("Casting", total);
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
  return { findings, count: rows.length, cleared, skipped };
}
