import { z } from "zod";
import { cycleTest, config } from "./cycles.ts";
import { decimal } from "./core.ts";
import { toCents } from "./balance.ts";
export const cycleFields = [
  "reference",
  "party",
  "stage",
  "date",
  "amount",
  "sequence",
];
export const mapping = z
  .strictObject({
    columns: z.array(z.string().trim().min(1).max(128)).length(6),
    date: z.enum(["ISO", "DMY"]),
    caseFold: z.boolean(),
  })
  .refine(
    (m) => new Set(m.columns.map((v) => v.toLowerCase())).size === 6,
    "Map each field once.",
  );
export const jobSchema = z.strictObject({
  version: z.literal(1),
  rules: config,
  map: mapping,
});
export type Mapping = z.infer<typeof mapping>;
export const standard: Mapping = {
  columns: cycleFields,
  date: "ISO",
  caseFold: false,
};
export function runCycle(input: string[][], raw: unknown) {
  const job = jobSchema.parse(raw),
    m = job.map;
  const headers = (input[0] || []).map((v) => v.trim().toLowerCase());
  const positions = m.columns.map((v) => headers.indexOf(v.toLowerCase()));
  if (positions.includes(-1) || new Set(headers).size !== headers.length)
    throw Error("Map all required fields to unique headings.");
  const rows = input.slice(1).map((r, i) => {
    const cells = positions.map((p) => r[p]?.trim() || "");
    if (cells.some((v) => !v || v === "[formula]"))
      throw Error("Missing or calculated field on line " + (i + 2));
    if (m.date === "DMY") {
      const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(cells[3]);
      if (!match) throw Error("Use DD/MM/YYYY on line " + (i + 2));
      cells[3] = [match[3], match[2], match[1]].join("-");
    }
    if (m.caseFold) for (const k of [0, 1]) cells[k] = cells[k].toUpperCase();
    return cells;
  });
  const a = cycleTest([cycleFields, ...rows], job.rules);
  const totals = { net: 0n, open: 0n, overdue: 0, upper: 0 };
  for (const row of a.rows) {
    totals.net += BigInt(toCents(row.net));
    totals.open += BigInt(toCents(row.open));
    totals.overdue += Number(row.flags.includes("Overdue"));
    totals.upper += Number(row.band === "Upper");
  }
  return {
    ...a,
    totals: { ...totals, net: decimal(totals.net), open: decimal(totals.open) },
    map: m,
  };
}
