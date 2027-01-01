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
const legacy = z.strictObject({
  version: z.literal(1),
  rules: config,
  map: mapping,
});
export const jobSchema = z
  .discriminatedUnion("version", [
    legacy,
    legacy.extend({
      version: z.literal(2),
      second: mapping.nullable(),
      sample: z
        .strictObject({
          size: z.int().min(1).max(50000),
          seed: z.string().trim().min(1).max(128),
        })
        .nullable(),
      interval: z.int().min(0).max(3650),
    }),
  ])
  .refine(
    (j) => j.version === 1 || !j.second || j.second.caseFold === j.map.caseFold,
    "Use the same case setting for both listings.",
  )
  .refine(
    (j) => j.version === 1 || !j.interval || !!j.rules.next,
    "Set the first due date for a recurring job.",
  );
export type Job = z.infer<typeof jobSchema>;
export type Mapping = z.infer<typeof mapping>;
export const standard: Mapping = {
  columns: cycleFields,
  date: "ISO",
  caseFold: false,
};
export const jobKey = "org.openaudit.cycle-job";

function transform(input: string[][], m: Mapping, source: string) {
  const headers = (input[0] || []).map((v) => v.trim().toLowerCase());
  const positions = m.columns.map((v) => headers.indexOf(v.toLowerCase()));
  if (
    input.length < 2 ||
    headers.length > 256 ||
    positions.includes(-1) ||
    headers.some((h) => !h) ||
    new Set(headers).size !== headers.length
  )
    throw Error(
      "Listing " +
        source +
        " needs unique headings, all six fields and at least one record.",
    );
  return input.slice(1).map((r, i) => {
    const location = source + (i + 2);
    if (r.length !== headers.length)
      throw Error("Unexpected column count at " + location);
    const cells = positions.map((p) => r[p]?.trim() || "");
    if (cells.some((v) => !v || v === "[formula]"))
      throw Error("Missing or calculated field at " + location);
    if (m.date === "DMY") {
      const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(cells[3]);
      if (!match) throw Error("Use DD/MM/YYYY at " + location);
      cells[3] = [match[3], match[2], match[1]].join("-");
    }
    if (m.caseFold) for (const k of [0, 1]) cells[k] = cells[k].toUpperCase();
    return { location, cells };
  });
}

const ageLabels = ["0–30", "31–60", "61–90", "91+", "No base date"];
function ageIndex(age: number | null) {
  return age === null ? 4 : age <= 30 ? 0 : age <= 60 ? 1 : age <= 90 ? 2 : 3;
}
export const ageLabel = (age: number | null) => ageLabels[ageIndex(age)];
export function runCycle(input: string[][], raw: unknown, other?: string[][]) {
  const job = jobSchema.parse(raw),
    m = job.map;
  const second = job.version === 2 ? job.second : null;
  if (!!second !== !!other)
    throw Error("Supply a second listing only for a two-listing job.");
  if (input.length - 1 + (other ? other.length - 1 : 0) > 50000)
    throw Error("Use at most 50,000 combined records.");
  const source = [
    ...transform(input, m, "A"),
    ...(other && second ? transform(other, second, "B") : []),
  ];
  let a: ReturnType<typeof cycleTest>;
  try {
    a = cycleTest([cycleFields, ...source.map((v) => v.cells)], job.rules);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invalid cycle";
    throw Error(
      message.replace(
        /line (\d+)/,
        (_, n) => "record " + source[Number(n) - 2].location,
      ),
    );
  }
  const records = source.map(
    ({
      location,
      cells: [reference, party, stage, date, amount, sequence],
    }) => ({ location, reference, party, stage, date, amount, sequence }),
  );
  const totals = { net: 0n, open: 0n, overdue: 0, upper: 0 };
  const buckets = ageLabels.map((label) => ({
    label,
    count: 0,
    open: 0n,
    flagged: 0,
  }));
  for (const row of a.rows) {
    totals.net += BigInt(toCents(row.net));
    totals.open += BigInt(toCents(row.open));
    totals.overdue += Number(row.flags.includes("Overdue"));
    totals.upper += Number(row.band === "Upper");
    const bucket = buckets[ageIndex(row.age)];
    bucket.count++;
    bucket.flagged += Number(!!row.flags.length);
    bucket.open += BigInt(toCents(row.open));
  }
  return {
    ...a,
    records,
    ageing: buckets.map((v) => ({ ...v, open: decimal(v.open) })),
    totals: { ...totals, net: decimal(totals.net), open: decimal(totals.open) },
    map: m,
  };
}
