import { z } from "zod";
import type { Event } from "./core.ts";

export const topics = [
  "Debt covenants",
  "Related parties",
  "Termination and renewal",
  "Litigation and indemnities",
  "Regulatory obligations",
  "Subsequent events",
  "Estimates and contingent payments",
  "Guarantees and commitments",
] as const;
const rules = [
  /\b(covenants?|debt service|gearing ratio|interest cover|leverage ratio|default under)\b/i,
  /\b(related[- ]part(?:y|ies)|affiliates?|common control|key management personnel)\b/i,
  /\b(terminat(?:e|ion)|renew(?:al)?|going concern|insolvency|liquidation)\b/i,
  /\b(litigation|indemn\w+|legal proceedings|arbitration)\b/i,
  /\b(regulatory obligations?|comply with|applicable laws?|statutory|licen[cs]ing)\b/i,
  /\b(subsequent events?|after (?:the )?(?:reporting (?:date|period)|year[- ]end)|post[- ]balance sheet)\b/i,
  /\b(contingent (?:consideration|payments?)|earn[- ]?outs?|fair value|estimates?)\b/i,
  /\b(guarantees?|commitments?|surety|security interest)\b/i,
];
export const suggest = (text: string) =>
  topics.filter((_, i) => rules[i].test(text));
export const regionSchema = z
  .object({
    page: z.number().int().safe().min(1),
    x: z.number().min(0),
    y: z.number().min(0),
    w: z.number().positive(),
    h: z.number().positive(),
  })
  .refine((b) => b.x + b.w <= 1.00001 && b.y + b.h <= 1.00001);
export const contractLinks = z
  .array(
    z.object({
      doc: z.uuid(),
      hash: z.string().regex(/^[a-f0-9]{64}$/),
      paragraph: z.number().int().positive(),
      region: regionSchema,
      topic: z.enum(topics),
      quote: z.string().trim().min(1).max(4000),
      reason: z.string().trim().min(1).max(4000),
      kind: z.enum(["register", "claim", "obligation", "risk", "paper"]),
      link: z.uuid().nullable(),
    }),
  )
  .min(1)
  .max(100)
  .optional();
export type Finding = NonNullable<z.infer<typeof contractLinks>>[number];
export function contractRefs(list?: Finding[]) {
  return (list ?? []).flatMap((f) =>
    f.link && (f.kind === "risk" || f.kind === "paper")
      ? [f.doc, f.link]
      : [f.doc],
  );
}
export function validateContracts(e: Event, byId: Map<string, Event>) {
  const p = e.payload;
  if (p.kind !== "claims" && p.kind !== "laws") return;
  for (const f of p.contracts ?? []) {
    const d = byId.get(f.doc);
    if (
      d?.eng !== e.eng ||
      d.payload.kind !== "doc" ||
      !d.payload.value.contractPages ||
      f.region.page > d.payload.value.contractPages ||
      f.hash !== d.payload.value.hash
    )
      throw Error("Invalid contract source, fingerprint or page.");
    const ref = byId.get(f.link ?? "");
    const valid =
      f.kind === "register"
        ? f.link === null
        : f.kind === "claim"
          ? p.kind === "claims" && p.matters.some((m) => m.id === f.link)
          : f.kind === "obligation"
            ? p.kind === "laws" && p.obligations.some((m) => m.id === f.link)
            : ref?.eng === e.eng && ref.payload.kind === f.kind;
    if (!valid)
      throw Error("Revisit the contract finding and select an existing link.");
  }
}
