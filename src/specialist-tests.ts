import { z } from "zod";
import { toCents } from "./balance.ts";
import { decimal } from "./core.ts";
export const assignments = {
  SMSF: [
    "Pension minimum",
    "Opening balance × supplied minimum rate as a fraction. Inspect age, commencement, pro-rating, rounding and exceptions before concluding.",
  ],
  "Review engagement": [
    "Expectation comparison",
    "Activity × expected unit value. Investigate unexpected relationships through enquiry and corroboration.",
  ],
  "Agreed-upon procedures": [
    "Agreed recomputation",
    "Quantity × agreed price. Describe the factual difference for the intended users without giving assurance.",
  ],
  "Internal audit": [
    "Control performance",
    "Transactions tested × required pass rate. Follow up missing passes with the control owner.",
  ],
  Sustainability: [
    "Emissions calculation",
    "Activity units × emission factor. Document the boundary, unit conversion and source of the factor.",
  ],
};
export type Practice = keyof typeof assignments;
export const specialistKey = "org.openaudit.specialist";
const text = z.string().trim().min(1).max(500);
const unsigned = z.string().regex(/^\d{1,15}(\.\d{1,8})?$/);
const row = z.strictObject({
  reference: text,
  quantity: unsigned,
  rate: unsigned,
  observed: z.string().regex(/^\d{1,16}(\.\d{1,2})?$/),
});
export const answer = z.strictObject({
  reference: text,
  outcome: z.enum(["Explained", "Escalated"]),
  evidence: text,
  reason: text,
});
export const details = z.strictObject({
  followUp: z
    .strictObject({
      by: text.max(160),
      previous: z.uuid().nullable(),
      context: z.string().trim().max(500),
      answers: z.array(answer).max(5000),
    })
    .optional(),
  practice: z.enum([
    "SMSF",
    "Review engagement",
    "Agreed-upon procedures",
    "Internal audit",
    "Sustainability",
  ]),
  criteria: text,
  units: text,
  owner: text,
  due: z.iso.date(),
  response: text,
  hash: z.string().regex(/^[a-f0-9]{64}$/),
  rows: z.array(row).min(1).max(5000),
});
function scaled(s: string) {
  const [a, b = ""] = s.split(".");
  return BigInt(a + b.padEnd(8, "0"));
}
export function inspectSchedule(
  practice: Practice,
  rows: z.infer<typeof row>[],
) {
  const seen = new Set<string>();
  if (!rows.length || rows.length > 5000)
    throw Error("Supply 1–5,000 observations.");
  return rows.map((raw, i) => {
    const r = row.parse(raw),
      q = scaled(r.quantity),
      factor = scaled(r.rate),
      observed = BigInt(toCents(r.observed)),
      unit = 100000000n;
    if (seen.has(r.reference) || r.reference === "[formula]")
      throw Error("Duplicate or invalid reference.");
    seen.add(r.reference);
    const minimum = practice === "SMSF" || practice === "Internal audit";
    if (minimum && factor > unit)
      throw Error("Supply the rate as a fraction between 0 and 1.");
    if (
      practice === "Internal audit" &&
      (q % unit || observed % 100n || observed > (q * 100n) / unit)
    )
      throw Error("Passes must be a whole count within the population.");
    const expected =
      practice === "Internal audit"
        ? ((q * factor + unit * unit - 1n) / (unit * unit)) * 100n
        : (q * factor + 50000000000000n) / 100000000000000n;
    const difference = observed - expected;
    return {
      ...r,
      line: i + 2,
      expected: decimal(expected),
      difference: decimal(difference),
      flagged: minimum ? difference < 0n : difference !== 0n,
    };
  });
}
export function loadSchedule(practice: Practice, rows: string[][]) {
  if (
    rows[0]?.length !== 4 ||
    rows[0]?.map((s) => s.trim().toLowerCase()).join(",") !==
      "reference,quantity,rate,observed"
  )
    throw Error("Check the four schedule headings.");
  const raw = rows.slice(1).map((v) => {
    if (v.length !== 4) throw Error("Supply four columns.");
    const [reference, quantity, rate, observed] = v.map((s) => s.trim());
    return { reference, quantity, rate, observed };
  });
  return { raw, tests: inspectSchedule(practice, raw) };
}
