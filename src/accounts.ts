import { z } from "zod";
import { toCents, trial } from "./balance.ts";
import type { Event } from "./core.ts";

export const sourceKey = "org.openaudit.trial";
export const binderKey = "org.openaudit.binder";
export const openingKey = "org.openaudit.opening";
export const profiles = {
  Xero: ["Account Code", "Opening Balance", "Debit", "Credit", "Last Year"],
  MYOB: [
    "Account No.",
    "Opening Balance",
    "Debit YTD",
    "Credit YTD",
    "Last Year",
  ],
  QuickBooks: [
    "Account Number",
    "Beginning Balance",
    "Debit",
    "Credit",
    "Prior Year",
  ],
};
const cents = z.string().regex(/^(0|-?[1-9]\d{0,37})$/);
export const comparative = z
  .array(
    z.strictObject({
      account: z.string().min(1).max(128),
      prior: cents,
      caption: z.string().max(160),
    }),
  )
  .max(10000);
const receipt = z.strictObject({
  profile: z.enum(["Xero", "MYOB", "QuickBooks"]),
  prior: comparative,
  rejected: z.array(
    z.strictObject({
      line: z.int().positive(),
      reason: z.string().max(200),
      cells: z.array(z.string()),
    }),
  ),
});
export type Receipt = z.infer<typeof receipt>;
export function trialSource(e: Event) {
  const parsed = receipt.safeParse(e.extensions?.[sourceKey]);
  return parsed.success ? parsed.data : undefined;
}
export function folder(e?: Event) {
  const v = e?.extensions?.[binderKey];
  return typeof v === "string" ? v : "";
}
export function parseAccounts(
  profile: keyof typeof profiles,
  rows: string[][],
) {
  const keys = profiles[profile],
    header = rows[0]?.map((s) => s.trim().toLowerCase()) || [];
  const positions = keys.map((k) => header.indexOf(k.toLowerCase()));
  if (positions.includes(-1) || new Set(header).size !== header.length)
    throw Error("Supply each heading once · " + keys.join(", "));
  if (rows.length > 10001) throw Error("Limit imports to 10,000 lines.");
  const meta: Receipt = { profile, prior: [], rejected: [] };
  const seen = new Set<string>();
  const accepted = rows.slice(1).flatMap((cells, index) => {
    const [account, opening, debit, credit, prior] = positions.map(
      (i) => cells[i]?.trim() || "",
    );
    function reject(reason: string) {
      meta.rejected.push({
        line: index + 2,
        reason,
        cells: Array.from(cells, (v) => v ?? ""),
      });
      return [];
    }
    if (!account || account === "[formula]" || account.length > 128)
      return reject("Missing or invalid account");
    if (seen.has(account)) return reject("Duplicate account");
    try {
      const dr = BigInt(toCents(debit || "0")),
        cr = BigInt(toCents(credit || "0"));
      if ((!debit && !credit) || dr < 0n || cr < 0n || (dr && cr))
        return reject("Enter a single debit or credit balance");
      const start = toCents(opening);
      meta.prior.push({ account, prior: toCents(prior), caption: "" });
      seen.add(account);
      return [{ account, opening: start, closing: String(dr - cr) }];
    } catch {
      return reject("Invalid decimal or formula");
    }
  });
  if (JSON.stringify(meta).length > 1500000)
    throw Error(
      "Import detail exceeds 1.5 million characters. Split the source.",
    );
  return { trial: trial.parse(accepted), receipt: meta };
}
export function opening(events: Event[]) {
  const v = events.find((e) => e.payload.kind === "eng")?.extensions?.[
    openingKey
  ];
  const parsed = comparative.safeParse(v);
  return parsed.success ? parsed.data : [];
}
